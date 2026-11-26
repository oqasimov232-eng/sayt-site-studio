import { createFileRoute, Link, useCanGoBack, useNavigate, useRouter } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { GameShell, GameRow } from "@/components/game-shell";
import { gameHead } from "@/lib/game-data";
import { gameAssets as a } from "@/lib/game-assets";
import { slotInfo, rarityClass, rarityText, statPctOf, tacticalKeys, bonusHealthOf, type TacticalKey } from "@/lib/items-data";
import { supabase } from "@/integrations/supabase/client";
import { RarityIcon } from "@/components/rarity-icon";
import { enhancedStat } from "@/lib/consumable-rules";
import { itemFinder } from "@/lib/item-finder";

type Search = { own?: string | undefined; from?: string | undefined; msg?: string | undefined; no?: number | undefined };

const itemQuery = (id: string) => queryOptions({
  queryKey: ["item", id],
  queryFn: async () => {
    const { data, error } = await supabase.from("game_items").select("*").eq("id", id).maybeSingle();
    if (error) throw error;
    return data;
  },
});
const ownedQuery = (own?: string) => queryOptions({
  queryKey: ["item-owned", own ?? ""],
  queryFn: async () => {
    if (!own) return null;
    const { data, error } = await supabase.from("player_items").select("id,item_no,equipped,price_paid,user_id,bound_to,rarity,stats,finder_id,enhancement_pct,enhancement_count").eq("id", own).maybeSingle();
    if (error) throw error;
    if (!data) return null;
    let login = "";
    if (data.bound_to) { const { data: p } = await supabase.from("profiles").select("login").eq("id", data.bound_to).maybeSingle(); login = p?.login ?? ""; }
    let finderLogin = "";
    if (data.finder_id) {
      const { data: finder, error: finderError } = await supabase.from("profiles").select("login").eq("id", data.finder_id).maybeSingle();
      if (finderError) throw finderError;
      finderLogin = finder?.login ?? "";
    }
    return { ...data, login, finderLogin };
  },
});

type Owned = { id: string; item_no: number; equipped: boolean; price_paid: number; user_id: string; rarity: string; stats: unknown; finder_id: string | null; enhancement_pct: number; enhancement_count: number; login: string; finderLogin: string; item_id: string };
const refQuery = (msg?: string, no?: number) => queryOptions({
  queryKey: ["item-ref", msg ?? "", no ?? 0],
  queryFn: async () => {
    if (!msg || !no) return null;
    const { data, error } = await supabase.rpc("item_ref_view", { _msg: msg, _no: no });
    if (error) throw error;
    return (data ?? null) as unknown as Owned | null;
  },
});
const uuidRe = /^[0-9a-f-]{36}$/i;

export const Route = createFileRoute("/_authenticated/item/$id")({
  staticData: { sitemap: false },
  validateSearch: (s: Record<string, unknown>): Search => ({ own: typeof s["own"] === "string" ? s["own"] : undefined, from: typeof s["from"] === "string" && uuidRe.test(s["from"]) ? s["from"] : undefined, msg: typeof s["msg"] === "string" && uuidRe.test(s["msg"]) ? s["msg"] : undefined, no: Number.isSafeInteger(Number(s["no"])) && Number(s["no"]) > 0 ? Number(s["no"]) : undefined }),
  loaderDeps: ({ search }) => ({ own: search.own, msg: search.msg, no: search.no }),
  loader: async ({ context, params, deps }) => {
    if (deps.msg) { const r = await context.queryClient.ensureQueryData(refQuery(deps.msg, deps.no)); await context.queryClient.ensureQueryData(itemQuery(r?.item_id ?? params.id)); return; }
    await Promise.all([context.queryClient.ensureQueryData(itemQuery(params.id)), context.queryClient.ensureQueryData(ownedQuery(deps.own))]);
  },
  head: () => gameHead("Eşya", "Eşyanın göstəriciləri."), component: ItemPage,
});

function ItemPage() {
  const { user } = Route.useRouteContext();
  const { id } = Route.useParams(); const { own, from, msg, no } = Route.useSearch();
  const { data: ref } = useSuspenseQuery(refQuery(msg, no));
  const { data: it } = useSuspenseQuery(itemQuery(ref?.item_id ?? id));
  const { data: owned } = useSuspenseQuery(ownedQuery(msg ? undefined : own));
  const o = msg ? ref : owned;
  const nav = useNavigate();
  const router = useRouter();
  const canGoBack = useCanGoBack();
  const goBack = () => {
    if (canGoBack) { router.history.back(); return; }
    if (from) { nav({ to: "/warrior", search: { id: from } }); return; }
    nav({ to: o ? (o.equipped ? "/warrior" : "/bag") : "/shop" });
  };
  const back = <div className="game-item-back"><Button className="wap-btn" onClick={goBack}>Geri</Button></div>;
  if (!it) return <GameShell userId={user.id}><p className="game-inset">Eşya tapılmadı.</p>{back}</GameShell>;
  const owner = o?.login || "—";
  const sign = (n: number) => `+${n}`;
  const rs = (o?.stats ?? null) as Record<string, unknown> | null;
  const st = (k: TacticalKey) => rs && typeof rs[k] === "number" ? (rs[k] as number) : it[k];
  const pct = (k: TacticalKey) => (rs ? statPctOf(rs, k) : 0);
  const primary = (k: "damage_min" | "damage_max" | "hp" | "defense") => enhancedStat(rs && typeof rs[k] === "number" ? Number(rs[k]) : it[k], o?.enhancement_pct ?? 0);
  const tacticalLabels: Record<TacticalKey, string> = { crit: "Krit", anti_crit: "Anti Krit", dodge: "Uvorot", anti_dodge: "Anti Uvorot" };
  return <GameShell userId={user.id}>
    <div className="game-item-head">
      {it.icon_url ? <span className={`rarity-frame ${rarityClass(o?.rarity)}`}><RarityIcon src={it.icon_url} rarity={o?.rarity} alt="" /></span> : <span className="game-item-noicon" />}
      <div><div><b>Ad:</b> <span className={rarityText(o?.rarity)}>{it.name}</span></div>{o ? <div><b>İd nömresi:</b> [{o.item_no}]</div> : null}<div><b>Merhele:</b> {it.level}</div>{!o && <div><b>Tip:</b> {slotInfo(it.slot).label}</div>}</div>
    </div>
    <div className="game-item-block">
      {!o && <div><b>Qiymet:</b> {it.price_gold} Qızıl</div>}
      <div><b>Tapıb:</b> {itemFinder(o?.finder_id, o?.finderLogin)}</div>
      <div><b>Mexsusdur:</b> {owner}</div>
      {o && o.enhancement_pct > 0 && <div><b>Güclendirilibdir:</b> +{o.enhancement_count} ({o.enhancement_pct}%)</div>}
    </div>
    <div className="wap-divider" />
    <div className="wap-title">Eşyanın göstericileri</div>
    <div className="game-item-block">
      {["sword","ring"].includes(it.slot) && <div><b>Zərbə:</b> {primary("damage_max") > 0 ? `${primary("damage_min")}-${primary("damage_max")}` : "+0"}</div>}
      <div><b>Can:</b> {sign(primary("hp"))}</div>
      <div><b>Əlavə Can:</b> {sign(bonusHealthOf(rs))}</div>
      <div><b>Müdafie:</b> {sign(primary("defense"))}</div>
      {tacticalKeys.map((k) => <div key={k}><b>{tacticalLabels[k]}:</b> {sign(st(k))}<span className="game-stat"> | ({pct(k)}%)</span></div>)}
    </div>
    {o && <><div className="wap-divider" /><div className="game-item-block"><div><b>Qiymet:</b> {o.price_paid} Qızıl</div></div></>}
    {back}
    <GameRow icon={a.shop}><Link to="/shop">Merkez dükan</Link></GameRow>
  </GameShell>;
}
