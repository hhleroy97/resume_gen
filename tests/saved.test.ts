import { describe, expect, it } from "vitest";
import { deserializeSaved, serializeSaved, upsertSaved, type SavedResume } from "../lib/saved";

const sample: SavedResume = {
  id: "1",
  name: "Sample",
  createdAt: 1000,
  description: "desc",
  plainText: "pt",
  resume: { summary: "", fitSummary: "", skills: [], experiences: [] },
};

describe("saved resume helpers", () => {
  it("serializes and deserializes valid data", () => {
    const raw = serializeSaved([sample]);
    const parsed = deserializeSaved(raw);
    expect(parsed[0]).toMatchObject({ id: "1", name: "Sample" });
  });

  it("ignores invalid data on deserialize", () => {
    const parsed = deserializeSaved('{"bad":true}');
    expect(parsed).toEqual([]);
  });

  it("upserts and sorts by createdAt descending", () => {
    const newer = { ...sample, id: "2", createdAt: 2000 };
    const list = upsertSaved([sample], newer);
    expect(list[0].id).toBe("2");
    const updated = upsertSaved(list, { ...newer, name: "Updated" });
    expect(updated[0].name).toBe("Updated");
    expect(updated.length).toBe(2);
  });
});

