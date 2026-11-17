import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { GameShell, GameRow } from "@/components/game-shell";
import { gameHead, profileQuery } from "@/lib/game-data";
import { gameAssets as a } from "@/lib/game-assets";
import { isAdminQuery } from "@/lib/items-data";
import { allMobsQuery, type GameMob } from "@/lib/mobs-data";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/admin-mobs")({
  staticData: { sitemap: false },
  loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(isAdminQuery(context.user.id))]); },
  head: () => gameHead("Mob əlavə et", "Vəhşi mobların əlavə edilməsi paneli."), component: AdminMobs,
});

type Draft = Omit<GameMob, "id" | "created_at"> & { id?: string };
const empty: Draft = { name: "", level: 1, hp: 0, defense: 0, damage_min: 0, damage_max: 0, crit: 0, dodge: 0, anti_crit: 0, anti_dodge: 0, image_url: "", image_scale: 100 };
const fields = [["level", "Mərhələ (lvl)"], ["hp", "Canı"], ["defense", "Müdafiəsi"], ["damage_min", "Zərbəsi min"], ["damage_max", "Zərbəsi max"], ["crit", "Krit"], ["dodge", "Uvorot"], ["anti_crit", "Anti krit"], ["anti_dodge", "Anti uvorot"]] as const;

function NumInput({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const show = (v: number) => (v === 0 ? "" : String(v));
  const [text, setText] = useState(show(value));
  useEffect(() => { if (Number(text || 0) !== value) setText(show(value)); /* eslint-disable-line react-hooks/exhaustive-deps */ }, [value]);
  return <input type="text" inputMode="numeric" placeholder="0" value={text} onFocus={(e) => e.currentTarget.select()}
    onChange={(e) => { const raw = e.target.value.replace(/[^0-9]/g, "").replace(/^0+(?=\d)/, ""); setText(raw); onChange(raw === "" ? 0 : Number(raw)); }} />;
}

function AdminMobs() {
  const { user } = Route.useRouteContext();
  const { data: isAdmin } = useSuspenseQuery(isAdminQuery(user.id));
  return <GameShell userId={user.id}>{isAdmin ? <Panel /> : <p className="game-inset">Bu bölmə yalnız administrator üçündür.</p>}</GameShell>;
}

function Panel() {
  const { data: mobs } = useSuspenseQuery(allMobsQuery);
  const cache = useQueryClient();
  const [d, setD] = useState<Draft>(empty); const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));
  function pick(f?: File) {
    if (!f) return; if (f.size > 400_000) { setMsg("Şəkil 400KB-dan böyük olmamalıdır"); return; }
    const r = new FileReader(); r.onload = () => set("image_url", String(r.result)); r.readAsDataURL(f);
  }
  async function save() {
    if (!d.name.trim()) { setMsg("Mobun adını yazın"); return; }
    if (d.level < 1) { setMsg("Mərhələ ən azı 1 olmalıdır"); return; }
    setBusy(true); setMsg("");
    const { id, ...row } = d;
    const { error } = id ? await supabase.from("game_mobs").update(row).eq("id", id) : await supabase.from("game_mobs").insert(row);
    setBusy(false);
    if (error) { setMsg("Yadda saxlanmadı: " + error.message); return; }
    setMsg(id ? "Mob yeniləndi" : "Mob oyuna əlavə olundu"); setD(empty);
    await cache.invalidateQueries({ queryKey: ["mobs-all"] }); await cache.invalidateQueries({ queryKey: ["mobs-wild"] });
  }
  async function remove(id: string) {
    if (!confirm("Mob silinsin?")) return;
    const { error } = await supabase.from("game_mobs").delete().eq("id", id);
    if (error) setMsg(error.message); else { await cache.invalidateQueries({ queryKey: ["mobs-all"] }); setMsg("Silindi"); }
  }
  return <>
    <GameRow icon={a.mob}><strong>{d.id ? "Mobu redaktə et" : "Mob əlavə et"}</strong></GameRow><div className="wap-divider" />
    <div className="game-inset game-admin-form">
      <label>Şəkil <input type="file" accept="image/*" onChange={(e) => pick(e.target.files?.[0])} /></label>
      {d.image_url && <img className="game-mob-photo" src={d.image_url} alt="Mob" style={{ width: 48 * d.image_scale / 100, height: 48 * d.image_scale / 100 }} />}
      {d.image_url && <div>Şəklin miqyası: {d.image_scale}% <Button variant="ghost" className="game-text-link" onClick={() => set("image_scale", Math.min(300, d.image_scale + 15))}>[Böyüt +]</Button> <Button variant="ghost" className="game-text-link" onClick={() => set("image_scale", Math.max(50, d.image_scale - 15))}>[Kiçilt -]</Button> {d.image_scale !== 100 && <Button variant="ghost" className="game-text-link" onClick={() => set("image_scale", 100)}>[Sıfırla]</Button>}</div>}
      <label>Adı <input value={d.name} maxLength={40} onChange={(e) => set("name", e.target.value)} /></label>
      {fields.map(([k, l]) => <label key={k}>{l} <NumInput value={d[k]} onChange={(n) => set(k, n)} /></label>)}
      <div><Button onClick={save} disabled={busy}>{d.id ? "Yadda saxla" : "Əlavə et"}</Button> {d.id && <Button variant="ghost" onClick={() => setD(empty)}>Ləğv et</Button>}</div>
      {msg && <p role="status" className="game-flash">{msg}</p>}
    </div>
    <div className="game-section-title">Mob siyahısı ({mobs.length})</div>
    <div className="game-inset">{mobs.map((m) => <div className="game-bag-item" key={m.id}>
      {m.image_url && <img src={m.image_url} alt="" />}
      <span className="game-item-name">{m.name} [{m.level}]</span> <small>Can {m.hp} · Zərbə {m.damage_min}-{m.damage_max}</small>
      <Button variant="ghost" className="game-text-link" onClick={() => { const { created_at: _c, ...rest } = m; setD(rest); window.scrollTo(0, 0); }}>[Redaktə]</Button>
      <Button variant="ghost" className="game-text-link" onClick={() => remove(m.id)}>[Sil]</Button>
    </div>)}</div>
  </>;
}
