import { checkAccess } from "@/lib/ethical-wall";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { userId?: string; matterId?: string };

    if (!body.userId || !body.matterId) {
      return Response.json({ error: "userId and matterId are required" }, { status: 400 });
    }

    const result = await checkAccess(body.userId, body.matterId);

    if (result.status === "blocked") {
      return Response.json({
        status: "blocked",
        matter: null,
        rows: [],
        event: result.event,
        message: "Zero rows returned.",
      });
    }

    return Response.json({
      status: "clear",
      matter: result.matter,
      rows: [result.matter],
    });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Unknown access-check error" },
      { status: 500 },
    );
  }
}
