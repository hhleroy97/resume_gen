import { describe, expect, it } from "vitest";
import { resolveBulletLocation, resolveJobIndex } from "../lib/source-resolution";

describe("resolveJobIndex", () => {
  it("matches numeric index when jobs lack ids", () => {
    const jobs = [{ title: "A" }, { title: "B" }];
    expect(resolveJobIndex("0", jobs)).toBe(0);
    expect(resolveJobIndex("1", jobs)).toBe(1);
  });

  it("uses snapshot jobIndexById for generated ids", () => {
    const jobs = [{ title: "A" }];
    const jobIndexById = { "job-0-generated": 0 };
    expect(resolveJobIndex("job-0-generated", jobs, jobIndexById)).toBe(0);
  });
});

describe("resolveBulletLocation", () => {
  it("uses snapshot meta to resolve generated bullet ids", () => {
    const jobs = [{ bullets: [{ text: "Do thing" }] }];
    const meta = {
      jobIndexById: { "job-0-generated": 0 },
      bulletIndexById: { "b-job-0-generated-0": { jobId: "job-0-generated", bulletIndex: 0 } },
    };
    expect(resolveBulletLocation("job-0-generated", "b-job-0-generated-0", jobs, meta)).toEqual({
      jobIndex: 0,
      bulletIndex: 0,
    });
  });

  it("falls back to scanning bullets by id when meta is missing", () => {
    const jobs = [
      { bullets: [{ id: "b1", text: "Alpha" }] },
      { bullets: [{ id: "b2", text: "Beta" }] },
    ];
    expect(resolveBulletLocation("unknown-job", "b2", jobs)).toEqual({ jobIndex: 1, bulletIndex: 0 });
  });
});
