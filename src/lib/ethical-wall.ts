import crypto from "node:crypto";
import { getSupabaseAdmin } from "./supabase";
import type { BlockedAccessEvent, Matter } from "./types";

export type AccessResult =
  | { status: "clear"; matter: Matter }
  | { status: "blocked"; matter: null; event: BlockedAccessEvent | null };

export async function listVisibleMatters(userId: string) {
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
    .from("matters")
    .select("id, client_id, matter_name, practice_area, court, status, clients(id, name)")
    .in("id", matterIds)
    .order("id", { ascending: true });

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []) as unknown as Matter[];
}

export async function listAllMatters() {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("matters")
    .select("id, client_id, matter_name, practice_area, court, status, clients(id, name)")
    .order("id", { ascending: true });

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []) as unknown as Matter[];
}

export async function checkAccess(userId: string, matterId: string): Promise<AccessResult> {
  const supabase = getSupabaseAdmin();

  const { data: permission, error } = await supabase
    .from("matter_permissions")
    .select("matter_id")
    .eq("user_id", userId)
    .eq("matter_id", matterId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  if (!permission) {
    const event = await logBlockedAccess(userId, matterId, "no_permission");
    return { status: "blocked", matter: null, event };
  }

  const { data: matter, error: matterError } = await supabase
    .from("matters")
    .select("id, client_id, matter_name, practice_area, court, status, clients(id, name)")
    .eq("id", matterId)
    .maybeSingle();

  if (matterError) {
    throw new Error(matterError.message);
  }

  if (!matter) {
    const event = await logBlockedAccess(userId, matterId, "not_found_or_no_permission");
    return { status: "blocked", matter: null, event };
  }

  return { status: "clear", matter: matter as unknown as Matter };
}

export async function logBlockedAccess(
  userId: string,
  matterId: string,
  reason: string,
  details?: string,
) {
  const supabase = getSupabaseAdmin();
  const timestamp = new Date().toISOString();
  const eventId = `block_${crypto.randomUUID()}`;

  const { data: recentEvents } = await supabase
    .from("blocked_access_log")
    .select("event_id, record_hash, timestamp")
    .eq("user_id", userId)
    .gte("timestamp", new Date(Date.now() - 60 * 60 * 1000).toISOString())
    .order("timestamp", { ascending: false });

  const alertTier =
    (recentEvents?.length ?? 0) >= 4 ? "critical" : (recentEvents?.length ?? 0) >= 2 ? "warning" : "info";
  const previousHash = recentEvents?.[0]?.record_hash ?? null;
  const safeDetails =
    details ?? `Access attempt blocked without revealing matter metadata. user=${userId} matter=${matterId}`;
  const recordHash = crypto
    .createHash("sha256")
    .update([eventId, userId, matterId, reason, safeDetails, timestamp, previousHash ?? ""].join("|"))
    .digest("hex");

  const insertWithForensics = {
    event_id: eventId,
    user_id: userId,
    attempted_matter_id: matterId,
    reason,
    details: safeDetails,
    timestamp,
    alert_tier: alertTier,
    previous_hash: previousHash,
    record_hash: recordHash,
  };

  const { data, error } = await supabase
    .from("blocked_access_log")
    .insert(insertWithForensics)
    .select("event_id, user_id, attempted_matter_id, reason, details, timestamp, alert_tier, previous_hash, record_hash")
    .single();

  if (!error) {
    return data as BlockedAccessEvent;
  }

  const fallback = {
    event_id: eventId,
    user_id: userId,
    attempted_matter_id: matterId,
    reason,
    details: safeDetails,
    timestamp,
  };

  const { data: fallbackData, error: fallbackError } = await supabase
    .from("blocked_access_log")
    .insert(fallback)
    .select("event_id, user_id, attempted_matter_id, reason, details, timestamp")
    .single();

  if (fallbackError) {
    throw new Error(fallbackError.message);
  }

  return fallbackData as BlockedAccessEvent;
}
