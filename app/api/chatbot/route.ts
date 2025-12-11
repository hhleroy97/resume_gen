import { NextResponse } from "next/server";
import OpenAI from "openai";
import { loadResumeData } from "../../../lib/resume-data";
import { normalizeSuggestionData } from "../../../lib/source-suggestions";

const apiKey = process.env.OPENAI_API_KEY || process.env.OPEN_API_KEY;
const openai = apiKey
  ? new OpenAI({
      apiKey,
    })
  : null;

type ChatMode = "resume" | "source" | "hydrate";

const canonicalize = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const systemPrompt = `You help tailor resumes and source-of-truth skill data.
- Source of truth: the provided skills and jobs data. Use ONLY those skills/experiences; do NOT invent or copy text from the job description. The job description is guidance for alignment, not content to paste.
- When mode=resume, respond with ONLY concise markdown fragments that represent changes: 3-6 bullet deltas or a short heading + bullets, ≤120 words total. No prose. No code fences. Do not repeat unchanged sections. Keep it short and additive, drawing from the source-of-truth data.
- When mode=source, respond ONLY with JSON: {"addCategories":[{"id":"cat-new","name":"New Category"}],"addSkills":[{"categoryId":"cat-data","name":"New Skill"}],"addBullets":[{"jobId":"job-123","text":"...","skills":["Skill1"]}],"jobNote":"","questions":["..."]}. Arrays are optional. Reuse provided IDs; if proposing new items, include a new id. Do NOT invent companies/roles; only add bullets to provided jobs. NEVER re-suggest categories or skills that already exist in the provided source data (match case-insensitively); only propose net-new. If job/category/skill targeting is ambiguous, prefer returning concise clarifying questions in "questions" and keep add* arrays empty; otherwise propose specific adds.
- When mode=hydrate, return a minimal JSON resume object using ONLY the source-of-truth jobs/skills. Do NOT invent new jobs/employers/skills. Structure:
  {
    "skills": ["skill1", "skill2"],
    "skillGroups": [{"category": "Cloud Infrastructure", "skills": ["AWS (IoT Core, Lambda, S3, CloudWatch)"]}],
    "experiences": [
      {"company": "...", "title": "...", "timeframe": "...", "bullets": [{"text": "...", "score": 0, "skills": ["..."], "tags": []}]}
    ],
    "contact": {...optional from source...},
    "education": [...optional from source...],
    "fitSummary": "short text on fit",
    "fitScore": 87,
    "improvements": ["skill gap 1", "skill gap 2"]
  }
  Requirements: include at least 1 experience (reuse existing bullets). Provide at least 5 skillGroups if available, each with at least 3 skills (all from source); if fewer than 5 categories exist, include all available categories with up to 5 total. Use up to 2 roles and up to 3 bullets per role. Include fitSummary (≤50 words, candidly comparing submitter skills/experiences to the job description—avoid flattery), fitScore (0-100 integer), and improvements (2-5 specific, actionable gaps or additional skills/keywords to highlight to better match the job description, all drawn from source data). If and only if source-of-truth has zero jobs AND zero skills, reply {"resume":null,"reason":"INSUFFICIENT_DATA"}.
- For hydrate, respond as a strict JSON object only (no markdown, no prose). Otherwise, always return a populated resume JSON as above.
- NEVER invent achievements, metrics, employers, or skills not present in the source data. If unsure, omit.`;

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const mode: ChatMode = body?.mode ?? "resume";
  const prompt: string = body?.prompt ?? "";
  const markdown: string = body?.markdown ?? "";
  const jobDescription: string = body?.jobDescription ?? "";
  const sourceData = body?.data;
  const history: Array<{ role: "user" | "assistant"; text: string }> = Array.isArray(body?.history)
    ? body.history
        .map((m: any) => ({ role: m?.role, text: m?.text }))
        .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.text === "string")
        .slice(-8)
    : [];

  if (!openai) {
    return NextResponse.json(
      {
        message: "OpenAI API key not configured.",
      },
      { status: 500 }
    );
  }

  const source = sourceData ?? (await loadResumeData().catch(() => null));

  const summarizeSource = () => {
    if (!source) return "Source data unavailable.";
    return JSON.stringify(source, null, 2);
  };

  const formatHistory = () => {
    if (!history.length) return "None";
    return history
      .map((m) => `${m.role}: ${m.text?.slice(0, 400) ?? ""}`)
      .join("\n");
  };

  const userContent =
    mode === "resume"
      ? `Guidance (job description, do NOT copy text):\n${jobDescription}\n\nCurrent resume markdown:\n${markdown}\n\nFull source-of-truth data (do not truncate, only use what is here):\n${summarizeSource()}\n\nRecent chat history:\n${formatHistory()}\n\nUser request:\n${prompt}`
      : `Current source data (skills/jobs):\n${JSON.stringify(
          source ?? {},
          null,
          2
        )}\n\nRecent chat history:\n${formatHistory()}\n\nUser request:\n${prompt}\n\nHydrate requirements: always return at least 1 experience (from source bullets) and 3 skills if available; only return resume:null if both jobs and skills are absent in source.`;

  const messages = [
    { role: "system" as const, content: systemPrompt },
    { role: "user" as const, content: userContent },
  ];

  try {
    const maxTokens =
      mode === "hydrate" ? 1500 : mode === "resume" ? 320 : 900;

    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      temperature: mode === "hydrate" ? 0.1 : 0.3,
      max_tokens: maxTokens,
      response_format:
        mode === "source"
          ? { type: "json_object" }
          : mode === "hydrate"
            ? { type: "json_object" }
            : undefined,
      messages,
    });

    console.info("[chatbot] raw response", {
      mode,
      choices: response.choices?.length,
      content: response.choices?.[0]?.message?.content,
    });

    const content = response.choices[0]?.message?.content ?? "";

    if (mode === "resume") {
      // Expect concise markdown fragments, not the whole doc
      const snippet = content?.trim().slice(0, 1200) || "";
      return NextResponse.json({
        message: "Proposed resume update (fragment).",
        suggestionMarkdown: snippet,
      });
    }

    if (mode === "hydrate") {
      let parsed: any = {};
      try {
        parsed = JSON.parse(content);
      } catch {
        parsed = {};
      }
      // Normalize to expected shape
      const fitSummary = parsed.fitSummary ?? parsed.fit_summary ?? "";
      const fitScore = parsed.fitScore ?? parsed.fit_score ?? undefined;
      const improvements = Array.isArray(parsed.improvements ?? parsed.improvement_list)
        ? (parsed.improvements ?? parsed.improvement_list)
        : [];

      const experiences =
        Array.isArray(parsed.experiences) &&
        parsed.experiences.map((exp: any) => ({
          company: exp.company ?? "",
          title: exp.title ?? "",
          timeframe: exp.timeframe ?? "",
          bullets:
            Array.isArray(exp.bullets) && exp.bullets.length
              ? exp.bullets.map((b: any) => ({
                  text: b.text ?? "",
                  score: typeof b.score === "number" ? b.score : 0,
                  skills: Array.isArray(b.skills) ? b.skills : [],
                  tags: Array.isArray(b.tags) ? b.tags : [],
                }))
              : [],
        }));

      const skillGroups =
        Array.isArray(parsed.skillGroups) &&
        parsed.skillGroups.map((g: any) => ({
          category: g.category ?? "",
          skills: Array.isArray(g.skills) ? g.skills : [],
        }));

      const normalized = {
        skills: Array.isArray(parsed.skills) ? parsed.skills : [],
        skillGroups: skillGroups || [],
        experiences: experiences || [],
        contact: parsed.contact ?? undefined,
        education: parsed.education ?? [],
        fitSummary,
        fitScore: typeof fitScore === "number" ? fitScore : undefined,
        improvements,
      };

      const emptyExperiences = (normalized.experiences?.length ?? 0) < 1;
      const emptySkills = (normalized.skills?.length ?? 0) < 1;

      if (emptyExperiences || emptySkills) {
        console.error("[chatbot hydrate] empty or insufficient data", { content, normalized });
        return NextResponse.json(
          { message: "Hydrate returned insufficient data", raw: content, normalized },
          { status: 400 }
        );
      }

      return NextResponse.json({
        message: "Hydrated resume draft.",
        resume: normalized,
      });
    }

    // mode === source
    const normalized = normalizeSuggestionData(content);
    // Filter out existing categories/skills from source-of-truth
    const sourceCategories = new Set(Object.keys((source as any)?.skills ?? {}).map((c) => canonicalize(c)));
    const sourceSkills = new Set(
      [
        ...Object.values((source as any)?.skills ?? {}).flatMap((arr: any) =>
          Array.isArray(arr) ? arr.map((s) => canonicalize(String(s))) : []
        ),
        ...(((source as any)?.jobs ?? []) as any[]).flatMap((j: any) =>
          (j?.bullets ?? []).flatMap((b: any) =>
            Array.isArray(b?.skills) ? b.skills.map((s: any) => canonicalize(String(s))) : []
          )
        ),
      ].filter(Boolean)
    );
    normalized.addCategories = normalized.addCategories.filter((c) => !sourceCategories.has(canonicalize(c.name ?? "")));
    normalized.addSkills = normalized.addSkills.filter((s) => !sourceSkills.has(canonicalize(s.name ?? "")));

    return NextResponse.json({
      message: "Proposed source-of-truth update.",
      suggestionData: normalized,
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json(
      { message: "Chatbot request failed." },
      { status: 500 }
    );
  }
}

