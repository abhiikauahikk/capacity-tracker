import { NextResponse } from "next/server";
import { getPool } from "@/lib/db";
import crypto from "crypto";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function POST(req: Request) {
  try {
    const body = await req.json();

    const project_id = String(body?.project_id ?? "").trim();
    const name = String(body?.name ?? "").trim();
    const angle_type = String(body?.angle_type ?? "").trim();

    const status = String(body?.status ?? "active").trim();
    const assigned_to = String(body?.assigned_to ?? "").trim();

    const expected_calls = Number(body?.expected_calls ?? 0);
    const companies = Number(body?.companies ?? 0);

    const internal_coverage = String(body?.internal_coverage ?? "light").trim();
    const external_needed = Boolean(body?.external_needed ?? false);

    if (!project_id) return NextResponse.json({ ok: false, error: "project_id required" }, { status: 400 });
    if (!name) return NextResponse.json({ ok: false, error: "name required" }, { status: 400 });
    if (!angle_type) return NextResponse.json({ ok: false, error: "angle_type required" }, { status: 400 });

    if (!["active", "paused"].includes(status))
      return NextResponse.json({ ok: false, error: "invalid status" }, { status: 400 });

    if (!assigned_to) return NextResponse.json({ ok: false, error: "assigned_to required" }, { status: 400 });

    if (!["full", "medium", "light", "none"].includes(internal_coverage))
      return NextResponse.json({ ok: false, error: "invalid internal_coverage" }, { status: 400 });

    const pool = getPool();

    // validate project exists
    const p = await pool.query(`select id from projects where id = $1 and status != 'archived' limit 1`, [project_id]);
    if (!p.rows.length) return NextResponse.json({ ok: false, error: "project not found" }, { status: 404 });

    // validate user exists
    const u = await pool.query(`select id from users where id = $1 and is_active = true limit 1`, [assigned_to]);
    if (!u.rows.length) return NextResponse.json({ ok: false, error: "assigned_to user not found" }, { status: 404 });

    const id = crypto.randomUUID();

    const res = await pool.query(
      `
      insert into workstreams (
        id, project_id, name, angle_type, status, start_date,
        assigned_to, expected_calls, companies, internal_coverage, external_needed,
        internal_done, external_done, calling_done, followup_calling_done, resourcing_done, third_round_calling_done
      )
      values (
        $1, $2, $3, $4, $5, now(),
        $6, $7, $8, $9, $10,
        false, false, false, false, false, false
      )
      returning id as workstream_id
      `,
      [
        id,
        project_id,
        name,
        angle_type,
        status,
        assigned_to,
        expected_calls,
        companies,
        internal_coverage,
        external_needed,
      ]
    );

    return NextResponse.json({ ok: true, workstream_id: res.rows[0]?.workstream_id });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message ?? "Unknown error" }, { status: 500 });
  }
}
