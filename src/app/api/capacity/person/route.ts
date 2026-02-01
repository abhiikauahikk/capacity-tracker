import { NextResponse } from "next/server";
import { getPool } from "@/lib/db";
import {
  capacityFromScore,
  labelForCapacity,
  workstreamPoints,
  DEFAULT_WEIGHTS,
  type CapacityWeights,
  type WorkstreamForCapacity,
} from "@/src/lib/capacity";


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
  return flags.filter(Boolean).length / flags.length;
}

function explainWorkstream(
  w: WorkstreamForCapacity & { project_name: string; workstream_name: string; angle_type: string },
  cfg: CapacityWeights
) {
  const bullets: string[] = [];

  // priority
  if (w.project_type === "dd") bullets.push("DD priority boosts load");
  if (w.project_type === "strategy") bullets.push("Strategy priority adds load");
  if (w.project_type === "lop") bullets.push("LOP is lighter than DD/Strategy");

  // external
  if (w.external_needed) bullets.push(`External recruiting adds difficulty (×${cfg.external_mult})`);

  // volume
  if (w.companies >= cfg.companies_div * 2) bullets.push(`High company list (${w.companies})`);
  if (w.expected_calls >= cfg.calls_div * 1.5) bullets.push(`High call target (${w.expected_calls})`);

  // coverage
  if (w.internal_coverage === "none") bullets.push("No internal coverage (harder)");
  if (w.internal_coverage === "light") bullets.push("Light internal coverage (harder)");

  // age
  const age = daysOld(w.start_date);
  if (age > cfg.age_grace_days) {
    const ageMult = clamp(1 + cfg.age_per_day * (age - cfg.age_grace_days), 1, cfg.age_cap);
    bullets.push(`Aging workstream (${age}d) increases load (≈×${ageMult.toFixed(2)})`);
  }

  // progress relief
  const done = progressPctDone(w);
  if (done >= 0.5) bullets.push("Good progress reduces load");
  else if (done === 0) bullets.push("No checklist progress yet (no relief)");

  // keep concise, max 4 bullets
  return bullets.slice(0, 4);
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get("id") || "";

    if (!userId) {
      return NextResponse.json({ ok: false, error: "id required" }, { status: 400 });
    }

    const pool = getPool();

    const cfgRes = await pool.query(`select weights from capacity_config where id = 1`);
    const cfg: CapacityWeights = (cfgRes.rows?.[0]?.weights ?? DEFAULT_WEIGHTS) as any;

    const userRes = await pool.query(
      `select id, name, role from users where id = $1 and is_active = true limit 1`,
      [userId]
    );
    const person = userRes.rows?.[0];
    if (!person) return NextResponse.json({ ok: false, error: "user not found" }, { status: 404 });

    const wsRes = await pool.query(
      `
      select
        w.id as workstream_id,
        w.name as workstream_name,
        w.angle_type,
        w.status as workstream_status,
        w.start_date,
        w.expected_calls,
        w.companies,
        w.internal_coverage,
        w.external_needed,
        w.internal_done,
        w.external_done,
        w.calling_done,
        w.followup_calling_done,
        w.resourcing_done,
        w.third_round_calling_done,
        p.name as project_name,
        p.project_type
      from workstreams w
      join projects p on p.id = w.project_id
      where
        w.assigned_to = $1
        and w.status in ('active','paused')
        and p.status != 'archived'
      `,
      [userId]
    );

    const scored = wsRes.rows.map((r: any) => {
      const ws: WorkstreamForCapacity & {
        project_name: string;
        workstream_name: string;
        angle_type: string;
      } = {
        project_type: r.project_type,
        workstream_status: r.workstream_status,
        expected_calls: Number(r.expected_calls ?? 0),
        companies: Number(r.companies ?? 0),
        internal_coverage: r.internal_coverage,
        external_needed: Boolean(r.external_needed),
        start_date: r.start_date,

        internal_done: Boolean(r.internal_done),
        external_done: Boolean(r.external_done),
        calling_done: Boolean(r.calling_done),
        followup_calling_done: Boolean(r.followup_calling_done),
        resourcing_done: Boolean(r.resourcing_done),
        third_round_calling_done: Boolean(r.third_round_calling_done),

        project_name: r.project_name,
        workstream_name: r.workstream_name,
        angle_type: r.angle_type,
      };

      const points = workstreamPoints(ws, cfg);
      const reasons = explainWorkstream(ws, cfg);

      return {
        workstream_id: r.workstream_id,
        project_name: r.project_name,
        project_type: r.project_type,
        workstream_name: r.workstream_name,
        angle_type: r.angle_type,
        status: r.workstream_status,
        start_date: r.start_date,

        expected_calls: Number(r.expected_calls ?? 0),
        companies: Number(r.companies ?? 0),
        internal_coverage: r.internal_coverage,
        external_needed: Boolean(r.external_needed),

        internal_done: Boolean(r.internal_done),
        external_done: Boolean(r.external_done),
        calling_done: Boolean(r.calling_done),
        followup_calling_done: Boolean(r.followup_calling_done),
        resourcing_done: Boolean(r.resourcing_done),
        third_round_calling_done: Boolean(r.third_round_calling_done),

        points: Number(points.toFixed(2)),
        reasons,
      };
    });

    const total = scored.reduce((a: number, b: any) => a + b.points, 0);
    scored.sort((a: any, b: any) => b.points - a.points);

    const cap = capacityFromScore(total, cfg);

    return NextResponse.json({
      ok: true,
      person,
      totalScore: Number(total.toFixed(2)),
      capacity: cap,
      label: labelForCapacity(cap),
      weights: cfg,
      workstreams: scored, // full list (for what-if)
      top: scored.slice(0, 6),
      allCount: scored.length,
    });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err?.message ?? "Unknown error" }, { status: 500 });
  }
}
