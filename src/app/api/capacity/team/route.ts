import { NextResponse } from "next/server";
import { getPool } from "@/lib/db";
import { capacityFromScore, labelForCapacity, workstreamPoints } from "@/lib/capacity";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  try {
    const pool = getPool();

    // Pull weights from DB if present; if not, lib defaults will still work
    const cfgRes = await pool.query(`select weights from capacity_config where id = 1`);
    const cfg = (cfgRes.rows?.[0]?.weights ?? null) as any;

    const usersRes = await pool.query(
      `select id, name, role from users where is_active = true order by name asc`
    );

    const wsRes = await pool.query(`
      select
        w.assigned_to as user_id,
        w.status as workstream_status,
        w.expected_calls,
        w.companies,
        w.internal_coverage,
        w.external_needed,
        w.start_date,
        w.internal_done,
        w.external_done,
        w.calling_done,
        w.followup_calling_done,
        w.resourcing_done,
        w.third_round_calling_done,
        p.id as project_id,
        p.project_type,
        p.status as project_status
      from workstreams w
      join projects p on p.id = w.project_id
      where
        w.status in ('active','paused')
        and p.status != 'archived'
    `);

    const byUser: Record<string, any[]> = {};
    for (const r of wsRes.rows) (byUser[r.user_id] ||= []).push(r);

    const team = usersRes.rows.map((u: any) => {
      const list = byUser[u.id] ?? [];

      let score = 0;
      let active_count = 0;
      let paused_count = 0;
      const activeProjectIds = new Set<string>();

      for (const w of list) {
        if (w.workstream_status === "active") active_count++;
        if (w.workstream_status === "paused") paused_count++;

        if (w.project_status === "active") activeProjectIds.add(String(w.project_id));

        score += workstreamPoints({
  project_type: w.project_type,
  workstream_status: w.workstream_status,
  expected_calls: Number(w.expected_calls ?? 0),
  companies: Number(w.companies ?? 0),
  internal_coverage: w.internal_coverage,
  external_needed: Boolean(w.external_needed),
  start_date: w.start_date,
  internal_done: Boolean(w.internal_done),
  external_done: Boolean(w.external_done),
  calling_done: Boolean(w.calling_done),
  followup_calling_done: Boolean(w.followup_calling_done),
  resourcing_done: Boolean(w.resourcing_done),
  third_round_calling_done: Boolean(w.third_round_calling_done),
} as any);

      }

      const cap = capacityFromScore(score)
;
      return {
        id: u.id,
        name: u.name,
        role: u.role,
        score: Number(score.toFixed(2)),
        capacity: cap,
        label: labelForCapacity(cap),
        active_count,
        paused_count,
        active_projects: activeProjectIds.size,
      };
    });

    team.sort((a: any, b: any) => (b.capacity - a.capacity) || (b.score - a.score));

    return NextResponse.json({ ok: true, team });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message ?? "Unknown error" }, { status: 500 });
  }
}
