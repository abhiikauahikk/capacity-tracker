"use client";

import { useEffect, useMemo, useState } from "react";

type TeamMember = { id: string; name: string; role: string };
type Project = {
  id: string;
  name: string;
  project_type: "dd" | "strategy" | "lop";
  status: "active" | "paused" | "archived";
  start_date: string;
};

const PROJECT_TYPES: Array<Project["project_type"]> = ["dd", "strategy", "lop"];
const COVERAGE: Array<"full" | "medium" | "light" | "none"> = ["full", "medium", "light", "none"];
const WS_STATUS: Array<"active" | "paused"> = ["active", "paused"];

export default function OpsPage() {
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<string>("");

  // New project fields
  const [projectName, setProjectName] = useState("");
  const [projectType, setProjectType] = useState<Project["project_type"]>("dd");

  // Workstream fields (used for BOTH new project and existing project)
  const [existingProjectId, setExistingProjectId] = useState<string>("");

  const [workstreamName, setWorkstreamName] = useState("");
  const [angleType, setAngleType] = useState("customer"); // keep flexible
  const [wsStatus, setWsStatus] = useState<"active" | "paused">("active");
  const [assignedTo, setAssignedTo] = useState<string>("");
  const [expectedCalls, setExpectedCalls] = useState<number>(10);
  const [companies, setCompanies] = useState<number>(10);
  const [internalCoverage, setInternalCoverage] = useState<"full" | "medium" | "light" | "none">("light");
  const [externalNeeded, setExternalNeeded] = useState<boolean>(true);

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === existingProjectId),
    [projects, existingProjectId]
  );

  async function loadAll() {
    setLoading(true);
    setMsg("");
    try {
      const [tRes, pRes] = await Promise.all([
        fetch("/api/team", { cache: "no-store" }),
        fetch("/api/projects/list", { cache: "no-store" }),
      ]);
      const tJson = await tRes.json();
      const pJson = await pRes.json();

      const t = (tJson?.team ?? []) as TeamMember[];
      const p = (pJson?.projects ?? []) as Project[];

      setTeam(t);
      setProjects(p);

      // default assignedTo (first non-admin associate if possible, else first team member)
      if (!assignedTo && t.length) {
        const pick =
          t.find((x) => x.role === "associate") ??
          t.find((x) => x.role === "lead") ??
          t[0];
        setAssignedTo(pick?.id ?? "");
      }

      // default existing project selection
      if (!existingProjectId && p.length) setExistingProjectId(p[0].id);
    } catch (e: any) {
      setMsg(e?.message ?? "Failed to load Ops data");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function resetWorkstreamForm() {
    setWorkstreamName("");
    setAngleType("customer");
    setWsStatus("active");
    setExpectedCalls(10);
    setCompanies(10);
    setInternalCoverage("light");
    setExternalNeeded(true);
  }

  async function createProjectAndWorkstream() {
    setMsg("");
    if (!projectName.trim()) return setMsg("Project name required.");
    if (!workstreamName.trim()) return setMsg("Workstream name required.");
    if (!assignedTo) return setMsg("Assigned To required.");

    try {
      // 1) Create Project
      const pRes = await fetch("/api/projects/add", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: projectName.trim(),
          project_type: projectType,
          status: "active",
        }),
      });
      const pJson = await pRes.json();
      if (!pJson?.ok) throw new Error(pJson?.error ?? "Project create failed");

      const project_id = pJson.project?.id as string;

      // 2) Create Workstream under that Project
      const wRes = await fetch("/api/workstreams/add2", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          project_id,
          name: workstreamName.trim(),
          angle_type: angleType.trim(),
          status: wsStatus,
          assigned_to: assignedTo,
          expected_calls: expectedCalls,
          companies,
          internal_coverage: internalCoverage,
          external_needed: externalNeeded,
        }),
      });
      const wJson = await wRes.json();
      if (!wJson?.ok) throw new Error(wJson?.error ?? "Workstream create failed");

      setMsg(`Created ✅ Project + Workstream (${workstreamName.trim()})`);
      await loadAll();

      // make the newly created project selected for future additions
      setExistingProjectId(project_id);

      // optional: clear project name but keep type
      setProjectName("");
      resetWorkstreamForm();
    } catch (e: any) {
      setMsg(e?.message ?? "Create failed");
    }
  }

  async function addWorkstreamToExistingProject() {
    setMsg("");
    if (!existingProjectId) return setMsg("Select a project.");
    if (!workstreamName.trim()) return setMsg("Workstream name required.");
    if (!assignedTo) return setMsg("Assigned To required.");

    try {
      const wRes = await fetch("/api/workstreams/add2", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          project_id: existingProjectId,
          name: workstreamName.trim(),
          angle_type: angleType.trim(),
          status: wsStatus,
          assigned_to: assignedTo,
          expected_calls: expectedCalls,
          companies,
          internal_coverage: internalCoverage,
          external_needed: externalNeeded,
        }),
      });
      const wJson = await wRes.json();
      if (!wJson?.ok) throw new Error(wJson?.error ?? "Workstream create failed");

      setMsg(`Added ✅ Workstream to ${selectedProject?.name ?? "project"}`);
      resetWorkstreamForm();
    } catch (e: any) {
      setMsg(e?.message ?? "Add failed");
    }
  }

  return (
    <main className="min-h-screen bg-gray-50">
      <div className="mx-auto max-w-6xl px-6 py-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <a href="/" className="text-sm text-gray-600 hover:underline">
              ← Back to Home
            </a>
            <h1 className="mt-2 text-2xl font-semibold text-gray-900">Ops — Add Projects & Workstreams</h1>
            <p className="mt-1 text-sm text-gray-600">
              Use this to create new work. Person pages are for updating progress/status.
            </p>
          </div>

          <button
            onClick={loadAll}
            className="rounded-lg border bg-white px-3 py-2 text-sm text-gray-700 shadow-sm hover:bg-gray-50"
          >
            Refresh
          </button>
        </div>

        {msg ? (
          <div className="mt-4 rounded-xl border bg-white p-3 text-sm text-gray-800">{msg}</div>
        ) : null}

        {loading ? (
          <div className="mt-6 rounded-xl border bg-white p-6 text-sm text-gray-700">Loading…</div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* LEFT: Create new project + first workstream */}
            <div className="rounded-xl border bg-white p-5 shadow-sm">
              <div className="text-sm font-semibold text-gray-900">Create NEW Project + Workstream</div>
              <div className="mt-1 text-xs text-gray-600">
                Best for fresh projects (avoids duplicate project names).
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3">
                <div>
                  <label className="text-xs text-gray-600">Project name</label>
                  <input
                    className="mt-1 w-full rounded border p-2 text-sm"
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                    placeholder="e.g., AIDC vendor DD — Jan 2026"
                  />
                </div>

                <div>
                  <label className="text-xs text-gray-600">Project type</label>
                  <select
                    className="mt-1 w-full rounded border p-2 text-sm"
                    value={projectType}
                    onChange={(e) => setProjectType(e.target.value as any)}
                  >
                    {PROJECT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t.toUpperCase()}
                      </option>
                    ))}
                  </select>
                </div>

                <hr className="my-2" />

                <WorkstreamForm
                  team={team}
                  workstreamName={workstreamName}
                  setWorkstreamName={setWorkstreamName}
                  angleType={angleType}
                  setAngleType={setAngleType}
                  wsStatus={wsStatus}
                  setWsStatus={setWsStatus}
                  assignedTo={assignedTo}
                  setAssignedTo={setAssignedTo}
                  expectedCalls={expectedCalls}
                  setExpectedCalls={setExpectedCalls}
                  companies={companies}
                  setCompanies={setCompanies}
                  internalCoverage={internalCoverage}
                  setInternalCoverage={setInternalCoverage}
                  externalNeeded={externalNeeded}
                  setExternalNeeded={setExternalNeeded}
                />

                <button
                  onClick={createProjectAndWorkstream}
                  className="mt-2 rounded-lg border bg-white px-4 py-2 text-sm hover:bg-gray-50"
                >
                  Create Project + Workstream
                </button>
              </div>
            </div>

            {/* RIGHT: Add workstream to existing project */}
            <div className="rounded-xl border bg-white p-5 shadow-sm">
              <div className="text-sm font-semibold text-gray-900">Add Workstream to EXISTING Project</div>
              <div className="mt-1 text-xs text-gray-600">
                Great when the same project has multiple angles (Customer + Competitors, etc.).
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3">
                <div>
                  <label className="text-xs text-gray-600">Select project</label>
                  <select
                    className="mt-1 w-full rounded border p-2 text-sm"
                    value={existingProjectId}
                    onChange={(e) => setExistingProjectId(e.target.value)}
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} — {p.project_type.toUpperCase()}
                      </option>
                    ))}
                  </select>
                </div>

                <WorkstreamForm
                  team={team}
                  workstreamName={workstreamName}
                  setWorkstreamName={setWorkstreamName}
                  angleType={angleType}
                  setAngleType={setAngleType}
                  wsStatus={wsStatus}
                  setWsStatus={setWsStatus}
                  assignedTo={assignedTo}
                  setAssignedTo={setAssignedTo}
                  expectedCalls={expectedCalls}
                  setExpectedCalls={setExpectedCalls}
                  companies={companies}
                  setCompanies={setCompanies}
                  internalCoverage={internalCoverage}
                  setInternalCoverage={setInternalCoverage}
                  externalNeeded={externalNeeded}
                  setExternalNeeded={setExternalNeeded}
                />

                <button
                  onClick={addWorkstreamToExistingProject}
                  className="mt-2 rounded-lg border bg-white px-4 py-2 text-sm hover:bg-gray-50"
                >
                  Add Workstream
                </button>

                <div className="mt-2 text-xs text-gray-500">
                  Tip: In your naming, keep workstream names consistent: “Customer”, “Competitors”, “Utilities”.
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="mt-6 rounded-xl border bg-white p-4 text-sm text-gray-700">
          <div className="font-semibold">Where to manage progress?</div>
          <div className="mt-1">
            After adding work here, go to Home → click a person tab → update checkboxes / pause / archive.
          </div>
        </div>
      </div>
    </main>
  );
}

function WorkstreamForm(props: {
  team: TeamMember[];
  workstreamName: string;
  setWorkstreamName: (v: string) => void;
  angleType: string;
  setAngleType: (v: string) => void;
  wsStatus: "active" | "paused";
  setWsStatus: (v: "active" | "paused") => void;
  assignedTo: string;
  setAssignedTo: (v: string) => void;
  expectedCalls: number;
  setExpectedCalls: (v: number) => void;
  companies: number;
  setCompanies: (v: number) => void;
  internalCoverage: "full" | "medium" | "light" | "none";
  setInternalCoverage: (v: any) => void;
  externalNeeded: boolean;
  setExternalNeeded: (v: boolean) => void;
}) {
  const {
    team,
    workstreamName,
    setWorkstreamName,
    angleType,
    setAngleType,
    wsStatus,
    setWsStatus,
    assignedTo,
    setAssignedTo,
    expectedCalls,
    setExpectedCalls,
    companies,
    setCompanies,
    internalCoverage,
    setInternalCoverage,
    externalNeeded,
    setExternalNeeded,
  } = props;

  return (
    <>
      <div>
        <label className="text-xs text-gray-600">Workstream name</label>
        <input
          className="mt-1 w-full rounded border p-2 text-sm"
          value={workstreamName}
          onChange={(e) => setWorkstreamName(e.target.value)}
          placeholder="e.g., Customer Angle"
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="text-xs text-gray-600">Angle type</label>
          <input
            className="mt-1 w-full rounded border p-2 text-sm"
            value={angleType}
            onChange={(e) => setAngleType(e.target.value)}
            placeholder="customer / competitors / utilities"
          />
        </div>

        <div>
          <label className="text-xs text-gray-600">Status</label>
          <select
            className="mt-1 w-full rounded border p-2 text-sm"
            value={wsStatus}
            onChange={(e) => setWsStatus(e.target.value as any)}
          >
            {WS_STATUS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className="text-xs text-gray-600">Assigned to</label>
        <select
          className="mt-1 w-full rounded border p-2 text-sm"
          value={assignedTo}
          onChange={(e) => setAssignedTo(e.target.value)}
        >
          {team.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name} ({t.role}) — {t.id.slice(0, 8)}…
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="text-xs text-gray-600">Expected calls</label>
          <input
            type="number"
            className="mt-1 w-full rounded border p-2 text-sm"
            value={expectedCalls}
            onChange={(e) => setExpectedCalls(Number(e.target.value))}
          />
        </div>
        <div>
          <label className="text-xs text-gray-600">Companies</label>
          <input
            type="number"
            className="mt-1 w-full rounded border p-2 text-sm"
            value={companies}
            onChange={(e) => setCompanies(Number(e.target.value))}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="text-xs text-gray-600">Internal coverage</label>
          <select
            className="mt-1 w-full rounded border p-2 text-sm"
            value={internalCoverage}
            onChange={(e) => setInternalCoverage(e.target.value)}
          >
            {COVERAGE.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <label className="mt-6 flex items-center gap-2 text-sm text-gray-700">
          <input
            type="checkbox"
            checked={externalNeeded}
            onChange={(e) => setExternalNeeded(e.target.checked)}
          />
          External recruiting needed
        </label>
      </div>
    </>
  );
}
