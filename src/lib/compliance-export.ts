import { getSupabaseAdmin } from "./supabase";
import type { AiSession, BlockedAccessEvent, Client } from "./types";

function csvEscape(value: unknown) {
  const text = value === null || value === undefined ? "" : String(value);
  return `"${text.replaceAll('"', '""')}"`;
}

function buildClientLabels(clients: Pick<Client, "id" | "name">[]) {
  const labels = new Map<string, string>();
  clients.forEach((client, index) => {
    labels.set(client.id, `Client ${String.fromCharCode(65 + index)}`);
  });
  return labels;
}

export async function buildComplianceCsv(from?: string, to?: string) {
  const supabase = getSupabaseAdmin();

  let sessionsQuery = supabase
    .from("ai_sessions")
    .select(
      "id, user_id, matter_id, session_start, session_end, query_type, output_token_count, output_hash, review_status, reviewer_id, review_timestamp, review_decision, review_notes, users!ai_sessions_user_id_fkey(id, name, role), reviewer:users!ai_sessions_reviewer_id_fkey(id, name, role), matters(id, matter_name, practice_area, client_id, clients(id, name))",
    )
    .order("session_start", { ascending: false });

  let blockedQuery = supabase
    .from("blocked_access_log")
    .select(
      "event_id, user_id, attempted_matter_id, reason, details, timestamp, users(id, name, role)",
    )
    .order("timestamp", { ascending: false });

  if (from) {
    sessionsQuery = sessionsQuery.gte("session_start", from);
    blockedQuery = blockedQuery.gte("timestamp", from);
  }

  if (to) {
    sessionsQuery = sessionsQuery.lte("session_start", to);
    blockedQuery = blockedQuery.lte("timestamp", to);
  }

  const [{ data: sessions, error: sessionError }, { data: blockedEvents, error: blockedError }, { data: clients, error: clientError }] =
    await Promise.all([
      sessionsQuery,
      blockedQuery,
      supabase.from("clients").select("id, name").order("id", { ascending: true }),
    ]);

  if (sessionError) throw new Error(sessionError.message);
  if (blockedError) throw new Error(blockedError.message);
  if (clientError) throw new Error(clientError.message);

  const clientLabels = buildClientLabels((clients ?? []) as Pick<Client, "id" | "name">[]);
  const rows = [
    [
      "Record Type",
      "Date",
      "User",
      "Role",
      "Client",
      "Matter Type",
      "Practice Area",
      "Query Type",
      "Output Hash",
      "Review Status",
      "Reviewer",
      "Review Date",
      "Decision",
      "Blocked Reason",
      "Alert Tier",
      "Forensic Hash",
    ],
  ];

  for (const session of ((sessions ?? []) as unknown as AiSession[])) {
    const clientId = session.matters?.clients?.id ?? "";
    rows.push([
      "AI_SESSION",
      session.session_start,
      session.users?.name ?? session.user_id,
      session.users?.role ?? "",
      clientLabels.get(clientId) ?? "Client",
      session.matters?.matter_name ? "Matter" : session.matter_id,
      session.matters?.practice_area ?? "",
      session.query_type,
      session.output_hash ?? "",
      session.review_status,
      session.reviewer?.name ?? "",
      session.review_timestamp ?? "",
      session.review_decision ?? "",
      "",
      "",
      "",
    ]);
  }

  for (const event of ((blockedEvents ?? []) as unknown as BlockedAccessEvent[])) {
    const clientId = event.matters?.clients?.id ?? "";
    rows.push([
      "BLOCKED_ACCESS",
      event.timestamp,
      event.users?.name ?? event.user_id,
      event.users?.role ?? "",
      clientLabels.get(clientId) ?? "Client",
      "Attempted matter",
      event.matters?.practice_area ?? "",
      "",
      "",
      "",
      "",
      "",
      "",
      event.reason,
      event.alert_tier ?? "",
      event.record_hash ?? "",
    ]);
  }

  return rows.map((row) => row.map(csvEscape).join(",")).join("\r\n");
}
