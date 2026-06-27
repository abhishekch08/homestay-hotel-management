"use client";

import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const colors = ["#2f7d5d", "#d48362", "#5b8db8", "#b88a44", "#8767a5", "#58a79a"];
const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const moneyTick = (value: unknown) => `₹${Math.round(Number(value) / 1000)}k`;
const tooltipStyle = { background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 10 };

export function ReportCharts({ data, comparisonTitle = "Value comparison", shareTitle = "Share", emptyTitle = "No data in this range" }: {
  data: Array<{ name: string; value: number }>;
  comparisonTitle?: string;
  shareTitle?: string;
  emptyTitle?: string;
}) {
  if (!data.length) return <div className="empty"><strong>{emptyTitle}</strong>Charts will update as transactions are recorded.</div>;
  return <div className="report-chart-grid">
    <div className="chart-panel"><h3>{comparisonTitle}</h3><ResponsiveContainer width="100%" height={300}><BarChart data={data} margin={{ left: 0, right: 8, top: 12, bottom: 30 }}><CartesianGrid stroke="var(--line)" vertical={false} /><XAxis dataKey="name" angle={-18} textAnchor="end" height={54} tick={{ fontSize: 11, fill: "var(--muted)" }} /><YAxis tick={{ fontSize: 11, fill: "var(--muted)" }} tickFormatter={moneyTick} /><Tooltip formatter={(value) => currency.format(Number(value))} contentStyle={tooltipStyle} /><Bar dataKey="value" fill="#2f7d5d" radius={[7, 7, 0, 0]} /></BarChart></ResponsiveContainer></div>
    <div className="chart-panel"><h3>{shareTitle}</h3><ResponsiveContainer width="100%" height={300}><PieChart><Pie data={data} dataKey="value" nameKey="name" innerRadius={62} outerRadius={104} paddingAngle={2}>{data.map((item, index) => <Cell key={item.name} fill={colors[index % colors.length]} />)}</Pie><Tooltip formatter={(value) => currency.format(Number(value))} contentStyle={tooltipStyle} /><Legend wrapperStyle={{ fontSize: 12 }} /></PieChart></ResponsiveContainer></div>
  </div>;
}

export function FinancialTrendChart({ data }: { data: Array<{ date: string; earnings: number; expenses: number; cash: number }> }) {
  if (!data.length) return <div className="empty"><strong>No daily activity in this range</strong>Select a wider date range to see the trend.</div>;
  return <ResponsiveContainer width="100%" height={340}><AreaChart data={data} margin={{ left: 0, right: 18, top: 18, bottom: 8 }}>
    <CartesianGrid stroke="var(--line)" vertical={false} />
    <XAxis dataKey="date" tick={{ fontSize: 11, fill: "var(--muted)" }} />
    <YAxis tick={{ fontSize: 11, fill: "var(--muted)" }} tickFormatter={moneyTick} />
    <Tooltip formatter={(value) => currency.format(Number(value))} contentStyle={tooltipStyle} />
    <Legend wrapperStyle={{ fontSize: 12 }} />
    <Area type="monotone" dataKey="earnings" name="Room earnings" stroke="#54b58a" fill="#2f7d5d" fillOpacity={0.38} strokeWidth={2} />
    <Area type="monotone" dataKey="cash" name="Cash collected" stroke="#5b8db8" fill="#5b8db8" fillOpacity={0.18} strokeWidth={2} />
    <Area type="monotone" dataKey="expenses" name="Expenses" stroke="#d48362" fill="#d48362" fillOpacity={0.22} strokeWidth={2} />
  </AreaChart></ResponsiveContainer>;
}
