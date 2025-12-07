import { describe, expect, it } from "vitest";
import {
  addCategory,
  addJob,
  addJobBullet,
  addSkillsToBullet,
  addSkillsToCategory,
  parseSkillInput,
} from "../lib/source-edit";

describe("source edit helpers", () => {
  it("adds a category and tracks id", () => {
    const base = { skills: {}, jobs: [] };
    const { data, categoryId, addedSkills } = addCategory(base, "New Category", ["Skill A", "Skill A"]);
    expect(data.skills["New Category"]).toEqual(["Skill A"]);
    expect((data as any).__categoryIds["New Category"]).toBe(categoryId);
    expect(addedSkills).toEqual(["Skill A"]);
  });

  it("appends skills to an existing category", () => {
    const base = { skills: { Existing: ["Old"] }, jobs: [], __categoryIds: { Existing: "cat-1" } };
    const { data, addedSkills } = addSkillsToCategory(base, "Existing", ["Old", "New Skill"]);
    expect(data.skills["Existing"]).toEqual(["Old", "New Skill"]);
    expect(addedSkills).toEqual(["New Skill"]);
    expect((data as any).__categoryIds["Existing"]).toBe("cat-1");
  });

  it("adds a job with generated id", () => {
    const base = { skills: {}, jobs: [] };
    const { data, jobId } = addJob(base, { title: "Engineer", company: "Acme", timeframe: "2020" });
    expect(data.jobs[0].id).toBe(jobId);
    expect(data.jobs[0].title).toBe("Engineer");
    expect(data.jobs[0].company).toBe("Acme");
  });

  it("adds a bullet to a job and trims input", () => {
    const base = { skills: {}, jobs: [{ id: "job-1", title: "Role", company: "Co", timeframe: "", bullets: [] }] };
    const { data, bulletId } = addJobBullet(base, "job-1", { text: " bullet text ", skills: ["skill", "skill"] });
    expect(data.jobs[0].bullets[0].text).toBe("bullet text");
    expect(data.jobs[0].bullets[0].skills).toEqual(["skill"]);
    expect(data.jobs[0].bullets[0].id).toBe(bulletId);
  });

  it("adds a bullet using job index fallback", () => {
    const base = { skills: {}, jobs: [{ title: "Role", company: "Co", timeframe: "", bullets: [] }] };
    const { data } = addJobBullet(base, "0", { text: "text", skills: ["s1"] });
    expect(data.jobs[0].bullets[0].text).toBe("text");
    expect(data.jobs[0].bullets[0].skills).toEqual(["s1"]);
  });

  it("adds skills to a bullet without duplicates", () => {
    const base = {
      skills: {},
      jobs: [{ id: "job-1", title: "Role", company: "Co", timeframe: "", bullets: [{ id: "b-1", text: "t", skills: ["a"] }] }],
    };
    const { data, addedSkills } = addSkillsToBullet(base, "job-1", "b-1", ["a", "b", "c"]);
    expect(data.jobs[0].bullets[0].skills).toEqual(["a", "b", "c"]);
    expect(addedSkills).toEqual(["b", "c"]);
  });

  it("parses comma separated skills", () => {
    expect(parseSkillInput(" a, b ,, c  ,")).toEqual(["a", "b", "c"]);
  });

  it("requires job fields", () => {
    const base = { skills: {}, jobs: [] };
    expect(() => addJob(base, { title: "", company: "Co" })).toThrowError(/title/i);
    expect(() => addJob(base, { title: "Role", company: "" })).toThrowError(/company/i);
  });
});
