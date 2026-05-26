"use client";

import { useCallback, useEffect, useState } from "react";
import type { AiSession, DashboardData, ReviewDecision } from "@/lib/types";

type ActionState = {
  tone: "neutral" | "success" | "warning" | "error";
  message: string;
};

type ProofRecord = {
  title: string;
  rows: { label: string; value: string }[];
  json?: string;
} | null;

function formatDate(value: string | null | undefined) {
  if (!value) return "Pending";
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function statusClass(status: string) {
  if (status === "reviewed" || status === "clear" || status === "created") return "badge badge-green";
  if (status === "blocked" || status === "rejected" || status === "critical") return "badge badge-red";
  return "badge badge-amber";
}

export default function Dashboard() {
  const [selectedUserId, setSelectedUserId] = useState("user_priya");
  const [selectedMatterId, setSelectedMatterId] = useState("matter_1");
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<ActionState>({
    tone: "neutral",
    message: "Ready for the five-step live compliance scenario.",
  });
  const [proofRecord, setProofRecord] = useState<ProofRecord>(null);

  const load = useCallback(async (userId: string) => {
    setLoading(true);
    const response = await fetch(`/api/dashboard?userId=${encodeURIComponent(userId)}`, { cache: "no-store" });
    const payload = await response.json();

    if (!response.ok) {
      setAction({ tone: "error", message: payload.error ?? "Dashboard load failed." });
      setLoading(false);
      return;
    }

    setData(payload);
    setLoading(false);
  }, []);

  function handleUserChange(userId: string) {
    setSelectedUserId(userId);
    setData(null);
    setLoading(true);
    setProofRecord(null);
    setAction({
      tone: "neutral",
      message: "User context changed. Loading database-filtered access boundary.",
    });
  }

  useEffect(() => {
    let isCurrent = true;

    async function refresh() {
      setLoading(true);
      const response = await fetch(`/api/dashboard?userId=${encodeURIComponent(selectedUserId)}`, { cache: "no-store" });
      const payload = await response.json();

      if (!isCurrent) return;

      if (!response.ok) {
        setAction({ tone: "error", message: payload.error ?? "Dashboard load failed." });
        setLoading(false);
        return;
      }

      setData(payload);
      setLoading(false);
    }

    void refresh();

    return () => {
      isCurrent = false;
    };
  }, [selectedUserId]);

  async function runAccessCheck(matterId: string) {
    if (!data) return;
    const response = await fetch("/api/access-check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: data.currentUser.id, matterId }),
    });
    const payload = await response.json();

    if (!response.ok) {
      setAction({ tone: "error", message: payload.error ?? "Access check failed." });
      return;
    }

    const isClear = payload.status === "clear";

    setAction({
      tone: isClear ? "success" : "warning",
      message:
        isClear
          ? `Access clear. Database returned ${payload.rows.length} permitted matter row.`
          : "Blocked. Zero matter rows returned and BLOCKED_ACCESS was appended.",
    });
    setProofRecord({
      title: isClear ? "Permitted matter response" : "Blocked access logged",
      rows: isClear
        ? [
            { label: "user", value: data.currentUser.name },
            { label: "matter", value: matterId },
            { label: "response_rows", value: String(payload.rows.length) },
          ]
        : [
            { label: "event_id", value: payload.event?.event_id ?? "pending" },
            { label: "user", value: data.currentUser.name },
            { label: "attempted_matter", value: matterId },
            { label: "response", value: "[]" },
          ],
      json: isClear
        ? JSON.stringify({ clear: true, data: payload.rows }, null, 2)
        : JSON.stringify({ clear: false, data: [] }, null, 2),
    });
    await load(data.currentUser.id);
  }

  async function startSession(matterId: string) {
    if (!data) return;
    const response = await fetch("/api/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: data.currentUser.id, matterId, queryType: "draft" }),
    });
    const payload = await response.json();

    if (!response.ok) {
      setAction({ tone: "error", message: payload.error ?? "Session creation failed." });
      return;
    }

    setAction({
      tone: payload.status === "created" ? "success" : "warning",
      message:
        payload.status === "created"
          ? `AI session audited with output hash ${payload.session.output_hash}.`
          : "Session blocked. Zero rows returned and BLOCKED_ACCESS was appended.",
    });
    if (payload.status === "created") {
      setProofRecord({
        title: "Session created successfully",
        rows: [
          { label: "session_id", value: payload.session.id },
          { label: "user", value: data.currentUser.name },
          { label: "matter", value: payload.session.matter_id },
          { label: "review_status", value: payload.session.review_status },
          { label: "output_hash", value: payload.session.output_hash ?? "pending" },
        ],
        json: JSON.stringify(
          {
            session_id: payload.session.id,
            user: data.currentUser.name,
            matter: payload.session.matter_id,
            review_status: payload.session.review_status,
          },
          null,
          2,
        ),
      });
    } else {
      setProofRecord({
        title: "Session blocked by ethical wall",
        rows: [
          { label: "event_id", value: payload.access?.event?.event_id ?? "logged" },
          { label: "user", value: data.currentUser.name },
          { label: "attempted_matter", value: matterId },
          { label: "reason", value: payload.access?.event?.reason ?? "blocked" },
          { label: "response", value: "[]" },
        ],
        json: JSON.stringify(
          {
            clear: false,
            session: null,
            reason: payload.access?.event?.reason ?? "blocked",
            data: [],
          },
          null,
          2,
        ),
      });
    }
    await load(data.currentUser.id);
  }

  async function reviewSession(session: AiSession, decision: ReviewDecision) {
    if (!data) return;
    const partner = data.users.find((user) => user.role === "partner") ?? data.currentUser;
    const response = await fetch("/api/review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sessionId: session.id,
        reviewerId: partner.id,
        decision,
        notes: "Added client cooperation details.",
      }),
    });
    const payload = await response.json();

    if (!response.ok) {
      setAction({ tone: "error", message: payload.error ?? "Review failed." });
      return;
    }

    setAction({ tone: "success", message: `Review recorded: ${payload.session.review_decision}.` });
    setProofRecord({
      title: "Review chain updated",
      rows: [
        { label: "session_id", value: payload.session.id },
        { label: "reviewer", value: partner.name },
        { label: "decision", value: payload.session.review_decision ?? "reviewed" },
        { label: "review_timestamp", value: formatDate(payload.session.review_timestamp) },
      ],
      json: JSON.stringify(
        {
          session_id: payload.session.id,
          reviewer: partner.name,
          decision: payload.session.review_decision,
          review_timestamp: payload.session.review_timestamp,
        },
        null,
        2,
      ),
    });
    await load(data.currentUser.id);
  }

  if (loading && !data) {
    return <main className="screen-shell">Loading compliance engine...</main>;
  }

  if (!data) {
    return <main className="screen-shell">Dashboard unavailable. Check Supabase credentials and seed data.</main>;
  }

  const pendingSessions = data.sessions.filter((session) => session.review_status === "pending");
  const visibleMatterIds = new Set(data.matters.map((matter) => matter.id));
  const hiddenMatterIds = data.allMatters.filter((matter) => !visibleMatterIds.has(matter.id)).map((matter) => matter.id);
  const hiddenMatterText = hiddenMatterIds.length > 0 ? hiddenMatterIds.join(", ") : "none";
  const selectedMatter = data.allMatters.find((matter) => matter.id === selectedMatterId) ?? data.allMatters[0];
  const isPartner = data.currentUser.role === "partner";

  return (
    <main className="screen-shell">
      <section className="app-header">
        <div className="title-block">
          <div className="brand-lockup">
            <div className="brand-mark">B</div>
            <div>
              <p className="brand-title">BRAHMO Compliance Engine</p>
              <p className="brand-subtitle">Legal AI governance and regulator evidence console</p>
            </div>
          </div>
          <h1>Regulator-ready AI governance</h1>
          <p className="hero-copy">
            Matter-level ethical walls, audit trails, blocked-access evidence, partner review, and anonymized
            compliance export.
          </p>
          <div className="hero-badges" aria-label="Core compliance controls">
            <span>Database RLS</span>
            <span>Append-only blocked log</span>
            <span>Hash-only outputs</span>
            <span>Anonymized CSV export</span>
          </div>
        </div>
        <div className="command-center">
          <div className="context-panel">
            <label className="field-control">
              <span>Demo user context</span>
              <select value={selectedUserId} onChange={(event) => handleUserChange(event.target.value)}>
                {data.users.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.name} - {user.role}
                  </option>
                ))}
              </select>
            </label>
            <label className="field-control matter-control">
              <span>Matter to test</span>
              <select value={selectedMatter?.id ?? selectedMatterId} onChange={(event) => setSelectedMatterId(event.target.value)}>
                {data.allMatters.map((matter) => (
                  <option key={matter.id} value={matter.id}>
                    {matter.id} - {matter.practice_area}
                  </option>
                ))}
              </select>
            </label>
            <div className="context-actions">
              <button className="btn btn-primary" disabled={!selectedMatter} onClick={() => selectedMatter && startSession(selectedMatter.id)}>
                Start audited session
              </button>
              <button className="btn btn-secondary" disabled={!selectedMatter} onClick={() => selectedMatter && runAccessCheck(selectedMatter.id)}>
                Check access only
              </button>
              <a
                className="btn btn-export"
                href="/api/export"
                onClick={() =>
                  setAction({
                    tone: "success",
                    message: "CSV exported with anonymized clients and hash-only outputs.",
                  })
                }
              >
                Export CSV
              </a>
            </div>
            <div className="context-summary">
              <div>
                <span>Current user</span>
                <strong>{data.currentUser.name}</strong>
                <p>{data.currentUser.role} | {data.currentUser.sra_number ?? "No SRA number"}</p>
              </div>
              <div>
                <span>Selected matter</span>
                <strong>{selectedMatter?.id ?? "none"}</strong>
                <p>{selectedMatter?.matter_name ?? "No matter selected"}</p>
              </div>
            </div>
            <div className="demo-status">
              <StatusLine label="Allowed Matters" value={data.matters.map((matter) => matter.id).join(", ") || "none"} />
              <StatusLine label="Not Returned" value={hiddenMatterText} />
              <StatusLine label="Security Mode" value="Database RLS + append-only log" />
            </div>
          </div>

          <section className="metrics-grid" aria-label="Compliance metrics">
            <Metric label="Sessions" value={data.metrics.totalSessions} />
            <Metric label="Reviewed" value={`${data.metrics.reviewedSessions} (${data.metrics.reviewRate}%)`} />
            <Metric label="Pending Review" value={data.metrics.pendingSessions} />
            <Metric label="Blocked Attempts" value={data.metrics.blockedEvents} />
            <Metric label="Exportable Records" value={data.metrics.exportableRecords} />
          </section>
        </div>
      </section>

      <section className={`notice notice-${action.tone}`}>{action.message}</section>
      {proofRecord && <ProofResult record={proofRecord} />}

      <section className="content-grid">
        <div className="panel">
          <div className="panel-heading">
            <div>
              <p className="section-kicker">Database-filtered result</p>
              <h2>Accessible matters</h2>
            </div>
            <span>{data.currentUser.name}</span>
          </div>
          <div className="matter-list">
            {data.matters.map((matter) => (
              <div className="matter-row" key={matter.id}>
                <div>
                  <strong>{matter.matter_name}</strong>
                  <p>{matter.practice_area} | {matter.court ?? "N/A"}</p>
                </div>
                <span className="badge badge-green">visible</span>
              </div>
            ))}
            {data.allMatters
              .filter((matter) => !data.matters.some((visible) => visible.id === matter.id))
              .map((matter) => (
                <div className="matter-row matter-muted" key={matter.id}>
                  <div>
                    <strong>{matter.id}</strong>
                    <p>Not returned by database for this user context</p>
                  </div>
                  <span className="badge">zero rows</span>
                </div>
              ))}
          </div>
        </div>

        <div className="panel">
          <div className="panel-heading">
            <div>
              <p className="section-kicker">Partner supervision</p>
              <h2>Review queue</h2>
            </div>
            <span>{pendingSessions.length} pending</span>
          </div>
          {!isPartner && (
            <div className="restricted-box">
              <strong>Only partner can review sessions.</strong>
              <p>Switch to Advocate Sharma to approve pending sessions and complete Step 4.</p>
            </div>
          )}
          {isPartner &&
            pendingSessions.slice(0, 5).map((session) => (
              <div className="queue-row" key={session.id}>
                <div>
                  <strong>{session.id}</strong>
                  <p>{session.users?.name ?? session.user_id} | {session.matters?.matter_name ?? session.matter_id}</p>
                  {session.review_decision && (
                    <p>Decision: {session.review_decision} | Reviewer: {session.reviewer?.name ?? session.reviewer_id}</p>
                  )}
                </div>
                <button className="btn btn-secondary" onClick={() => reviewSession(session, "approved_with_edits")}>Approve with edits</button>
              </div>
            ))}
          {isPartner && pendingSessions.length === 0 && <p className="empty">No pending sessions in partner context.</p>}
        </div>
      </section>

      <section className="wide-grid">
        <div className="panel">
          <div className="panel-heading">
            <div>
              <p className="section-kicker">Audit trail</p>
              <h2>Recent sessions</h2>
            </div>
            <span>Hash only, no AI output text</span>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Session ID</th>
                  <th>Date</th>
                  <th>User</th>
                  <th>Matter</th>
                  <th>Type</th>
                  <th>Hash</th>
                  <th>Review</th>
                </tr>
              </thead>
              <tbody>
                {data.sessions.slice(0, 10).map((session) => (
                  <tr key={session.id}>
                    <td className="mono">{session.id}</td>
                    <td>{formatDate(session.session_start)}</td>
                    <td>{session.users?.name ?? session.user_id}</td>
                    <td>{session.matters?.matter_name ?? session.matter_id}</td>
                    <td>{session.query_type}</td>
                    <td className="mono">{session.output_hash ?? "pending"}</td>
                    <td><span className={statusClass(session.review_status)}>{session.review_status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="panel">
          <div className="panel-heading">
            <div>
              <p className="section-kicker">Ethical wall evidence</p>
              <h2>Blocked access log</h2>
            </div>
            <span>Append-only evidence</span>
          </div>
          {!isPartner && (
            <div className="restricted-box">
              <strong>Your blocked attempts are shown here.</strong>
              <p>Full blocked access log is visible to Partner only.</p>
            </div>
          )}
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Event ID</th>
                  <th>Time</th>
                  <th>User</th>
                  <th>Attempt</th>
                  <th>Reason</th>
                  <th>Alert</th>
                </tr>
              </thead>
              <tbody>
                {data.blockedEvents.map((event) => (
                  <tr key={event.event_id}>
                    <td className="mono">{event.event_id}</td>
                    <td>{formatDate(event.timestamp)}</td>
                    <td>{event.users?.name ?? event.user_id}</td>
                    <td>{event.attempted_matter_id}</td>
                    <td>{event.reason}</td>
                    <td><span className={statusClass(event.alert_tier ?? "pending")}>{event.alert_tier ?? "logged"}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="panel sql-proof">
        <div className="panel-heading">
          <div>
            <p className="section-kicker">Database enforcement proof</p>
            <h2>RLS policy and append-only SQL</h2>
          </div>
          <span>Show this before Supabase SQL editor proof</span>
        </div>
        <div className="sql-grid">
          <CodeBlock
            title="Matter isolation policy"
            code={`CREATE POLICY "Users see permitted matters only"
ON matters FOR SELECT
USING (
  EXISTS (
    SELECT 1
    FROM matter_permissions mp
    WHERE mp.matter_id = matters.id
      AND mp.user_id = current_app_user_id()
  )
);`}
          />
          <CodeBlock
            title="Append-only evidence table"
            code={`REVOKE UPDATE, DELETE ON blocked_access_log FROM authenticated;
REVOKE UPDATE, DELETE ON blocked_access_log FROM anon;
REVOKE TRUNCATE ON blocked_access_log FROM authenticated;
REVOKE TRUNCATE ON blocked_access_log FROM anon;`}
          />
        </div>
      </section>
    </main>
  );
}

function Metric({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="metric">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function StatusLine({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function ProofResult({ record }: { record: NonNullable<ProofRecord> }) {
  return (
    <section className="proof-result">
      <div>
        <p className="section-kicker">Live proof output</p>
        <h2>{record.title}</h2>
        <div className="proof-result-grid">
          {record.rows.map((row) => (
            <div key={row.label}>
              <span>{row.label}</span>
              <strong>{row.value}</strong>
            </div>
          ))}
        </div>
      </div>
      {record.json && <pre>{record.json}</pre>}
    </section>
  );
}

function CodeBlock({ title, code }: { title: string; code: string }) {
  return (
    <div className="code-card">
      <strong>{title}</strong>
      <pre>{code}</pre>
    </div>
  );
}
