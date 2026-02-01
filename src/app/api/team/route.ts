import { NextResponse } from "next/server";
import { getPool } from "@/lib/db";

export async function GET() {
  try {
    const pool = getPool();

    const { rows } = await pool.query(
      `
      select id, name, role
      from users
      where is_active = true
      order by
        case role
          when 'admin' then 0
          when 'lead' then 1
          else 2
        end,
        name asc
      `
    );

    return NextResponse.json({ ok: true, team: rows });
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message ?? "Unknown error" },
      { status: 500 }
    );
  }
}
