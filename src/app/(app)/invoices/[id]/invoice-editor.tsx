"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Save, Trash2, Utensils, Bike } from "lucide-react";

type Category = "ACCOMMODATION" | "FOOD" | "SCOOTY_RENT" | "OTHER";
type EditableLine = { key: string; category: Category; description: string; quantity: number; unit: string; unitPriceRupees: number; gstPercent: number };
type CatalogItem = { id: string; name: string; category: string; unit: string; priceMinor: number; taxRateBps: number };

export function InvoiceEditor({ invoiceId, initialLines, initialDiscountType, initialDiscountValue, initialNotes, catalog }: {
  invoiceId: string;
  initialLines: Array<{ id: string; category: string; description: string; quantityMilli: number; unit: string; unitPriceMinor: number; taxRateBps: number }>;
  initialDiscountType: string;
  initialDiscountValue: number;
  initialNotes: string;
  catalog: CatalogItem[];
}) {
  const router = useRouter();
  const [lines, setLines] = useState<EditableLine[]>(initialLines.map((line) => ({ key: line.id, category: line.category as Category, description: line.description, quantity: line.quantityMilli / 1000, unit: line.unit, unitPriceRupees: line.unitPriceMinor / 100, gstPercent: line.taxRateBps / 100 })));
  const [discountType, setDiscountType] = useState<"FIXED" | "PERCENT">(initialDiscountType === "PERCENT" ? "PERCENT" : "FIXED");
  const [discountValue, setDiscountValue] = useState(initialDiscountValue / 100);
  const [notes, setNotes] = useState(initialNotes);
  const [catalogId, setCatalogId] = useState(catalog[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  const totals = useMemo(() => {
    const calculated = lines.map((line) => { const gross = line.quantity * line.unitPriceRupees; return { gross, tax: gross * line.gstPercent / 100 }; });
    const subtotal = calculated.reduce((sum, line) => sum + line.gross, 0);
    const rawTax = calculated.reduce((sum, line) => sum + line.tax, 0);
    const discount = Math.min(subtotal, discountType === "PERCENT" ? subtotal * discountValue / 100 : discountValue);
    const tax = subtotal ? rawTax * (1 - discount / subtotal) : 0;
    return { subtotal, discount, tax, total: subtotal - discount + tax };
  }, [discountType, discountValue, lines]);

  function addBlank(category: Category, description: string, unit = "item") {
    setLines((current) => [...current, { key: `new-${Date.now()}-${current.length}`, category, description, quantity: 1, unit, unitPriceRupees: 0, gstPercent: 0 }]);
  }
  function addCatalogItem() {
    const item = catalog.find((entry) => entry.id === catalogId); if (!item) return;
    setLines((current) => [...current, { key: `catalog-${item.id}-${Date.now()}`, category: item.category as Category, description: item.name, quantity: 1, unit: item.unit, unitPriceRupees: item.priceMinor / 100, gstPercent: item.taxRateBps / 100 }]);
  }
  function updateLine(index: number, patch: Partial<EditableLine>) { setLines((current) => current.map((line, lineIndex) => lineIndex === index ? { ...line, ...patch } : line)); }

  async function saveDraft() {
    setBusy(true); setError(""); setSaved("");
    try {
      const response = await fetch(`/api/invoices/${invoiceId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          discountType,
          discountValue: Math.round(discountValue * 100),
          notes,
          lines: lines.map((line) => ({ category: line.category, description: line.description, quantityMilli: Math.round(line.quantity * 1000), unit: line.unit, unitPriceMinor: Math.round(line.unitPriceRupees * 100), taxRateBps: Math.round(line.gstPercent * 100) })),
        }),
      });
      const data = await response.json(); if (!response.ok) throw new Error(data.error);
      setSaved("Draft saved"); router.refresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not save the invoice."); } finally { setBusy(false); }
  }

  return <div className="invoice-editor">
    <div className="card card-pad invoice-add-bar">
      <div><strong>Add stay charges</strong><span className="secondary-cell">Use the current menu catalogue or add a one-off charge.</span></div>
      <div className="actions">
        {catalog.length > 0 && <><select className="input compact-input" value={catalogId} onChange={(event) => setCatalogId(event.target.value)} aria-label="Catalogue item">{catalog.map((item) => <option value={item.id} key={item.id}>{item.name} · ₹{(item.priceMinor / 100).toLocaleString("en-IN")}</option>)}</select><button type="button" className="button button-secondary" onClick={addCatalogItem}><Plus />Add selected</button></>}
        <button type="button" className="button button-secondary" onClick={() => addBlank("FOOD", "Food item")}><Utensils />Food</button>
        <button type="button" className="button button-secondary" onClick={() => addBlank("SCOOTY_RENT", "Scooty rent", "day")}><Bike />Scooty rent</button>
        <button type="button" className="button button-secondary" onClick={() => addBlank("OTHER", "Other charge")}><Plus />Custom</button>
      </div>
    </div>

    <div className="card table-wrap invoice-lines-card">
      <table className="table invoice-lines"><thead><tr><th>Category</th><th>Description</th><th>Qty</th><th>Unit</th><th>Price (₹)</th><th>GST %</th><th>Line total</th><th></th></tr></thead>
        <tbody>{lines.map((line, index) => {
          const lineTotal = line.quantity * line.unitPriceRupees * (1 + line.gstPercent / 100);
          return <tr key={line.key}>
            <td><select className="input" value={line.category} onChange={(event) => updateLine(index, { category: event.target.value as Category })}><option value="ACCOMMODATION">Room</option><option value="FOOD">Food</option><option value="SCOOTY_RENT">Scooty</option><option value="OTHER">Other</option></select></td>
            <td><input className="input line-description" value={line.description} onChange={(event) => updateLine(index, { description: event.target.value })} /></td>
            <td><input className="input number-input" type="number" min="0.001" step="0.001" value={line.quantity} onChange={(event) => updateLine(index, { quantity: Number(event.target.value) })} /></td>
            <td><input className="input unit-input" value={line.unit} onChange={(event) => updateLine(index, { unit: event.target.value })} /></td>
            <td><input className="input price-input" type="number" min="0" step="0.01" value={line.unitPriceRupees} onChange={(event) => updateLine(index, { unitPriceRupees: Number(event.target.value) })} /></td>
            <td><input className="input gst-input" type="number" min="0" max="100" step="0.01" value={line.gstPercent} onChange={(event) => updateLine(index, { gstPercent: Number(event.target.value) })} /></td>
            <td className="primary-cell">₹{lineTotal.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</td>
            <td><button type="button" className="icon-button" aria-label={`Remove ${line.description}`} onClick={() => setLines((current) => current.filter((_, lineIndex) => lineIndex !== index))}><Trash2 size={16} /></button></td>
          </tr>;
        })}</tbody>
      </table>
    </div>

    <div className="grid grid-2 invoice-summary-grid">
      <div className="card card-pad form-grid">
        <div className="field"><label>Discount type</label><select className="input" value={discountType} onChange={(event) => setDiscountType(event.target.value as "FIXED" | "PERCENT")}><option value="PERCENT">Percentage</option><option value="FIXED">Fixed amount</option></select></div>
        <div className="field"><label>{discountType === "PERCENT" ? "Discount (%)" : "Discount (₹)"}</label><input className="input" type="number" min="0" max={discountType === "PERCENT" ? 100 : undefined} step="0.01" value={discountValue} onChange={(event) => setDiscountValue(Number(event.target.value))} /></div>
        <div className="field field-full"><label>Invoice notes</label><textarea className="input" value={notes} onChange={(event) => setNotes(event.target.value)} /></div>
      </div>
      <div className="card card-pad invoice-totals">
        <p><span>Subtotal</span><strong>₹{totals.subtotal.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</strong></p>
        <p><span>Discount</span><strong>− ₹{totals.discount.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</strong></p>
        <p><span>GST</span><strong>₹{totals.tax.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</strong></p>
        <p className="grand-total"><span>Estimated total</span><strong>₹{totals.total.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</strong></p>
      </div>
    </div>
    {error && <div className="form-error">{error}</div>}{saved && <div className="form-success">{saved}</div>}
    <div className="actions invoice-save-actions"><button type="button" className="button button-primary" onClick={saveDraft} disabled={busy || !lines.length}><Save />{busy ? "Saving…" : "Save draft invoice"}</button></div>
  </div>;
}
