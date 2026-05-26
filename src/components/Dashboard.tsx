"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { AiSession, DashboardData, ReviewDecision } from "@/lib/types";

type ActionState = {
  tone: "neutral" | "success" | "warning" | "error";
  message: string;
};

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
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<ActionState>({
    tone: "neutral",
    message: "Ready for the five-step live compliance scenario.",
  });

  const load = useCallback(async (userId = selectedUserId) => {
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
  }, [selectedUserId]);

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

  const firstVisibleMatter = data?.matters[0];
  const blockedMatter = useMemo(() => {
    if (!data) return null;
    return data.allMatters.find((matter) => !data.matters.some((visible) => visible.id === matter.id)) ?? null;
  }, [data]);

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

    setAction({
      tone: payload.status === "clear" ? "success" : "warning",
      message:
        payload.status === "clear"
          ? `Access clear. Database returned ${payload.rows.length} permitted matter row.`
          : "Blocked. Zero matter rows returned and BLOCKED_ACCESS was appended.",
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
          : "Session blocked. The matter remains invisible to this user.",
    });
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
    await load(data.currentUser.id);
  }

  if (loading && !data) {
    return <main className="screen-shell">Loading compliance engine...</main>;
  }

  if (!data) {
    return <main className="screen-shell">Dashboard unavailable. Check Supabase credentials and seed data.</main>;
  }

  const pendingSessions = data.sessions.filter((session) => session.review_status === "pending");

  return (
    <main className="screen-shell">
      <section className="topbar">
        <div>
          <p className="eyebrow">BRAHMO Compliance Engine</p>
          <h1>Ethical Walls + Audit Trail</h1>
        </div>
        <label className="switcher">
          <span>User context</span>
          <select value={selectedUserId} onChange={(event) => setSelectedUserId(event.target.value)}>
            {data.users.map((user) => (
              <option key={user.id} value={user.id}>
                {user.name} - {user.role}
              </option>
            ))}
          </select>
        </label>
      </section>

      <section className="metrics-grid" aria-label="Compliance metrics">
        <Metric label="Sessions" value={data.metrics.totalSessions} />
        <Metric label="Reviewed" value={`${data.metrics.reviewedSessions} (${data.metrics.reviewRate}%)`} />
        <Metric label="Pending" value={data.metrics.pendingSessions} />
        <Metric label="Blocked" value={data.metrics.blockedEvents} />
        <Metric label="Overdue SLA" value={data.metrics.overdueReviews} />
      </section>

      <section className={`notice notice-${action.tone}`}>{action.message}</section>

      <section className="command-band">
        <button disabled={!firstVisibleMatter} onClick={() => firstVisibleMatter && startSession(firstVisibleMatter.id)}>
          Start Audited Session
        </button>
        <button disabled={!firstVisibleMatter} onClick={() => firstVisibleMatter && runAccessCheck(firstVisibleMatter.id)}>
          Check Permitted Matter
        </button>
        <button disabled={!blockedMatter} onClick={() => blockedMatter && runAccessCheck(blockedMatter.id)}>
          Attempt Cross-Wall Access
        </button>
        <a className="button-link" href="/api/export">
          Export CSV
        </a>
      </section>

      <section className="content-grid">
        <div className="panel">
          <div className="panel-heading">
            <h2>Accessible Matters</h2>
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
                    <p>Not visible in this user context</p>
                  </div>
                  <span className="badge">zero rows</span>
                </div>
              ))}
          </div>
        </div>

        <div className="panel">
          <div className="panel-heading">
            <h2>Review Queue</h2>
            <span>{pendingSessions.length} pending</span>
          </div>
          {pendingSessions.slice(0, 5).map((session) => (
            <div className="queue-row" key={session.id}>
              <div>
                <strong>{session.id}</strong>
                <p>{session.users?.name ?? session.user_id} | {session.matters?.matter_name ?? session.matter_id}</p>
              </div>
              <button onClick={() => reviewSession(session, "approved_with_edits")}>Approve with edits</button>
            </div>
          ))}
          {pendingSessions.length === 0 && <p className="empty">No pending sessions in this context.</p>}
        </div>
      </section>

      <section className="wide-grid">
        <div className="panel">
          <div className="panel-heading">
            <h2>Recent Sessions</h2>
            <span>hash only, no AI output text</span>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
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
            <h2>Blocked Access Log</h2>
            <span>append-only evidence</span>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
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
