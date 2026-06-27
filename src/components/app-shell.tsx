import Link from "next/link";
import {
  BedDouble,
  Bell,
  BookOpen,
  Boxes,
  CalendarDays,
  ClipboardCheck,
  CreditCard,
  FileText,
  Gauge,
  IndianRupee,
  ListChecks,
  LogOut,
  Menu,
  Plus,
  ReceiptText,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
  Wrench,
} from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";

const nav = [
  ["Dashboard", "/dashboard", Gauge],
  ["Calendar", "/calendar", CalendarDays],
  ["Bookings", "/bookings", BookOpen],
  ["Rooms", "/rooms", BedDouble],
  ["Guests", "/guests", Users],
  ["Invoices", "/invoices", FileText],
  ["Payments", "/payments", CreditCard],
  ["Expenses", "/expenses", ReceiptText],
  ["Housekeeping", "/housekeeping", Sparkles],
  ["Maintenance", "/maintenance", Wrench],
  ["Reports", "/reports", IndianRupee],
  ["Channels", "/channels", Boxes],
  ["Documents", "/documents", ShieldCheck],
  ["Tasks", "/tasks", ListChecks],
  ["Settings", "/settings", Settings],
  ["Audit logs", "/audit-logs", ClipboardCheck],
] as const;

export function AppShell({ children, user }: { children: React.ReactNode; user: { name: string; role: string } }) {
  const now = new Date();
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">A</div>
          <h1 className="serif">Anjali’s<br />Homestay</h1>
          <p>Property operations</p>
        </div>
        <nav className="nav" aria-label="Primary navigation">
          {nav.map(([label, href, Icon]) => <Link key={href} href={href}><Icon aria-hidden="true" />{label}</Link>)}
        </nav>
        <div className="sidebar-foot">Private operations system<br />Asia/Kolkata · INR</div>
      </aside>
      <main className="main">
        <header className="topbar">
          <div className="topbar-date">
            <strong>{new Intl.DateTimeFormat("en-IN", { weekday: "long", timeZone: "Asia/Kolkata" }).format(now)}</strong>
            <span>{new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" }).format(now)}</span>
          </div>
          <div className="topbar-actions">
            <Link href="/search" className="icon-button" aria-label="Search"><Search size={17} /></Link>
            <Link href="/tasks" className="icon-button" aria-label="Notifications"><Bell size={17} /></Link>
            <ThemeToggle />
            <div className="user-chip">
              <span className="avatar">{user.name[0]}</span>
              <span className="user-copy"><strong>{user.name}</strong><span>{user.role}</span></span>
            </div>
            <form action="/api/auth/logout" method="post">
              <button className="icon-button" aria-label="Sign out" title="Sign out"><LogOut size={17} /></button>
            </form>
          </div>
        </header>
        {children}
      </main>
      <nav className="mobile-nav" aria-label="Mobile navigation">
        <Link href="/dashboard"><Gauge />Home</Link>
        <Link href="/calendar"><CalendarDays />Calendar</Link>
        <Link href="/bookings/new" className="mobile-create"><Plus /><span className="sr-only">New booking</span></Link>
        <Link href="/guests"><Users />Guests</Link>
        <Link href="/settings"><Menu />More</Link>
      </nav>
      <div className="offline-banner">You’re offline — changes are paused</div>
    </div>
  );
}
