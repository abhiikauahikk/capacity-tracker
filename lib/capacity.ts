export type ProjectType = "dd" | "strategy" | "lop";
export type Coverage = "full" | "medium" | "light" | "none";
export type WsStatus = "active" | "paused";

export type WorkstreamForCapacity = {
  project_type: ProjectType;
  workstream_status: WsStatus;
  expected_calls: number;
  companies: number;
  internal_coverage: Coverage;
  external_needed: boolean;
  start_date: string; // ISO
  // progress flags
  internal_done: boolean;
  external_done: boolean;
  calling_done: boolean;
  followup_calling_done: boolean;
  resourcing_done: boolean;
  third_round_calling_done: boolean;
};

function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, n));
}

function daysOld(startIso: string) {
  const start = new Date(startIso);
  const today = new Date();
  const a = new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime();
  const b = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  return Math.max(0, Math.round((b - a) / (1000 * 60 * 60 * 24)));
}

function progressPctDone(w: WorkstreamForCapacity) {
  const flags = [
    w.internal_done,
    w.external_done,
    w.calling_done,
    w.followup_calling_done,
    w.resourcing_done,
    w.third_round_calling_done,
  ];
  return flags.filter(Boolean).length / flags.length; // 0..1
}

/**
 * Core: produces a "workload points" score per workstream.
 * Higher = more capacity consumed.
 */
export function workstreamPoints(w: WorkstreamForCapacity) {
  // Priority weight
  const prio =
    w.project_type === "dd" ? 1.6 : w.project_type === "strategy" ? 1.2 : 0.9;

  // Status weight (paused still costs some mental load)
  const statusW = w.workstream_status === "paused" ? 0.45 : 1.0;

  // Workload based on calls + companies
  // - Calls scale: 10 calls ~ 1.0, capped
  // - Companies scale: 25 companies ~ 1.0, capped
  const callsFactor = clamp(w.expected_calls / 10, 0, 3.0);
  const companiesFactor = clamp(w.companies / 25, 0, 4.0);
  const workload = 0.55 * callsFactor + 0.45 * companiesFactor; // 0.. ~3.55

  // Internal coverage modifier
  const coverageM =
    w.internal_coverage === "full"
      ? 0.75
      : w.internal_coverage === "medium"
      ? 1.0
      : w.internal_coverage === "light"
      ? 1.18
      : 1.35; // none

  // External recruitment is harder
  const externalM = w.external_needed ? 1.22 : 1.0;

  // Aging (if something is dragging, it consumes more)
  // after day 2, add +4%/day up to +25%
  const age = daysOld(w.start_date);
  const ageM = age <= 2 ? 1.0 : clamp(1.0 + 0.04 * (age - 2), 1.0, 1.25);

  // Progress relief: as checklist gets done, it should free space
  // up to 35% reduction
  const done = progressPctDone(w);
  const progressM = 1.0 - 0.35 * done; // 1.0 -> 0.65

  // Base unit so typical “medium” WS isn’t too small
  const base = 1.05;

  const points = base * prio * statusW * (1 + workload) * coverageM * externalM * ageM * progressM;
  return points;
}

export function capacityFromScore(score: number) {
  // Map score -> 1..5
  // These thresholds are tunable later.
  if (score <= 3) return 1;
  if (score <= 6) return 2;
  if (score <= 9) return 3;
  if (score <= 12) return 4;
  return 5;
}

export function labelForCapacity(cap: number) {
  switch (cap) {
    case 1:
      return "Open (take work)";
    case 2:
      return "Good (take work)";
    case 3:
      return "Busy (be selective)";
    case 4:
      return "Near limit";
    case 5:
      return "Overloaded";
    default:
      return "Unknown";
  }
}
