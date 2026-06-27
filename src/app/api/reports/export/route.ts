import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiError } from "@/lib/http";
import { PERMISSIONS } from "@/lib/permissions";
import { propertyDate } from "@/lib/property-date";
import { reportForRange } from "@/lib/services/reporting";
export async function GET(request:Request){try{await requirePermission(PERMISSIONS.reportExport);const url=new URL(request.url);const from=propertyDate(url.searchParams.get("from")??"");const to=propertyDate(url.searchParams.get("to")??"");const property=await db.property.findFirstOrThrow();const r=await reportForRange(property.id,from,to);const rows=[["metric","value_minor_or_count"],["room_revenue",r.roomRevenueMinor],["taxes_collected",r.taxesCollectedMinor],["commissions",r.commissionsMinor],["cash_collected",r.cashCollectedMinor],["operating_expenses",r.operatingExpensesMinor],["operating_profit",r.operatingProfitMinor],["occupied_room_nights",r.occupiedRoomNights],["available_room_nights",r.availableRoomNights],["occupancy_bps",r.occupancyBps],["adr_minor",r.adrMinor],["revpar_minor",r.revParMinor]];const csv=rows.map(row=>row.join(",")).join("\n");return new Response(csv,{headers:{"content-type":"text/csv; charset=utf-8","content-disposition":`attachment; filename=anjalis-report-${url.searchParams.get("from")}-${url.searchParams.get("to")}.csv`}})}catch(error){return apiError(error)}}
