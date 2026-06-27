import { addDays, startOfMonth } from "date-fns";
import { Download } from "lucide-react";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/business";
import { dateInputValue, propertyDate } from "@/lib/property-date";
import { reportForRange } from "@/lib/services/reporting";
import { ReportCharts } from "./report-charts";
import { PrintButton } from "./print-button";

export const metadata = { title: "Reports" };

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const query = await searchParams;
  const property = await db.property.findFirstOrThrow();
  const today = propertyDate(dateInputValue(new Date()));
  const from = query.from ? propertyDate(query.from) : startOfMonth(today);
  const to = query.to ? propertyDate(query.to) : addDays(today, 1);
  const [report, forecasts, recommendations] = await Promise.all([
    reportForRange(property.id, from, to),
    db.forecastSnapshot.findMany({ where: { propertyId: property.id }, orderBy: { horizonDays: "asc" } }),
    db.priceRecommendation.findMany({ where: { propertyId: property.id, status: "PENDING" }, orderBy: { stayDate: "asc" }, take: 5 }),
  ]);
  const metrics = [
    ["Room revenue", formatMoney(report.roomRevenueMinor)],
    ["Operating profit", formatMoney(report.operatingProfitMinor)],
    ["Cash collected", formatMoney(report.cashCollectedMinor)],
    ["Expenses", formatMoney(report.operatingExpensesMinor)],
    ["Occupancy", `${(report.occupancyBps / 100).toFixed(1)}%`],
    ["ADR", formatMoney(report.adrMinor)],
    ["RevPAR", formatMoney(report.revParMinor)],
    ["Room nights", `${report.occupiedRoomNights} / ${report.availableRoomNights}`],
  ];
  return <div className="content">
    <div className="page-head"><div><p className="eyebrow">Financial intelligence</p><h1 className="page-title">Performance reports</h1><p className="page-subtitle">{report.basis}. Taxes collected are excluded from operating revenue.</p></div><div className="actions"><a className="button button-secondary" href={`/api/reports/export?from=${dateInputValue(from)}&to=${dateInputValue(to)}`}><Download />CSV</a><PrintButton /></div></div>
    <form className="card card-pad" style={{ display: "flex", gap: 10, marginBottom: 16, flexWrap: "wrap" }}><div className="field"><label>From</label><input className="input" type="date" name="from" defaultValue={dateInputValue(from)} /></div><div className="field"><label>To (exclusive)</label><input className="input" type="date" name="to" defaultValue={dateInputValue(to)} /></div><button className="button button-primary" style={{ alignSelf: "end" }}>Apply range</button></form>
    <section className="grid grid-4">{metrics.map(([label, value]) => <div className="card metric" key={label}><span className="metric-label">{label}</span><div className="metric-value">{value}</div></div>)}</section>
    <section className="grid grid-2" style={{ marginTop: 16 }}><div className="card card-pad"><h2 className="serif" style={{ marginTop: 0 }}>Revenue by channel</h2><ReportCharts data={report.channelRevenue.map((item) => ({ name: item.name, value: item.value / 100 }))} /></div><div className="card card-pad"><h2 className="serif" style={{ marginTop: 0 }}>Forecasts</h2>{forecasts.map((forecast) => <div key={forecast.id} style={{ padding: "12px 0", borderBottom: "1px solid var(--line)" }}><span className="primary-cell">Next {forecast.horizonDays} days · {(forecast.occupancyBps / 100).toFixed(0)}% occupancy</span><span className="secondary-cell">{formatMoney(forecast.lowerRevenueMinor)} – {formatMoney(forecast.upperRevenueMinor)} · {(forecast.confidenceBps / 100).toFixed(0)}% confidence</span></div>)}<p className="field-help">Forecasts state uncertainty and use conservative pickup when history is limited.</p></div></section>
    <section className="card" style={{ marginTop: 16 }}><div className="card-head"><div><h2>Explainable rate recommendations</h2><p>Recommendations are never auto-applied</p></div></div><table className="table"><thead><tr><th>Stay date</th><th>Current</th><th>Recommended</th><th>Confidence</th><th>Reason</th></tr></thead><tbody>{recommendations.map((recommendation) => <tr key={recommendation.id}><td>{dateInputValue(recommendation.stayDate)}</td><td>{formatMoney(recommendation.currentRateMinor)}</td><td className="primary-cell">{formatMoney(recommendation.recommendedMinor)}</td><td>{(recommendation.confidenceBps / 100).toFixed(0)}%</td><td>{JSON.stringify(recommendation.reasoning).replaceAll(/[{}\[\]"]/g, " ").slice(0, 120)}</td></tr>)}</tbody></table></section>
  </div>;
}
