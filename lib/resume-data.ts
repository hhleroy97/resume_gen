import fs from "fs/promises";
import path from "path";
import type { ResumeData } from "./resume";

type LoadOptions = {
  filePath?: string;
  skipCache?: boolean;
};

type SaveOptions = {
  filePath?: string;
};

const DATA_FILENAME = "jobs-w-skills.json";
const resolvePath = (filePath?: string) => filePath ?? path.join(process.cwd(), DATA_FILENAME);

let cachedData: ResumeData | null = null;

export const clearResumeDataCache = () => {
  cachedData = null;
};

export const loadResumeData = async (options: LoadOptions = {}): Promise<ResumeData> => {
  const { filePath, skipCache } = options;
  if (!skipCache && cachedData && !filePath) return cachedData;

  const target = resolvePath(filePath);
  const raw = await fs.readFile(target, "utf-8");
  const parsed = JSON.parse(raw) as ResumeData;

  if (!filePath && !skipCache) {
    cachedData = parsed;
  }

  return parsed;
};

export const saveResumeData = async (data: ResumeData, options: SaveOptions = {}): Promise<ResumeData> => {
  const target = resolvePath(options.filePath);
  const serialized = JSON.stringify(data, null, 2);
  await fs.writeFile(target, serialized, "utf-8");
  if (!options.filePath) {
    cachedData = data;
  }
  return data;
};

