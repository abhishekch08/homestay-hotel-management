"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Link2, Unlink } from "lucide-react";

export function ChannelFeedForm({ channelId, rooms, configuredRoomIds }: { channelId: string; rooms: Array<{ id: string; number: string }>; configuredRoomIds: string[] }) {
  const router = useRouter();
  const [roomId, setRoomId] = useState(rooms[0]?.id ?? "");
  const [feedUrl, setFeedUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const configuredRooms = rooms.filter((room) => configuredRoomIds.includes(room.id));

  async function save(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch(`/api/channels/${channelId}/connection`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ roomId, feedUrl }) });
      const data = await response.json(); if (!response.ok) throw new Error(data.error);
      setFeedUrl(""); setMessage("Calendar feed saved securely."); router.refresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not save the feed."); } finally { setBusy(false); }
  }

  async function disconnect(targetRoomId: string) {
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch(`/api/channels/${channelId}/connection`, { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ roomId: targetRoomId }) });
      const data = await response.json(); if (!response.ok) throw new Error(data.error); router.refresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not remove the feed."); } finally { setBusy(false); }
  }

  return <div className="channel-feed-form">
    <form onSubmit={save}>
      <div className="field"><label>Room</label><select className="input" value={roomId} onChange={(event) => setRoomId(event.target.value)}>{rooms.map((room) => <option value={room.id} key={room.id}>Room {room.number}</option>)}</select></div>
      <div className="field feed-url-field"><label>Private iCal URL</label><input className="input" type="url" value={feedUrl} onChange={(event) => setFeedUrl(event.target.value)} placeholder="https://…calendar.ics" required /></div>
      <button className="button button-secondary" disabled={busy || !roomId}><Link2 />{busy ? "Saving…" : "Save feed"}</button>
    </form>
    {configuredRooms.length > 0 && <div className="configured-feeds">{configuredRooms.map((room) => <span key={room.id}>Room {room.number} connected <button type="button" onClick={() => disconnect(room.id)} disabled={busy} aria-label={`Disconnect Room ${room.number}`}><Unlink size={13} /></button></span>)}</div>}
    {error && <small className="connector-error">{error}</small>}{message && <small className="connector-success">{message}</small>}
  </div>;
}
