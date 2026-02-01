"use client";

import { useEffect, useState } from "react";

export default function AdminPage() {
  const [weights, setWeights] = useState<any>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");

  async function load() {
    const res = await fetch("/api/capacity/config", { cache: "no-store" });
    const data = await res.json();
    setWeights(data?.weights ?? null);
  }

  useEffect(() => {
    load();
  }, []);

  async function save() {
    setSaving(true);
    setMsg("");
    try {
      const res = await fetch("/api/capacity/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ weights }),
      });
      const data = await res.json();
      setMsg(data?.ok ? "Saved ✅ (refresh Home/Person to see effect)" : `Error: ${data?.error}`);
    } finally {
      setSaving(false);
    }
  }

  if (!weights) {
    return (
      <main className="min-h-screen bg-gray-50">
        <div className="mx-auto max-w-4xl px-6 py-6">Loading…</div>
      </main>
    );
  }

  const fields: { key: string; label: string }[] = [
    { key: "prio_dd", label: "Priority: DD" },
    { key: "prio_strategy", label: "Priority: Strategy" },
    { key: "prio_lop", label: "Priority: LOP" },
    { key: "external_mult", label: "External difficulty multiplier" },
    { key: "progress_relief", label: "Progress relief (0–1)" },
    { key: "status_paused", label: "Paused weight" },
    { key: "age_per_day", label: "Aging add per day" },
    { key: "age_cap", label: "Aging cap" },
    { key: "cap_t1", label: "Threshold cap 1" },
    { key: "cap_t2", label: "Threshold cap 2" },
    { key: "cap_t3", label: "Threshold cap 3" },
    { key: "cap_t4", label: "Threshold cap 4" },
  ];

  return (
    <main className="min-h-screen bg-gray-50">
      <div className="mx-auto max-w-4xl px-6 py-6">
        <a href="/" className="text-sm text-gray-600 hover:underline">
          ← Back to Home
        </a>

        <h1 className="mt-2 text-2xl font-semibold text-gray-900">Admin — Capacity Weights</h1>
        <p className="mt-1 text-sm text-gray-600">
          Edit weights and save. This changes scoring immediately.
        </p>

        <div className="mt-4 rounded-xl border bg-white p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {fields.map((f) => (
              <div key={f.key}>
                <label className="text-xs text-gray-600">{f.label}</label>
                <input
                  className="mt-1 w-full rounded border p-2 text-sm"
                  type="number"
                  value={weights[f.key]}
                  step="0.01"
                  onChange={(e) =>
                    setWeights({ ...weights, [f.key]: Number(e.target.value) })
                  }
                />
              </div>
            ))}
          </div>

          <div className="mt-4 flex items-center gap-3">
            <button
              onClick={save}
              className="rounded-lg border bg-white px-4 py-2 text-sm hover:bg-gray-50"
              disabled={saving}
            >
              {saving ? "Saving…" : "Save"}
            </button>
            {msg ? <div className="text-sm text-gray-700">{msg}</div> : null}
          </div>

          <div className="mt-4 text-xs text-gray-500">
            Tip: Start by adjusting <b>external_mult</b> and <b>progress_relief</b>, then tune
            thresholds (cap_t1..cap_t4).
          </div>
        </div>
      </div>
    </main>
  );
}
