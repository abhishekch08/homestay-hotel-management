import { StatusPill } from "@/components/status-pill";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { PERMISSIONS } from "@/lib/permissions";
import { propertyDateLabel } from "@/lib/property-date";

export const metadata = { title: "Audit logs" };

export default async function AuditPage() {
  await requirePagePermission(PERMISSIONS.auditView);
  const logs = await db.auditLog.findMany({ include: { actor: true }, orderBy: { createdAt: "desc" }, take: 200 });

  return (
    <div className="content">
      <div className="page-head">
        <div>
          <p className="eyebrow">Append-only history</p>
          <h1 className="page-title">Audit logs</h1>
          <p className="page-subtitle">Sensitive creates, edits, status changes, document access and financial events.</p>
        </div>
      </div>
      <div className="card table-wrap">
        <table className="table">
          <thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Entity</th><th>ID</th><th>Reason</th></tr></thead>
          <tbody>
            {logs.map((log) => (
              <tr key={log.id}>
                <td>{propertyDateLabel(log.createdAt, { hour: "2-digit", minute: "2-digit" })}</td>
                <td>{log.actor?.name ?? "System"}</td>
                <td><StatusPill value={log.action} /></td>
                <td>{log.entityType}</td>
                <td><code>{log.entityId.slice(0, 12)}</code></td>
                <td>{log.reason ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!logs.length && <div className="empty"><strong>No audit events yet</strong>New sensitive actions will appear here.</div>}
      </div>
    </div>
  );
}
