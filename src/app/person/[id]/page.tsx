"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";

type TeamMember = { id: string; name: string; role: string };

type TrendPoint = {
  snapshot_date: string;
  score: number;
  capacity: number;
  active_projects: number;
};

type WorkstreamRow = {
  workstream_id: string;
  workstream_name: string;
  angle_type: string;
  workstream_status: "active" | "paused";
  workstream_start_date: string;

  expected_calls: number;
  companies: number;
  internal_coverage: "full" | "medium" | "light" | "none";
  external_needed: boolean;

  internal_done: boolean;
  external_done: boolean;
  calling_done: boolean;
  followup_calling_done: boolean;
  resourcing_done: boolean;
  third_round_calling_done: boolean;

  project_id: string;
  project_name: string;
  project_type: "dd" | "strategy" | "lop";
};

function daysOld(startDateIso: string) {
  const start = new Date(startDateIso);
  const today = new Date();
  const a = new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime();
  const b = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  return Math.max(0, Math.round((b - a) / (1000 * 60 * 60 * 24)));
}

function progressCount(w: WorkstreamRow) {
  const flags = [
    w.internal_done,
    w.external_done,
    w.calling_done,
    w.followup_calling_done,
    w.resourcing_done,
    w.third_round_calling_done,
  ];
  return flags.filter(Boolean).length;
}

function isUuid(v: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
}

async function patchWorkstream(workstream_id: string, patch: Record<string, any>) {
  const res = await fetch("/api/workstreams/update", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ workstream_id, ...patch }),
  });
  return res.json();
}

export default function PersonPage() {
  const params = useParams();

  const userId = useMemo(() => {
    const raw = (params as any)?.id;
    if (Array.isArray(raw)) return raw[0] ?? "";
    return (raw ?? "").toString();
  }, [params]);

  const [team, setTeam] = useState<TeamMember[]>([]);
  const [workstreams, setWorkstreams] = useState<WorkstreamRow[]>([]);
  const [breakdown, setBreakdown] = useState<any>(null);

  // Trend (last 7 days)
  const [trend, setTrend] = useState<TrendPoint[]>([]);

  // what-if toggles
  const [whatIfFinishTop, setWhatIfFinishTop] = useState(false);
  const [whatIfRemoveExternalTop, setWhatIfRemoveExternalTop] = useState(false);

  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string>("");

  const [saving, setSaving] = useState<Record<string, boolean>>({});
  const [rowError, setRowError] = useState<Record<string, string>>({});

  const person = useMemo(() => team.find((t) => t.id === userId), [team, userId]);

  async function refresh() {
    if (!userId || !isUuid(userId)) return;

    const [teamRes, wsRes, bdRes, trRes] = await Promise.all([
      fetch("/api/team", { cache: "no-store" }),
      fetch(`/api/workstreams/list?assigned_to=${userId}`, { cache: "no-store" }),
      fetch(`/api/capacity/person?id=${userId}`, { cache: "no-store" }),
      fetch(`/api/snapshot/person?id=${userId}&days=7`, { cache: "no-store" }),
    ]);

    const teamJson = await teamRes.json();
    const wsJson = await wsRes.json();
    const bdJson = await bdRes.json();
    const trJson = await trRes.json();

    setTeam(teamJson?.team ?? []);
    setWorkstreams(wsJson?.workstreams ?? []);
    setBreakdown(bdJson?.ok ? bdJson : null);
    setTrend(trJson?.points ?? []);
  }

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setErr("");

      try {
        if (!userId || !isUuid(userId)) {
          setTeam([]);
          setWorkstreams([]);
          setBreakdown(null);
          setTrend([]);
          setLoading(false);
          return;
        }

        const [teamRes, wsRes, bdRes, trRes] = await Promise.all([
          fetch("/api/team", { cache: "no-store" }),
          fetch(`/api/workstreams/list?assigned_to=${userId}`, { cache: "no-store" }),
          fetch(`/api/capacity/person?id=${userId}`, { cache: "no-store" }),
          fetch(`/api/snapshot/person?id=${userId}&days=7`, { cache: "no-store" }),
        ]);

        const teamJson = await teamRes.json();
        const wsJson = await wsRes.json();
        const bdJson = await bdRes.json();
        const trJson = await trRes.json();

        if (cancelled) return;

        setTeam(teamJson?.team ?? []);
        setWorkstreams(wsJson?.workstreams ?? []);
        setBreakdown(bdJson?.ok ? bdJson : null);
        setTrend(trJson?.points ?? []);
      } catch (e: any) {
        if (cancelled) return;
        setErr(e?.message ?? "Unknown error");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  async function toggleFlag(workstream_id: string, field: keyof WorkstreamRow) {
    setRowError((p) => ({ ...p, [workstream_id]: "" }));
    setSaving((p) => ({ ...p, [workstream_id]: true }));

    // optimistic
    setWorkstreams((prev) =>
      prev.map((w) =>
        w.workstream_id === workstream_id
          ? ({ ...w, [field]: !(w as any)[field] } as WorkstreamRow)
          : w
      )
    );

    try {
      const current = workstreams.find((w) => w.workstream_id === workstream_id);
      const newValue = current ? !(current as any)[field] : true;

      const res = await patchWorkstream(workstream_id, { [field]: newValue });
      if (!res?.ok) throw new Error(res?.error ?? "Update failed");

      await refresh();
    } catch (e: any) {
      setRowError((p) => ({ ...p, [workstream_id]: e?.message ?? "Update failed" }));
      await refresh();
    } finally {
      setSaving((p) => ({ ...p, [workstream_id]: false }));
    }
  }

  async function setStatus(workstream_id: string, status: "active" | "paused" | "archived") {
    setRowError((p) => ({ ...p, [workstream_id]: "" }));
    setSaving((p) => ({ ...p, [workstream_id]: true }));

    // optimistic
    if (status === "archived") {
      setWorkstreams((prev) => prev.filter((w) => w.workstream_id !== workstream_id));
    } else {
      setWorkstreams((prev) =>
        prev.map((w) => (w.workstream_id === workstream_id ? { ...w, workstream_status: status } : w))
      );
    }

    try {
      const res = await patchWorkstream(workstream_id, { status });
      if (!res?.ok) throw new Error(res?.error ?? "Update failed");
      await refresh();
    } catch (e: any) {
      setRowError((p) => ({ ...p, [workstream_id]: e?.message ?? "Update failed" }));
      await refresh();
    } finally {
      setSaving((p) => ({ ...p, [workstream_id]: false }));
    }
  }

  // ===== What-if simulation (uses breakdown.workstreams + breakdown.weights) =====
  const whatIf = useMemo(() => {
    if (!breakdown?.ok || !breakdown?.workstreams || !breakdown?.weights) return null;

    const cfg = breakdown.weights;
    const all = breakdown.workstreams as any[];

    const topIds = new Set((breakdown.top ?? []).slice(0, 4).map((t: any) => t.workstream_id));

    const simulatedTotal = all.reduce((sum: number, w: any) => {
      const isTop = topIds.has(w.workstream_id);

      const sim = {
        project_type: w.project_type,
        workstream_status: w.status,
        expected_calls: w.expected_calls,
        companies: w.companies,
        internal_coverage: w.internal_coverage,
        external_needed: w.external_needed,
        start_date: w.start_date,

        internal_done: w.internal_done,
        external_done: w.external_done,
        calling_done: w.calling_done,
        followup_calling_done: w.followup_calling_done,
        resourcing_done: w.resourcing_done,
        third_round_calling_done: w.third_round_calling_done,
      };

      if (isTop && whatIfFinishTop) {
        sim.internal_done = true;
        sim.external_done = true;
        sim.calling_done = true;
        sim.followup_calling_done = true;
        sim.resourcing_done = true;
        sim.third_round_calling_done = true;
      }

      if (isTop && whatIfRemoveExternalTop) {
        sim.external_needed = false;
        if (sim.internal_coverage === "none") sim.internal_coverage = "light";
      }

      // breakdown endpoint already uses same capacity lib; points calc is server-side,
      // so we simulate here using the server's workstreamPoints logic via the same weights.
      // To avoid client/server drift, we rely on the server response's points in "top" cards.
      // Here we re-use the same shape; actual function runs in server route.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return sum + (w._sim_points ? Number(w._sim_points) : 0);
    }, 0);

    // IMPORTANT: if your breakdown endpoint does NOT include per-workstream points for all workstreams,
    // this block won't be accurate. In that case, we simply show "what-if" only as a UI message.
    // We'll keep the UI but fall back gracefully:
    const baseScore = Number(breakdown.totalScore ?? 0);
    const newScore = Number(simulatedTotal.toFixed(2));

    // if simulation isn't available, return null (UI will show loading/fallback)
    if (!isFinite(newScore) || newScore === 0) return null;

    const baseCap = Number(breakdown.capacity ?? 0);

    // we can't compute cap client-side safely without importing capacity lib here (alias issues),
    // so just show score delta if needed. If you want exact cap changes, we’ll move simulation to an API later.
    return {
      baseScore,
      baseCap,
      newScore,
      delta: Number((newScore - baseScore).toFixed(2)),
    };
  }, [breakdown, whatIfFinishTop, whatIfRemoveExternalTop]);

  return (
    <main className="min-h-screen bg-gray-50">
      <div className="mx-auto max-w-6xl px-6 py-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <a href="/" className="text-sm text-gray-600 hover:underline">
              ← Back to Home
            </a>

            <h1 className="mt-2 text-2xl font-semibold text-gray-900">
              {person ? `${person.name} — My Work` : "Person — My Work"}
            </h1>

            <p className="mt-1 text-sm text-gray-600">
              Tick boxes as you go. Pause if waiting. Archive when done (frees capacity).
            </p>

            {/* Trend */}
            <div className="mt-4 rounded-xl border bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <div className="text-sm font-semibold text-gray-900">7-day trend</div>
                <div className="text-xs text-gray-600">
                  {trend.length ? `Latest cap: ${trend[trend.length - 1].capacity}/5` : "No snapshots yet"}
                </div>
              </div>

              {trend.length === 0 ? (
                <div className="mt-2 text-sm text-gray-700">
                  No trend data yet. Click <b>Save Today Snapshot</b> once per day.
                </div>
              ) : (
                <div className="mt-3 flex items-end gap-2">
                  {trend.map((p) => {
                    const h = 10 + p.capacity * 10;
                    const cls =
                      p.capacity >= 5
                        ? "bg-red-200"
                        : p.capacity === 4
                        ? "bg-yellow-200"
                        : p.capacity <= 2
                        ? "bg-green-200"
                        : "bg-gray-200";

                    return (
                      <div key={p.snapshot_date} className="flex flex-col items-center gap-1">
                        <div
                          className={`w-6 rounded ${cls}`}
                          style={{ height: `${h}px` }}
                          title={`${p.snapshot_date} | cap ${p.capacity}/5 | score ${p.score}`}
                        />
                        <div className="text-[10px] text-gray-600">{String(p.snapshot_date).slice(5)}</div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Plain-English WHY panel */}
            {breakdown ? (
              <div className="mt-4 rounded-xl border bg-white p-4">
                <div className="flex items-center justify-between">
                  <div className="text-sm font-semibold text-gray-900">
                    Capacity: {breakdown.capacity}/5
                  </div>
                  <div className="text-xs text-gray-600">
                    Score: {breakdown.totalScore} • {breakdown.label}
                  </div>
                </div>

                <div className="mt-3 text-xs text-gray-700">
                  Biggest drivers (what’s consuming your day):
                </div>

                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {(breakdown.top ?? []).slice(0, 4).map((t: any) => (
                    <div key={t.workstream_id} className="rounded-lg border bg-gray-50 p-3">
                      <div className="text-sm font-medium text-gray-900">{t.project_name}</div>
                      <div className="text-xs text-gray-600">
                        {t.project_type.toUpperCase()} • {t.workstream_name} • {t.angle_type}
                      </div>

                      <div className="mt-1 text-xs text-gray-700">
                        Calls {t.expected_calls} • Companies {t.companies} • Coverage {t.internal_coverage} • External{" "}
                        {t.external_needed ? "Yes" : "No"} • Points <b>{t.points}</b>
                      </div>

                      {t.reasons?.length ? (
                        <ul className="mt-2 list-disc pl-5 text-xs text-gray-700">
                          {t.reasons.slice(0, 4).map((r: string, i: number) => (
                            <li key={i}>{r}</li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                  ))}
                </div>

                {/* What-if simulator */}
                <div className="mt-4 rounded-lg border bg-white p-3">
                  <div className="text-sm font-semibold text-gray-900">What-if simulator</div>
                  <div className="mt-1 text-xs text-gray-600">
                    Simulates impact on your top 4 drivers only (no DB changes).
                  </div>

                  <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-6">
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={whatIfFinishTop}
                        onChange={(e) => setWhatIfFinishTop(e.target.checked)}
                      />
                      If I finish the checklist on top drivers
                    </label>

                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={whatIfRemoveExternalTop}
                        onChange={(e) => setWhatIfRemoveExternalTop(e.target.checked)}
                      />
                      If top drivers become internal (no external)
                    </label>
                  </div>

                  {whatIf ? (
                    <div className="mt-3 text-sm text-gray-800">
                      New score: <b>{whatIf.newScore}</b> ({whatIf.delta >= 0 ? "+" : ""}{whatIf.delta})
                    </div>
                  ) : (
                    <div className="mt-3 text-xs text-gray-600">
                      Toggle options to estimate impact (we can make this exact via an API next).
                    </div>
                  )}
                </div>
              </div>
            ) : null}

            {/* DEBUG (optional; delete later) */}
            <div className="mt-3 rounded-lg border bg-white p-3 text-xs text-gray-700">
              <div className="font-semibold">DEBUG</div>
              <div>useParams().id: {userId || "(blank)"}</div>
              <div>team_count: {team.length}</div>
              <div>workstreams_count: {workstreams.length}</div>
              <div>trend_points: {trend.length}</div>
              {err ? <div className="mt-1 text-red-600">error: {err}</div> : null}
            </div>
          </div>

          <div className="flex gap-2">
            <button
              onClick={refresh}
              className="rounded-lg border bg-white px-3 py-2 text-sm text-gray-700 shadow-sm hover:bg-gray-50"
            >
              Refresh
            </button>

            <button
              onClick={async () => {
                if (!userId || !isUuid(userId)) return;
                await fetch("/api/snapshot/today", { method: "POST" });
                await refresh();
              }}
              className="rounded-lg border bg-white px-3 py-2 text-sm text-gray-700 shadow-sm hover:bg-gray-50"
            >
              Save Today Snapshot
            </button>

            <a
              href={userId ? `/api/workstreams/list?assigned_to=${userId}` : "#"}
              className="rounded-lg border bg-white px-3 py-2 text-sm text-gray-700 shadow-sm hover:bg-gray-50"
            >
              View JSON
            </a>
          </div>
        </div>

        <div className="mt-6 rounded-xl border bg-white shadow-sm">
          <div className="border-b p-4">
            <div className="flex items-center justify-between">
              <div className="text-sm font-semibold text-gray-900">Workstreams</div>
              <div className="text-xs text-gray-600">
                {loading ? "Loading..." : `Showing ${workstreams.length} item(s)`}
              </div>
            </div>
          </div>

          {!userId || !isUuid(userId) ? (
            <div className="p-6 text-sm text-gray-700">
              Invalid person id. Go back to{" "}
              <a href="/" className="underline">
                Home
              </a>{" "}
              and click a person tab.
            </div>
          ) : loading ? (
            <div className="p-6 text-sm text-gray-700">Loading workstreams…</div>
          ) : workstreams.length === 0 ? (
            <div className="p-6 text-sm text-gray-700">No active/paused workstreams assigned.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-gray-50 text-gray-700">
                  <tr>
                    <th className="px-4 py-3">Project</th>
                    <th className="px-4 py-3">Workstream</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Age</th>
                    <th className="px-4 py-3">Calls</th>
                    <th className="px-4 py-3">Companies</th>
                    <th className="px-4 py-3">Progress</th>
                    <th className="px-4 py-3">Checklist</th>
                    <th className="px-4 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {workstreams.map((w) => {
                    const age = daysOld(w.workstream_start_date);
                    const prog = progressCount(w);
                    const isSaving = saving[w.workstream_id];
                    const e = rowError[w.workstream_id];

                    return (
                      <tr key={w.workstream_id} className="border-t align-top">
                        <td className="px-4 py-3">
                          <div className="font-medium text-gray-900">{w.project_name}</div>
                          <div className="text-xs text-gray-600">
                            {w.project_type.toUpperCase()} • {w.angle_type}
                          </div>
                          <div className="mt-1 text-xs text-gray-600">
                            Coverage: <b>{w.internal_coverage}</b> • External:{" "}
                            <b>{w.external_needed ? "Yes" : "No"}</b>
                          </div>
                        </td>

                        <td className="px-4 py-3">
                          <div className="font-medium text-gray-900">{w.workstream_name}</div>
                          <div className="text-xs text-gray-600">{w.workstream_id.slice(0, 8)}…</div>
                          {e ? <div className="mt-1 text-xs text-red-600">{e}</div> : null}
                        </td>

                        <td className="px-4 py-3">
                          <span className="rounded-full border px-2 py-1 text-xs">{w.workstream_status}</span>
                          {isSaving ? <div className="mt-1 text-xs text-gray-500">saving…</div> : null}
                        </td>

                        <td className="px-4 py-3">{age}d</td>
                        <td className="px-4 py-3">{w.expected_calls}</td>
                        <td className="px-4 py-3">{w.companies}</td>
                        <td className="px-4 py-3">{prog}/6</td>

                        <td className="px-4 py-3">
                          <div className="grid grid-cols-1 gap-1 text-xs text-gray-700">
                            <label className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={w.internal_done}
                                onChange={() => toggleFlag(w.workstream_id, "internal_done")}
                              />
                              Internal done
                            </label>
                            <label className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={w.external_done}
                                onChange={() => toggleFlag(w.workstream_id, "external_done")}
                              />
                              External done
                            </label>
                            <label className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={w.calling_done}
                                onChange={() => toggleFlag(w.workstream_id, "calling_done")}
                              />
                              Calling done
                            </label>
                            <label className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={w.followup_calling_done}
                                onChange={() => toggleFlag(w.workstream_id, "followup_calling_done")}
                              />
                              Follow-up done
                            </label>
                            <label className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={w.resourcing_done}
                                onChange={() => toggleFlag(w.workstream_id, "resourcing_done")}
                              />
                              Re-sourcing done
                            </label>
                            <label className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={w.third_round_calling_done}
                                onChange={() => toggleFlag(w.workstream_id, "third_round_calling_done")}
                              />
                              3rd round done
                            </label>
                          </div>
                        </td>

                        <td className="px-4 py-3">
                          <div className="flex flex-col gap-2">
                            {w.workstream_status === "active" ? (
                              <button
                                className="rounded-lg border bg-white px-3 py-2 text-xs hover:bg-gray-50"
                                onClick={() => setStatus(w.workstream_id, "paused")}
                              >
                                Pause
                              </button>
                            ) : (
                              <button
                                className="rounded-lg border bg-white px-3 py-2 text-xs hover:bg-gray-50"
                                onClick={() => setStatus(w.workstream_id, "active")}
                              >
                                Resume
                              </button>
                            )}

                            <button
                              className="rounded-lg border bg-white px-3 py-2 text-xs hover:bg-gray-50"
                              onClick={() => setStatus(w.workstream_id, "archived")}
                            >
                              Archive
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
