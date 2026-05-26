import { recordReview } from "@/lib/audit-trail";
import type { ReviewDecision } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      sessionId?: string;
      reviewerId?: string;
      decision?: ReviewDecision;
      notes?: string;
    };

    if (!body.sessionId || !body.reviewerId || !body.decision) {
      return Response.json({ error: "sessionId, reviewerId, and decision are required" }, { status: 400 });
    }

    const session = await recordReview(
      body.sessionId,
      body.reviewerId,
      body.decision,
      body.notes ?? "Reviewed in compliance dashboard.",
    );

    return Response.json({ status: "reviewed", session });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Unknown review error" },
      { status: 500 },
    );
  }
}
