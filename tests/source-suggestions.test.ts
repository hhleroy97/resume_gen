import { describe, expect, it } from "vitest";
import {
  applySuggestionData,
  buildSourceSnapshot,
  normalizeSuggestionData,
  type SourceData,
} from "../lib/source-suggestions";

describe("normalizeSuggestionData", () => {
  it("wraps string responses as job notes", () => {
    const normalized = normalizeSuggestionData("Add achievements");
    expect(normalized.jobNote).toBe("Add achievements");
    expect(normalized.addSkills).toEqual([]);
    expect(normalized.addCategories).toEqual([]);
  });

  it("normalizes categories, skills, and bullets", () => {
    const normalized = normalizeSuggestionData({
      addSkills: [{ categoryId: "cat-1", name: "AWS" }, { name: "" }],
      addCategories: [{ id: "cat-2", name: "AI" }],
      addBullets: [{ jobId: "job-1", text: "Add SLOs", skills: ["SLO"] }],
      jobNote: "Note",
    });
    expect(normalized.addSkills).toEqual([{ categoryId: "cat-1", name: "AWS" }]);
    expect(normalized.addCategories).toEqual([{ id: "cat-2", name: "AI" }]);
    expect(normalized.addBullets[0]?.text).toBe("Add SLOs");
    expect(normalized.jobNote).toBe("Note");
  });

  it("parses JSON returned as a string", () => {
    const jsonStr = JSON.stringify({
      addCategories: [{ id: "cat-json", name: "ML" }],
      addSkills: [{ categoryId: "cat-json", name: "TensorFlow" }],
      jobNote: "Note as JSON",
    });
    const normalized = normalizeSuggestionData(jsonStr);
    expect(normalized.addCategories[0]?.name).toBe("ML");
    expect(normalized.addSkills[0]?.name).toBe("TensorFlow");
    expect(normalized.jobNote).toBe("Note as JSON");
  });

  it("parses code-fenced JSON in jobNote", () => {
    const fenced = "```json\n{\"addSkills\":[{\"name\":\"GraphQL\"}]}\n```";
    const normalized = normalizeSuggestionData({ jobNote: fenced });
    expect(normalized.addSkills[0]?.name).toBe("GraphQL");
  });

  it("normalizes resume-like responses with skillGroups/experiences", () => {
    const normalized = normalizeSuggestionData({
      skills: ["Go"],
      skillGroups: [
        { category: "AI", skills: ["Embeddings"] },
        { category: "Cloud", skills: ["AWS"] },
      ],
      experiences: [
        { id: "job-1", bullets: [{ text: "Built embeddings", skills: ["Embeddings"] }] },
      ],
    });
    expect(normalized.addCategories.length).toBeGreaterThan(0);
    expect(normalized.addSkills.find((s) => s.name === "Embeddings")).toBeTruthy();
    expect(normalized.addBullets[0]?.text).toContain("embeddings");
  });
});

describe("buildSourceSnapshot", () => {
  const base: SourceData = {
    skills: { Cloud: ["AWS", "Kubernetes"], Data: ["SQL"] },
    jobs: [{ id: "job-1", title: "Engineer", company: "Co", timeframe: "2024", bullets: [{ text: "Did AWS" }] }],
  };

  it("creates IDs and applies limits", () => {
    const snap = buildSourceSnapshot(base, { maxCategories: 1, maxSkillsPerCategory: 1, maxJobs: 1, maxBulletsPerJob: 1 });
    expect(snap.categories).toHaveLength(1);
    expect(snap.categories[0]?.skills).toEqual(["AWS"]);
    expect(snap.jobs[0]?.bullets).toHaveLength(1);
    expect(Object.keys(snap.meta.categoryById).length).toBe(1);
  });
});

describe("applySuggestionData", () => {
  const base: SourceData = {
    skills: { Cloud: ["AWS"] },
    jobs: [
      { id: "job-1", title: "Engineer", company: "Co", timeframe: "2024", bullets: [] },
      { id: "job-2", title: "Backend", company: "Co", timeframe: "2023", bullets: [] },
    ],
  };

  it("adds suggested categories and skills with highlights", () => {
    const snapshot = buildSourceSnapshot(base, { maxCategories: 5, maxJobs: 5, maxSkillsPerCategory: 5, maxBulletsPerJob: 5 });
    const result = applySuggestionData(
      base,
      { addCategories: [{ id: "cat-ai", name: "AI" }], addSkills: [{ categoryId: "cat-ai", name: "ML" }] },
      snapshot
    );
    expect(result.data.skills?.AI).toContain("ML");
    expect(result.highlights.categoryIds).toContain("cat-ai");
    expect(result.highlights.skillKeys.some((k) => k.includes("ML"))).toBe(true);
  });

  it("adds bullets to a specific job and highlights them", () => {
    const snapshot = buildSourceSnapshot(base, { maxCategories: 5, maxJobs: 5, maxSkillsPerCategory: 5, maxBulletsPerJob: 5 });
    const result = applySuggestionData(
      base,
      { addBullets: [{ jobId: "job-2", text: "Highlight observability", skills: ["Logs"] }] },
      snapshot
    );
    expect(result.data.jobs?.[1]?.bullets?.[0]?.text).toBe("Highlight observability");
    expect(result.highlights.bulletIds.length).toBe(1);
  });

  it("prepends a job note to the first job bullets", () => {
    const note = "Highlight platform work";
    const snapshot = buildSourceSnapshot(base, { maxCategories: 5, maxJobs: 5, maxSkillsPerCategory: 5, maxBulletsPerJob: 5 });
    const result = applySuggestionData(base, { jobNote: note }, snapshot);
    expect(result.data.jobs?.[0]?.bullets?.[0]?.text).toBe(note);
    expect(result.highlights.bulletIds.length).toBeGreaterThan(0);
  });

  it("creates a new category when skills reference it", () => {
    const result = applySuggestionData(
      base,
      { addSkills: [{ categoryId: "cat-new", name: "GraphQL" }], addCategories: [{ id: "cat-new", name: "APIs" }] },
      buildSourceSnapshot(base, { maxCategories: 5, maxJobs: 5, maxSkillsPerCategory: 5, maxBulletsPerJob: 5 })
    );
    expect(result.data.skills?.APIs).toContain("GraphQL");
    expect(result.highlights.categoryIds).toContain("cat-new");
  });
});

