import { NextResponse } from "next/server";
import { generateResume } from "../../../lib/resume";
import { loadResumeData } from "../../../lib/resume-data";

export async function POST(request: Request) {
  try {
    const { description } = await request.json();
    if (typeof description !== "string" || description.trim().length === 0) {
      return NextResponse.json({ error: "Description is required" }, { status: 400 });
    }

    const data = await loadResumeData();
    const resume = generateResume(description, data);
    return NextResponse.json({ resume });
  } catch (error) {
    console.error("generate-resume error", error);
    return NextResponse.json({ error: "Failed to generate resume" }, { status: 500 });
  }
}

