import { NextResponse } from "next/server";
import { z } from "zod";
import { saveResumeData } from "../../../lib/resume-data";
import type { ResumeData } from "../../../lib/resume";

const SourceBulletSchema = z.object({
  id: z.string().optional(),
  text: z.string(),
  skills: z.array(z.string()).optional(),
  tags: z.array(z.string()).optional(),
});

const SourceJobSchema = z.object({
  id: z.string().optional(),
  title: z.string().optional(),
  company: z.string().optional(),
  timeframe: z.string().optional(),
  bullets: z.array(SourceBulletSchema).optional(),
});

const SourceDataSchema = z
  .object({
    contact: z.any().optional(),
    education: z.array(z.any()).optional(),
    skills: z.record(z.array(z.string())),
    jobs: z.array(SourceJobSchema),
    __categoryIds: z.record(z.string()).optional(),
  })
  .passthrough();

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const parsed = SourceDataSchema.safeParse(body?.data ?? body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid source data", issues: parsed.error.format() },
        { status: 400 }
      );
    }

    const data = parsed.data as ResumeData;
    await saveResumeData(data);

    return NextResponse.json({ message: "Saved source-of-truth data.", data });
  } catch (error) {
    console.error("[source-of-truth] save failed", error);
    return NextResponse.json({ error: "Failed to save source data" }, { status: 500 });
  }
}
