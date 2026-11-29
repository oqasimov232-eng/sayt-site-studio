import { createFileRoute, Link, redirect, useNavigate, useRouter } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { GameShell, GameRow } from "@/components/game-shell";
import { gameHead, profileQuery } from "@/lib/game-data";
import { gameAssets as a } from "@/lib/game-assets";
import { shopItemsQuery, shopLevels } from "@/lib/items-data";
import { supabase } from "@/integrations/supabase/client";
import energyIc from "@/assets/shop-icon-energy.png.asset.json";
import giftIc from "@/assets/shop-icon-gift.png.asset.json";
import avatarIc from "@/assets/shop-icon-avatar.png.asset.json";
import shieldIc from "@/assets/shop-icon-shield.png.asset.json";

export const Route = createFileRoute("/_authenticated/shop")({
  staticData: { sitemap: false },
  validateSearch: (s: Record<string, unknown>): { level?: number | undefined } => ({ level: Number.isInteger(Number(s['level'])) && Number(s['level']) > 0 ? Number(s['level']) : undefined }),
  loaderDeps: ({ search }) => ({ level: search.level }),
  loader: async ({ context, deps }) => {
    const profile = await context.queryClient.ensureQueryData(profileQuery(context.user.id));
    if (deps.level !== undefined) {
      if (!shopLevels(profile.level).includes(deps.level)) throw redirect({ to: "/shop", search: { level: undefined } });
      await context.queryClient.ensureQueryData(shopItemsQuery(deps.level));
    } else void context.queryClient.prefetchQuery(shopItemsQuery(profile.level));
  },
  errorComponent: ShopError,
  notFoundComponent: () => <p className="game-inset">Dükan tapılmadı.</p>,
  head: () => gameHead("Mərkəz Dükan", "Mərhələnizə uyğun əşyaları alın."), component: Shop,
});

function ShopError() {
  const router = useRouter();
  return <div className="wap-shell game-inset"><p role="alert">Dükan açılmadı.</p><Button variant="wap" onClick={() => router.invalidate()}>Yenidən cəhd et</Button></div>;
}

import { potionLabels, timedPotionStats, type PotionStat } from "@/lib/consumable-rules";
const mecun = ["Zerbe mecunu", "Müdafie mecunu", "Can mecunu", "Tecrübe mecunu"];
const soon = () => toast("Bu bölmə hələ hazır deyil");

function Shop() {
  const { user } = Route.useRouteContext();
  const nav = useNavigate(); const [potion, setPotion] = useState<PotionStat>("damage"); const [other, setOther] = useState("Almaz daşlar"); const [battlePotion, setBattlePotion] = useState("Can mecunu");
  const { data: p } = useSuspenseQuery(profileQuery(user.id));
  const levels = shopLevels(p.level);
  const [pick, setPick] = useState(p.level);
  const { level } = Route.useSearch();
  const cache = useQueryClient();
  const setLevel = (value: number | null) => nav({ to: "/shop", search: { level: value ?? undefined } });
  const [msg, setMsg] = useState("");
  return <GameShell userId={user.id}>
    {msg ? <>
      <div role="status" className="game-flash-ok">✔ {msg}</div>
      <Button className="wap-btn" onClick={() => setMsg("")}>Geri</Button>
      <div className="wap-divider" />
      <GameRow icon={a.bag}><Link to="/bag">Eşya çantası</Link></GameRow>
      <GameRow icon={a.shop}><Button variant="ghost" className="game-text-link" onClick={() => { setMsg(""); setLevel(null); }}>Merkez dükan</Button></GameRow>
    </> : level === undefined ? <>
      <div className="wap-title">Merkez Dükan</div>
      <div className="wap-divider" />
      <div className="game-shop-filter">Eşyalar:
        <select aria-label="Mərhələ" value={pick} onChange={(e) => { const next = Number(e.target.value); setPick(next); void cache.prefetchQuery(shopItemsQuery(next)); }}>{levels.map((l) => <option key={l} value={l}>Merhele {l}</option>)}</select>
        <Button className="wap-btn" onClick={() => setLevel(pick)}>Ok</Button>
      </div>
      <div className="game-shop-filter">Döyüşde istifade olunan mecunlar:<select aria-label="Döyüş mecunları" value={battlePotion} onChange={e => setBattlePotion(e.target.value)}>{mecun.map(m => <option key={m}>{m}</option>)}</select><Button className="wap-btn" onClick={() => battlePotion === "Can mecunu" ? nav({ to: "/consumables", search: { kind: "potion", stat: "heal" } }) : soon()}>Ok</Button></div>
      <div className="game-shop-filter">Vaxt ile istifade olunan mecunlar:<select aria-label="Vaxt mecunları" value={potion} onChange={e => setPotion(e.target.value as PotionStat)}>{timedPotionStats.map(v => <option key={v} value={v}>{potionLabels[v]} məcunları</option>)}</select><Button className="wap-btn" onClick={() => nav({ to: "/consumables", search: { kind: "potion", stat: potion } })}>Ok</Button></div>
      <div className="game-shop-filter">Diger Eşyalar:<select aria-label="Digər əşyalar" value={other} onChange={e => setOther(e.target.value)}>{["Temir çekicleri", "Eşya çantası", "Almaz daşlar"].map(m => <option key={m}>{m}</option>)}</select><Button className="wap-btn" onClick={() => other === "Eşya çantası" ? nav({ to: "/bag-upgrades" }) : other === "Almaz daşlar" ? nav({ to: "/consumables", search: { kind: "stone" } }) : soon()}>Ok</Button></div>
       <div className="game-shop-links"><GameRow icon={energyIc.url}><Link to="/energy">Enerji al</Link></GameRow>
       <GameRow icon={giftIc.url}><Link to="/gifts">Hediyye ver</Link></GameRow>
       <GameRow icon={avatarIc.url}><Link to="/avatars">Avatar Al</Link></GameRow>
      <GameRow icon={shieldIc.url}><Link to="/shield">Qalxan Statusu</Link></GameRow></div>
      <div className="wap-title game-shop-brilliant">Brilliant hesabını artır</div>
      <div className="game-shop-sim"><Link className="game-text-link" to="/brilliant">Sim kontur \ Portmanat kod</Link></div>
    </> : <ShopLevel level={level} userId={user.id} onBought={setMsg} onBack={() => setLevel(null)} />}
  </GameShell>;
}

function ShopLevel({ level, userId, onBought, onBack }: { level: number; userId: string; onBought: (m: string) => void; onBack: () => void }) {
  const { data: items } = useSuspenseQuery(shopItemsQuery(level));
  const cache = useQueryClient(); const [busy, setBusy] = useState("");
  async function buy(id: string) {
    setBusy(id);
    const { error } = await supabase.rpc("buy_item", { _item: id });
    setBusy("");
    if (error) { toast(error.message); return; }
    await Promise.all([cache.invalidateQueries({ queryKey: ["profile", userId] }), cache.invalidateQueries({ queryKey: ["owned", userId] }), cache.invalidateQueries({ queryKey: ["sysmsg", userId] })]);
    onBought("Emeliyyat yerine yetirildi. Eşya çantaya göndərildi.");
  }
  return <>
    <div className="game-shop-caption">{level}-ci Merhelenin eşyaları</div>
    <div className="game-shop-list">
      {items.length === 0 ? <p className="game-shop-row">Bu mərhələdə eşya yoxdur.</p> : items.map((it, i) => <div className="game-shop-row" key={it.id}>
        {i + 1}).<Link to="/item/$id" params={{ id: it.id }} className="game-item-name">{it.name}</Link>[{it.level}] <em>{it.price_gold} qızıl</em>{" "}
        <Button variant="ghost" className="game-text-link" disabled={busy === it.id} onClick={() => buy(it.id)}>[Satın al]</Button>
      </div>)}
    </div>
    <GameRow icon={a.shop}><Button variant="ghost" className="game-text-link" onClick={onBack}>Merkez dükan</Button></GameRow>
  </>;
}
