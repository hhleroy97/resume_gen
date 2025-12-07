import type { ResumeDraft } from "./resume";

export type SavedResume = {
  id: string;
  name: string;
  createdAt: number;
  description: string;
  resume: ResumeDraft;
  markdown: string;
};

const isSavedResume = (item: unknown): item is SavedResume => {
  if (!item || typeof item !== "object") return false;
  const candidate = item as Record<string, unknown>;
  const hasMarkdown = typeof candidate.markdown === "string";
  const hasPlain = typeof candidate.plainText === "string";
  return (
    typeof candidate.id === "string" &&
    typeof candidate.name === "string" &&
    typeof candidate.createdAt === "number" &&
    typeof candidate.description === "string" &&
    typeof candidate.resume === "object" &&
    (hasMarkdown || hasPlain)
  );
};

export const deserializeSaved = (raw: string | null): SavedResume[] => {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isSavedResume).map((item) => {
      const candidate = item as any;
      const markdown = typeof candidate.markdown === "string" ? candidate.markdown : candidate.plainText ?? "";
      return { ...item, markdown };
    });
  } catch {
    return [];
  }
};

export const serializeSaved = (list: SavedResume[]): string => JSON.stringify(list);

export const upsertSaved = (list: SavedResume[], entry: SavedResume): SavedResume[] => {
  const filtered = list.filter((item) => item.id !== entry.id);
  return [entry, ...filtered].sort((a, b) => b.createdAt - a.createdAt);
};

