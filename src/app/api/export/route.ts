import { buildComplianceCsv } from "@/lib/compliance-export";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const csv = await buildComplianceCsv(url.searchParams.get("from") ?? undefined, url.searchParams.get("to") ?? undefined);

    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="brahmo-compliance-export.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Unknown export error" },
      { status: 500 },
    );
  }
}
