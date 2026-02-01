import { NextResponse } from "next/server";
import { getPool } from "@/lib/db";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const user_id = String(url.searchParams.get("id") ?? "").trim();
    const days = Math.min(30, Math.max(3, Number(url.searchParams.get("days") ?? 7)));

    if (!user_id) return NextResponse.json({ ok: false, error: "id required" }, { status: 400 });

    const pool = getPool();
    const res = await pool.query(
      `
      select snapshot_date, score, capacity, active_count, paused_count, active_projects
      from capacity_daily_snapshots
      where user_id = $1
        and snapshot_date >= (current_date - ($2::int - 1))
      order by snapshot_date asc
      `,
      [user_id, days]
    );

    return NextResponse.json({ ok: true, points: res.rows });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message ?? "Unknown error" }, { status: 500 });
  }
}
