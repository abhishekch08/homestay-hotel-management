import { Wrench } from "lucide-react";
import { StatusPill } from "@/components/status-pill";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/business";
import { propertyDateLabel } from "@/lib/property-date";
export const metadata={title:"Maintenance"};
export default async function MaintenancePage(){const tickets=await db.maintenanceTicket.findMany({include:{room:true},orderBy:[{status:"asc"},{createdAt:"desc"}]});return <div className="content"><div className="page-head"><div><p className="eyebrow">Property care</p><h1 className="page-title">Maintenance</h1><p className="page-subtitle">Open issues, room impact, assignment and estimated versus actual cost.</p></div></div><div className="card table-wrap"><table className="table"><thead><tr><th>Issue</th><th>Room</th><th>Priority</th><th>Status</th><th>Assigned</th><th>Estimate</th><th>Reported</th></tr></thead><tbody>{tickets.map(t=><tr key={t.id}><td><Wrench size={14} style={{display:"inline",marginRight:8}}/><span className="primary-cell">{t.issue}</span></td><td>{t.room.number} · {t.room.name}</td><td><StatusPill value={t.priority}/></td><td><StatusPill value={t.status}/></td><td>{t.assignedTo??"Unassigned"}</td><td>{t.estimatedMinor?formatMoney(t.estimatedMinor):"—"}</td><td>{propertyDateLabel(t.createdAt)}</td></tr>)}</tbody></table></div></div>}
