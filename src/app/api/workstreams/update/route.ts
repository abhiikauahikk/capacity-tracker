import { NextResponse } from "next/server";
import { getPool } from "@/lib/db";

type Status = "active" | "paused" | "archived";
type Coverage = "full" | "medium" | "light" | "none";

export async function PATCH(req: Request) {
  try {
    const body = await req.json();

    const workstream_id: string = body.workstream_id;

    if (!workstream_id) {
      return NextResponse.json({ ok: false, error: "workstream_id required" }, { status: 400 });
    }

    // Optional updates (only apply if provided)
    const status: Status | undefined = body.status;
    const expected_calls = body.expected_calls;
    const companies = body.companies;
    const internal_coverage: Coverage | undefined = body.internal_coverage;
    const external_needed = body.external_needed;

    const internal_done = body.internal_done;
    const external_done = body.external_done;
    const calling_done = body.calling_done;
    const followup_calling_done = body.followup_calling_done;
    const resourcing_done = body.resourcing_done;
    const third_round_calling_done = body.third_round_calling_done;

    const sets: string[] = [];
    const vals: any[] = [];
    let i = 1;

    function addSet(sql: string, value: any) {
      sets.push(`${sql} = $${i}`);
      vals.push(value);
      i++;
    }

    if (status !== undefined) {
      if (!["active", "paused", "archived"].includes(status)) {
        return NextResponse.json({ ok: false, error: "invalid status" }, { status: 400 });
      }
      addSet("status", status);
    }

    if (expected_calls !== undefined) addSet("expected_calls", Number(expected_calls));
    if (companies !== undefined) addSet("companies", Number(companies));

    if (internal_coverage !== undefined) {
      if (!["full", "medium", "light", "none"].includes(internal_coverage)) {
        return NextResponse.json({ ok: false, error: "invalid internal_coverage" }, { status: 400 });
      }
      addSet("internal_coverage", internal_coverage);
    }

    if (external_needed !== undefined) addSet("external_needed", Boolean(external_needed));

    if (internal_done !== undefined) addSet("internal_done", Boolean(internal_done));
    if (external_done !== undefined) addSet("external_done", Boolean(external_done));
    if (calling_done !== undefined) addSet("calling_done", Boolean(calling_done));
    if (followup_calling_done !== undefined) addSet("followup_calling_done", Boolean(followup_calling_done));
    if (resourcing_done !== undefined) addSet("resourcing_done", Boolean(resourcing_done));
    if (third_round_calling_done !== undefined) addSet("third_round_calling_done", Boolean(third_round_calling_done));

    if (sets.length === 0) {
      return NextResponse.json({ ok: false, error: "no fields to update" }, { status: 400 });
    }

    vals.push(workstream_id);

    const pool = getPool();
    const { rowCount } = await pool.query(
      `
      update workstreams
      set ${sets.join(", ")}
      where id = $${i}
      `,
      vals
    );

    return NextResponse.json({ ok: true, updated: rowCount });
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message ?? "Unknown error" },
      { status: 500 }
    );
  }
}
