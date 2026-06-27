import { addDays, startOfMonth } from "date-fns";
import { Download } from "lucide-react";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/business";
import { dateInputValue, propertyDate } from "@/lib/property-date";
import { reportForRange } from "@/lib/services/reporting";
import { FinancialTrendChart, ReportCharts } from "./report-charts";
import { PrintButton } from "./print-button";

export const metadata = { title: "Reports" };

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const query = await searchParams;
  const property = await db.property.findFirstOrThrow();
  const today = propertyDate(dateInputValue(new Date()));
  const from = query.from ? propertyDate(query.from) : startOfMonth(today);
  const to = query.to ? propertyDate(query.to) : addDays(today, 1);
  const report = await reportForRange(property.id, from, to);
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
  const toChartData = (items: Array<{ name: string; value: number }>) => items.map((item) => ({ name: item.name, value: item.value / 100 }));

  return <div className="content">
    <div className="page-head"><div><p className="eyebrow">Financial intelligence</p><h1 className="page-title">Earnings & expense reports</h1><p className="page-subtitle">See actual earnings, collections, expenses, room performance and occupancy for the selected period.</p></div><div className="actions"><a className="button button-secondary" href={`/api/reports/export?from=${dateInputValue(from)}&to=${dateInputValue(to)}`}><Download />CSV</a><PrintButton /></div></div>
    <form className="card card-pad" style={{ display: "flex", gap: 10, marginBottom: 16, flexWrap: "wrap" }}><div className="field"><label>From</label><input className="input" type="date" name="from" defaultValue={dateInputValue(from)} /></div><div className="field"><label>To (exclusive)</label><input className="input" type="date" name="to" defaultValue={dateInputValue(to)} /></div><button className="button button-primary" style={{ alignSelf: "end" }}>Apply range</button></form>
    <section className="grid grid-4">{metrics.map(([label, value]) => <div className="card metric" key={label}><span className="metric-label">{label}</span><div className="metric-value">{value}</div></div>)}</section>

    <section className="card card-pad report-visual" style={{ marginTop: 16 }}><div className="chart-heading"><div><p className="eyebrow">Daily movement</p><h2 className="serif">Earnings, collections & expenses</h2></div><p>Stay-date room earnings compared with payment-date collections and expense-date spending.</p></div><FinancialTrendChart data={report.dailyActivity.map((day) => ({ date: day.date, earnings: day.earningsMinor / 100, expenses: day.expensesMinor / 100, cash: day.cashMinor / 100 }))} /></section>

    <section className="grid grid-2 report-visual-grid">
      <div className="card card-pad report-visual"><div className="chart-heading"><div><p className="eyebrow">Room performance</p><h2 className="serif">Earnings by room</h2></div></div><ReportCharts data={toChartData(report.roomRevenue)} comparisonTitle="Room earnings" shareTitle="Room share" emptyTitle="No room earnings yet" /></div>
      <div className="card card-pad report-visual"><div className="chart-heading"><div><p className="eyebrow">Cost control</p><h2 className="serif">Expenses by category</h2></div></div><ReportCharts data={toChartData(report.expenseCategories)} comparisonTitle="Category spending" shareTitle="Expense share" emptyTitle="No expenses in this range" /></div>
      <div className="card card-pad report-visual"><div className="chart-heading"><div><p className="eyebrow">Booking sources</p><h2 className="serif">Earnings by channel</h2></div></div><ReportCharts data={toChartData(report.channelRevenue)} comparisonTitle="Channel earnings" shareTitle="Channel share" emptyTitle="No channel earnings yet" /></div>
      <div className="card card-pad report-visual"><div className="chart-heading"><div><p className="eyebrow">Collections</p><h2 className="serif">Payments by method</h2></div></div><ReportCharts data={toChartData(report.paymentMethods)} comparisonTitle="Collected value" shareTitle="Payment mix" emptyTitle="No payments in this range" /></div>
    </section>
  </div>;
}
