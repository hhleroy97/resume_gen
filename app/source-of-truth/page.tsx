"use client";

import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "../../components/ui/card";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import Link from "next/link";
import { ChevronDown, ChevronRight, Copy, Download, Menu, MessageSquare, Loader2 } from "lucide-react";
import { skillCategoryMap } from "../../lib/skill-groups";
import { ThemeToggle } from "../../components/theme-toggle";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "../../components/ui/sheet";
import { Textarea } from "../../components/ui/textarea";
// @ts-expect-error JSON import
import jobsData from "../../jobs-w-skills.json";

export default function SourceOfTruthPage() {
  const [openJobs, setOpenJobs] = useState<Record<number, boolean>>({});
  const [scrolled, setScrolled] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState<Array<{ role: "user" | "assistant"; text: string; suggestionData?: any }>>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [data, setData] = useState<any>(jobsData);
  const jsonString = useMemo(() => JSON.stringify(data, null, 2), [data]);
  const categoriesOrder = useMemo(() => Object.keys(data.skills ?? {}), [data.skills]);
  const badgeColors = useMemo(
    () => [
      "bg-amber-100 text-amber-900 border-amber-200 dark:bg-amber-500/20 dark:text-amber-100 dark:border-amber-500/40",
      "bg-sky-100 text-sky-900 border-sky-200 dark:bg-sky-500/20 dark:text-sky-100 dark:border-sky-500/40",
      "bg-emerald-100 text-emerald-900 border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-100 dark:border-emerald-500/40",
      "bg-violet-100 text-violet-900 border-violet-200 dark:bg-violet-500/20 dark:text-violet-100 dark:border-violet-500/40",
      "bg-rose-100 text-rose-900 border-rose-200 dark:bg-rose-500/20 dark:text-rose-100 dark:border-rose-500/40",
    ],
    []
  );
  const barColors = useMemo(() => ["#f59e0b", "#0ea5e9", "#10b981", "#8b5cf6", "#f43f5e"], []);

  const findColorClass = (skill: string) => {
    const groupIdx = Object.values(skillCategoryMap).findIndex((skills) =>
      skills.some((s) => s.toLowerCase() === skill.toLowerCase())
    );
    return groupIdx >= 0 ? badgeColors[groupIdx % badgeColors.length] : "bg-muted text-foreground";
  };

  const getBarColor = (category: string) => {
    const idx = categoriesOrder.findIndex((c) => c.toLowerCase() === category.toLowerCase());
    return idx >= 0 ? barColors[idx % barColors.length] : "#6b7280";
  };

  const skillMentions = useMemo(() => {
    const counts: Record<string, number> = {};
    (data.jobs ?? []).forEach((job: any) => {
      (job.bullets ?? []).forEach((b: any) => {
        (b.skills ?? []).forEach((s: string) => {
          counts[s] = (counts[s] || 0) + 1;
        });
      });
    });
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10);
  }, [data.jobs]);

  type ChartEntry = { label: string; value: number; color: string };

  const renderCustomBarChart = (label: string, entries: ChartEntry[], maxValue: number) => {
    const paddingX = 16;
    const paddingY = 16;
    const labelColumn = 140;
    const barHeight = 16;
    const gapY = 12;
    const width = 640;
    const height = entries.length * (barHeight + gapY) - gapY + paddingY * 2;

    return (
      <div className="space-y-2">
        <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
        <div className="rounded-md border border-dashed border-border bg-muted/40 p-3">
          <svg width={width} height={height} role="img" aria-label={label}>
            {entries.map((entry, idx) => {
              const value = entry.value;
              const y = paddingY + idx * (barHeight + gapY);
              const barMaxWidth = width - paddingX * 2 - labelColumn - 16;
              const scaled = maxValue ? Math.max(0, (value / maxValue) * barMaxWidth) : 0;
              const color = entry.color;
              return (
                <g key={`${label}-${entry.label}`} transform={`translate(${paddingX}, ${y})`}>
                  <text
                    x={0}
                    y={barHeight - 2}
                    className="text-[10px] fill-muted-foreground"
                    textAnchor="start"
                  >
                    {entry.label}
                  </text>
                  <rect
                    x={labelColumn}
                    y={0}
                    width={barMaxWidth}
                    height={barHeight}
                    rx={4}
                    fill="rgba(148, 163, 184, 0.25)"
                  />
                  <rect x={labelColumn} y={0} width={scaled} height={barHeight} rx={4} fill={color} />
                  <text
                    x={labelColumn + scaled + 6}
                    y={barHeight - 2}
                    className="text-[10px] fill-foreground"
                    textAnchor="start"
                  >
                    {value}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    );
  };

  const renderBarChart = (
    label: string,
    valueKey: "totalSkills" | "jobMentions",
    maxValue: number
  ) => {
    const entries = categoriesOrder.map((cat) => {
      const stat = categoryStats[cat] ?? { totalSkills: 0, jobMentions: 0 };
      return {
        label: cat,
        value: stat[valueKey],
        color: getBarColor(cat),
      };
    });
    return renderCustomBarChart(label, entries, maxValue);
  };

  const renderTopSkillsChart = () => {
    const entries: ChartEntry[] = skillMentions.map(([skill, count]) => {
      const category = findCategory(skill) ?? skill;
      return {
        label: skill,
        value: count,
        color: getBarColor(category),
      };
    });
    if (!entries.length) {
      return null;
    }
    return renderCustomBarChart("Top Skills by Mentions", entries, maxSkillMention);
  };

  const findCategory = (skill: string) => {
    const entry = Object.entries(skillCategoryMap).find(([, skills]) =>
      skills.some((s) => s.toLowerCase() === skill.toLowerCase())
    );
    return entry?.[0];
  };

  const categoryStats = useMemo(() => {
    const initial: Record<string, { totalSkills: number; jobMentions: number }> = {};
    Object.entries(data.skills ?? {}).forEach(([category, skills]) => {
      initial[category] = { totalSkills: skills.length, jobMentions: 0 };
    });

    (data.jobs ?? []).forEach((job: any) => {
      (job.bullets ?? []).forEach((b: any) => {
        (b.skills ?? []).forEach((s: string) => {
          const cat = findCategory(s);
          if (cat) {
            initial[cat] = initial[cat] ?? { totalSkills: 0, jobMentions: 0 };
            initial[cat].jobMentions += 1;
          }
        });
      });
    });

    return initial;
  }, [data.jobs, data.skills]);

  const maxSkillCount = useMemo(
    () => Math.max(1, ...Object.values(categoryStats).map((c) => c.totalSkills)),
    [categoryStats]
  );
  const maxJobMentions = useMemo(
    () => Math.max(1, ...Object.values(categoryStats).map((c) => c.jobMentions)),
    [categoryStats]
  );

  const maxSkillMention = useMemo(
    () => Math.max(1, ...skillMentions.map(([, count]) => count)),
    [skillMentions]
  );

  const toggleJob = (idx: number) =>
    setOpenJobs((prev) => ({
      ...prev,
      [idx]: !prev[idx],
    }));

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(jsonString);
    } catch (err) {
      console.error(err);
    }
  };

  const handleDownload = () => {
    const blob = new Blob([jsonString], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "jobs-w-skills.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const sendChat = async () => {
    const prompt = chatInput.trim();
    if (!prompt) return;
    const next = [...chatMessages, { role: "user" as const, text: prompt }];
    setChatMessages(next);
    setChatInput("");
    setChatLoading(true);
    try {
      const res = await fetch("/api/chatbot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "source", prompt, data }),
      });
      const json = await res.json();
      const suggestionData = json.suggestionData;
      const assistantText = json.message ?? "Here is a suggested update.";
      setChatMessages((prev) => [...prev, { role: "assistant", text: assistantText, suggestionData }]);
    } catch (err) {
      setChatMessages((prev) => [...prev, { role: "assistant", text: "Sorry, I could not process that." }]);
    } finally {
      setChatLoading(false);
    }
  };

  const applySuggestion = (suggestionData?: any) => {
    if (!suggestionData) return;
    let next = { ...data };
    if (suggestionData.addSkills && Array.isArray(suggestionData.addSkills)) {
      const firstCategory = Object.keys(next.skills ?? {})[0];
      if (firstCategory) {
        const existing = new Set(next.skills[firstCategory] ?? []);
        suggestionData.addSkills.forEach((s: string) => existing.add(s));
        next = {
          ...next,
          skills: { ...next.skills, [firstCategory]: Array.from(existing) },
        };
      }
    }
    if (suggestionData.jobNote && (next.jobs ?? []).length > 0) {
      next = {
        ...next,
        jobs: [
          { ...next.jobs[0], bullets: [{ text: suggestionData.jobNote, skills: [], tags: [] }, ...(next.jobs[0].bullets ?? [])] },
          ...next.jobs.slice(1),
        ],
      };
    }
    setData(next);
  };

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div className={`space-y-6 transition-all duration-200 ${chatOpen ? "md:pr-[340px]" : ""}`}>
      <header
        className={`sticky top-0 z-30 flex items-start justify-between gap-4 bg-background/80 backdrop-blur px-3 py-2 transition-all ${
          scrolled ? "shadow-sm rounded-full mt-2 max-w-5xl w-[94%] mx-auto border border-border" : "rounded-none border-b w-full max-w-none"
        }`}
      >
        <div className="flex items-center gap-3">
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="shrink-0">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-80">
              <SheetHeader>
                <SheetTitle>Navigation</SheetTitle>
              </SheetHeader>
              <nav className="mt-4 space-y-2 text-sm">
                <div className="text-xs uppercase text-muted-foreground">Primary</div>
                <div className="flex flex-col gap-2">
                  <Button variant="ghost" asChild className="justify-start">
                    <Link href="/">Resume Builder</Link>
                  </Button>
                </div>
              </nav>
            </SheetContent>
          </Sheet>
          <h1 className={`font-semibold transition-all ${scrolled ? "opacity-0 h-0" : "text-2xl"}`}>Source of Truth</h1>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={handleCopy}>
            <Copy className="h-4 w-4" />
            <span className="sr-only">Copy</span>
          </Button>
          <Button variant="ghost" size="icon" onClick={handleDownload}>
            <Download className="h-4 w-4" />
            <span className="sr-only">Download</span>
          </Button>
          <Button variant="ghost" size="icon" onClick={() => setChatOpen(true)}>
            <MessageSquare className="h-4 w-4" />
            <span className="sr-only">AI Assistant</span>
          </Button>
          <ThemeToggle />
        </div>
      </header>

      <div className="grid gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Contact</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="font-semibold text-base">{data.contact?.name ?? "Name not set"}</div>
            <div className="text-muted-foreground">{data.contact?.location ?? "Location not set"}</div>
            <div className="flex flex-wrap gap-3">
              {data.contact?.phone && <span className="text-sm">{data.contact.phone}</span>}
              {data.contact?.email && (
                <a className="text-sm text-primary hover:underline" href={`mailto:${data.contact.email}`}>
                  {data.contact.email}
                </a>
              )}
              {data.contact?.website && (
                <a className="text-sm text-primary hover:underline" href={`https://${data.contact.website}`} target="_blank">
                  {data.contact.website}
                </a>
              )}
              {data.contact?.linkedin && (
                <a className="text-sm text-primary hover:underline" href={`https://${data.contact.linkedin}`} target="_blank">
                  {data.contact.linkedin}
                </a>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Education</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            {(data.education ?? []).map((edu: any, idx: number) => (
              <div key={idx} className="space-y-1 rounded-md border border-dashed border-border p-3">
                <div className="font-medium">{edu.school ?? "School"}</div>
                <div className="text-xs text-muted-foreground">{edu.location}</div>
                <div className="space-y-1">
                  {(edu.degrees ?? []).map((deg: any, dIdx: number) => (
                    <div key={dIdx} className="flex items-center justify-between gap-3">
                      <span>{deg.name}</span>
                      {deg.date && <span className="text-xs text-muted-foreground">{deg.date}</span>}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Skills</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {Object.entries(data.skills ?? {}).map(([category, skills]) => (
              <div key={category} className="space-y-1">
                <div className="text-muted-foreground text-xs uppercase tracking-wide">{category}</div>
                <div className="flex flex-wrap gap-2">
                  {skills.map((skill: string) => (
                    <Badge key={skill} variant="outline" className={`flex items-center gap-1 ${findColorClass(skill)}`}>
                      <span>{skill}</span>
                    </Badge>
                  ))}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Jobs</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {(data.jobs ?? []).map((job: any, idx: number) => (
              <div key={idx} className="space-y-2 border-b border-dashed border-border pb-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-medium">
                      {job.title} — {job.company}
                    </div>
                    <div className="text-muted-foreground text-xs">{job.timeframe}</div>
                  </div>
                  <Button variant="ghost" size="icon" onClick={() => toggleJob(idx)} aria-label="Toggle bullets">
                    {openJobs[idx] ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                  </Button>
                </div>
                {openJobs[idx] && (
                  <div className="space-y-2">
                    {(job.bullets ?? []).map((b: any, bIdx: number) => (
                      <div key={bIdx} className="rounded-md border border-dashed border-border p-2 text-sm">
                        <div>{b.text}</div>
                        {b.skills && (
                          <div className="flex flex-wrap gap-2 mt-1">
                            {b.skills.map((s: string) => (
                              <Badge key={s} variant="outline" className={findColorClass(s)}>
                                {s}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Skill Coverage</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5 text-sm">
            {renderBarChart("Skill Count by Category", "totalSkills", maxSkillCount)}
            {renderBarChart("Job Mentions by Category", "jobMentions", maxJobMentions)}
            {renderTopSkillsChart()}
          </CardContent>
        </Card>
      </div>
      <Sheet open={chatOpen} onOpenChange={setChatOpen}>
        <SheetContent side="right" className="w-full sm:max-w-md" hideOverlay>
          <SheetHeader>
            <SheetTitle>AI Assistant</SheetTitle>
          </SheetHeader>
          <div className="flex flex-col h-full gap-3">
            <div className="flex-1 overflow-auto space-y-2 pt-2">
              {chatMessages.length === 0 && (
                <div className="text-sm text-muted-foreground">Ask to enrich skills or tweak jobs.</div>
              )}
              {chatMessages.map((m, idx) => (
                <div
                  key={idx}
                  className={`rounded-md px-3 py-2 text-sm ${
                    m.role === "user" ? "bg-primary text-primary-foreground ml-auto" : "bg-muted"
                  }`}
                >
                  <div className="whitespace-pre-wrap">{m.text}</div>
                  {m.suggestionData && (
                    <div className="mt-2 flex gap-2">
                      <Button size="sm" variant="secondary" onClick={() => applySuggestion(m.suggestionData)}>
                        Apply suggestion
                      </Button>
                    </div>
                  )}
                </div>
              ))}
              {chatLoading && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Thinking...
                </div>
              )}
            </div>
            <div className="flex flex-col gap-2 border-t pt-2">
              <Textarea
                placeholder="Ask the assistant..."
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                className="text-sm"
                rows={3}
              />
              <div className="flex justify-end gap-2">
                <Button variant="ghost" onClick={() => setChatOpen(false)}>
                  Close
                </Button>
                <Button onClick={sendChat} disabled={chatLoading || !chatInput.trim()}>
                  {chatLoading ? "Sending..." : "Send"}
                </Button>
              </div>
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

