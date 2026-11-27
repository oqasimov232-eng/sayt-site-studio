import { useState } from "react";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { GameShell } from "@/components/game-shell";
import { isAdminQuery } from "@/lib/items-data";
import { consumablesQuery, type Consumable } from "@/lib/consumables-data";
import { saveConsumable } from "@/lib/consumables.functions";
import { potionLabels, type PotionStat } from "@/lib/consumable-rules";

export function AdminConsumables({ userId, kind }: { userId: string; kind: "stone" | "potion" }) {
  const { data: admin } = useSuspenseQuery(isAdminQuery(userId));
  return <GameShell userId={userId}>{admin ? <CatalogForm kind={kind} /> : <p className="game-inset">Bu bölmə yalnız administrator üçündür.</p>}</GameShell>;
}
type Draft = Omit<Consumable, "id" | "created_at"> & { id?: string };
function CatalogForm({ kind }: { kind: "stone" | "potion" }) {
  const empty: Draft = { kind, name: "", icon_url: "", potion_stat: kind === "potion" ? "damage" : null, boost_pct: 5, success_pct: 100, price_brilliant: 0, description: "", affiliation: "Force", in_shop: true };
  const [draft, setDraft] = useState<Draft>(empty); const [message, setMessage] = useState(""); const [busy, setBusy] = useState(false);
  const { data: catalog } = useSuspenseQuery(consumablesQuery); const cache = useQueryClient(); const save = useServerFn(saveConsumable);
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft(d => ({ ...d, [key]: value }));
  async function image(file?: File) {
    if (!file) return;
    if (file.size > 400000 || !/^image\/(png|jpeg|webp|gif)$/.test(file.type)) { setMessage("PNG, JPG, WebP və ya GIF şəkli seçin (maksimum 400KB)."); return; }
    const reader = new FileReader(); reader.onload = () => set("icon_url", String(reader.result)); reader.onerror = () => setMessage("Şəkil oxunmadı"); reader.readAsDataURL(file);
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMessage("");
    try { await save({ data: { ...draft, kind, potion_stat: kind === "stone" ? null : draft.potion_stat as PotionStat } }); await cache.invalidateQueries({ queryKey: ["consumables"] }); setDraft(empty); setMessage("Yadda saxlanıldı. Məhsul dükana əlavə olundu."); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Yadda saxlanmadı"); } finally { setBusy(false); }
  }
  const title = kind === "stone" ? "Almaz əlavə et" : "Məcun əlavə et";
  return <><div className="wap-title">{draft.id ? "Redaktə et" : title}</div>
    <form className="game-inset game-admin-form" onSubmit={submit}>
      <label>Şəkil<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={e => image(e.target.files?.[0])} /></label>
      {draft.icon_url && <img className="game-admin-icon" src={draft.icon_url} alt={draft.name || "Şəkil"} />}
      <label>Adı<input required maxLength={60} value={draft.name} onChange={e => set("name", e.target.value)} /></label>
      {kind === "stone" ? <div><b>Tip:</b> Daş</div> : <label>Tip<select value={draft.potion_stat ?? "damage"} onChange={e => set("potion_stat", e.target.value)}>{Object.entries(potionLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>}
      <label>Qiyməti (Brilliant)<NumField max={100000000} value={draft.price_brilliant} onChange={v => set("price_brilliant", v)} /></label>
      <label>{kind === "stone" ? "Gücləndirmə faizi (%)" : "Artırma faizi (%)"}<NumField max={120} value={draft.boost_pct} onChange={v => set("boost_pct", v)} /></label>
      {kind === "stone" ? <label>Uğur faizi (%)<NumField max={100} value={draft.success_pct} onChange={v => set("success_pct", v)} /></label> : <div><b>Müddət:</b> {draft.potion_stat === "heal" ? "Döyüşdə ani" : "3 saat"}</div>}
      <label>Haqqında<textarea maxLength={1000} value={draft.description} onChange={e => set("description", e.target.value)} /></label>
      <label>Məxsusdur<input maxLength={60} value={draft.affiliation} onChange={e => set("affiliation", e.target.value)} /></label>
      <label><input type="checkbox" checked={draft.in_shop} onChange={e => set("in_shop", e.target.checked)} /> Dükanda satılsın</label>
      <div><Button className="wap-btn" type="submit" disabled={busy}>{busy ? "Gözləyin…" : "Yadda saxla"}</Button>{draft.id && <Button variant="ghost" className="game-text-link" onClick={() => setDraft(empty)}>Ləğv et</Button>}</div>
      {message && <p role="status" className="game-flash">{message}</p>}
    </form>
    <div className="game-section-title">{kind === "stone" ? "Almaz daşları" : "Məcunlar"}</div>
    {catalog.filter(c => c.kind === kind).map(c => <div className="game-bag-box" key={c.id}>{c.icon_url && <img src={c.icon_url} alt="" />}<div>{c.name} — {c.price_brilliant} Brilliant<div>{c.boost_pct}%{kind === "stone" ? ` | Uğur: ${c.success_pct}%` : c.potion_stat === "heal" ? " | Döyüşdə" : " | 3 saat"}</div><Button variant="ghost" className="game-text-link" onClick={() => { setDraft(c); window.scrollTo(0, 0); }}>Redaktə et</Button>{!c.in_shop && <span> | Satışda deyil</span>}</div></div>)}
    <div className="game-row"><Link to="/admin">Admin panel</Link></div>
  </>;
}
function NumField({ value, max, onChange }: { value: number; max: number; onChange: (v: number) => void }) {
  return <input type="text" inputMode="numeric" placeholder="0" value={value ? String(value) : ""} onFocus={e => e.currentTarget.select()} onChange={e => { const d = e.target.value.replace(/\D/g, "").replace(/^0+/, ""); onChange(Math.min(max, Number(d || 0))); }} />;
}
