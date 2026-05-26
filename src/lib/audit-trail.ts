import crypto from "node:crypto";
import { checkAccess, logBlockedAccess } from "./ethical-wall";
import { getSupabaseAdmin } from "./supabase";
import type { AiSession, ReviewDecision } from "./types";

export async function listSessionsForUser(userId: string) {
  const supabase = getSupabaseAdmin();

  const { data: permissions, error: permissionError } = await supabase
    .from("matter_permissions")
    .select("matter_id")
    .eq("user_id", userId);

  if (permissionError) {
    throw new Error(permissionError.message);
  }

  const matterIds = permissions?.map((permission) => permission.matter_id) ?? [];
  if (matterIds.length === 0) {
    return [];
  }

  const { data, error } = await supabase
    .from("ai_sessions")
    .select(
      "id, user_id, matter_id, session_start, session_end, query_type, output_token_count, output_hash, review_status, reviewer_id, review_timestamp, review_decision, review_notes, users!ai_sessions_user_id_fkey(id, name, role), reviewer:users!ai_sessions_reviewer_id_fkey(id, name, role), matters(id, matter_name, practice_area, clients(id, name))",
    )
    .in("matter_id", matterIds)
    .order("session_start", { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []) as unknown as AiSession[];
}

export async function listAllSessions() {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("ai_sessions")
    .select(
      "id, user_id, matter_id, session_start, session_end, query_type, output_token_count, output_hash, review_status, reviewer_id, review_timestamp, review_decision, review_notes, users!ai_sessions_user_id_fkey(id, name, role), reviewer:users!ai_sessions_reviewer_id_fkey(id, name, role), matters(id, matter_name, practice_area, clients(id, name))",
    )
    .order("session_start", { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []) as unknown as AiSession[];
}

export async function recordSessionStart(userId: string, matterId: string, queryType = "draft") {
  const supabase = getSupabaseAdmin();

  const { data: permission, error: permissionError } = await supabase
    .from("matter_permissions")
    .select("permission_level")
    .eq("user_id", userId)
    .eq("matter_id", matterId)
    .maybeSingle();

  if (permissionError) {
    throw new Error(permissionError.message);
  }

  if (!permission) {
    const access = await checkAccess(userId, matterId);
    return { access, session: null };
  }

  if (permission.permission_level !== "full") {
    const event = await logBlockedAccess(
      userId,
      matterId,
      "insufficient_permission",
      `AI session start blocked because user=${userId} has ${permission.permission_level} access on matter=${matterId}.`,
    );

    return {
      access: {
        status: "blocked" as const,
        matter: null,
        event,
      },
      session: null,
    };
  }

  const access = await checkAccess(userId, matterId);
  if (access.status === "blocked") {
    return { access, session: null };
  }

  const id = `sess_${crypto.randomUUID()}`;

  const { data, error } = await supabase
    .from("ai_sessions")
    .insert({
      id,
      user_id: userId,
      matter_id: matterId,
      session_start: new Date().toISOString(),
      query_type: queryType,
      review_status: "pending",
      privilege_class: "attorney_client",
    })
    .select("id, user_id, matter_id, session_start, session_end, query_type, output_token_count, output_hash, review_status, reviewer_id, review_timestamp, review_decision, review_notes")
    .single();

  if (error) {
    const { data: fallbackData, error: fallbackError } = await supabase
      .from("ai_sessions")
      .insert({
        id,
        user_id: userId,
        matter_id: matterId,
        session_start: new Date().toISOString(),
        query_type: queryType,
        review_status: "pending",
      })
      .select("id, user_id, matter_id, session_start, session_end, query_type, output_token_count, output_hash, review_status, reviewer_id, review_timestamp, review_decision, review_notes")
      .single();

    if (fallbackError) {
      throw new Error(fallbackError.message);
    }

    return { access, session: fallbackData as AiSession };
  }

  return { access, session: data as AiSession };
}

export async function recordSessionEnd(sessionId: string, outputText?: string) {
  const supabase = getSupabaseAdmin();
  const outputHash = crypto
    .createHash("sha256")
    .update(outputText ?? `demo-output:${sessionId}:${Date.now()}`)
    .digest("hex");

  const { data, error } = await supabase
    .from("ai_sessions")
    .update({
      session_end: new Date().toISOString(),
      output_token_count: 2400 + Math.floor(Math.random() * 1200),
      output_hash: outputHash,
    })
    .eq("id", sessionId)
    .select("id, user_id, matter_id, session_start, session_end, query_type, output_token_count, output_hash, review_status, reviewer_id, review_timestamp, review_decision, review_notes")
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return data as AiSession;
}

export async function recordReview(
  sessionId: string,
  reviewerId: string,
  decision: ReviewDecision,
  notes: string,
) {
  const supabase = getSupabaseAdmin();
  const status = decision === "rejected" ? "rejected" : "reviewed";

  const { data, error } = await supabase
    .from("ai_sessions")
    .update({
      review_status: status,
      reviewer_id: reviewerId,
      review_timestamp: new Date().toISOString(),
      review_decision: decision,
      review_notes: notes,
    })
    .eq("id", sessionId)
    .select("id, user_id, matter_id, session_start, session_end, query_type, output_token_count, output_hash, review_status, reviewer_id, review_timestamp, review_decision, review_notes")
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return data as AiSession;
}
