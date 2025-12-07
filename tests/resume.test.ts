import { describe, expect, it } from "vitest";
import { generateResume, type ResumeData } from "../lib/resume";

const fixtureData: ResumeData = {
  skills: {},
  jobs: [
    {
      company: "Test Co",
      title: "Backend Engineer",
      timeframe: "2024",
      bullets: [
        { text: "Built AWS IoT Core pipelines", tags: ["cloud"], skills: ["AWS (IoT Core, Lambda, S3, CloudWatch)"] },
        { text: "Implemented ROS2 control loop", tags: ["robotics"], skills: ["ROS2"] },
      ],
    },
  ],
};

describe("generateResume", () => {
  it("prioritizes bullets matching the job description", () => {
    const resume = generateResume("Looking for AWS cloud and IoT experience", fixtureData);
    expect(resume.experiences[0]?.bullets[0].text).toContain("AWS IoT Core");
    expect(resume.experiences[0]?.bullets[0].score).toBeGreaterThan(0);
    expect(resume.skills[0]).toContain("AWS");
    expect(resume.fitSummary.length).toBeGreaterThan(0);
  });

  it("falls back gracefully when no keywords match", () => {
    const resume = generateResume("unrelated text here", fixtureData);
    expect(resume.experiences.length).toBeGreaterThan(0);
    expect(resume.experiences[0]?.bullets.length).toBeGreaterThan(0);
    expect(resume.experiences[0]?.bullets[0].score).toBeGreaterThanOrEqual(0);
  });
});

