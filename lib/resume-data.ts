import fs from "fs/promises";
import path from "path";
import type { ResumeData } from "./resume";

let cachedData: ResumeData | null = null;

export const loadResumeData = async (): Promise<ResumeData> => {
  if (cachedData) return cachedData;
  const filePath = path.join(process.cwd(), "jobs-w-skills.json");
  const raw = await fs.readFile(filePath, "utf-8");
  cachedData = JSON.parse(raw) as ResumeData;
  return cachedData;
};

