import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { parseFilters } from "@/lib/filters";
import { buildReport, reportTypes, toCsv, type ReportType } from "@/services/report.service";

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const sp = Object.fromEntries(req.nextUrl.searchParams);
  const type = sp.type as ReportType;
  if (!(type in reportTypes)) return NextResponse.json({ error: "Unknown report" }, { status: 400 });
  const csv = toCsv(await buildReport(user.institutionId, type, parseFilters(sp)));
  return new NextResponse(`﻿${csv}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${type}-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
