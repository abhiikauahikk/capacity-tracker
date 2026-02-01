"use client";

import { useState } from "react";

type Ranked = {
  id: string;
  name: string;
  role: string;
  baseScore: number;
  delta: number;
  newScore: number;
  newCapacity: number;
  label: string;
};

export default function UpNextPage() {
  const [project_type, setProjectType] = useState<"dd" | "strategy" | "lop">("dd");
  const [expected_calls, setCalls] = useState(10);
  const [companies, setCompanies] = useState(25);
  const [internal_coverage, setCoverage] = useState<"full" | "medium" | "light" | "none">("medium");
  const [external_needed, setExternal] = useState(true);

  const [ranked, setRanked] = useState<Ranked[]>([]);
  const [loading, setLoading] = useState(false);

  async function run() {
  setLoading(true);
  try {
    const res = await fetch("/api/up-next/recommend", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ project_type, expected_calls, companies, internal_coverage, external_needed }),
    });
    const data = await res.json();
    setRanked(data?.ranked ?? []);
  } finally {
    setLoading(false);
  }
}


  return (
    <main className="min-h-screen bg-gray-50">
      <div className="mx-auto max-w-6xl px-6 py-6">
        <a href="/" className="text-sm text-gray-600 hover:underline">
          ← Back to Home
        </a>

        <h1 className="mt-2 text-2xl font-semibold text-gray-900">Up Next (Recommender)</h1>
        <p className="mt-1 text-sm text-gray-600">
          Enter the shape of incoming work — we simulate the capacity impact and rank who should get it.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 rounded-xl border bg-white p-4 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="text-xs text-gray-600">Type</label>
            <select className="mt-1 w-full rounded border p-2 text-sm" value={project_type} onChange={(e) => setProjectType(e.target.value as any)}>
              <option value="dd">DD</option>
              <option value="strategy">Strategy</option>
              <option value="lop">LOP</option>
            </select>
          </div>

          <div>
            <label className="text-xs text-gray-600">Expected calls</label>
            <input className="mt-1 w-full rounded border p-2 text-sm" type="number" value={expected_calls} onChange={(e) => setCalls(Number(e.target.value))} />
          </div>

          <div>
            <label className="text-xs text-gray-600">Companies</label>
            <input className="mt-1 w-full rounded border p-2 text-sm" type="number" value={companies} onChange={(e) => setCompanies(Number(e.target.value))} />
          </div>

          <div>
            <label className="text-xs text-gray-600">Internal coverage</label>
            <select className="mt-1 w-full rounded border p-2 text-sm" value={internal_coverage} onChange={(e) => setCoverage(e.target.value as any)}>
              <option value="full">Full</option>
              <option value="medium">Medium</option>
              <option value="light">Light</option>
              <option value="none">None</option>
            </select>
          </div>

          <div className="flex items-end gap-2">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={external_needed} onChange={(e) => setExternal(e.target.checked)} />
              External needed
            </label>
          </div>
        </div>

        <div className="mt-3">
          <button onClick={run} className="rounded-lg border bg-white px-4 py-2 text-sm hover:bg-gray-50">
            {loading ? "Running…" : "Recommend"}
          </button>
        </div>

        <div className="mt-6 rounded-xl border bg-white shadow-sm">
          <div className="border-b p-4">
            <div className="text-sm font-semibold text-gray-900">Ranked suggestions</div>
            <div className="text-xs text-gray-600">Lower “newScore” = better fit.</div>
          </div>

          {ranked.length === 0 ? (
            <div className="p-6 text-sm text-gray-700">No results yet. Run a recommendation.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-gray-50 text-gray-700">
                  <tr>
                    <th className="px-4 py-3">Person</th>
                    <th className="px-4 py-3">Base</th>
                    <th className="px-4 py-3">Delta</th>
                    <th className="px-4 py-3">New</th>
                    <th className="px-4 py-3">New Cap</th>
                  </tr>
                </thead>
                <tbody>
                  {ranked.map((r) => (
                    <tr key={r.id} className="border-t">
                      <td className="px-4 py-3">
                        <a className="font-medium text-gray-900 hover:underline" href={`/person/${r.id}`}>
                          {r.name}
                        </a>
                        <div className="text-xs text-gray-600">{r.role}</div>
                      </td>
                      <td className="px-4 py-3">{r.baseScore}</td>
                      <td className="px-4 py-3">{r.delta}</td>
                      <td className="px-4 py-3">{r.newScore}</td>
                      <td className="px-4 py-3">
                        {r.newCapacity}/5 — {r.label}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
