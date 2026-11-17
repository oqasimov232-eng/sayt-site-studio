import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { GameShell, GameRow } from "@/components/game-shell";
import { CharacterFigure } from "@/components/character-figure";
import { gameHead, profileQuery } from "@/lib/game-data";
import { gameAssets as a } from "@/lib/game-assets";
import { allItemsQuery, hasBodyLayer, isAdminQuery, itemSlots, slotInfo, statKeys, type GameItem } from "@/lib/items-data";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/admin-items")({
  staticData: { sitemap: false },
  loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(isAdminQuery(context.user.id))]); },
  head: () => gameHead("Əşya əlavə et", "Əşya əlavə etmə və kalibrasiya paneli."), component: Admin,
});

type Draft = Omit<GameItem, "id" | "created_at"> & { id?: string };
const empty: Draft = { name: "", slot: "helmet", level: 1, price_gold: 0, damage_min: 0, damage_max: 0, hp: 0, defense: 0, crit: 0, anti_crit: 0, dodge: 0, anti_dodge: 0, icon_url: "", layer_url: "", layer_x: 0, layer_y: 0, layer_scale: 100, in_shop: true };
const statLabels: Record<string, string> = { damage_min: "Zərbə min", damage_max: "Zərbə max", hp: "Can", defense: "Müdafiə", crit: "Krit", anti_crit: "Anti krit", dodge: "Uvorot", anti_dodge: "Anti uvorot" };

function readImage(file: File): Promise<string> {
  return new Promise((res, rej) => {
    if (file.size > 400_000) return rej(new Error("Şəkil 400KB-dan böyük olmamalıdır"));
    const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(new Error("Şəkil oxunmadı")); r.readAsDataURL(file);
  });
}

/** Number field that can be fully cleared without snapping back to 0 while typing. */
function NumInput({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const show = (v: number) => (v === 0 ? "" : String(v));
  const [text, setText] = useState(show(value));
  useEffect(() => { if (Number(text || 0) !== value) setText(show(value)); /* eslint-disable-line react-hooks/exhaustive-deps */ }, [value]);
  return (
    <input
      type="text"
      inputMode="numeric"
      placeholder="0"
      value={text}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => {
        const raw = e.target.value.replace(/[^0-9]/g, "").replace(/^0+(?=\d)/, "");
        setText(raw);
        onChange(raw === "" ? 0 : Math.trunc(Number(raw)));
      }}
    />
  );
}

function Admin() {
  const { user } = Route.useRouteContext();
  const { data: isAdmin } = useSuspenseQuery(isAdminQuery(user.id));
  if (!isAdmin) return <GameShell userId={user.id}><GameRow icon={a.admin}>İdarə heyəti</GameRow><p className="game-inset">Bu bölmə yalnız administrator üçündür.</p></GameShell>;
  return <GameShell userId={user.id}><AdminPanel /></GameShell>;
}

function AdminPanel() {
  const { data: items } = useSuspenseQuery(allItemsQuery);
  const cache = useQueryClient();
  const [d, setD] = useState<Draft>(empty); const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));
  const nudge = (k: "layer_x" | "layer_y" | "layer_scale", by: number) => setD((x) => ({ ...x, [k]: x[k] + by }));
  async function pickImage(k: "icon_url" | "layer_url", f?: File) { if (!f) return; try { set(k, await readImage(f)); } catch (e) { setMsg((e as Error).message); } }
  async function save() {
    if (!d.name.trim()) { setMsg("Əşyanın adını yazın"); return; }
    setBusy(true); setMsg("");
    const { id, ...row } = d;
    const { error } = id ? await supabase.from("game_items").update(row).eq("id", id) : await supabase.from("game_items").insert(row);
    setBusy(false);
    if (error) { setMsg("Yadda saxlanmadı: " + error.message); return; }
    setMsg(id ? "Əşya yeniləndi" : "Əşya dükana əlavə olundu"); setD(empty);
    await cache.invalidateQueries({ queryKey: ["items-all"] }); await cache.invalidateQueries({ queryKey: ["shop"] });
  }
  async function remove(id: string) {
    if (!confirm("Əşya silinsin? Oyunçuların çantasından da silinəcək.")) return;
    const { error } = await supabase.from("game_items").delete().eq("id", id);
    if (error) setMsg(error.message); else { await cache.invalidateQueries({ queryKey: ["items-all"] }); setMsg("Silindi"); }
  }
  const layered = hasBodyLayer(d.slot);
  return <>
    <GameRow icon={a.admin}><strong>İdarə heyəti — {d.id ? "Əşyanı redaktə et" : "Əşya əlavə et"}</strong></GameRow><div className="wap-divider" />
    <div className="game-inset game-admin-form">
      <label>1. İkon şəkli <input type="file" accept="image/*" onChange={(e) => pickImage("icon_url", e.target.files?.[0])} /></label>
      {d.icon_url && <img className="game-admin-icon" src={d.icon_url} alt="İkon" />}
      <label>Slot <select value={d.slot} onChange={(e) => set("slot", e.target.value)}>{itemSlots.map((s) => <option key={s.slot} value={s.slot}>{s.label}</option>)}</select></label>
      {layered ? <>
        <label>2. Döyüşçüyə oturan şəkil (şəffaf PNG) <input type="file" accept="image/*" onChange={(e) => pickImage("layer_url", e.target.files?.[0])} /></label>
        <div className="game-admin-stage"><div className="game-admin-zoom"><CharacterFigure layers={d.layer_url ? [{ key: "draft", ...d }] : []} /></div></div>
        <div className="game-admin-nudge">
          <Button variant="outline" onClick={() => nudge("layer_y", -1)}>↑</Button><Button variant="outline" onClick={() => nudge("layer_y", 1)}>↓</Button>
          <Button variant="outline" onClick={() => nudge("layer_x", -1)}>←</Button><Button variant="outline" onClick={() => nudge("layer_x", 1)}>→</Button>
          <Button variant="outline" onClick={() => nudge("layer_scale", -1)}>−</Button><Button variant="outline" onClick={() => nudge("layer_scale", 1)}>+</Button>
        </div>
        <div>X: {d.layer_x} | Y: {d.layer_y} | Ölçü: {d.layer_scale}% | Qat: {slotInfo(d.slot).z}</div>
      </> : <p>{slotInfo(d.slot).label} döyüşçünün üzərində görünmür — yalnız ikon.</p>}
      <label>Adı <input value={d.name} maxLength={60} onChange={(e) => set("name", e.target.value)} /></label>
      <label>Lvl <NumInput value={d.level} onChange={(n) => set("level", n)} /></label>
      <label>Qiymət (qızıl) <NumInput value={d.price_gold} onChange={(n) => set("price_gold", n)} /></label>
      {statKeys.map((k) => <label key={k}>{statLabels[k]} <NumInput value={d[k]} onChange={(n) => set(k, n as never)} /></label>)}
      <label><input type="checkbox" checked={d.in_shop} onChange={(e) => set("in_shop", e.target.checked)} /> Dükanda satılsın</label>
      <div><Button onClick={save} disabled={busy}>{d.id ? "Yadda saxla" : "Əlavə et"}</Button> {d.id && <Button variant="ghost" onClick={() => setD(empty)}>Ləğv et</Button>}</div>
      {msg && <p role="status" className="game-flash">{msg}</p>}
    </div>
    <div className="game-section-title">Bütün əşyalar ({items.length})</div>
    <div className="game-inset">{items.map((it) => <div className="game-bag-item" key={it.id}>
      {it.icon_url && <img src={it.icon_url} alt="" />}
      <span className="game-item-name">{it.name} [{it.level}]</span> <small>{slotInfo(it.slot).label} · {it.price_gold} qızıl</small>
      <Button variant="ghost" className="game-text-link" onClick={() => { setD(it); window.scrollTo(0, 0); }}>[Redaktə]</Button>
      <Button variant="ghost" className="game-text-link" onClick={() => remove(it.id)}>[Sil]</Button>
    </div>)}</div>
  </>;
}
