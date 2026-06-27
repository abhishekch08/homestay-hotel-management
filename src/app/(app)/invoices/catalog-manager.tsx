"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Save } from "lucide-react";

type CatalogItem = { id: string; name: string; category: string; unit: string; priceMinor: number; taxRateBps: number; active: boolean };

function formPayload(form: HTMLFormElement) {
  const data = new FormData(form);
  return {
    name: String(data.get("name") ?? ""),
    category: String(data.get("category") ?? "FOOD"),
    unit: String(data.get("unit") ?? "item"),
    priceMinor: Math.round(Number(data.get("priceRupees")) * 100),
    taxRateBps: Math.round(Number(data.get("gstPercent")) * 100),
    active: data.get("active") === "on",
  };
}

export function CatalogManager({ items }: { items: CatalogItem[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return <div className="catalog-manager">
    <div className="card-head"><div><h2>Food & extras catalogue</h2><p>Update prices whenever your menu changes; finalized invoices keep their original price snapshots.</p></div></div>
    <div className="card-pad">
      <form className="catalog-form" onSubmit={async (event) => {
        event.preventDefault(); setBusy(true); setError("");
        const form = event.currentTarget;
        try {
          const response = await fetch("/api/catalog-items", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(formPayload(form)) });
          const data = await response.json(); if (!response.ok) throw new Error(data.error);
          form.reset(); router.refresh();
        } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not save the item."); } finally { setBusy(false); }
      }}>
        <div className="field"><label>Item name</label><input className="input" name="name" placeholder="e.g. Masala chai" required /></div>
        <div className="field"><label>Category</label><select className="input" name="category"><option value="FOOD">Food</option><option value="SCOOTY_RENT">Scooty rent</option><option value="OTHER">Other</option></select></div>
        <div className="field"><label>Unit</label><input className="input" name="unit" defaultValue="item" required /></div>
        <div className="field"><label>Price (₹)</label><input className="input" name="priceRupees" type="number" min="0" step="0.01" required /></div>
        <div className="field"><label>GST (%)</label><input className="input" name="gstPercent" type="number" min="0" max="100" step="0.01" defaultValue="0" required /></div>
        <label className="check-field"><input type="checkbox" name="active" defaultChecked />Active</label>
        <button className="button button-primary" disabled={busy}><Plus />{busy ? "Saving…" : "Add item"}</button>
      </form>
      {error && <div className="form-error" style={{ marginTop: 12 }}>{error}</div>}
      {items.length ? <div className="catalog-list">{items.map((item) => <CatalogRow key={item.id} item={item} />)}</div> : <div className="empty"><strong>Your menu is ready to be added</strong>Add food, scooty rental and other recurring extras when you share the prices.</div>}
    </div>
  </div>;
}

function CatalogRow({ item }: { item: CatalogItem }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return <form className="catalog-row" onSubmit={async (event) => {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const response = await fetch(`/api/catalog-items/${item.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(formPayload(event.currentTarget)) });
      const data = await response.json(); if (!response.ok) throw new Error(data.error); router.refresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not update the item."); } finally { setBusy(false); }
  }}>
    <input className="input" name="name" defaultValue={item.name} aria-label={`${item.name} name`} />
    <select className="input" name="category" defaultValue={item.category} aria-label={`${item.name} category`}><option value="FOOD">Food</option><option value="SCOOTY_RENT">Scooty rent</option><option value="OTHER">Other</option></select>
    <input className="input" name="unit" defaultValue={item.unit} aria-label={`${item.name} unit`} />
    <input className="input" name="priceRupees" type="number" min="0" step="0.01" defaultValue={item.priceMinor / 100} aria-label={`${item.name} price`} />
    <input className="input" name="gstPercent" type="number" min="0" max="100" step="0.01" defaultValue={item.taxRateBps / 100} aria-label={`${item.name} GST`} />
    <label className="check-field"><input type="checkbox" name="active" defaultChecked={item.active} />Active</label>
    <button className="button button-secondary" disabled={busy}><Save />{busy ? "Saving…" : "Update"}</button>
    {error && <small className="catalog-error">{error}</small>}
  </form>;
}
