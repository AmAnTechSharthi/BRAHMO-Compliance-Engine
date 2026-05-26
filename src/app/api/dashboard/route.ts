import { listAllMatters, listVisibleMatters } from "@/lib/ethical-wall";
import { getSupabaseAdmin } from "@/lib/supabase";
import type { BlockedAccessEvent, DashboardData, FirmUser } from "@/lib/types";
import { listAllSessions, listSessionsForUser } from "@/lib/audit-trail";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const userId = url.searchParams.get("userId") ?? "user_priya";
    const supabase = getSupabaseAdmin();

    const { data: users, error: usersError } = await supabase
      .from("users")
      .select("id, name, email, role, sra_number")
      .order("role", { ascending: false })
      .order("name", { ascending: true });

    if (usersError) throw new Error(usersError.message);

    const currentUser =
      ((users ?? []) as FirmUser[]).find((user) => user.id === userId) ?? ((users ?? []) as FirmUser[])[0];

    if (!currentUser) {
      return Response.json({ error: "No users found. Run supabase/seed.sql first." }, { status: 500 });
    }

    const blockedQuery = supabase
      .from("blocked_access_log")
      .select("event_id, user_id, attempted_matter_id, reason, details, timestamp, users(id, name, role)")
      .order("timestamp", { ascending: false })
      .limit(currentUser.role === "partner" ? 20 : 5);

    const [matters, sessions, allMatters, partnerSessions, blockedResult] = await Promise.all([
      listVisibleMatters(currentUser.id),
      currentUser.role === "partner" ? listAllSessions() : listSessionsForUser(currentUser.id),
      listAllMatters(),
      listAllSessions(),
      currentUser.role === "partner" ? blockedQuery : blockedQuery.eq("user_id", currentUser.id),
    ]);

    if (blockedResult.error) throw new Error(blockedResult.error.message);

    const reviewedSessions = partnerSessions.filter((session) => session.review_status === "reviewed").length;
    const pendingSessions = partnerSessions.filter((session) => session.review_status === "pending").length;

    const data: DashboardData = {
      users: (users ?? []) as FirmUser[],
      currentUser,
      matters,
      sessions,
      blockedEvents: (blockedResult.data ?? []) as unknown as BlockedAccessEvent[],
      allMatters,
      metrics: {
        totalSessions: partnerSessions.length,
        reviewedSessions,
        pendingSessions,
        blockedEvents: blockedResult.data?.length ?? 0,
        reviewRate: partnerSessions.length ? Math.round((reviewedSessions / partnerSessions.length) * 100) : 0,
        exportableRecords: partnerSessions.length + (blockedResult.data?.length ?? 0),
      },
    };

    return Response.json(data);
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Unknown dashboard error" },
      { status: 500 },
    );
  }
}
