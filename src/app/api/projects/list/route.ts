import { NextResponse } from "next/server";
import { getPool } from "@/lib/db";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  try {
    const pool = getPool();
    const res = await pool.query(
      `
      select id, name, project_type, status, start_date
      from projects
      where status != 'archived'
      order by
        case project_type
          when 'dd' then 0
          when 'strategy' then 1
          else 2
        end,
        start_date desc
      `
    );

    return NextResponse.json({ ok: true, projects: res.rows });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message ?? "Unknown error" }, { status: 500 });
  }
}
