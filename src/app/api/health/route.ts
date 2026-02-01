import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "capacity-tracker",
    ts: new Date().toISOString(),
  });
}
