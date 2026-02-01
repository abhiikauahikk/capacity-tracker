import { NextResponse } from "next/server";
import { getPool } from "@/lib/db";
import {
  capacityFromScore,
  labelForCapacity,
  workstreamPoints,
  type WorkstreamForCapacity,
} from "@/lib/capacity";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const project_type = String(body?.project_type ?? "dd"); // dd | strategy | lop
    const expected_calls = Number(body?.expected_calls ?? 10);
    const companies = Number(body?.companies ?? 20);
    const internal_coverage = String(body?.internal_coverage ?? "light");
    const external_needed = Boolean(body?.external_needed ?? true);

    const pool = getPool();

    // Load team + current workload
    const teamRes = await pool.query(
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

    // Candidate workstream we’re deciding who should get next
    const candidate: WorkstreamForCapacity = {
      project_type: project_type as any,
      workstream_status: "active",
      expected_calls,
      companies,
      internal_coverage: internal_coverage as any,
      external_needed,
      start_date: new Date().toISOString(),
      internal_done: false,
      external_done: false,
      calling_done: false,
      followup_calling_done: false,
      resourcing_done: false,
      third_round_calling_done: false,
    };

    // Score each person if they get this new workstream
    const scored = (teamRes.rows as any[]).map((u) => {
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
        } as any);
      }

      const newScore = baseScore + workstreamPoints(candidate as any);
      const newCap = capacityFromScore(newScore);
      const newLabel = labelForCapacity(newCap);

      return {
        id: u.id,
        name: u.name,
        role: u.role,
        baseScore: Number(baseScore.toFixed(2)),
        newScore: Number(newScore.toFixed(2)),
        newCapacity: newCap,
        newLabel,
      };
    });

    // Recommend lowest newScore / lowest cap first
    scored.sort((a, b) => a.newScore - b.newScore);

    return NextResponse.json({
      ok: true,
      candidate,
      recommendations: scored.slice(0, 5),
    });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message ?? "Unknown error" }, { status: 500 });
  }
}
