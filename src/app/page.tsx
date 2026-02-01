"use client";

import { useEffect, useState } from "react";

type CapRow = {
  id: string;
  name: string;
  role: string;
  score: number;
  capacity: number;
  label: string;
  active_count: number;
  paused_count: number;
  active_projects: number;
};

function capBadgeClass(cap: number) {
  // no custom colors needed; use tailwind semantic-ish shades
  if (cap >= 5) return "bg-red-50 border-red-200 text-red-700";
  if (cap === 4) return "bg-yellow-50 border-yellow-200 text-yellow-800";
  if (cap <= 2) return "bg-green-50 border-green-200 text-green-700";
  return "bg-gray-50 border-gray-200 text-gray-700"; // cap 3
}

export default function Page() {
  const [team, setTeam] = useState<CapRow[]>([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    const res = await fetch("/api/capacity/team", { cache: "no-store" });
    const data = await res.json();
    setTeam(data?.team ?? []);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  return (
    <main className="min-h-screen bg-gray-50">
      <div className="mx-auto max-w-6xl px-6 py-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-gray-900">
              Daily Capacity Tracker
            </h1>
            <p className="mt-1 text-sm text-gray-600">
              Capacity is computed from active/paused workstreams (priority, workload,
              coverage, external effort, progress).
            </p>
          </div>

          <div className="flex gap-2">
            <button
              onClick={load}
              className="rounded-lg border bg-white px-3 py-2 text-sm text-gray-700 shadow-sm hover:bg-gray-50"
            >
              Refresh
            </button>

            <a
              href="/ops"
              className="rounded-lg border bg-white px-3 py-2 text-sm text-gray-700 shadow-sm hover:bg-gray-50"
            >
              Ops (Add work)
            </a>

            <a
              href="/up-next"
              className="rounded-lg border bg-white px-3 py-2 text-sm text-gray-700 shadow-sm hover:bg-gray-50"
            >
              Up Next
            </a>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {loading ? (
            <div className="rounded-xl border bg-white p-4 text-sm text-gray-700">
              Loading…
            </div>
          ) : (
            team.map((m) => (
              <a
                key={m.id}
                href={`/person/${m.id}`}
                className="rounded-xl border bg-white p-4 hover:bg-gray-50"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-semibold text-gray-900">
                      {m.name}
                    </div>
                    <div className="text-xs text-gray-500">{m.role}</div>
                  </div>

                  <div
                    className={`rounded-full border px-2 py-1 text-xs ${capBadgeClass(
                      m.capacity
                    )}`}
                    title="Capacity 1=open, 5=overloaded"
                  >
                    Cap: {m.capacity}/5
                  </div>
                </div>

                <div className="mt-2 text-sm text-gray-700">{m.label}</div>

                <div className="mt-2 text-xs text-gray-600">
                  Active WS: {m.active_count} • Paused WS: {m.paused_count}
                </div>

                <div className="mt-1 text-xs text-gray-600">
                  Active projects: {m.active_projects} • Score: {m.score}
                </div>
              </a>
            ))
          )}
        </div>
      </div>
    </main>
  );
}
