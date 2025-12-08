export type SourceJob = {
  id?: string;
  bullets?: Array<{ id?: string }>;
  [key: string]: any;
};

type SnapshotMeta = {
  jobIndexById?: Record<string, number>;
  bulletIndexById?: Record<string, { jobId: string; bulletIndex: number }>;
};

/**
 * Resolve a job index from a given jobId, supporting snapshot-generated IDs.
 */
export const resolveJobIndex = (
  jobId: string,
  jobs: SourceJob[],
  jobIndexById?: Record<string, number>
): number => {
  const directIndex = jobs.findIndex((job, idx) => job.id === jobId || String(idx) === jobId);
  if (directIndex !== -1) return directIndex;
  if (jobIndexById && typeof jobIndexById[jobId] === "number") {
    return jobIndexById[jobId]!;
  }
  return -1;
};

/**
 * Resolve both job and bullet indices, handling snapshot-generated IDs and fallbacks.
 */
export const resolveBulletLocation = (
  jobId: string,
  bulletId: string,
  jobs: SourceJob[],
  meta?: SnapshotMeta
): { jobIndex: number; bulletIndex: number } => {
  const safeJobs = Array.isArray(jobs) ? jobs : [];

  // Try direct match on the provided jobId first.
  const initialJobIndex = resolveJobIndex(jobId, safeJobs, meta?.jobIndexById);
  if (initialJobIndex !== -1) {
    const bullets = safeJobs[initialJobIndex].bullets ?? [];
    const bulletIndex = bullets.findIndex((b, idx) => b.id === bulletId || String(idx) === bulletId);
    if (bulletIndex !== -1) {
      return { jobIndex: initialJobIndex, bulletIndex };
    }
  }

  // If the bullet was generated from a snapshot, use the snapshot meta to find it.
  const fromMeta = meta?.bulletIndexById?.[bulletId];
  if (fromMeta) {
    const metaJobIndex = resolveJobIndex(fromMeta.jobId, safeJobs, meta?.jobIndexById);
    if (metaJobIndex !== -1) {
      const bullets = safeJobs[metaJobIndex].bullets ?? [];
      if (bullets[fromMeta.bulletIndex]) {
        return { jobIndex: metaJobIndex, bulletIndex: fromMeta.bulletIndex };
      }
    }
  }

  // Last resort: scan all jobs for the bulletId.
  for (let j = 0; j < safeJobs.length; j++) {
    const bullets = safeJobs[j].bullets ?? [];
    const bulletIndex = bullets.findIndex((b, idx) => b.id === bulletId || String(idx) === bulletId);
    if (bulletIndex !== -1) {
      return { jobIndex: j, bulletIndex };
    }
  }

  return { jobIndex: -1, bulletIndex: -1 };
};
