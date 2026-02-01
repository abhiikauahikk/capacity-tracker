import { NextResponse } from "next/server";
import { getPool } from "@/lib/db";

type ProjectType = "dd" | "strategy" | "lop";
type WorkstreamStatus = "active" | "paused" | "archived";
type Coverage = "full" | "medium" | "light" | "none";

export async function POST(req: Request) {
  try {
    const body = await req.json();

    // Required fields (simple)
    const project_name: string = (body.project_name ?? "").trim();
    const project_type: ProjectType = body.project_type;

    const workstream_name: string = (body.workstream_name ?? "").trim();
    const angle_type: string = (body.angle_type ?? "").trim();
    const assigned_to: string = body.assigned_to; // user uuid

    // Optional fields (sane defaults)
    const expected_calls: number = Number(body.expected_calls ?? 0);
    const companies: number = Number(body.companies ?? 0);
    const internal_coverage: Coverage = body.internal_coverage ?? "medium";
    const external_needed: boolean = Boolean(body.external_needed ?? false);

    const status: WorkstreamStatus = body.status ?? "active";
    const start_date: string | undefined = body.start_date; // "YYYY-MM-DD" optional

    if (!project_name) {
      return NextResponse.json({ ok: false, error: "project_name required" }, { status: 400 });
    }
    if (!["dd", "strategy", "lop"].includes(project_type)) {
      return NextResponse.json({ ok: false, error: "project_type must be dd|strategy|lop" }, { status: 400 });
    }
    if (!workstream_name) {
      return NextResponse.json({ ok: false, error: "workstream_name required" }, { status: 400 });
    }
    if (!angle_type) {
      return NextResponse.json({ ok: false, error: "angle_type required" }, { status: 400 });
    }
    if (!assigned_to) {
      return NextResponse.json({ ok: false, error: "assigned_to required" }, { status: 400 });
    }
    if (!["full", "medium", "light", "none"].includes(internal_coverage)) {
      return NextResponse.json({ ok: false, error: "internal_coverage must be full|medium|light|none" }, { status: 400 });
    }
    if (!["active", "paused", "archived"].includes(status)) {
      return NextResponse.json({ ok: false, error: "status must be active|paused|archived" }, { status: 400 });
    }

    const pool = getPool();
    const client = await pool.connect();

    try {
      await client.query("begin");

      // 1) Find existing project (same name + type + not archived) or create it
      const findProject = await client.query(
        `
        select id
        from projects
        where name = $1 and project_type = $2 and status != 'archived'
        limit 1
        `,
        [project_name, project_type]
      );

      let project_id: string;

      if (findProject.rows.length) {
        project_id = findProject.rows[0].id;
      } else {
        const created = await client.query(
          `
          insert into projects (name, project_type, status, start_date)
          values ($1, $2, 'active', coalesce($3::date, current_date))
          returning id
          `,
          [project_name, project_type, start_date ?? null]
        );
        project_id = created.rows[0].id;
      }

      // 2) Insert workstream
      const createdWs = await client.query(
        `
        insert into workstreams (
          project_id, name, angle_type, assigned_to, status, start_date,
          expected_calls, companies,
          internal_coverage, external_needed
        )
        values (
          $1, $2, $3, $4, $5, coalesce($6::date, current_date),
          $7, $8,
          $9, $10
        )
        returning id
        `,
        [
          project_id,
          workstream_name,
          angle_type,
          assigned_to,
          status,
          start_date ?? null,
          expected_calls,
          companies,
          internal_coverage,
          external_needed,
        ]
      );

      await client.query("commit");

      return NextResponse.json({
        ok: true,
        project_id,
        workstream_id: createdWs.rows[0].id,
      });
    } catch (e) {
      await client.query("rollback");
      throw e;
    } finally {
      client.release();
    }
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message ?? "Unknown error" },
      { status: 500 }
    );
  }
}
