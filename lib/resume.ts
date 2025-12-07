export type Bullet = {
  text: string;
  tags: string[];
  skills: string[];
};

export type Job = {
  company: string;
  title: string;
  timeframe: string;
  bullets: Bullet[];
};

export type ContactInfo = {
  name?: string;
  location?: string;
  phone?: string;
  email?: string;
  website?: string;
  linkedin?: string;
};

export type EducationEntry = {
  school?: string;
  location?: string;
  degrees?: Array<{ name: string; date?: string }>;
};

export type ResumeData = {
  skills: Record<string, string[]>;
  jobs: Job[];
  contact?: ContactInfo;
  education?: EducationEntry[];
};

export type ResumeDraft = {
  summary: string;
  fitSummary: string;
  skills: string[];
  skillGroups?: Array<{ category: string; skills: string[] }>;
  contact?: ContactInfo;
  education?: EducationEntry[];
  experiences: Array<{
    company: string;
    title: string;
    timeframe: string;
    bullets: Array<{ text: string; score: number; skills?: string[]; tags?: string[] }>;
  }>;
};

const SKILL_WEIGHT = 3;
const TAG_WEIGHT = 2;
const TEXT_WEIGHT = 1;

const tokenize = (text: string) =>
  text
    .toLowerCase()
    .split(/[^a-z0-9\+]+/g)
    .filter(Boolean);

const termSet = (text: string) => new Set(tokenize(text));

const bulletScore = (bullet: Bullet, terms: Set<string>): number => {
  let score = 0;
  const lowerText = bullet.text.toLowerCase();

  for (const skill of bullet.skills) {
    const s = skill.toLowerCase();
    if (lowerText.includes(s) || [...terms].some((t) => s.includes(t) || t.includes(s))) {
      score += SKILL_WEIGHT;
    }
  }

  for (const tag of bullet.tags) {
    if (terms.has(tag.toLowerCase())) {
      score += TAG_WEIGHT;
    }
  }

  for (const word of tokenize(bullet.text)) {
    if (terms.has(word)) {
      score += TEXT_WEIGHT;
    }
  }

  return score;
};

const pickBullets = (job: Job, terms: Set<string>, max = 3): Array<{ bullet: Bullet; score: number }> => {
  const scored = job.bullets
    .map((b) => ({ bullet: b, score: bulletScore(b, terms) }))
    .sort((a, b) => b.score - a.score);

  const filtered = scored.filter((item) => item.score > 0).slice(0, max);
  if (filtered.length > 0) {
    return filtered;
  }

  return scored.slice(0, Math.min(max, scored.length));
};

const aggregateSkills = (bullets: Bullet[]): string[] => {
  const counts = new Map<string, number>();
  for (const b of bullets) {
    for (const skill of b.skills) {
      const key = skill.trim();
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([skill]) => skill);
};

export const generateResume = (description: string, data: ResumeData): ResumeDraft => {
  const terms = termSet(description);
  const experiences = [];
  const allPickedBullets: Array<{ bullet: Bullet; score: number }> = [];
  let totalScore = 0;

  for (const job of data.jobs) {
    const picked = pickBullets(job, terms);
    if (picked.length === 0) continue;
    allPickedBullets.push(...picked);
    totalScore += picked.reduce((sum, item) => sum + item.score, 0);
    experiences.push({
      company: job.company,
      title: job.title,
      timeframe: job.timeframe,
      bullets: picked.map((item) => ({
        text: item.bullet.text,
        score: item.score,
        skills: item.bullet.skills,
        tags: item.bullet.tags,
      })),
    });
  }

  const topSkills = aggregateSkills(allPickedBullets.map((item) => item.bullet)).slice(0, 12);
  const summaryTop = topSkills.slice(0, 3).join(", ");
  const summary =
    summaryTop.length > 0
      ? `Engineer with strengths in ${summaryTop}. Focused on delivering outcomes aligned to the posted role.`
      : "Engineer focused on delivering outcomes aligned to the posted role.";

  const matchedBullets = allPickedBullets.length;
  const fitSummary = `Matched ${matchedBullets} bullet${matchedBullets === 1 ? "" : "s"} across ${experiences.length} role${experiences.length === 1 ? "" : "s"}. Total score: ${totalScore}. Top skills: ${topSkills.slice(0, 5).join(", ") || "n/a"}.`;

  return {
    summary,
    fitSummary,
    skills: topSkills,
    contact: data.contact,
    education: data.education ?? [],
    experiences,
  };
};

export const formatMarkdown = (resume: ResumeDraft): string => {
  const skillGroups = resume.skillGroups ?? [];
  const skillsFlat = resume.skills ?? [];
  const lines: string[] = [];
  const contact = resume.contact;

  if (contact?.name || contact?.location) {
    if (contact?.name) {
      lines.push(`# ${contact.name}`);
    }
    const contactParts = [
      contact?.location,
      contact?.phone,
      contact?.email,
      contact?.website,
      contact?.linkedin,
    ].filter(Boolean);
    if (contactParts.length) {
      lines.push(contactParts.join(" · "));
    }
    lines.push("");
  }

  lines.push(`## Skills`);
  if (skillGroups.length) {
    for (const group of skillGroups) {
      lines.push(`- **${group.category}:** ${group.skills.join(", ")}`);
    }
  } else if (skillsFlat.length) {
    lines.push(skillsFlat.join(", "));
  } else {
    lines.push("_Add skills here_");
  }
  lines.push("");
  lines.push(`## Experience`);
  for (const exp of resume.experiences) {
    lines.push(`### ${exp.title} — ${exp.company}`);
    lines.push(`_${exp.timeframe}_`);
    lines.push("");
    for (const bullet of exp.bullets) {
      lines.push(`- ${bullet.text}`);
    }
    lines.push("");
  }
  if (resume.experiences.length === 0) {
    lines.push("_Add experience here_");
  }

  if (resume.education && resume.education.length) {
    lines.push("");
    lines.push("## Education");
    for (const edu of resume.education) {
      const heading = [edu.school, edu.location].filter(Boolean).join(" — ");
      if (heading) lines.push(`- **${heading}**`);
      for (const deg of edu.degrees ?? []) {
        const degLine = deg.date ? `${deg.name} — ${deg.date}` : deg.name;
        if (degLine) lines.push(`  - ${degLine}`);
      }
    }
  }

  return lines.join("\n").trim();
};

