import fs from "fs/promises";
import os from "os";
import path from "path";
import { describe, expect, it } from "vitest";
import { clearResumeDataCache, loadResumeData, saveResumeData } from "../lib/resume-data";
import type { ResumeData } from "../lib/resume";

const writeTempData = async (data: ResumeData) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "resume-data-"));
  const filePath = path.join(dir, "jobs-w-skills.json");
  await fs.writeFile(filePath, JSON.stringify(data, null, 2), "utf-8");
  return { dir, filePath };
};

describe("resume data persistence", () => {
  it("writes updated data to disk and reloads it", async () => {
    const initial: ResumeData = {
      skills: { Cloud: ["AWS"] },
      jobs: [
        {
          company: "Acme",
          title: "Engineer",
          timeframe: "2024",
          bullets: [{ text: "Built things", skills: ["AWS"], tags: [] }],
        },
      ],
      contact: { name: "Pat" },
      education: [],
    };

    const updated: ResumeData = {
      skills: { Cloud: ["AWS", "GCP"], Data: ["SQL"] },
      jobs: [
        {
          company: "Acme",
          title: "Engineer",
          timeframe: "2024",
          bullets: [
            { text: "Built things", skills: ["AWS"], tags: [] },
            { text: "Analyzed logs", skills: ["GCP", "SQL"], tags: [] },
          ],
        },
      ],
      contact: { name: "Pat", email: "pat@example.com" },
      education: [{ school: "State", degrees: [{ name: "BS" }] }],
    };

    const { dir, filePath } = await writeTempData(initial);
    try {
      clearResumeDataCache();

      const loaded = await loadResumeData({ filePath, skipCache: true });
      expect(loaded.skills.Cloud).toEqual(["AWS"]);

      await saveResumeData(updated, { filePath });
      const raw = await fs.readFile(filePath, "utf-8");
      expect(JSON.parse(raw)).toEqual(updated);

      const reloaded = await loadResumeData({ filePath, skipCache: true });
      expect(reloaded).toEqual(updated);
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
      clearResumeDataCache();
    }
  });
});
