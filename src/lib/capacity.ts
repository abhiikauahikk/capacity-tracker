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
  internal_done: boolean;
  external_done: boolean;
  calling_done: boolean;
  followup_calling_done: boolean;
  resourcing_done: boolean;
  third_round_calling_done: boolean;
};

export type CapacityWeights = {
  prio_dd: number;
  prio_strategy: number;
  prio_lop: number;

  status_paused: number;

  calls_div: number;
  calls_cap: number;
  companies_div: number;
  companies_cap: number;

  mix_calls: number;
  mix_companies: number;

  coverage_full: number;
  coverage_medium: number;
  coverage_light: number;
  coverage_none: number;

  external_mult: number;

  age_grace_days: number;
  age_per_day: number;
  age_cap: number;

  progress_relief: number;

  base: number;

  cap_t1: number;
  cap_t2: number;
  cap_t3: number;
  cap_t4: number;
};

export const DEFAULT_WEIGHTS: CapacityWeights = {
  prio_dd: 1.6,
  prio_strategy: 1.2,
  prio_lop: 0.9,

  status_paused: 0.45,

  calls_div: 10,
  calls_cap: 3.0,
  companies_div: 25,
  companies_cap: 4.0,

  mix_calls: 0.55,
  mix_companies: 0.45,

  coverage_full: 0.75,
  coverage_medium: 1.0,
  coverage_light: 1.18,
  coverage_none: 1.35,

  external_mult: 1.22,

  age_grace_days: 2,
  age_per_day: 0.04,
  age_cap: 1.25,

  progress_relief: 0.35,

  base: 1.05,

  cap_t1: 3,
  cap_t2: 6,
  cap_t3: 9,
  cap_t4: 12,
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

export function workstreamPoints(w: WorkstreamForCapacity, cfg: CapacityWeights = DEFAULT_WEIGHTS) {
  const prio =
    w.project_type === "dd"
      ? cfg.prio_dd
      : w.project_type === "strategy"
      ? cfg.prio_strategy
      : cfg.prio_lop;

  const statusW = w.workstream_status === "paused" ? cfg.status_paused : 1.0;

  const callsFactor = clamp(w.expected_calls / cfg.calls_div, 0, cfg.calls_cap);
  const companiesFactor = clamp(w.companies / cfg.companies_div, 0, cfg.companies_cap);
  const workload = cfg.mix_calls * callsFactor + cfg.mix_companies * companiesFactor;

  const coverageM =
    w.internal_coverage === "full"
      ? cfg.coverage_full
      : w.internal_coverage === "medium"
      ? cfg.coverage_medium
      : w.internal_coverage === "light"
      ? cfg.coverage_light
      : cfg.coverage_none;

  const externalM = w.external_needed ? cfg.external_mult : 1.0;

  const age = daysOld(w.start_date);
  const ageM =
    age <= cfg.age_grace_days
      ? 1.0
      : clamp(1.0 + cfg.age_per_day * (age - cfg.age_grace_days), 1.0, cfg.age_cap);

  const done = progressPctDone(w);
  const progressM = 1.0 - cfg.progress_relief * done;

  return cfg.base * prio * statusW * (1 + workload) * coverageM * externalM * ageM * progressM;
}

export function capacityFromScore(score: number, cfg: CapacityWeights = DEFAULT_WEIGHTS) {
  if (score <= cfg.cap_t1) return 1;
  if (score <= cfg.cap_t2) return 2;
  if (score <= cfg.cap_t3) return 3;
  if (score <= cfg.cap_t4) return 4;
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
