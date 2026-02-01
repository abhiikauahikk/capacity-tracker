import { NextResponse } from "next/server";
import { getPool } from "@/lib/db";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const assigned_to = url.searchParams.get("assigned_to");

    if (!assigned_to) {
      return NextResponse.json(
        { ok: false, error: "assigned_to query param is required" },
        { status: 400 }
      );
    }

    const pool = getPool();

    const { rows } = await pool.query(
      `
      select
        w.id as workstream_id,
        w.name as workstream_name,
        w.angle_type,
        w.status as workstream_status,
        w.start_date as workstream_start_date,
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

        p.id as project_id,
        p.name as project_name,
        p.project_type,
        p.status as project_status,
        p.start_date as project_start_date

      from workstreams w
      join projects p on p.id = w.project_id
      where
        w.assigned_to = $1
        and w.status in ('active','paused')
        and p.status != 'archived'
      order by
        case p.project_type
          when 'dd' then 0
          when 'strategy' then 1
          else 2
        end,
        -- "heaviest first" proxy: calls then companies
        w.expected_calls desc,
        w.companies desc,
        w.start_date asc
      `,
      [assigned_to]
    );

    return NextResponse.json({ ok: true, workstreams: rows });
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message ?? "Unknown error" },
      { status: 500 }
    );
  }
}
