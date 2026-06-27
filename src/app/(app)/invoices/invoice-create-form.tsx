"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";

type BillableStay = {
  key: string;
  reservationId: string;
  bookingCode: string;
  channel: string;
  roomId: string;
  roomNumber: string;
  roomName: string;
  customers: Array<{ id: string; name: string; primary: boolean }>;
};

export function InvoiceCreateForm({ stays }: { stays: BillableStay[] }) {
  const [stayKey, setStayKey] = useState(stays[0]?.key ?? "");
  const selectedStay = useMemo(() => stays.find((stay) => stay.key === stayKey) ?? stays[0], [stayKey, stays]);
  const [guestId, setGuestId] = useState(selectedStay?.customers[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();

  if (!selectedStay) return null;

  return <form className="invoice-create-form" onSubmit={async (event) => {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const response = await fetch("/api/invoices", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ reservationId: selectedStay.reservationId, roomId: selectedStay.roomId, guestId, addOns: [] }),
      });
      const data = await response.json(); if (!response.ok) throw new Error(data.error);
      router.push(`/invoices/${data.id}`); router.refresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not create invoice."); } finally { setBusy(false); }
  }}>
    <div className="invoice-create-copy"><strong>Create a room/customer bill</strong><span>Each draft is tied to one room and one customer, even when a booking contains several rooms or guests.</span></div>
    <div className="field"><label>Room and booking</label><select className="input" value={selectedStay.key} onChange={(event) => {
      const next = stays.find((stay) => stay.key === event.target.value); setStayKey(event.target.value); setGuestId(next?.customers[0]?.id ?? "");
    }}>{stays.map((stay) => <option value={stay.key} key={stay.key}>Room {stay.roomNumber} · {stay.roomName} · {stay.bookingCode} · {stay.channel}</option>)}</select></div>
    <div className="field"><label>Customer</label><select className="input" value={guestId} onChange={(event) => setGuestId(event.target.value)}>{selectedStay.customers.map((customer) => <option value={customer.id} key={customer.id}>{customer.name}{customer.primary ? " · Primary guest" : ""}</option>)}</select></div>
    <button className="button button-primary" disabled={busy || !guestId}>{busy ? "Creating…" : "Create & edit bill"}</button>
    {error && <span className="form-error field-full">{error}</span>}
  </form>;
}
