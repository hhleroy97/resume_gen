"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "../../components/ui/card";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../components/ui/dialog";
import Link from "next/link";
import {
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Menu,
  MessageSquare,
  Loader2,
  Save,
  Plus,
  Check,
  X,
  Trash2,
} from "lucide-react";
import { skillCategoryMap } from "../../lib/skill-groups";
import { ThemeToggle } from "../../components/theme-toggle";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "../../components/ui/sheet";
import { Textarea } from "../../components/ui/textarea";
import { Input } from "../../components/ui/input";
import { sonner } from "../../components/ui/sonner";
import DotGrid from "../../components/dot-grid";
import {
  applySuggestionData,
  buildSourceSnapshot,
  normalizeSuggestionData,
  type SourceData,
  type SourceSnapshot,
  type SuggestionHighlights,
} from "../../lib/source-suggestions";
import {
  addCategory,
  addJob,
  addJobBullet,
  addSkillsToBullet,
  addSkillsToCategory,
  parseSkillInput,
} from "../../lib/source-edit";
import { resolveBulletLocation, resolveJobIndex } from "../../lib/source-resolution";
import jobsData from "../../jobs-w-skills.json";

export default function SourceOfTruthPage() {
  const [openJobs, setOpenJobs] = useState<Record<number, boolean>>({});
  const [scrolled, setScrolled] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState<Array<{ role: "user" | "assistant"; text: string; suggestionData?: any }>>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [data, setData] = useState<SourceData>(jobsData as SourceData);
  const [lastSnapshot, setLastSnapshot] = useState<SourceSnapshot | null>(null);
  const [highlightState, setHighlightState] = useState<{
    categoryIds: Set<string>;
    skillKeys: Set<string>;
    bulletIds: Set<string>;
  }>(() => ({ categoryIds: new Set(), skillKeys: new Set(), bulletIds: new Set() }));
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategorySkills, setNewCategorySkills] = useState("");
  const [newJobForm, setNewJobForm] = useState({ title: "", company: "", timeframe: "" });
  const [jobBulletInputs, setJobBulletInputs] = useState<Record<string, { text: string; skills: string }>>({});
  const [categorySkillAdder, setCategorySkillAdder] = useState<Record<string, string | undefined>>({});
  const [bulletSkillAdder, setBulletSkillAdder] = useState<Record<string, string | undefined>>({});
  const [bulletTextDrafts, setBulletTextDrafts] = useState<Record<string, string | undefined>>({});
  const [suggestionChoices, setSuggestionChoices] = useState<{
    categories: Record<string, "add" | "skip">;
    skills: Record<string, "add" | "skip">;
    bullets: Record<string, "add" | "skip">;
  }>(() => ({ categories: {}, skills: {}, bullets: {} }));
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [jobModalOpen, setJobModalOpen] = useState(false);
  const [bulletModalJobId, setBulletModalJobId] = useState<string | null>(null);
  const [categoryColorPicker, setCategoryColorPicker] = useState<string | null>(null);

  const SNAPSHOT_LIMITS = { maxCategories: 30, maxSkillsPerCategory: 30, maxJobs: 10, maxBulletsPerJob: 12 };
  const FULL_SNAPSHOT_LIMITS = { maxCategories: 200, maxSkillsPerCategory: 200, maxJobs: 50, maxBulletsPerJob: 50 };

  const canonicalize = (value: string) =>
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();

  const fullSnapshot = useMemo(() => buildSourceSnapshot(data, FULL_SNAPSHOT_LIMITS), [data]);
  const jsonString = useMemo(() => JSON.stringify(data, null, 2), [data]);
  const categoriesOrder = useMemo(() => fullSnapshot.categories.map((c) => c.name), [fullSnapshot]);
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
  const CATEGORY_COLORS = useMemo(
    () => ["#f59e0b", "#0ea5e9", "#10b981", "#8b5cf6", "#f43f5e", "#ec4899", "#22c55e", "#6366f1"],
    []
  );
  const barColors = useMemo(() => CATEGORY_COLORS, [CATEGORY_COLORS]);

  const findColorClass = (skill: string) => {
    const groupIdx = Object.values(skillCategoryMap).findIndex((skills) =>
      skills.some((s) => s.toLowerCase() === skill.toLowerCase())
    );
    return groupIdx >= 0 ? badgeColors[groupIdx % badgeColors.length] : "bg-muted text-foreground";
  };

  const getCategoryColor = (category: string) => {
    const custom = (data as any).__categoryColors?.[category];
    if (custom) return custom;
    const idx = categoriesOrder.findIndex((c) => c.toLowerCase() === category.toLowerCase());
    return idx >= 0 ? barColors[idx % barColors.length] : "#6b7280";
  };

  const getBarColor = (category: string) => getCategoryColor(category);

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

  const allSkills = useMemo(() => {
    const fromData = Object.values(data.skills ?? {})
      .flat()
      .map((s) => s.trim())
      .filter(Boolean);
    const fallback = fromData.length
      ? fromData
      : Object.values(skillCategoryMap)
          .flat()
          .map((s) => s.trim())
          .filter(Boolean);
    return Array.from(new Set(fallback));
  }, [data.skills]);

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

  const renderBarChart = (label: string, valueKey: "totalSkills" | "jobMentions", maxValue: number) => {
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

  const findCategoryForSkill = (skill: string) => {
    const direct = Object.entries(data.skills ?? {}).find(([, skills]) =>
      skills.some((s) => s.toLowerCase() === skill.toLowerCase())
    );
    return direct?.[0] ?? findCategory(skill);
  };

  const cleanSkillList = (skills: string[]) => skills.map((s) => s.trim()).filter(Boolean);

  const validateExistingSkills = (skills: string[]) => {
    const cleaned = cleanSkillList(skills);
    const allowed = new Set(allSkills.map((s) => s.toLowerCase()));
    const invalid = cleaned.filter((s) => !allowed.has(s.toLowerCase()));
    if (invalid.length > 0) {
      sonner.error(`Skills must already exist: ${invalid.join(", ")}`);
      return null;
    }
    return cleaned;
  };

  const getSkillBadgeStyle = (skill: string) => {
    const cat = findCategoryForSkill(skill) ?? skill;
    const color = getCategoryColor(cat);
    return {
      borderColor: color,
      color,
      backgroundColor: `${color}20`,
    };
  };

  const formatSkillLabel = (skill: string) => skill.replace(/_/g, " ").trim();

  const handleRemoveCategory = (categoryName: string) => {
    setData((prev) => {
      const { [categoryName]: _, ...restSkills } = prev.skills ?? {};
      const { [categoryName]: __removedId, ...restIds } = (prev as any).__categoryIds ?? {};
      const { [categoryName]: __removedColor, ...restColors } = (prev as any).__categoryColors ?? {};
      return { ...prev, skills: restSkills, __categoryIds: restIds, __categoryColors: restColors };
    });
    setCategoryColorPicker((prev) => (prev === categoryName ? null : prev));
    sonner.success("Category removed");
  };

  const handleRemoveSkillFromCategory = (categoryName: string, skill: string) => {
    setData((prev) => {
      const current = prev.skills?.[categoryName] ?? [];
      const nextSkills = current.filter((s) => s !== skill);
      return { ...prev, skills: { ...(prev.skills ?? {}), [categoryName]: nextSkills } };
    });
    sonner.success("Skill removed");
  };

  const handleRemoveSkillFromBullet = (jobId: string, bulletId: string, skill: string) => {
    setData((prev) => {
      const jobs = [...(prev.jobs ?? [])];
      const { jobIndex, bulletIndex } = resolveBulletLocation(jobId, bulletId, jobs, fullSnapshot.meta);
      if (jobIndex === -1 || bulletIndex === -1) return prev;
      const bullets = [...(jobs[jobIndex].bullets ?? [])];
      const nextSkills = (bullets[bulletIndex].skills ?? []).filter((s) => s !== skill);
      bullets[bulletIndex] = { ...bullets[bulletIndex], skills: nextSkills };
      jobs[jobIndex] = { ...jobs[jobIndex], bullets };
      return { ...prev, jobs };
    });
    sonner.success("Skill removed");
  };

  const handleRemoveBullet = (jobId: string, bulletId: string) => {
    setData((prev) => {
      const jobs = [...(prev.jobs ?? [])];
      const { jobIndex, bulletIndex } = resolveBulletLocation(jobId, bulletId, jobs, fullSnapshot.meta);
      if (jobIndex === -1 || bulletIndex === -1) return prev;
      const bullets = [...(jobs[jobIndex].bullets ?? [])];
      bullets.splice(bulletIndex, 1);
      jobs[jobIndex] = { ...jobs[jobIndex], bullets };
      return { ...prev, jobs };
    });
    setBulletSkillAdder((prev) => {
      const next = { ...prev };
      delete next[bulletId];
      return next;
    });
    setBulletTextDrafts((prev) => {
      const next = { ...prev };
      delete next[bulletId];
      return next;
    });
    sonner.success("Bullet removed");
  };

  const handleUpdateBulletText = (jobId: string, bulletId: string, text: string) => {
    setBulletTextDrafts((prev) => ({ ...prev, [bulletId]: text }));
    setData((prev) => {
      const jobs = [...(prev.jobs ?? [])];
      const { jobIndex, bulletIndex } = resolveBulletLocation(jobId, bulletId, jobs, fullSnapshot.meta);
      if (jobIndex === -1 || bulletIndex === -1) return prev;
      const bullets = [...(jobs[jobIndex].bullets ?? [])];
      bullets[bulletIndex] = { ...bullets[bulletIndex], text };
      jobs[jobIndex] = { ...jobs[jobIndex], bullets };
      return { ...prev, jobs };
    });
  };

  const handleRemoveJob = (jobId: string, idx: number) => {
    setData((prev) => {
      const jobs = [...(prev.jobs ?? [])];
      const jobIndex = jobs.findIndex((j, jIdx) => j.id === jobId || String(jIdx) === jobId);
      if (jobIndex === -1) return prev;
      jobs.splice(jobIndex, 1);
      return { ...prev, jobs };
    });
    setOpenJobs((prev) => {
      const next = { ...prev };
      delete next[idx];
      return next;
    });
    sonner.success("Job removed");
  };

  const buildSkillKey = (categoryId: string, skill: string) => `${categoryId}::${skill}`;

  const handleAddCategory = () => {
    const skills = parseSkillInput(newCategorySkills);
    const name = newCategoryName.trim();
    if (!name) {
      sonner.error("Category name is required");
      return false;
    }
    try {
      setData((prev) => {
        const result = addCategory(prev, name, skills);
        const currentColors = (prev as any).__categoryColors ?? {};
        const nextColor = CATEGORY_COLORS[Object.keys(currentColors).length % CATEGORY_COLORS.length];
        const dataWithColor = {
          ...result.data,
          __categoryColors: { ...(result.data as any).__categoryColors, [result.categoryName]: nextColor },
        };
        setHighlightState((prevHighlight) => ({
          categoryIds: new Set([...Array.from(prevHighlight.categoryIds), result.categoryId]),
          skillKeys: new Set([
            ...Array.from(prevHighlight.skillKeys),
            ...result.addedSkills.map((skill) => buildSkillKey(result.categoryId, skill)),
          ]),
          bulletIds: new Set(Array.from(prevHighlight.bulletIds)),
        }));
        return dataWithColor;
      });
      setNewCategoryName("");
      setNewCategorySkills("");
      sonner.success("Category added");
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to add category";
      sonner.error(message);
      return false;
    }
  };

  const handleAddSkillsToCategory = (categoryName: string, skills: string[]) => {
    const cleaned = cleanSkillList(skills);
    if (!cleaned.length) {
      sonner.error("Add at least one skill");
      return false;
    }
    try {
      setData((prev) => {
        const result = addSkillsToCategory(prev, categoryName, cleaned);
        const categoryId = (result.data as any).__categoryIds?.[result.categoryName] ?? result.categoryName;
        setHighlightState((prevHighlight) => ({
          categoryIds: new Set([...Array.from(prevHighlight.categoryIds), categoryId]),
          skillKeys: new Set([
            ...Array.from(prevHighlight.skillKeys),
            ...result.addedSkills.map((skill) => buildSkillKey(categoryId, skill)),
          ]),
          bulletIds: new Set(Array.from(prevHighlight.bulletIds)),
        }));
        return result.data;
      });
      setCategorySkillAdder((prev) => ({ ...prev, [categoryName]: undefined }));
      sonner.success("Skill added");
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to add skills";
      sonner.error(message);
      return false;
    }
  };

  const handleAddJob = () => {
    try {
      let createdIndex = -1;
      setData((prev) => {
        const prevLength = prev.jobs?.length ?? 0;
        const result = addJob(prev, newJobForm);
        createdIndex = prevLength;
        return result.data;
      });
      if (createdIndex >= 0) {
        setOpenJobs((prev) => ({ ...prev, [createdIndex]: true }));
      }
      setNewJobForm({ title: "", company: "", timeframe: "" });
      sonner.success("Job added");
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to add job";
      sonner.error(message);
      return false;
    }
  };

  const handleAddJobBullet = (jobId: string) => {
    const form = jobBulletInputs[jobId] ?? { text: "", skills: "" };
    if (!form.text.trim()) {
      sonner.error("Bullet text is required");
      return false;
    }
    const skills = parseSkillInput(form.skills);
    let missing = false;
    let newBulletId: string | null = null;
    try {
      setData((prev) => {
        const jobs = prev.jobs ?? [];
        const jobIndex = resolveJobIndex(jobId, jobs, fullSnapshot.meta?.jobIndexById);
        console.info("[addJobBullet] incoming", { jobId, jobIndex, totalJobs: jobs.length, form });
        if (jobIndex === -1) {
          missing = true;
          return prev;
        }
        const resolvedJobId = jobs[jobIndex].id || String(jobIndex);
        console.info("[addJobBullet] resolvedJobId", resolvedJobId);
        const result = addJobBullet(prev, resolvedJobId, { text: form.text, skills });
        newBulletId = result.bulletId;
        console.info("[addJobBullet] result", { newBulletId, bullets: result.data.jobs?.[jobIndex]?.bullets?.length });
        return result.data;
      });
      if (missing) {
        sonner.error("Job not found. Refresh and try again.");
        return false;
      }
      if (newBulletId) {
        setHighlightState((prevHighlight) => ({
          ...prevHighlight,
          bulletIds: new Set([...Array.from(prevHighlight.bulletIds), newBulletId!]),
        }));
      }
      setJobBulletInputs((prev) => ({ ...prev, [jobId]: { text: "", skills: "" } }));
      sonner.success("Bullet added");
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to add bullet";
      sonner.error(message);
      return false;
    }
  };

  const handleAddBulletSkills = (jobId: string, bulletId: string, skills: string[]) => {
    const validated = validateExistingSkills(skills);
    if (!validated || validated.length === 0) {
      sonner.error("Add at least one skill");
      return false;
    }
    // Guard against stale references before calling the helper
    const jobs = data.jobs ?? [];
    const { jobIndex, bulletIndex } = resolveBulletLocation(jobId, bulletId, jobs, fullSnapshot.meta);
    console.info("[addBulletSkills] incoming", {
      jobId,
      bulletId,
      jobIndex,
      bulletIndex,
      totalJobs: jobs.length,
      skills: validated,
    });
    if (jobIndex === -1 || bulletIndex === -1) {
      sonner.error("Job or bullet not found. Refresh and try again.");
      return false;
    }
    const resolvedJobId = jobs[jobIndex].id || String(jobIndex);
    const bullets = jobs[jobIndex].bullets ?? [];
    const resolvedBulletId = bullets[bulletIndex].id || String(bulletIndex);

    try {
      const result = addSkillsToBullet(data, resolvedJobId, resolvedBulletId, validated);
      console.info("[addBulletSkills] result", { addedSkills: result.addedSkills, resolvedJobId, resolvedBulletId });
      setData(result.data);
      setHighlightState((prevHighlight) => ({
        ...prevHighlight,
        bulletIds: new Set([...Array.from(prevHighlight.bulletIds), resolvedBulletId]),
      }));
      setBulletSkillAdder((prev) => ({ ...prev, [resolvedBulletId]: "" }));
      if (result.addedSkills.length === 0) {
        sonner.message("Skill already attached to this bullet");
      } else {
        sonner.success(`Added ${result.addedSkills.join(", ")}`);
      }
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to add skills";
      sonner.error(message);
      return false;
    }
  };

  const submitAddCategory = () => {
    const success = handleAddCategory();
    if (success) {
      setCategoryModalOpen(false);
    }
  };

  const submitAddJob = () => {
    const success = handleAddJob();
    if (success) {
      setJobModalOpen(false);
    }
  };

  const submitAddBullet = () => {
    if (!bulletModalJobId) return;
    const success = handleAddJobBullet(bulletModalJobId);
    if (success) {
      setBulletModalJobId(null);
    }
  };

  const openBulletModalForJob = (jobKey: string, idx: number) => {
    setOpenJobs((prev) => ({ ...prev, [idx]: true }));
    setBulletModalJobId(jobKey);
  };

  const activeBulletJob = useMemo(
    () => (fullSnapshot.jobs ?? []).find((job: any, idx: number) => job.id === bulletModalJobId || String(idx) === bulletModalJobId),
    [bulletModalJobId, fullSnapshot.jobs]
  );

  const bulletForm = bulletModalJobId ? jobBulletInputs[bulletModalJobId] ?? { text: "", skills: "" } : { text: "", skills: "" };

  const setCategoryColor = (categoryName: string, color: string) => {
    if (!categoryName) return;
    setData((prev) => ({
      ...prev,
      __categoryColors: { ...(prev as any).__categoryColors, [categoryName]: color },
    }));
    setCategoryColorPicker(null);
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

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/source-of-truth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ data }),
      });
      if (!res.ok) {
        const text = await res.text();
        let message = "Failed to save source data";
        if (text) {
          try {
            const parsed = JSON.parse(text);
            message = parsed?.error ?? message;
          } catch {
            message = text;
          }
        }
        throw new Error(message);
      }
      const json = await res.json().catch(() => ({}));
      if (json?.data) {
        setData(json.data as SourceData);
      }
      sonner.success("Saved to jobs-w-skills.json");
    } catch (err) {
      console.error("[source-of-truth] save failed", err);
      const message = err instanceof Error ? err.message : "Failed to save source data";
      sonner.error(message);
    } finally {
      setSaving(false);
    }
  };

  const sendChat = async (e?: FormEvent) => {
    e?.preventDefault();
    const prompt = chatInput.trim();
    if (!prompt) return;
    console.info("[source-of-truth] sendChat", { prompt });
    const history = chatMessages.slice(-6).map((m) => ({ role: m.role, text: m.text }));
    const next = [...chatMessages, { role: "user" as const, text: prompt }];
    setChatMessages(next);
    setChatInput("");
    setChatLoading(true);
    try {
      const snapshot = buildSourceSnapshot(data, SNAPSHOT_LIMITS);
      setLastSnapshot(snapshot);
      const res = await fetch("/api/chatbot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // Send full source-of-truth data plus snapshot metadata so the model has complete context.
        body: JSON.stringify({ mode: "source", prompt, data, snapshot, history }),
      });
      const json = await res.json();
      const suggestionData = json.suggestionData;
      const assistantText = json.message ?? "Here is a suggested update.";
      setChatMessages((prev) => [
        ...prev,
        { role: "assistant", text: assistantText, suggestionData: suggestionData ?? json },
      ]);
    } catch (err) {
      setChatMessages((prev) => [...prev, { role: "assistant", text: "Sorry, I could not process that." }]);
    } finally {
      setChatLoading(false);
    }
  };

  const handleChatKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!chatLoading && chatInput.trim()) {
        void sendChat();
      }
    }
  };

  const clearSuggestionChoices = () => setSuggestionChoices({ categories: {}, skills: {}, bullets: {} });

  const applySuggestion = (suggestionData?: any, resetChoices = true) => {
    if (!suggestionData) return;
    setData((prev) => {
      const snapshot = lastSnapshot ?? buildSourceSnapshot(prev, FULL_SNAPSHOT_LIMITS);
      const result = applySuggestionData(prev, suggestionData, snapshot);
      setHighlightState((prevHighlights) => ({
        categoryIds: new Set([...Array.from(prevHighlights.categoryIds), ...result.highlights.categoryIds]),
        skillKeys: new Set([...Array.from(prevHighlights.skillKeys), ...result.highlights.skillKeys]),
        bulletIds: new Set([...Array.from(prevHighlights.bulletIds), ...result.highlights.bulletIds]),
      }));
      return result.data;
    });
    if (resetChoices) {
      clearSuggestionChoices();
    }
  };

  const renderSuggestionDetails = (suggestionData: any) => {
    const normalized = normalizeSuggestionData(suggestionData?.raw ?? suggestionData);
    const questions = normalized.questions ?? [];
    const hasSkills = normalized.addSkills.length > 0;
    const hasCategories = normalized.addCategories.length > 0;
    const hasBullets = normalized.addBullets.length > 0;
    const hasNote = normalized.jobNote.trim().length > 0;
    const hasStructured = hasSkills || hasCategories || hasBullets || hasNote || questions.length > 0;

    const existingCategories = new Set(Object.keys(data.skills ?? {}).map((c) => canonicalize(c)));
    const jobSkillList =
      data.jobs?.flatMap((j) => (j.bullets ?? []).flatMap((b) => (b.skills ?? []).map((s) => canonicalize(s)))) ?? [];
    const existingSkills = new Set([...allSkills.map((s) => canonicalize(s)), ...jobSkillList]);

    const setChoice = (type: "categories" | "skills" | "bullets", id: string, choice: "add" | "skip") => {
      setSuggestionChoices((prev) => ({
        ...prev,
        [type]: { ...prev[type], [id]: choice },
      }));
    };

    const applySingle = (partial: any, choiceKey?: { type: "categories" | "skills" | "bullets"; id: string }) => {
      if (choiceKey) setChoice(choiceKey.type, choiceKey.id, "add");
      applySuggestion({ ...partial, questions: [] }, false);
    };

    const dedupedNormalized = {
      ...normalized,
      addCategories: normalized.addCategories.filter(
        (cat) => cat.name && !existingCategories.has(canonicalize(cat.name.trim()))
      ),
      addSkills: normalized.addSkills.filter(
        (skill) => skill.name && !existingSkills.has(canonicalize(skill.name.trim()))
      ),
    };

    const filteredNormalized = {
      ...dedupedNormalized,
      addCategories: dedupedNormalized.addCategories.filter((cat, idx) => {
        const key = cat.id ?? cat.name ?? `cat-${idx}`;
        return suggestionChoices.categories[key] !== "skip";
      }),
      addSkills: dedupedNormalized.addSkills.filter((skill, idx) => {
        const key = `${skill.categoryId ?? "unknown"}-${skill.name}-${idx}`;
        return suggestionChoices.skills[key] !== "skip";
      }),
      addBullets: normalized.addBullets.filter((b, idx) => {
        const key = `${b.jobId ?? "job"}-${idx}`;
        return suggestionChoices.bullets[key] !== "skip";
      }),
    };

    return (
      <div className="mt-2 space-y-3">
        {questions.length > 0 && (
          <div className="space-y-1">
            <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Clarifying questions</div>
            <ul className="list-disc space-y-1 pl-4 text-sm">
              {questions.map((q, idx) => (
                <li key={idx} className="text-foreground">
                  {q}
                </li>
              ))}
            </ul>
            <div className="text-[11px] text-muted-foreground">Answer these in chat to refine suggestions.</div>
          </div>
        )}
        {hasCategories && (
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Suggested categories</div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    applySuggestion({ addCategories: filteredNormalized.addCategories });
                    clearSuggestionChoices();
                  }}
                  disabled={filteredNormalized.addCategories.length === 0}
                >
                  Add categories
                </Button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {normalized.addCategories.map((cat, idx) => {
                const catKey = cat.id ?? cat.name ?? `cat-${idx}`;
                const choice = suggestionChoices.categories[catKey];
                const added = choice === "add";
                const skipped = choice === "skip";
                return (
                  <div key={catKey} className="flex items-center gap-1">
                    <Badge
                      variant="outline"
                      className={`flex items-center gap-1 border-amber-400 text-amber-700 ${
                        skipped ? "opacity-60" : ""
                      }`}
                    >
                      <span>{cat.name?.trim() || cat.id || "New category"}</span>
                      <span className="text-[10px] text-amber-600">(new category)</span>
                    </Badge>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => applySingle({ addCategories: [cat] }, { type: "categories", id: catKey })}
                      className={`h-7 w-7 ${added ? "text-emerald-700 bg-emerald-50" : "text-emerald-600"}`}
                      aria-label="Add category"
                    >
                      <Check className="h-4 w-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => setChoice("categories", catKey, "skip")}
                      className={`h-7 w-7 ${skipped ? "text-red-700 bg-red-50" : "text-red-600"}`}
                      aria-label="Skip category"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
        {hasSkills && (
          <div className="space-y-1">
            <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Suggested skills</div>
            <div className="flex flex-wrap gap-2">
              {normalized.addSkills.map((skill, idx) => {
                const skillKey = `${skill.categoryId ?? "unknown"}-${skill.name}-${idx}`;
                const choice = suggestionChoices.skills[skillKey];
                const added = choice === "add";
                const skipped = choice === "skip";
                return (
                  <div key={skillKey} className="flex items-center gap-1">
                    <Badge
                      variant="outline"
                      className={`flex items-center gap-1 ${skipped ? "opacity-60" : ""}`}
                      style={getSkillBadgeStyle(skill.name)}
                    >
                      {skill.name}
                      {skill.categoryId && <span className="text-[10px] text-muted-foreground">({skill.categoryId})</span>}
                    </Badge>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => applySingle({ addSkills: [skill] }, { type: "skills", id: skillKey })}
                      className={`h-7 w-7 ${added ? "text-emerald-700 bg-emerald-50" : "text-emerald-600"}`}
                      aria-label="Add skill"
                    >
                      <Check className="h-4 w-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => setChoice("skills", skillKey, "skip")}
                      className={`h-7 w-7 ${skipped ? "text-red-700 bg-red-50" : "text-red-600"}`}
                      aria-label="Skip skill"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
        {hasBullets && (
          <div className="space-y-1">
            <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Suggested bullets</div>
            <div className="space-y-2">
              {normalized.addBullets.map((b, idx) => {
                const bulletKey = `${b.jobId ?? "job"}-${idx}`;
                const choice = suggestionChoices.bullets[bulletKey];
                const added = choice === "add";
                const skipped = choice === "skip";
                return (
                  <div
                    key={bulletKey}
                    className={`rounded-md border border-dashed border-border bg-muted/30 p-2 text-xs flex flex-col gap-2 ${
                      skipped ? "opacity-80" : ""
                    }`}
                  >
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <div className="font-medium">{b.text}</div>
                        <div className="text-[11px] text-muted-foreground">jobId: {b.jobId ?? "n/a"}</div>
                        {b.skills.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {b.skills.map((s) => (
                              <Badge key={s} variant="outline" className="flex items-center gap-1" style={getSkillBadgeStyle(s)}>
                                {s}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="flex gap-1">
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => applySingle({ addBullets: [b] }, { type: "bullets", id: bulletKey })}
                          className={`h-7 w-7 ${added ? "text-emerald-700 bg-emerald-50" : "text-emerald-600"}`}
                          aria-label="Add bullet"
                        >
                          <Check className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => setChoice("bullets", bulletKey, "skip")}
                          className={`h-7 w-7 ${skipped ? "text-red-700 bg-red-50" : "text-red-600"}`}
                          aria-label="Skip bullet"
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
        {hasNote && (
          <div className="space-y-1">
            <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Job note</div>
            <div className="rounded-md border border-dashed border-border bg-muted/40 p-2 text-xs leading-relaxed">
              {normalized.jobNote}
            </div>
          </div>
        )}
        {normalized.raw && (
          <details className="rounded-md border border-dashed border-border bg-background p-2 text-[11px]" open={!hasStructured}>
            <summary className="cursor-pointer text-[10px] uppercase tracking-wide text-muted-foreground">
              Raw response
            </summary>
            <pre className="whitespace-pre-wrap break-words mt-1">
              {JSON.stringify(normalized.raw ?? suggestionData, null, 2)}
            </pre>
          </details>
        )}
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" onClick={() => applySuggestion(suggestionData)} disabled={!hasStructured}>
            Apply suggestion
          </Button>
        </div>
      </div>
    );
  };

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div className="relative min-h-screen">
      <div className="pointer-events-none fixed inset-0 z-0">
        <DotGrid
          dotSize={4}
          gap={15}
          baseColor="#f5f1e6"
          activeColor="#e8e0cf"
          darkBaseColor="#1f2933"
          darkActiveColor="#3a4450"
          proximity={100}
          shockRadius={180}
          shockStrength={1.5}
          resistance={1100}
          returnDuration={2}
        />
      </div>
      <div className={`relative z-10 space-y-6 transition-all duration-200 ${chatOpen ? "md:pr-[340px]" : ""}`}>
        <header
          className={`sticky top-2 z-30 flex items-start justify-between gap-4 bg-background/80 backdrop-blur px-3 py-2 transition-all ${
            scrolled
              ? "rounded-full mt-2 max-w-5xl w-[94%] mx-auto border border-border shadow-sm"
              : "w-full max-w-none border-b border-border rounded-full"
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
            <Button variant="ghost" size="icon" onClick={handleSave} disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              <span className="sr-only">Save</span>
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
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Skills</CardTitle>
              <Button variant="ghost" size="icon" onClick={() => setCategoryModalOpen(true)} aria-label="Add category">
                <Plus className="h-4 w-4" />
              </Button>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              {fullSnapshot.categories.map((category) => {
                const categoryHighlighted = highlightState.categoryIds.has(category.id);
                const categoryColor = getCategoryColor(category.name);
                return (
                  <div
                    key={category.id}
                    className="space-y-2 rounded-md border bg-background/60 p-3 shadow-sm"
                    style={{ borderColor: categoryColor }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className="relative">
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Change color for ${category.name}`}
                            onClick={() =>
                              setCategoryColorPicker((prev) => (prev === category.name ? null : category.name))
                            }
                            className="h-6 w-6 rounded-full border border-border p-0"
                            style={{ backgroundColor: categoryColor }}
                          />
                          {categoryColorPicker === category.name && (
                            <div className="absolute right-0 mt-2 flex flex-wrap gap-2 rounded-md border bg-background p-2 shadow-md z-10">
                              {CATEGORY_COLORS.map((color) => (
                                <button
                                  key={color}
                                  aria-label={`Set ${category.name} color ${color}`}
                                  className="h-6 w-6 rounded-full border border-border"
                                  style={{ backgroundColor: color }}
                                  onClick={() => setCategoryColor(category.name, color)}
                                />
                              ))}
                            </div>
                          )}
                        </div>
                        <div
                          className={`flex items-center gap-2 rounded-full border border-dashed border-border bg-muted/60 px-3 py-1 text-sm font-semibold leading-tight ${
                            categoryHighlighted ? "text-amber-700" : "text-foreground"
                          }`}
                        >
                          <span>{formatSkillLabel(category.name)}</span>
                          {categoryHighlighted && <span className="ml-2 text-[10px] text-amber-600">(new)</span>}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove ${category.name}`}
                          onClick={() => handleRemoveCategory(category.name)}
                          className="h-7 w-7 rounded-full"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {category.skills.map((skill: string) => {
                        const skillKey = `${category.id}::${skill}`;
                        const highlighted =
                          categoryHighlighted || highlightState.skillKeys.has(skillKey);
                        return (
                          <Badge
                            key={skill}
                            variant="outline"
                            className={`flex items-center gap-1 pr-0 ${highlighted ? "ring-2 ring-amber-500" : ""}`}
                            style={getSkillBadgeStyle(skill)}
                          >
                            <span>{formatSkillLabel(skill)}</span>
                            {highlighted && <span className="text-[10px] text-amber-700">new</span>}
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Remove ${skill}`}
                              onClick={() => handleRemoveSkillFromCategory(category.name, skill)}
                              className="h-5 w-5 p-0 hover:bg-transparent"
                            >
                              <X className="h-3 w-3" />
                            </Button>
                          </Badge>
                        );
                      })}
                      <div className="flex items-center gap-2">
                        {categorySkillAdder[category.name] !== undefined && (
                          <div className="flex items-center gap-2 rounded-full border border-dashed border-border px-3 py-1.5 shadow-sm bg-background">
                            <Input
                              placeholder="Add skill"
                              value={categorySkillAdder[category.name] ?? ""}
                              onChange={(e) =>
                                setCategorySkillAdder((prev) => ({ ...prev, [category.name]: e.target.value }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  handleAddSkillsToCategory(category.name, [categorySkillAdder[category.name] ?? ""]);
                                }
                                if (e.key === "Escape") {
                                  setCategorySkillAdder((prev) => ({ ...prev, [category.name]: undefined }));
                                }
                              }}
                              className="h-8 w-40 border-0 px-0 text-sm shadow-none focus-visible:ring-0"
                            />
                            <Button
                              size="icon"
                              variant="secondary"
                              onClick={() => handleAddSkillsToCategory(category.name, [categorySkillAdder[category.name] ?? ""])}
                              disabled={!categorySkillAdder[category.name]?.trim()}
                              className="h-8 w-8 rounded-full"
                            >
                              <Plus className="h-4 w-4" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              aria-label="Cancel adding skill"
                              onClick={() =>
                                setCategorySkillAdder((prev) => {
                                  const next = { ...prev };
                                  delete next[category.name];
                                  return next;
                                })
                              }
                              className="h-8 w-8 rounded-full"
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          </div>
                        )}
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Add skill to ${category.name}`}
                          onClick={() =>
                            setCategorySkillAdder((prev) => {
                              const next = { ...prev };
                              if (next[category.name] !== undefined) {
                                delete next[category.name];
                              } else {
                                next[category.name] = "";
                              }
                              return next;
                            })
                          }
                          className="h-8 w-8 rounded-full"
                        >
                          <Plus className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Jobs</CardTitle>
              <Button variant="ghost" size="icon" onClick={() => setJobModalOpen(true)} aria-label="Add job">
                <Plus className="h-4 w-4" />
              </Button>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {(fullSnapshot.jobs ?? []).map((job: any, idx: number) => (
                <div key={idx} className="space-y-2 border-b border-dashed border-border pb-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-medium">
                        {job.title} — {job.company}
                      </div>
                      <div className="text-muted-foreground text-xs">{job.timeframe}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button variant="ghost" size="icon" onClick={() => toggleJob(idx)} aria-label="Toggle bullets">
                        {openJobs[idx] ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Remove job ${job.title ?? idx}`}
                        onClick={() => handleRemoveJob(job.id ?? String(idx), idx)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                  {openJobs[idx] && (
                    <div className="space-y-3">
                      {(job.bullets ?? []).map((b: any, bIdx: number) => {
                        const jobKey = job.id ?? String(idx);
                        const bulletKey = b.id ?? String(bIdx);
                        const bulletHighlighted = b.id && highlightState.bulletIds.has(b.id);
                        const existingBulletSkills = b.skills ?? [];
                        const availableForBullet = allSkills.filter(
                          (s) => !existingBulletSkills.some((ebs: string) => ebs.toLowerCase() === s.toLowerCase())
                        );
                        const selectedSkill = (bulletSkillAdder[bulletKey] ?? "").trim();
                        return (
                          <div
                            key={b.id ?? bIdx}
                            className={`rounded-md border border-border bg-background/80 p-3 text-sm shadow-sm ${
                              bulletHighlighted ? "border-amber-400 bg-amber-50 shadow-md" : ""
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <Textarea
                                aria-label="Edit bullet text"
                                value={bulletTextDrafts[bulletKey] ?? b.text ?? ""}
                                onChange={(e) => handleUpdateBulletText(jobKey, bulletKey, e.target.value)}
                                rows={2}
                                className="flex-1 min-h-[64px] resize-none text-sm"
                              />
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label="Remove bullet"
                                onClick={() => handleRemoveBullet(jobKey, bulletKey)}
                                className="h-7 w-7 rounded-full"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                            {b.skills && (
                              <div className="flex flex-wrap gap-2 mt-1">
                                {b.skills.map((s: string) => (
                                  <Badge key={s} variant="outline" style={getSkillBadgeStyle(s)} className="pr-0">
                                    {formatSkillLabel(s)}
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      aria-label={`Remove skill ${s}`}
                                      onClick={() => handleRemoveSkillFromBullet(jobKey, bulletKey, s)}
                                      className="h-5 w-5 p-0 hover:bg-transparent"
                                    >
                                      <X className="h-3 w-3" />
                                    </Button>
                                  </Badge>
                                ))}
                              </div>
                            )}
                            {bulletHighlighted && <div className="text-[10px] text-amber-700 mt-1">AI suggested</div>}
                            <div className="mt-2 flex flex-wrap items-center gap-2">
                              {availableForBullet.length > 0 ? (
                                bulletSkillAdder[bulletKey] !== undefined ? (
                                  <div className="flex items-center gap-2 rounded-full border border-dashed border-border px-3 py-1.5 shadow-sm bg-background">
                                    <Input
                                      aria-label="Select or type a skill"
                                      list={`skill-options-${jobKey}-${bulletKey}`}
                                      value={bulletSkillAdder[bulletKey] ?? ""}
                                      onChange={(e) =>
                                        setBulletSkillAdder((prev) => ({ ...prev, [bulletKey]: e.target.value }))
                                      }
                                      placeholder="Add skill..."
                                      className="h-8 min-w-[180px] rounded-full border-0 px-2 text-sm shadow-none focus-visible:ring-0"
                                    />
                                    <datalist id={`skill-options-${jobKey}-${bulletKey}`}>
                                      {availableForBullet.map((skill) => (
                                        <option key={`${bulletKey}-${skill}`} value={skill} />
                                      ))}
                                    </datalist>
                                    <Button
                                      size="icon"
                                      variant="secondary"
                                      onClick={() => handleAddBulletSkills(jobKey, bulletKey, [selectedSkill])}
                                      disabled={!selectedSkill}
                                      className="h-8 w-8 rounded-full"
                                    >
                                      <Plus className="h-4 w-4" />
                                    </Button>
                                    <Button
                                      size="icon"
                                      variant="ghost"
                                      aria-label="Cancel add bullet skill"
                                      onClick={() =>
                                        setBulletSkillAdder((prev) => {
                                          const next = { ...prev };
                                          delete next[bulletKey];
                                          return next;
                                        })
                                      }
                                      className="h-8 w-8 rounded-full"
                                    >
                                      <X className="h-4 w-4" />
                                    </Button>
                                  </div>
                                ) : (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() =>
                                      setBulletSkillAdder((prev) => ({
                                        ...prev,
                                        [bulletKey]: "",
                                      }))
                                    }
                                    aria-label="Add skill to bullet"
                                    className="flex items-center gap-2 rounded-full border border-dashed border-border bg-muted/60 px-3 py-1 text-xs shadow-sm"
                                  >
                                    <Plus className="h-4 w-4" />
                                    <span>Add skill</span>
                                  </Button>
                                )
                              ) : (
                                <div className="text-[11px] text-muted-foreground">
                                  No skills available; add skills in the Skills section first.
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                      <div className="flex justify-center">
                        <Button
                          variant="secondary"
                          size="icon"
                          onClick={() => openBulletModalForJob(job.id ?? String(idx), idx)}
                          aria-label="Add bullet"
                        >
                          <Plus className="h-4 w-4" />
                        </Button>
                      </div>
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
        <Dialog open={categoryModalOpen} onOpenChange={setCategoryModalOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add skill category</DialogTitle>
              <DialogDescription>Provide a category name and optional comma-separated skills.</DialogDescription>
            </DialogHeader>
            <div className="grid gap-3">
              <Input
                placeholder="Category name"
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
              />
              <Input
                placeholder="Skills (comma separated)"
                value={newCategorySkills}
                onChange={(e) => setNewCategorySkills(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setCategoryModalOpen(false)}>
                Cancel
              </Button>
              <Button onClick={submitAddCategory} disabled={!newCategoryName.trim()}>
                Add category
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={jobModalOpen} onOpenChange={setJobModalOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add job</DialogTitle>
              <DialogDescription>Enter the role details to add a new job.</DialogDescription>
            </DialogHeader>
            <div className="grid gap-3">
              <Input
                placeholder="Title"
                value={newJobForm.title}
                onChange={(e) => setNewJobForm((prev) => ({ ...prev, title: e.target.value }))}
              />
              <Input
                placeholder="Company"
                value={newJobForm.company}
                onChange={(e) => setNewJobForm((prev) => ({ ...prev, company: e.target.value }))}
              />
              <Input
                placeholder="Timeframe (e.g. 2022–Present)"
                value={newJobForm.timeframe}
                onChange={(e) => setNewJobForm((prev) => ({ ...prev, timeframe: e.target.value }))}
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setJobModalOpen(false)}>
                Cancel
              </Button>
              <Button onClick={submitAddJob} disabled={!newJobForm.title.trim() || !newJobForm.company.trim()}>
                Add job
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={Boolean(bulletModalJobId)} onOpenChange={(open) => setBulletModalJobId(open ? bulletModalJobId : null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add bullet</DialogTitle>
              <DialogDescription>
                {activeBulletJob ? `${activeBulletJob.title} — ${activeBulletJob.company}` : "Select a job to add a bullet."}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <Textarea
                placeholder="What did you accomplish?"
                value={bulletForm.text}
                onChange={(e) =>
                  setJobBulletInputs((prev) => ({
                    ...prev,
                    [bulletModalJobId ?? ""]: { ...(prev[bulletModalJobId ?? ""] ?? { skills: "" }), text: e.target.value },
                  }))
                }
                rows={4}
              />
              {allSkills.length > 0 ? (
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">Tag with skills (existing only)</label>
                  <select
                    multiple
                    value={parseSkillInput(bulletForm.skills)}
                    onChange={(e) => {
                      const selected = Array.from(e.target.selectedOptions).map((opt) => opt.value);
                      setJobBulletInputs((prev) => ({
                        ...prev,
                        [bulletModalJobId ?? ""]: { ...(prev[bulletModalJobId ?? ""] ?? { text: "" }), skills: selected.join(", ") },
                      }));
                    }}
                    className="h-32 w-full rounded-md border border-border bg-background px-2 text-sm"
                    aria-label="Select skills for this bullet"
                  >
                    {allSkills.map((skill) => (
                      <option key={`modal-${skill}`} value={skill}>
                        {skill}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-muted-foreground">Hold Ctrl/Cmd to select multiple.</p>
                </div>
              ) : (
                <div className="text-[11px] text-muted-foreground">
                  No skills available. Add skills in the Skills section first.
                </div>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setBulletModalJobId(null)}>
                Cancel
              </Button>
              <Button
                onClick={submitAddBullet}
                disabled={!bulletModalJobId || !jobBulletInputs[bulletModalJobId]?.text?.trim()}
              >
                Add bullet
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <Sheet open={chatOpen} onOpenChange={setChatOpen} modal={false}>
          <SheetContent
            side="right"
            className="w-full sm:max-w-md"
            hideOverlay
            onInteractOutside={(event) => {
              // Keep chat open while allowing interactions elsewhere on the page
              event.preventDefault();
            }}
          >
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
                    {m.suggestionData && renderSuggestionDetails(m.suggestionData)}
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
                <form onSubmit={sendChat} className="flex flex-col gap-2">
                  <Textarea
                    placeholder="Ask the assistant..."
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyDown={handleChatKeyDown}
                    className="text-sm"
                    rows={3}
                  />
                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="ghost" onClick={() => setChatOpen(false)}>
                      Close
                    </Button>
                    <Button type="submit" disabled={chatLoading || !chatInput.trim()}>
                      {chatLoading ? "Sending..." : "Send"}
                    </Button>
                  </div>
                </form>
              </div>
            </div>
          </SheetContent>
        </Sheet>
      </div>
    </div>
  );
}

