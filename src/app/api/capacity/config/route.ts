import { NextResponse } from "next/server";
import { getPool } from "@/lib/db";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  try {
    const pool = getPool();
    const res = await pool.query(`select id, weights from capacity_config where id = 1`);
    const row = res.rows?.[0];

    // If none exists, return empty (UI can still function using lib defaults)
    return NextResponse.json({
      ok: true,
      config: row ? row : { id: 1, weights: null },
    });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message ?? "Unknown error" }, { status: 500 });
  }
}
