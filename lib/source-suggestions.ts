type SnapshotOptions = {
  maxCategories?: number;
  maxSkillsPerCategory?: number;
  maxJobs?: number;
  maxBulletsPerJob?: number;
};

export type SourceBullet = {
  id?: string;
  text: string;
  skills?: string[];
  tags?: string[];
};

export type SourceJob = {
  id?: string;
  title?: string;
  company?: string;
  timeframe?: string;
  bullets?: SourceBullet[];
};

export type SourceData = {
  skills?: Record<string, string[]>;
  jobs?: SourceJob[];
  [key: string]: any;
};

export type SourceCategory = {
  id: string;
  name: string;
  skills: string[];
};

export type SourceSnapshot = {
  categories: SourceCategory[];
  jobs: Array<{
    id: string;
    title?: string;
    company?: string;
    timeframe?: string;
    bullets: Array<{ id: string; text: string; skills: string[]; tags: string[] }>;
  }>;
  meta: {
    categoryById: Record<string, string>;
    jobIndexById: Record<string, number>;
    bulletIndexById: Record<string, { jobId: string; bulletIndex: number }>;
  };
};

export type NormalizedSuggestion = {
  addSkills: Array<{ categoryId?: string; name: string }>;
  addCategories: Array<{ id?: string; name: string }>;
  addBullets: Array<{ jobId?: string; text: string; skills: string[] }>;
  jobNote: string;
  questions: string[];
  raw: any;
};

export type SuggestionHighlights = {
  categoryIds: string[];
  skillKeys: string[];
  bulletIds: string[];
};

const defaultSnapshotLimits: Required<SnapshotOptions> = {
  maxCategories: 12,
  maxSkillsPerCategory: 12,
  maxJobs: 4,
  maxBulletsPerJob: 6,
};

const slugify = (value: string, fallback: string) => {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || fallback;
};

const cleanString = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

const stripCodeFence = (value: string): string => {
  const trimmed = value.trim();
  if (!trimmed.startsWith("```")) return trimmed;
  const withoutFence = trimmed.replace(/^```(?:json)?/i, "").replace(/```$/, "");
  return withoutFence.trim();
};

const looksLikeJson = (value: string) => {
  const t = value.trim();
  return (t.startsWith("{") && t.endsWith("}")) || (t.startsWith("[") && t.endsWith("]"));
};

const uniqueId = (prefix: string, hint: string) => `${prefix}-${slugify(hint, "item")}-${Math.random().toString(16).slice(2, 6)}`;

const take = <T,>(list: T[] | undefined | null, count: number) => (Array.isArray(list) ? list.slice(0, count) : []);

export const buildSourceSnapshot = (data: SourceData, options: SnapshotOptions = {}): SourceSnapshot => {
  const limits = { ...defaultSnapshotLimits, ...options };
  const categoryIdMap: Record<string, string> = (data as any).__categoryIds ?? {};
  const categoryById: Record<string, string> = {};
  const jobIndexById: Record<string, number> = {};
  const bulletIndexById: Record<string, { jobId: string; bulletIndex: number }> = {};

  const categories: SourceCategory[] = take(Object.entries(data.skills ?? {}), limits.maxCategories).map(
    ([name, skills], idx) => {
      const id = categoryIdMap[name] ?? `cat-${slugify(name, String(idx))}`;
      categoryById[id] = name;
      return {
        id,
        name,
        skills: take((skills ?? []).filter((s) => cleanString(s).length > 0), limits.maxSkillsPerCategory),
      };
    }
  );

  const jobs =
    take(data.jobs ?? [], limits.maxJobs).map((job, idx) => {
      const jobId = job.id ?? `job-${idx}-${slugify(job.title ?? job.company ?? "job", String(idx))}`;
      jobIndexById[jobId] = idx;
      const bullets = take(job.bullets ?? [], limits.maxBulletsPerJob).map((b, bIdx) => {
        const bulletId = b.id ?? `b-${jobId}-${bIdx}`;
        bulletIndexById[bulletId] = { jobId, bulletIndex: bIdx };
        return {
          id: bulletId,
          text: cleanString(b.text),
          skills: Array.isArray(b.skills) ? b.skills.filter((s) => cleanString(s).length > 0) : [],
          tags: Array.isArray(b.tags) ? b.tags : [],
        };
      });
      return {
        id: jobId,
        title: job.title,
        company: job.company,
        timeframe: job.timeframe,
        bullets,
      };
    }) ?? [];

  return {
    categories,
    jobs,
    meta: { categoryById, jobIndexById, bulletIndexById },
  };
};

const normalizeResumeLike = (input: any): NormalizedSuggestion | null => {
  if (!input || typeof input !== "object") return null;
  const skillGroups = Array.isArray(input.skillGroups) ? input.skillGroups : [];
  const flatSkills = Array.isArray(input.skills) ? input.skills : [];
  const experiences = Array.isArray(input.experiences) ? input.experiences : [];

  if (!skillGroups.length && !flatSkills.length && !experiences.length) return null;

  const addCategories: Array<{ id?: string; name: string }> = [];
  const addSkills: Array<{ categoryId?: string; name: string }> = [];
  skillGroups.forEach((g: any, idx: number) => {
    const name = cleanString(g?.category);
    if (!name) return;
    const id = g?.id || `cat-${slugify(name, String(idx))}`;
    addCategories.push({ id, name });
    if (Array.isArray(g?.skills)) {
      g.skills.forEach((s: any) => {
        const skill = cleanString(s);
        if (skill) addSkills.push({ categoryId: id, name: skill });
      });
    }
  });
  if (!skillGroups.length && flatSkills.length) {
    flatSkills.forEach((s: any) => {
      const skill = cleanString(s);
      if (skill) addSkills.push({ name: skill });
    });
  }

  const addBullets: Array<{ jobId?: string; text: string; skills: string[] }> = [];
  experiences.forEach((exp: any, eIdx: number) => {
    const jobId = exp?.id || `job-${eIdx}`;
    if (Array.isArray(exp?.bullets)) {
      exp.bullets.forEach((b: any, bIdx: number) => {
        const text = cleanString(b?.text);
        if (!text) return;
        const skills = Array.isArray(b?.skills)
          ? b.skills.map(cleanString).filter((s: string) => s.length > 0)
          : [];
        addBullets.push({ jobId, text, skills });
      });
    }
  });

  return { addSkills, addCategories, addBullets, jobNote: "", raw: input };
};

export const normalizeSuggestionData = (input: any): NormalizedSuggestion => {
  const raw = input;
  if (!input) return { addSkills: [], addCategories: [], addBullets: [], jobNote: "", questions: [], raw };

  // If the model returns JSON as a string, try to parse it first.
  if (typeof input === "string") {
    const trimmed = stripCodeFence(input);
    if (looksLikeJson(trimmed)) {
      try {
        return normalizeSuggestionData(JSON.parse(trimmed));
      } catch {
        // fall through to treat as job note
      }
    }
    return { addSkills: [], addCategories: [], addBullets: [], jobNote: input, questions: [], raw };
  }

  const addSkills = Array.isArray(input.addSkills)
    ? input.addSkills
        .map((entry: any) => ({
          categoryId: cleanString(entry?.categoryId) || undefined,
          name: cleanString(entry?.name ?? entry?.skill ?? entry),
        }))
        .filter((e) => e.name.length > 0)
    : [];

  const addCategories = Array.isArray(input.addCategories)
    ? input.addCategories
        .map((entry: any) => ({
          id: cleanString(entry?.id) || undefined,
          name: cleanString(entry?.name ?? entry),
        }))
        .filter((e) => e.name.length > 0)
    : [];

  const addBullets = Array.isArray(input.addBullets)
    ? input.addBullets
        .map((entry: any) => ({
          jobId: cleanString(entry?.jobId) || undefined,
          text: cleanString(entry?.text ?? entry),
          skills: Array.isArray(entry?.skills)
            ? entry.skills.map(cleanString).filter((s: string) => s.length > 0)
            : [],
        }))
        .filter((e) => e.text.length > 0)
    : [];

  const jobNoteRaw = typeof input.jobNote === "string" ? input.jobNote : "";
  const questions =
    Array.isArray(input.questions) && input.questions.length
      ? input.questions.map((q: any) => cleanString(q)).filter((q: string) => q.length > 0)
      : [];
  let jobNote = jobNoteRaw;

  // Attempt to parse JSON in jobNote if it looks like codefenced/JSON content.
  const maybeJson = stripCodeFence(jobNoteRaw);
  if (looksLikeJson(maybeJson)) {
    try {
      const parsedFromNote = JSON.parse(maybeJson);
      const normalizedFromNote = normalizeSuggestionData(parsedFromNote);
      // If parsing produced structured data, return it while preserving raw.
      if (
        normalizedFromNote.addSkills.length ||
        normalizedFromNote.addCategories.length ||
        normalizedFromNote.addBullets.length ||
        normalizedFromNote.jobNote
      ) {
        return { ...normalizedFromNote, raw };
      }
    } catch {
      // ignore and treat as plain note
    }
  }

  // If we still have no structured fields, try resume-like normalization.
  if (!addSkills.length && !addCategories.length && !addBullets.length) {
    const resumeLike = normalizeResumeLike(input);
    if (resumeLike) {
      return { ...resumeLike, questions, raw };
    }
  }

  return { addSkills, addCategories, addBullets, jobNote, questions, raw };
};

export const applySuggestionData = (
  data: SourceData,
  suggestionData: any,
  snapshot?: SourceSnapshot
): { data: SourceData; highlights: SuggestionHighlights } => {
  const normalized = normalizeSuggestionData(suggestionData);
  if (!normalized.addSkills.length && !normalized.addCategories.length && !normalized.addBullets.length && !normalized.jobNote) {
    return { data, highlights: { categoryIds: [], skillKeys: [], bulletIds: [] } };
  }

  const suggestedCategoryNameById: Record<string, string> = {};
  normalized.addCategories.forEach((cat) => {
    if (!cat.id) return;
    const name = cleanString(cat.name);
    if (name) suggestedCategoryNameById[cat.id] = name;
  });

  const baseSnapshot = snapshot ?? buildSourceSnapshot(data, { maxCategories: 999, maxSkillsPerCategory: 999, maxJobs: 999, maxBulletsPerJob: 999 });
  const categoryById = { ...baseSnapshot.meta.categoryById };
  const jobIndexById = { ...baseSnapshot.meta.jobIndexById };

  const categoryIdMap: Record<string, string> = { ...((data as any).__categoryIds ?? {}) };
  const skillsMap: Record<string, string[]> = Object.fromEntries(
    Object.entries(data.skills ?? {}).map(([cat, skills]) => [cat, [...(skills ?? [])]])
  );

  const jobs: SourceJob[] = Array.isArray(data.jobs)
    ? data.jobs.map((job) => ({
        ...job,
        bullets: Array.isArray(job.bullets) ? job.bullets.map((b) => ({ ...b, skills: b.skills ? [...b.skills] : [], tags: b.tags ? [...b.tags] : [] })) : [],
      }))
    : [];

  const highlights: SuggestionHighlights = { categoryIds: [], skillKeys: [], bulletIds: [] };

  // Ensure categories exist before adding skills
  normalized.addCategories.forEach((cat) => {
    const name = cleanString(cat.name);
    if (!name) return;
    const id = cat.id || uniqueId("cat", name);
    if (!skillsMap[name]) {
      skillsMap[name] = [];
    }
    categoryById[id] = name;
    categoryIdMap[name] = id;
    highlights.categoryIds.push(id);
  });

  normalized.addSkills.forEach(({ categoryId, name }) => {
    const skill = cleanString(name);
    if (!skill) return;
    let targetCategory = categoryId ? categoryById[categoryId] : undefined;
    if (!targetCategory) {
      const suggestedName = (categoryId && suggestedCategoryNameById[categoryId]) || undefined;
      if (suggestedName) {
        targetCategory = suggestedName;
      } else {
        const firstCategory = Object.keys(skillsMap)[0];
        targetCategory = firstCategory ?? (categoryId ? categoryId : "General");
      }
      const resolvedId =
        categoryId ||
        Object.entries(categoryById).find(([, n]) => n === targetCategory)?.[0] ||
        categoryIdMap[targetCategory] ||
        `cat-${slugify(targetCategory, "cat")}`;
      categoryId = resolvedId;
      categoryById[resolvedId] = targetCategory;
      categoryIdMap[targetCategory] = resolvedId;
      if (!skillsMap[targetCategory]) skillsMap[targetCategory] = [];
      highlights.categoryIds.push(resolvedId);
    }
    const existing = new Set(skillsMap[targetCategory] ?? []);
    existing.add(skill);
    skillsMap[targetCategory] = Array.from(existing);
    highlights.skillKeys.push(`${categoryId ?? slugify(targetCategory, "cat")}::${skill}`);
  });

  normalized.addBullets.forEach((entry) => {
    const text = cleanString(entry.text);
    if (!text) return;
    const targetJobId = entry.jobId && jobIndexById[entry.jobId] !== undefined ? entry.jobId : Object.keys(jobIndexById)[0];
    if (!targetJobId) return;
    const jobIdx = jobIndexById[targetJobId];
    if (jobIdx === undefined || jobIdx === null || jobIdx < 0 || !jobs[jobIdx]) return;
    const jobId = jobs[jobIdx].id ?? targetJobId;
    const bulletId = uniqueId(`b-${jobId}`, String((jobs[jobIdx].bullets ?? []).length));
    const bulletSkills = Array.isArray(entry.skills) ? entry.skills.map(cleanString).filter((s) => s.length > 0) : [];
    const bullets = Array.isArray(jobs[jobIdx].bullets) ? [...jobs[jobIdx].bullets] : [];
    bullets.push({ ...entry, text, skills: bulletSkills, tags: entry.tags ?? [], id: bulletId });
    jobs[jobIdx] = { ...jobs[jobIdx], bullets };
    highlights.bulletIds.push(bulletId);
  });

  if (normalized.jobNote) {
    const firstJobIdx = jobIndexById[Object.keys(jobIndexById)[0]];
    if (firstJobIdx !== undefined && jobs[firstJobIdx]) {
      const jobId = jobs[firstJobIdx].id ?? `job-${firstJobIdx}`;
      const noteId = uniqueId(`note-${jobId}`, String((jobs[firstJobIdx].bullets ?? []).length));
      const bullets = Array.isArray(jobs[firstJobIdx].bullets) ? [...jobs[firstJobIdx].bullets] : [];
      bullets.unshift({ text: normalized.jobNote, skills: [], tags: [], id: noteId });
      jobs[firstJobIdx] = { ...jobs[firstJobIdx], bullets };
      highlights.bulletIds.push(noteId);
    }
  }

  const nextData: SourceData = {
    ...data,
    skills: skillsMap,
    jobs,
    __categoryIds: categoryIdMap,
  };

  return { data: nextData, highlights };
};

