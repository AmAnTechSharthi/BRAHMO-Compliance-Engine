import { recordSessionEnd, recordSessionStart } from "@/lib/audit-trail";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      userId?: string;
      matterId?: string;
      queryType?: string;
      autoEnd?: boolean;
    };

    if (!body.userId || !body.matterId) {
      return Response.json({ error: "userId and matterId are required" }, { status: 400 });
    }

    const started = await recordSessionStart(body.userId, body.matterId, body.queryType ?? "draft");

    if (!started.session) {
      return Response.json({
        status: "blocked",
        session: null,
        access: started.access,
        rows: [],
      });
    }

    const session = body.autoEnd === false ? started.session : await recordSessionEnd(started.session.id);

    return Response.json({
      status: "created",
      access: started.access,
      session,
    });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Unknown session error" },
      { status: 500 },
    );
  }
}
