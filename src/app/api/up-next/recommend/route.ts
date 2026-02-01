import { NextResponse } from "next/server";
import { getPool } from "@/lib/db";
import { capacityFromScore, labelForCapacity, workstreamPoints, type WorkstreamForCapacity } from "@/lib/capacity";


export async function POST(req: Request) {
  try {
    const body = await req.json();

    const newWork: WorkstreamForCapacity = {
      project_type: body.project_type, // "dd" | "strategy" | "lop"
      workstream_status: "active",
      expected_calls: Number(body.expected_calls ?? 0),
      companies: Number(body.companies ?? 0),
      internal_coverage: body.internal_coverage ?? "medium",
      external_needed: Boolean(body.external_needed ?? false),
      start_date: new Date().toISOString(),
      internal_done: false,
      external_done: false,
      calling_done: false,
      followup_calling_done: false,
      resourcing_done: false,
      third_round_calling_done: false,
    };

    const pool = getPool();

    const usersRes = await pool.query(
      `
      select id, name, role
      from users
      where is_active = true
      order by
        case role when 'admin' then 0 when 'lead' then 1 else 2 end,
        name asc
      `
    );

    const wsRes = await pool.query(
      `
      select
        w.assigned_to as user_id,
        p.project_type,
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
        w.third_round_calling_done

      from workstreams w
      join projects p on p.id = w.project_id
      where
        w.status in ('active','paused')
        and p.status != 'archived'
      `
    );

    const byUser: Record<string, any[]> = {};
    for (const r of wsRes.rows) (byUser[r.user_id] ||= []).push(r);

    const delta = workstreamPoints(newWork);

    const ranked = usersRes.rows.map((u: any) => {
      const list = byUser[u.id] ?? [];
      let baseScore = 0;

      for (const w of list) {
        baseScore += workstreamPoints({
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
        });
      }

      const newScore = baseScore + delta;
      const newCap = capacityFromScore(newScore);

      return {
        id: u.id,
        name: u.name,
        role: u.role,
        baseScore: Number(baseScore.toFixed(2)),
        delta: Number(delta.toFixed(2)),
        newScore: Number(newScore.toFixed(2)),
        newCapacity: newCap,
        label: labelForCapacity(newCap),
      };
    });

    ranked.sort((a: any, b: any) => a.newScore - b.newScore);

    return NextResponse.json({ ok: true, ranked });
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message ?? "Unknown error" },
      { status: 500 }
    );
  }
}
