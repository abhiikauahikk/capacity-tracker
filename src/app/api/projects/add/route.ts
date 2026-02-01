import { NextResponse } from "next/server";
import { getPool } from "@/lib/db";
import crypto from "crypto";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function POST(req: Request) {
  try {
    const body = await req.json();

    const name = String(body?.name ?? "").trim();
    const project_type = String(body?.project_type ?? "").trim();
    const status = String(body?.status ?? "active").trim();

    if (!name) return NextResponse.json({ ok: false, error: "name required" }, { status: 400 });
    if (!["dd", "strategy", "lop"].includes(project_type))
      return NextResponse.json({ ok: false, error: "invalid project_type" }, { status: 400 });
    if (!["active", "paused", "archived"].includes(status))
      return NextResponse.json({ ok: false, error: "invalid status" }, { status: 400 });

    const pool = getPool();

    // 1) Reuse existing (case-insensitive) project if already there
    const existing = await pool.query(
      `
      select id, name, project_type, status, start_date
      from projects
      where lower(name) = lower($1) and project_type = $2
      limit 1
      `,
      [name, project_type]
    );

    if (existing.rows.length) {
      // Optional: if project exists but is archived, revive it
      const row = existing.rows[0];
      if (row.status === "archived" && status !== "archived") {
        const revived = await pool.query(
          `
          update projects
          set status = $1
          where id = $2
          returning id, name, project_type, status, start_date
          `,
          [status, row.id]
        );
        return NextResponse.json({ ok: true, project: revived.rows[0], reused: true, revived: true });
      }

      return NextResponse.json({ ok: true, project: row, reused: true });
    }

    // 2) Otherwise insert new
    const id = crypto.randomUUID();
    const res = await pool.query(
      `
      insert into projects (id, name, project_type, status, start_date)
      values ($1, $2, $3, $4, now())
      returning id, name, project_type, status, start_date
      `,
      [id, name, project_type, status]
    );

    return NextResponse.json({ ok: true, project: res.rows[0], reused: false });
  } catch (e: any) {
    // If unique index exists and we raced, fallback to lookup
    const msg = String(e?.message ?? "");
    if (msg.toLowerCase().includes("duplicate")) {
      try {
        const body = await req.json();
        const name = String(body?.name ?? "").trim();
        const project_type = String(body?.project_type ?? "").trim();
        const pool = getPool();
        const existing = await pool.query(
          `select id, name, project_type, status, start_date from projects where lower(name)=lower($1) and project_type=$2 limit 1`,
          [name, project_type]
        );
        if (existing.rows.length) return NextResponse.json({ ok: true, project: existing.rows[0], reused: true });
      } catch {}
    }

    return NextResponse.json({ ok: false, error: e?.message ?? "Unknown error" }, { status: 500 });
  }
}
