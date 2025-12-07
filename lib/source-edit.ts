import { type SourceBullet, type SourceData, type SourceJob } from "./source-suggestions";

const clean = (value?: string) => (typeof value === "string" ? value.trim() : "");

const normalizeList = (list?: string[]) => {
  const cleaned = (list ?? []).map(clean).filter(Boolean);
  return Array.from(new Set(cleaned));
};

const slugify = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);

type AddCategoryResult = {
  data: SourceData;
  categoryId: string;
  addedSkills: string[];
  categoryName: string;
};

export const addCategory = (data: SourceData, name: string, skills?: string[], idHint?: string): AddCategoryResult => {
  const categoryName = clean(name);
  if (!categoryName) {
    throw new Error("Category name is required");
  }

  const existingSkills = normalizeList(data.skills?.[categoryName] ?? []);
  const incomingSkills = normalizeList(skills);
  const mergedSkills = Array.from(new Set([...existingSkills, ...incomingSkills]));

  const categoryId =
    clean(idHint) ||
    (data as any).__categoryIds?.[categoryName] ||
    `cat-${slugify(categoryName) || "category"}-${Math.random().toString(16).slice(2, 6)}`;

  return {
    data: {
      ...data,
      skills: { ...(data.skills ?? {}), [categoryName]: mergedSkills },
      __categoryIds: { ...(data as any).__categoryIds, [categoryName]: categoryId },
    },
    categoryId,
    addedSkills: mergedSkills.filter((skill) => !existingSkills.includes(skill)),
    categoryName,
  };
};

export const addSkillsToCategory = (data: SourceData, categoryName: string, skills: string[]) => {
  if (!clean(categoryName)) {
    throw new Error("Category name is required");
  }
  return addCategory(data, categoryName, skills, (data as any).__categoryIds?.[categoryName]);
};

type AddJobInput = {
  title: string;
  company: string;
  timeframe?: string;
  bullets?: SourceBullet[];
  id?: string;
};

export const addJob = (data: SourceData, input: AddJobInput): { data: SourceData; jobId: string } => {
  const title = clean(input.title);
  const company = clean(input.company);
  if (!title || !company) {
    throw new Error("Job title and company are required");
  }

  const bullets = Array.isArray(input.bullets)
    ? input.bullets
        .map((b, idx) => {
          const text = clean(b.text);
          if (!text) return null;
          return {
            ...b,
            id: clean(b.id) || `b-${slugify(company || title)}-${idx}-${Math.random().toString(16).slice(2, 6)}`,
            text,
            skills: normalizeList(b.skills),
            tags: normalizeList(b.tags ?? []),
          };
        })
        .filter(Boolean) as SourceBullet[]
    : [];

  const jobId = clean(input.id) || `job-${slugify(company || title) || "role"}-${Math.random().toString(16).slice(2, 6)}`;
  const nextJob: SourceJob = {
    id: jobId,
    title,
    company,
    timeframe: clean(input.timeframe),
    bullets,
  };

  return {
    data: { ...data, jobs: [...(data.jobs ?? []), nextJob] },
    jobId,
  };
};

export const addJobBullet = (
  data: SourceData,
  jobId: string,
  bullet: { text: string; skills?: string[]; tags?: string[]; id?: string }
): { data: SourceData; bulletId: string } => {
  const text = clean(bullet.text);
  if (!text) {
    throw new Error("Bullet text is required");
  }

  const jobs = [...(data.jobs ?? [])];
  const jobIndex = jobs.findIndex((job, idx) => job.id === jobId || String(idx) === jobId);
  if (jobIndex === -1) {
    throw new Error("Job not found");
  }

  const resolvedJobId = jobs[jobIndex].id || jobId || `job-${jobIndex}`;
  const bulletId =
    clean(bullet.id) || `b-${slugify(resolvedJobId)}-${(jobs[jobIndex].bullets ?? []).length}-${Math.random().toString(16).slice(2, 6)}`;

  const nextBullets = [...(jobs[jobIndex].bullets ?? [])];
  const newBullet = {
    ...bullet,
    id: bulletId,
    text,
    skills: normalizeList(bullet.skills),
    tags: normalizeList(bullet.tags ?? []),
  };
  nextBullets.push(newBullet);
  jobs[jobIndex] = { ...jobs[jobIndex], bullets: nextBullets };

  return {
    data: { ...data, jobs },
    bulletId,
  };
};

export const addSkillsToBullet = (
  data: SourceData,
  jobId: string,
  bulletId: string,
  skills: string[]
): { data: SourceData; addedSkills: string[] } => {
  const jobs = [...(data.jobs ?? [])];
  const jobIndex = jobs.findIndex((job, idx) => job.id === jobId || String(idx) === jobId);
  if (jobIndex === -1) {
    throw new Error("Job not found");
  }

  const bullets = [...(jobs[jobIndex].bullets ?? [])];
  const bulletIndex = bullets.findIndex((b, idx) => b.id === bulletId || String(idx) === bulletId);
  if (bulletIndex === -1) {
    throw new Error("Bullet not found");
  }

  const existingSkills = normalizeList(bullets[bulletIndex].skills);
  const nextSkills = Array.from(new Set([...existingSkills, ...normalizeList(skills)]));
  bullets[bulletIndex] = { ...bullets[bulletIndex], skills: nextSkills };
  jobs[jobIndex] = { ...jobs[jobIndex], bullets };

  return {
    data: { ...data, jobs },
    addedSkills: nextSkills.filter((s) => !existingSkills.includes(s)),
  };
};

export const parseSkillInput = (input: string): string[] =>
  input
    .split(",")
    .map((entry) => clean(entry))
    .filter(Boolean);
