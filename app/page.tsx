"use client";

import { useEffect, useMemo, useState } from "react";
import type { ResumeDraft } from "../lib/resume";
import type { SavedResume } from "../lib/saved";
import { deserializeSaved, serializeSaved, upsertSaved } from "../lib/saved";
import { formatMarkdown } from "../lib/resume";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Textarea } from "../components/ui/textarea";
import { Label } from "../components/ui/label";
import { Badge } from "../components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { ThemeToggle } from "../components/theme-toggle";
import { MarkdownPreview } from "../components/markdown-preview";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "../components/ui/sheet";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../components/ui/dialog";
import { Menu, Save, Download, Copy, Plus, X, Star, MessageSquare, Loader2 } from "lucide-react";
import { sonner } from "../components/ui/sonner";
import { skillCategoryMap } from "../lib/skill-groups";
import { z } from "zod";
import DotGrid from "../components/dot-grid";
import Link from "next/link";

type Experience = ResumeDraft["experiences"][number];

const emptyResume: ResumeDraft = { summary: "", fitSummary: "", skills: [], skillGroups: [], contact: {}, education: [], experiences: [] };
const templates = [
  { id: "classic", label: "Classic Serif", className: "template-classic" },
  { id: "modern", label: "Modern Sans", className: "template-modern" },
  { id: "hybrid", label: "Hybrid Accent", className: "template-hybrid" },
];

const ResumeHydrateSchema = z.object({
  skills: z.array(z.string()).default([]),
  skillGroups: z
    .array(
      z.object({
        category: z.string().default(""),
        skills: z.array(z.string()).default([]),
      })
    )
    .default([]),
  experiences: z
    .array(
      z.object({
        company: z.string().default(""),
        title: z.string().default(""),
        timeframe: z.string().default(""),
        bullets: z
          .array(
            z.object({
              text: z.string().default(""),
              score: z.number().default(0),
              skills: z.array(z.string()).default([]),
              tags: z.array(z.string()).default([]),
            })
          )
          .default([]),
      })
    )
    .default([]),
  contact: z.any().optional(),
  education: z.array(z.any()).optional().default([]),
  fitSummary: z.string().optional().default(""),
  fitScore: z.number().int().min(0).max(100).optional().default(0),
  improvements: z.array(z.string()).optional().default([]),
});
const STORAGE_KEY = "saved-resumes-v1";

export default function Home() {
  const [jobDescription, setJobDescription] = useState("");
  const [resumeName, setResumeName] = useState("");
  const [resume, setResume] = useState<ResumeDraft>(emptyResume);
  const [savedResumes, setSavedResumes] = useState<SavedResume[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [nameDialogOpen, setNameDialogOpen] = useState(false);
  const [pendingName, setPendingName] = useState("");
  const [nameError, setNameError] = useState("");
  const [skillDrafts, setSkillDrafts] = useState<Record<string, string>>({});
  const [scrolled, setScrolled] = useState(false);
  const [templateId, setTemplateId] = useState<string>(templates[0].id);
  const [previewEditMode, setPreviewEditMode] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState<
    Array<{ role: "user" | "assistant"; text: string; suggestionMarkdown?: string }>
  >([]);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);

  const generatedMarkdown = useMemo(() => formatMarkdown(resume), [resume]);
  const selectedTemplate = useMemo(
    () => templates.find((t) => t.id === templateId) ?? templates[0],
    [templateId]
  );
  const [markdown, setMarkdown] = useState(generatedMarkdown);
  const [markdownDirty, setMarkdownDirty] = useState(false);
  const allSkillsList = useMemo(
    () =>
      Object.values(skillCategoryMap)
        .flat()
        .map((s) => ({ raw: s, lower: s.toLowerCase() })),
    []
  );
  const deriveBulletSkills = useMemo(
    () =>
      (text: string, tags?: string[]) => {
        const lowerText = text.toLowerCase();
        const set = new Set<string>();
        allSkillsList.forEach(({ raw, lower }) => {
          if (lowerText.includes(lower)) set.add(raw);
        });
        (tags ?? []).forEach((t) => set.add(t));
        return Array.from(set);
      },
    [allSkillsList]
  );

  const badgeColors = [
    "bg-amber-100 text-amber-900 border-amber-200 dark:bg-amber-500/20 dark:text-amber-100 dark:border-amber-500/40",
    "bg-sky-100 text-sky-900 border-sky-200 dark:bg-sky-500/20 dark:text-sky-100 dark:border-sky-500/40",
    "bg-emerald-100 text-emerald-900 border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-100 dark:border-emerald-500/40",
    "bg-violet-100 text-violet-900 border-violet-200 dark:bg-violet-500/20 dark:text-violet-100 dark:border-violet-500/40",
    "bg-rose-100 text-rose-900 border-rose-200 dark:bg-rose-500/20 dark:text-rose-100 dark:border-rose-500/40",
  ];
  const ensureGroupedSkills = useMemo(() => {
    const map = new Map<string, string>();
    Object.entries(skillCategoryMap).forEach(([category, skills]) => {
      skills.forEach((s) => map.set(s.toLowerCase(), category));
    });
    return (skills: string[]) => {
      const grouped = new Map<string, Set<string>>();
      skills.forEach((skill) => {
        const category = map.get(skill.toLowerCase()) ?? "General";
        if (!grouped.has(category)) grouped.set(category, new Set());
        grouped.get(category)!.add(skill);
      });
      const toTitle = (str: string) =>
        str
          .replace(/_/g, " ")
          .toLowerCase()
          .replace(/\b\w/g, (c) => c.toUpperCase());
      return Array.from(grouped.entries()).map(([category, set]) => ({
        category: toTitle(category),
        skills: Array.from(set),
      }));
    };
  }, []);

  useEffect(() => {
    const list = deserializeSaved(typeof window !== "undefined" ? localStorage.getItem(STORAGE_KEY) : null);
    setSavedResumes(list);
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (markdownDirty) return;
    setMarkdown(generatedMarkdown);
  }, [generatedMarkdown, markdownDirty]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!loaded) return;
    localStorage.setItem(STORAGE_KEY, serializeSaved(savedResumes));
  }, [savedResumes, loaded]);

  // Rehydrate grouped skills if missing (e.g., older saved data)
  useEffect(() => {
    if (resume.skillGroups && resume.skillGroups.length > 0) return;
    if (!resume.skills || resume.skills.length === 0) return;
    const grouped = ensureGroupedSkills(resume.skills);
    setResume((prev) => ({ ...prev, skillGroups: grouped }));
  }, [resume.skillGroups, resume.skills, ensureGroupedSkills]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const updateExperience = (index: number, next: Experience) => {
    setResume((prev) => {
      const experiences = [...prev.experiences];
      experiences[index] = next;
      return { ...prev, experiences };
    });
  };

  const handleGenerate = async () => {
    setLoading(true);
    setError("");
    try {
      // Ask AI to hydrate a structured resume using source-of-truth data + job description as guidance
      const hydrateRes = await fetch("/api/chatbot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "hydrate", prompt: "Tailor the resume to this role.", jobDescription }),
      });
      if (!hydrateRes.ok) {
        const txt = await hydrateRes.text();
        throw new Error(txt || "Failed to hydrate resume");
      }
      const hydrateJson = await hydrateRes.json();
      console.info("[chatbot hydrate] raw response", hydrateJson);
      if (!hydrateJson.resume) {
        throw new Error(hydrateJson.message || "Hydrate returned no resume");
      }
      const parsed = ResumeHydrateSchema.safeParse(hydrateJson.resume);
      if (!parsed.success) {
        console.error("[chatbot hydrate] validation failed", parsed.error.issues);
        throw new Error("Hydrate response invalid format");
      }
      const hydrated = parsed.data as ResumeDraft;
      const isEmpty =
        (!hydrated.skills || hydrated.skills.length === 0) &&
        (!hydrated.experiences || hydrated.experiences.length === 0);
      if (isEmpty) {
        console.error("[chatbot hydrate] empty result", hydrated);
        throw new Error("Hydrate returned empty resume");
      }
      setResume(hydrated);
      if (!resumeName.trim()) {
        setResumeName(suggestName(jobDescription));
      }
      if (hydrated.fitSummary) {
        setResume((prev) => ({ ...prev, fitSummary: hydrated.fitSummary }));
      }
      setMarkdownDirty(false);
    } catch (err) {
      console.warn("[generate] hydrate failed, no fallback", err);
      setError(err instanceof Error ? err.message : "Failed to generate resume");
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(markdown);
  };

  const handleDownload = () => {
    const blob = new Blob([markdown], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${resumeName || "resume"}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const buildPreviewHtml = () => {
    const previewEl = typeof document !== "undefined" ? document.getElementById("preview-content") : null;
    const inner = previewEl?.innerHTML || `<pre>${markdown}</pre>`;
    const templateClass = selectedTemplate.className ? ` ${selectedTemplate.className}` : "";
    return `<!doctype html><html><head><meta charset="utf-8" /><title>${resumeName || "resume"}</title><style>
      @page { margin: 18px; size: letter; }
      body { margin: 0; font-family: "Times New Roman", serif; padding: 14px 18px; color: #000; font-size: 15px; line-height: 1.4; }
      h1 { font-size: 21px; margin: 0 0 6px; }
      h2 { font-size: 17px; margin: 8px 0 4px; }
      h3 { font-size: 15.5px; margin: 6px 0 4px; }
      h4,h5,h6 { margin: 6px 0 3px; }
      p { margin: 0 0 6px; }
      ul,ol { padding-left: 18px; margin-top: 2px; margin-bottom: 6px; }
      li { margin-bottom: 3px; }
      strong { font-weight: 700; }
    </style></head><body class="resume-markdown${templateClass}">${inner}</body></html>`;
  };

  const handleExportDoc = () => {
    if (!markdown) return;
    const html = buildPreviewHtml();
    const blob = new Blob([html], { type: "application/msword" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${resumeName || "resume"}.doc`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPdf = () => {
    if (!markdown) return;
    const html = buildPreviewHtml();
    const win = window.open("", "_blank");
    if (!win) return;
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    win.print();
  };

  const saveEntry = (opts: { forceNewId: boolean; name?: string }) => {
    const name = (opts.name ?? resumeName).trim();
    if (!name) {
      setError("Please enter a name before saving.");
      return;
    }
    setResumeName(name);
    const entry: SavedResume = {
      id: opts.forceNewId ? createId() : selectedId ?? createId(),
      name,
      createdAt: Date.now(),
      description: jobDescription,
      resume,
      markdown,
    };
    setSavedResumes((prev) => upsertSaved(prev, entry));
    setSelectedId(entry.id);
    setError("");
  };

  const handleSaveClick = () => {
    setError("");
    if (!selectedId) {
      const suggested = resumeName.trim() || suggestName(jobDescription);
      setPendingName(suggested);
      setNameDialogOpen(true);
      return;
    }
    const name = resumeName.trim() || suggestName(jobDescription);
    saveEntry({ forceNewId: false, name });
    sonner.success("Resume updated");
  };

  const handleConfirmName = () => {
    const name = pendingName.trim();
    if (!name) {
      setNameError("Please provide a name");
      return;
    }
    setNameError("");
    setNameDialogOpen(false);
    saveEntry({ forceNewId: selectedId ? false : true, name });
    sonner.success(selectedId ? "Resume updated" : "Resume saved");
  };

  const handleSelect = (entry: SavedResume) => {
    setSelectedId(entry.id);
    setResume(cloneResume(entry.resume));
    setJobDescription(entry.description);
    setResumeName(entry.name);
    setMarkdownDirty(false);
  };

  const sendChat = async () => {
    const prompt = chatInput.trim();
    if (!prompt) return;
    const history = chatMessages.slice(-6).map((m) => ({ role: m.role, text: m.text }));
    const nextMessages = [...chatMessages, { role: "user" as const, text: prompt }];
    setChatMessages(nextMessages);
    setChatInput("");
    setChatLoading(true);
    try {
      const res = await fetch("/api/chatbot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "resume",
          prompt,
          markdown,
          jobDescription,
          history,
        }),
      });
      const json = await res.json();
      const suggestionMarkdown = json.suggestionMarkdown as string | undefined;
      const assistantText = json.message ?? "Here is an update suggestion.";
      setChatMessages((prev) => [
        ...prev,
        { role: "assistant", text: assistantText, suggestionMarkdown },
      ]);
    } catch (err) {
      setChatMessages((prev) => [
        ...prev,
        { role: "assistant", text: "Sorry, I could not process that right now." },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  const handleChatKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!chatLoading && chatInput.trim()) {
        void sendChat();
      }
    }
  };

  const parseSections = (md: string) => {
    const lines = md.split("\n");
    const sections: Record<string, string[]> = {};
    let current = "_preamble";
    sections[current] = [];
    for (const line of lines) {
      if (line.startsWith("## ")) {
        current = line.trim();
        if (!sections[current]) sections[current] = [];
        sections[current].push(line);
      } else {
        sections[current].push(line);
      }
    }
    return sections;
  };

  const mergeMarkdown = (base: string, fragment: string) => {
    const baseSections = parseSections(base);
    const fragSections = parseSections(fragment);
    // If fragment has no headings, replace preamble content.
    const fragKeys = Object.keys(fragSections).filter((k) => k !== "_preamble");
    if (fragKeys.length === 0) {
      return fragment.trim();
    }
    // Merge: replace matching sections, otherwise append new sections at end.
    const result: string[] = [];
    const baseOrder = Object.keys(baseSections);
    for (const key of baseOrder) {
      if (key !== "_preamble" && fragSections[key]) {
        result.push(...fragSections[key]);
        delete fragSections[key];
      } else {
        result.push(...baseSections[key]);
      }
    }
    const remaining = Object.keys(fragSections).filter((k) => k !== "_preamble");
    for (const key of remaining) {
      result.push("");
      result.push(...fragSections[key]);
    }
    return result.join("\n").trim();
  };

  const applySuggestion = (suggestionMarkdown?: string) => {
    if (!suggestionMarkdown) return;
    setMarkdown((prev) => {
      const trimmed = suggestionMarkdown.trim();
      if (!trimmed) return prev;
      return mergeMarkdown(prev, trimmed);
    });
    setMarkdownDirty(true);
    setPreviewEditMode(false);
    sonner.success("Applied chatbot suggestion");
  };

  return (
    <div className="relative min-h-screen">
      <div className="pointer-events-none fixed inset-0 z-0">
        <DotGrid
          dotSize={4}
          gap={15}
          baseColor="#f5f1e6"
          activeColor="#e8e0cf"
          darkBaseColor="#1f2933"
          darkActiveColor="#3a4450"
          proximity={100}
          shockRadius={180}
          shockStrength={1.5}
          resistance={1100}
          returnDuration={2}
        />
      </div>
      <div className={`relative z-10 flex flex-col gap-6 transition-all duration-200 ${chatOpen ? "md:pr-[340px]" : ""}`}>
      <header
        className={`sticky top-2 z-30 flex items-start justify-between gap-4 bg-background/80 backdrop-blur px-3 py-2 transition-all ${
          scrolled
            ? "rounded-full mt-2 max-w-5xl w-[94%] mx-auto border border-border shadow-sm"
            : "w-full max-w-none border-b border-border rounded-full"
        }`}
      >
        <div className="flex items-center gap-3">
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="shrink-0">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-80">
              <SheetHeader>
                <SheetTitle>Navigation</SheetTitle>
              </SheetHeader>
              <nav className="mt-4 space-y-2 text-sm">
                <div className="text-xs uppercase text-muted-foreground">Primary</div>
                <div className="flex flex-col gap-2">
                  <Button variant="ghost" className="justify-start" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>
                    Editor
                  </Button>
                  <Button
                    variant="ghost"
                    className="justify-start"
                    onClick={() => document.getElementById("preview")?.scrollIntoView({ behavior: "smooth" })}
                  >
                    Preview
                  </Button>
                  <Button variant="ghost" className="justify-start" asChild>
                    <Link href="/source-of-truth">Source of Truth</Link>
                  </Button>
                </div>
                <div className="text-xs uppercase text-muted-foreground mt-4">Saved resumes</div>
                <div className="flex flex-col gap-2">
                  {savedResumes.length === 0 && <p className="text-muted-foreground text-xs">None yet</p>}
                  {savedResumes.map((item) => (
                    <Button
                      key={item.id}
                      variant="ghost"
                      className={`justify-start border ${item.id === selectedId ? "border-primary bg-primary/10" : "border-transparent"}`}
                      onClick={() => handleSelect(item)}
                    >
                      <div className="flex flex-col items-start">
                        <span className="font-semibold">{item.name}</span>
                        <span className="text-xs text-muted-foreground">{formatDate(item.createdAt)}</span>
                      </div>
                    </Button>
                  ))}
                </div>
              </nav>
            </SheetContent>
          </Sheet>
          <div className="min-w-[200px]">
            <h1 className={`font-semibold transition-all ${scrolled ? "opacity-0 h-0" : "text-3xl"}`}>
              Resume Builder
            </h1>
            <p className={`text-muted-foreground transition-opacity ${scrolled ? "opacity-0" : "opacity-100"}`}>
              Paste a job description, generate a draft, edit inline, and save.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={handleCopy} disabled={!markdown}>
            <Copy className="h-4 w-4" />
            <span className="sr-only">Copy</span>
          </Button>
          <Button variant="ghost" size="icon" onClick={handleDownload} disabled={!markdown}>
            <Download className="h-4 w-4" />
            <span className="sr-only">Download</span>
          </Button>
          <Button variant="ghost" size="icon" onClick={handleSaveClick} disabled={!markdown}>
            <Save className="h-4 w-4" />
            <span className="sr-only">Save</span>
          </Button>
          <Button variant="ghost" size="icon" onClick={() => setChatOpen(true)}>
            <MessageSquare className="h-4 w-4" />
            <span className="sr-only">AI Assistant</span>
          </Button>
          <ThemeToggle />
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-1">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Editor</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="job">Job description</Label>
              <Textarea
                id="job"
                rows={6}
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                placeholder="Paste the job description here..."
              />
              <div className="flex justify-center">
                <Button onClick={handleGenerate} disabled={loading || jobDescription.trim().length === 0}>
                  {loading ? "Generating..." : "Generate Resume"}
                </Button>
              </div>
              {error && <p className="text-sm text-destructive">{error}</p>}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Fit Summary</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3 text-sm">
              <div className="rounded-md border border-dashed bg-muted/30 p-3 leading-relaxed">
                {resume.fitSummary || "Fit summary will appear here."}
              </div>
              {resume.improvements && resume.improvements.length > 0 && (
                <div className="rounded-md border border-dashed bg-muted/30 p-3 leading-relaxed">
                  <div className="font-semibold mb-2">Improvements</div>
                  <ul className="list-disc pl-5 space-y-1">
                    {resume.improvements.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Skills</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {(() => {
              const groups =
                resume.skillGroups && resume.skillGroups.length > 0
                  ? resume.skillGroups.slice(0, 5)
                  : [{ category: "General", skills: resume.skills }];
              const highlightSkills = new Set(resume.skills.slice(0, 5).map((s) => s.toLowerCase()));
              const terms = new Set(
                jobDescription
                  .toLowerCase()
                  .split(/[^a-z0-9\+]+/g)
                  .filter(Boolean)
              );

              const handleRemove = (groupIdx: number, skill: string) => {
                const baseGroups =
                  resume.skillGroups && resume.skillGroups.length > 0
                    ? [...resume.skillGroups]
                    : [{ category: "General", skills: resume.skills }];
                const nextGroups = [...baseGroups];
                const nextSkills = nextGroups[groupIdx].skills.filter((s) => s !== skill);
                nextGroups[groupIdx] = { ...nextGroups[groupIdx], skills: nextSkills };
                const flat = nextGroups.slice(0, 5).flatMap((g) => g.skills);
                setResume((prev) => ({ ...prev, skillGroups: nextGroups.slice(0, 5), skills: flat }));
              };

              const groupKey = (category: string, idx: number) => `${category}-${idx}`;

              const ensureDraft = (groupIdx: number, category: string) => {
                const key = groupKey(category, groupIdx);
                setSkillDrafts((prev) => ({ ...prev, [key]: prev[key] ?? "" }));
              };

              const updateDraft = (key: string, value: string) => {
                setSkillDrafts((prev) => ({ ...prev, [key]: value }));
              };

              const commitDraft = (groupIdx: number, category: string) => {
                const key = groupKey(category, groupIdx);
                const draft = (skillDrafts[key] ?? "").trim();
                if (!draft) return;
                const baseGroups =
                  resume.skillGroups && resume.skillGroups.length > 0
                    ? [...resume.skillGroups]
                    : [{ category: "General", skills: resume.skills }];
                const nextGroups = [...baseGroups];
                const existing = new Set(nextGroups[groupIdx].skills);
                existing.add(draft);
                nextGroups[groupIdx] = { ...nextGroups[groupIdx], skills: Array.from(existing) };
                const flat = nextGroups.slice(0, 5).flatMap((g) => g.skills);
                setResume((prev) => ({ ...prev, skillGroups: nextGroups.slice(0, 5), skills: flat }));
                setSkillDrafts((prev) => {
                  const next = { ...prev };
                  delete next[key];
                  return next;
                });
              };

              return (
                <div className="space-y-4">
                  {groups.map((group, idx) => {
                    const key = groupKey(group.category, idx);
                    const draftValue = skillDrafts[key] ?? null;
                    return (
                  <div key={`${group.category}-${idx}`} className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Input
                          value={group.category}
                          onChange={(e) => {
                            const nextCategory = e.target.value;
                            const baseGroups =
                              resume.skillGroups && resume.skillGroups.length > 0
                                ? [...resume.skillGroups]
                                : [{ category: "General", skills: resume.skills }];
                            const nextGroups = [...baseGroups];
                            nextGroups[idx] = { ...nextGroups[idx], category: nextCategory };
                            setResume((prev) => ({ ...prev, skillGroups: nextGroups }));
                          }}
                          className="h-8 text-sm"
                        />
                        <Button variant="ghost" size="icon" onClick={() => ensureDraft(idx, group.category)}>
                          <Plus className="h-4 w-4" />
                        </Button>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {group.skills.map((skill) => {
                          const lower = skill.toLowerCase();
                          const hits = terms.has(lower) || Array.from(terms).some((t) => lower.includes(t) || t.includes(lower));
                          const showStar = highlightSkills.has(lower) || hits;
                          return (
                            <Badge
                              key={skill}
                              className={`flex items-center gap-1 ${badgeColors[idx % badgeColors.length]}`}
                              variant="outline"
                            >
                              {showStar && <Star className="h-3 w-3 text-amber-500" fill="currentColor" />}
                              <span>{skill}</span>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-4 w-4 p-0"
                                onClick={() => handleRemove(idx, skill)}
                                aria-label={`Remove ${skill}`}
                              >
                                <X className="h-3 w-3" />
                              </Button>
                            </Badge>
                          );
                        })}
                        {draftValue !== null && (
                          <div className="flex items-center">
                            <Input
                              autoFocus
                              value={draftValue}
                              onChange={(e) => updateDraft(key, e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  commitDraft(idx, group.category);
                                }
                                if (e.key === "Escape") {
                                  setSkillDrafts((prev) => {
                                    const next = { ...prev };
                                    delete next[key];
                                    return next;
                                  });
                                }
                              }}
                              className="h-8 w-32 rounded-full border-dashed"
                              placeholder="Add skill"
                            />
                          </div>
                        )}
                      </div>
                    </div>
                    );
                  })}
                </div>
              );
            })()}
          </CardContent>
        </Card>

        <div className="space-y-3">
          <div className="rounded-md border border-border bg-background px-3 py-2">
            <CardTitle>Experience</CardTitle>
          </div>
          <div className="space-y-3">
            {(() => {
              const highlightSkills = new Set(resume.skills.slice(0, 5).map((s) => s.toLowerCase()));
              const skillIsHighlighted = (skill: string) => highlightSkills.has(skill.toLowerCase());

              return resume.experiences.map((exp, idx) => (
                <Card key={idx} className="border border-border bg-background">
                  <CardContent className="space-y-3 pt-4">
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div className="space-y-1">
                        <Label>Company</Label>
                        <Input
                          value={exp.company}
                          onChange={(e) => updateExperience(idx, { ...exp, company: e.target.value })}
                          placeholder="e.g., Acme Corp"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label>Role</Label>
                        <Input
                          value={exp.title}
                          onChange={(e) => updateExperience(idx, { ...exp, title: e.target.value })}
                          placeholder="e.g., Senior Software Engineer"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label>Timeframe</Label>
                        <Input
                          value={exp.timeframe}
                          onChange={(e) => updateExperience(idx, { ...exp, timeframe: e.target.value })}
                          placeholder="e.g., 2023 – Present"
                        />
                      </div>
                    </div>
                    <div className="space-y-2">
                      {exp.bullets.map((bullet, bIdx) => {
                        const displaySkills =
                          bullet.skills && bullet.skills.length > 0
                            ? bullet.skills
                            : deriveBulletSkills(bullet.text, bullet.tags);
                        return (
                          <Card key={bIdx}>
                            <CardContent className="space-y-1 pt-3">
                              <Textarea
                                rows={2}
                                value={bullet.text}
                                onChange={(e) => {
                                  const bullets = [...exp.bullets];
                                  bullets[bIdx] = { ...bullet, text: e.target.value };
                                  updateExperience(idx, { ...exp, bullets });
                                }}
                              />
                              <div className="flex flex-wrap gap-2">
                                <Badge className="bullet-score w-auto" variant="muted">
                                  score: {bullet.score}
                                </Badge>
                                {displaySkills.map((skill) => {
                                  const catIdx =
                                    resume.skillGroups?.findIndex((g) =>
                                      g.skills.some((s) => s.toLowerCase() === skill.toLowerCase())
                                    ) ?? -1;
                                  const colorClass =
                                    catIdx >= 0 ? badgeColors[catIdx % badgeColors.length] : "bg-muted text-foreground";
                                  return (
                                    <Badge key={skill} variant="outline" className={`flex items-center gap-1 ${colorClass}`}>
                                      {skillIsHighlighted(skill) && (
                                        <Star className="h-3 w-3 text-amber-500 mr-1" fill="currentColor" />
                                      )}
                                      <span>{skill}</span>
                                    </Badge>
                                  );
                                })}
                              </div>
                            </CardContent>
                          </Card>
                        );
                      })}
                      <div className="flex justify-center">
                        <div className="rounded-md border border-border bg-background px-3 py-2">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => {
                              const bullets = [...exp.bullets, { text: "", score: 0, skills: [], tags: [] }];
                              updateExperience(idx, { ...exp, bullets });
                            }}
                          >
                            <Plus className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ));
            })()}
          </div>
        </div>
        <Card id="preview">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Preview</CardTitle>
            <div className="flex items-center gap-2">
              <Button
                variant={previewEditMode ? "outline" : "default"}
                size="sm"
                onClick={() => setPreviewEditMode(false)}
              >
                View
              </Button>
              <Button
                variant={previewEditMode ? "default" : "outline"}
                size="sm"
                onClick={() => setPreviewEditMode(true)}
              >
                Edit
              </Button>
              <Button variant="outline" size="sm" onClick={handleExportDoc} disabled={!markdown}>
                Export Doc
              </Button>
              <Button variant="outline" size="sm" onClick={handleExportPdf} disabled={!markdown}>
                Export PDF
              </Button>
            </div>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2 pt-0">
            {templates.map((tpl) => (
              <Button
                key={tpl.id}
                variant={tpl.id === templateId ? "default" : "outline"}
                size="sm"
                onClick={() => setTemplateId(tpl.id)}
              >
                {tpl.label}
              </Button>
            ))}
          </CardContent>
          <CardContent className="space-y-4">
            <div
              id="preview-content"
              className={`border border-neutral-300 bg-white text-black p-4 text-[15px] leading-[1.4] rounded-none shadow-sm font-serif resume-markdown preview-page-guides ${selectedTemplate.className}`}
            >
              {previewEditMode ? (
                <Textarea
                  id="markdown-editor-inline"
                  value={markdown}
                  onChange={(e) => {
                    setMarkdown(e.target.value);
                    setMarkdownDirty(true);
                  }}
                  className="font-mono text-xs min-h-[480px]"
                />
              ) : markdown ? (
                <MarkdownPreview content={markdown} forceLight className={`resume-markdown ${selectedTemplate.className}`} />
              ) : (
                "Generated resume will appear here."
              )}
            </div>
          </CardContent>
        </Card>
      </div>
      <Dialog open={nameDialogOpen} onOpenChange={setNameDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Name this resume</DialogTitle>
            <DialogDescription>Choose a name so you can save and update it later.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="resume-name">Name</Label>
            <Input
              id="resume-name"
              value={pendingName}
              onChange={(e) => {
                setPendingName(e.target.value);
                setNameError("");
              }}
              placeholder="e.g., Company - Role"
            />
            {nameError && <p className="text-sm text-destructive">{nameError}</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNameDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleConfirmName}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Sheet open={chatOpen} onOpenChange={setChatOpen} modal={false}>
        <SheetContent
          side="right"
          className="w-full sm:max-w-md"
          hideOverlay
          onInteractOutside={(event) => {
            // Keep chat open while interacting elsewhere on the page
            event.preventDefault();
          }}
        >
          <SheetHeader>
            <SheetTitle>AI Assistant</SheetTitle>
          </SheetHeader>
          <div className="flex flex-col h-full gap-3">
            <div className="flex-1 overflow-auto space-y-2 pt-2">
              {chatMessages.length === 0 && (
                <div className="text-sm text-muted-foreground">Ask the assistant to refine the resume.</div>
              )}
              {chatMessages.map((m, idx) => (
                <div
                  key={idx}
                  className={`rounded-md px-3 py-2 text-sm ${
                    m.role === "user" ? "bg-primary text-primary-foreground ml-auto" : "bg-muted"
                  }`}
                >
                  <div className="whitespace-pre-wrap">{m.text}</div>
                  {m.suggestionMarkdown && (
                    <div className="mt-2 space-y-2">
                      <div className="rounded-md border border-border bg-background p-2 text-xs text-foreground max-h-48 overflow-auto">
                        <MarkdownPreview content={m.suggestionMarkdown} />
                      </div>
                      <div className="flex gap-2">
                        <Button size="sm" variant="secondary" onClick={() => applySuggestion(m.suggestionMarkdown)}>
                          Apply suggestion
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
              {chatLoading && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Thinking...
                </div>
              )}
            </div>
            <div className="flex flex-col gap-2 border-t pt-2">
              <Textarea
                placeholder="Ask the assistant..."
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={handleChatKeyDown}
                className="text-sm"
                rows={3}
              />
              <div className="flex justify-end gap-2">
                <Button variant="ghost" onClick={() => setChatOpen(false)}>
                  Close
                </Button>
                <Button onClick={sendChat} disabled={chatLoading || !chatInput.trim()}>
                  {chatLoading ? "Sending..." : "Send"}
                </Button>
              </div>
            </div>
          </div>
        </SheetContent>
      </Sheet>
      </div>
    </div>
  );
}

const formatResume = (resume: ResumeDraft): string => {
  const parts: string[] = [];
  if (resume.summary) {
    parts.push(resume.summary);
    parts.push("");
  }
  if (resume.fitSummary) {
    parts.push(resume.fitSummary);
    parts.push("");
  }
  if (resume.skills.length) {
    parts.push(`Skills: ${resume.skills.join(", ")}`);
    parts.push("");
  }
  for (const exp of resume.experiences) {
    parts.push(`${exp.title} — ${exp.company} (${exp.timeframe})`);
    for (const bullet of exp.bullets) {
      parts.push(`• [${bullet.score}] ${bullet.text}`);
    }
    parts.push("");
  }
  return parts.join("\n").trim();
};

const suggestName = (description: string): string => {
  const firstLine = description
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean)[0];
  if (firstLine) return firstLine.slice(0, 80);
  const today = new Date().toLocaleDateString();
  return `Resume ${today}`;
};

const createId = (): string => {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    // @ts-expect-error: guarded above
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
};

const cloneResume = (value: ResumeDraft): ResumeDraft => JSON.parse(JSON.stringify(value)) as ResumeDraft;

const formatDate = (timestamp: number): string => {
  const d = new Date(timestamp);
  return d.toLocaleString();
};

