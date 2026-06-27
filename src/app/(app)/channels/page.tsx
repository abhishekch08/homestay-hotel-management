import { ExternalLink, RefreshCw } from "lucide-react";
import { ApiButton } from "@/components/api-button";
import { StatusPill } from "@/components/status-pill";
import { db } from "@/lib/db";
import { propertyDateLabel } from "@/lib/property-date";
import { configuredRoomIds } from "@/lib/services/channels";
import { ChannelFeedForm } from "./channel-feed-form";

export const metadata = { title: "Channels" };

const providerGuidance: Record<string, { description: string; href?: string; label?: string }> = {
  airbnb: { description: "Live availability sync through Airbnb’s official exported iCal feed. Feed URLs are encrypted at rest.", href: "https://www.airbnb.com/help/article/99", label: "Airbnb calendar instructions" },
  ical: { description: "Live standards-based iCal feed for any provider that supplies a private HTTPS .ics URL." },
  "booking-com": { description: "Booking.com does not accept direct Connectivity API links from individual properties. Select an approved channel manager in the property extranet first.", href: "https://connect.booking.com/", label: "Booking.com Connectivity" },
  makemytrip: { description: "MakeMyTrip/Goibibo requires an approved channel manager. Select it in InGo-MMT Extranet to receive a Hotel Code and access token.", href: "https://partners.go-mmt.com/support/solutions/articles/81000197192-how-can-i-map-my-property-s-channel-manager-with-ingo-mmt-extranet-", label: "InGo-MMT connection guide" },
  agoda: { description: "Agoda API synchronization remains off until approved provider credentials and property mappings are issued." },
  manual: { description: "Direct and phone bookings entered by an owner are live immediately." },
};

export default async function ChannelsPage() {
  const [channels, rooms] = await Promise.all([
    db.channel.findMany({ include: { connections: true, syncLogs: { orderBy: { createdAt: "desc" }, take: 1 } }, orderBy: { name: "asc" } }),
    db.room.findMany({ where: { active: true, deletedAt: null }, orderBy: { displayOrder: "asc" }, select: { id: true, number: true } }),
  ]);
  return <div className="content">
    <div className="page-head"><div><p className="eyebrow">Integration hub</p><h1 className="page-title">Booking channels</h1><p className="page-subtitle">No scraping and no mock sync buttons. A channel is either genuinely connected, standards-based iCal, or waiting for official provider approval.</p></div></div>
    <div className="grid grid-2 channel-grid">{channels.map((channel) => {
      const log = channel.syncLogs[0];
      const roomIds = configuredRoomIds(channel.connections);
      const guidance = providerGuidance[channel.slug] ?? { description: "Official provider configuration is required." };
      const canUseFeed = channel.integrationMode === "ICAL_ONLY";
      const displayStatus = channel.slug === "manual" ? "LIVE" : roomIds.length ? "CONNECTED" : channel.integrationMode === "ICAL_ONLY" ? "ICAL READY" : "NOT CONNECTED";
      return <div className="card card-pad channel-card" key={channel.id}>
        <div className="room-top"><div><h2 className="serif" style={{ margin: 0 }}>{channel.name}</h2><p className="secondary-cell">Commission {(channel.commissionBps / 100).toFixed(0)}%</p></div><StatusPill value={displayStatus} /></div>
        <p className="page-subtitle">{guidance.description}</p>
        {guidance.href && <a className="connector-doc-link" href={guidance.href} target="_blank" rel="noreferrer">{guidance.label}<ExternalLink size={14} /></a>}
        {canUseFeed && <ChannelFeedForm channelId={channel.id} rooms={rooms} configuredRoomIds={roomIds} />}
        <div className="channel-card-footer">
          <div>{log ? <><StatusPill value={log.status} /><p className="secondary-cell">{log.message}<br />{propertyDateLabel(log.createdAt)}</p></> : <p className="secondary-cell">Never synchronized</p>}</div>
          {canUseFeed && roomIds.length > 0 && <ApiButton url={`/api/channels/${channel.id}/sync`} body={{}} className="button button-secondary"><RefreshCw />Run live sync</ApiButton>}
        </div>
      </div>;
    })}</div>
    <div className="notice" style={{ marginTop: 24 }}>Calendar feeds synchronize blocked/booked dates, not guest prices. Airbnb, Booking.com and MakeMyTrip rates can populate bookings only after their approved API or channel-manager connection supplies reservation pricing.</div>
  </div>;
}
