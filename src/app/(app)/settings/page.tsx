import Link from "next/link";
import { BedDouble, ExternalLink, MapPin, ShieldCheck, UserRound } from "lucide-react";
import { db } from "@/lib/db";

export const metadata = { title: "Settings" };
const fallbackOwners = ["Anjali Gupta", "Shruti Gupta", "Ishita Gupta", "Akhilesh Gupta"];

export default async function SettingsPage() {
  const property = await db.property.findFirstOrThrow({ include: { settings: true } });
  const ownersValue = property.settings.find((setting) => setting.key === "authorizedOwners")?.value;
  const owners = Array.isArray(ownersValue) ? ownersValue.filter((value): value is string => typeof value === "string") : fallbackOwners;
  const mapsValue = property.settings.find((setting) => setting.key === "googleMapsUrl")?.value;
  const mapsUrl = typeof mapsValue === "string" ? mapsValue : "https://maps.app.goo.gl/cL5jtG6WR5tf9pGGA";

  return <div className="content">
    <div className="page-head"><div><p className="eyebrow">Owner administration</p><h1 className="page-title">Property settings</h1><p className="page-subtitle">One private workspace for the Gupta family owners.</p></div></div>
    <div className="grid grid-2" style={{ alignItems: "start" }}>
      <div className="card card-pad">
        <h2 className="serif" style={{ marginTop: 0 }}>{property.name}</h2>
        <div className="form-grid"><Item label="Address" value={property.address} /><Item label="Phone" value={property.phone} /><Item label="Email" value={property.email} /><Item label="Timezone" value={property.timezone} /><Item label="Check-in" value={property.checkInTime} /><Item label="Check-out" value={property.checkOutTime} /><Item label="Invoice prefix" value={property.invoicePrefix} /><Item label="Currency" value={property.currency} /></div>
        <div className="actions" style={{ marginTop: 20 }}><Link href="/rooms" className="button button-secondary"><BedDouble />Configure rooms</Link><a href={mapsUrl} target="_blank" rel="noreferrer" className="button button-secondary"><MapPin />Open in Maps<ExternalLink /></a></div>
      </div>
      <div className="card">
        <div className="card-head"><div><h2>Authorized owners</h2><p>Owner-only access; no manager or staff roles are shown</p></div></div>
        <ul className="list">{owners.map((owner) => <li className="list-item" key={owner}><span className="list-icon"><UserRound /></span><span className="list-copy"><strong>{owner}</strong><span>Owner</span></span></li>)}</ul>
      </div>
    </div>
    <div className="notice" style={{ marginTop: 20 }}><ShieldCheck size={16} style={{ display: "inline", verticalAlign: "middle", marginRight: 8 }} />Add separate sign-in email addresses for Shruti, Ishita and Akhilesh before enabling their accounts. Never share one password between owners.</div>
  </div>;
}

function Item({ label, value }: { label: string; value: string }) { return <div><span className="metric-label">{label}</span><p className="primary-cell">{value}</p></div>; }
