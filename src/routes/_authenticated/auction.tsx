import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ListPager, pageSlice } from "@/components/list-pager";
import { Button } from "@/components/ui/button";
import { GameShell, GameRow } from "@/components/game-shell";
import { gameHead, profileQuery } from "@/lib/game-data";
import { auctionCategories, auctionLotsQuery, timeLeft } from "@/lib/auction-data";
import { rarityClass, rarityText, enhancementLabel } from "@/lib/items-data";
import { RarityIcon } from "@/components/rarity-icon";
import { gameAssets as a } from "@/lib/game-assets";

type S = { cat?: string; lvl?: number; mine?: boolean; page?: number };
export const Route = createFileRoute("/_authenticated/auction")({
  staticData: { sitemap: false },
  validateSearch: (s: Record<string, unknown>): S => {
    const o: S = {};
    if (typeof s["cat"] === "string" && auctionCategories.some((c) => c.key === s["cat"])) o.cat = s["cat"];
    const l = Number(s["lvl"]); if (Number.isInteger(l) && l >= 1 && l <= 20) o.lvl = l;
    const pg = Number(s["page"]); if (Number.isInteger(pg) && pg > 0) o.page = pg;
    if (s["mine"] === true || s["mine"] === "1" || s["mine"] === 1) o.mine = true;
    return o;
  },
  loaderDeps: ({ search }) => ({ cat: search.cat ?? "", lvl: search.lvl ?? 0, mine: !!search.mine }),
  loader: async ({ context, deps }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(auctionLotsQuery(deps.cat, deps.lvl, deps.mine ? context.user.id : ""))]); },
  head: () => gameHead("Mərkəz auksion", "Oyunçuların auksiona çıxardığı eşyalar, almazlar və məcunlar."), component: Auction,
});

function Auction() {
  return <List />;
}

function List() {
  const { user } = Route.useRouteContext(); const sp = Route.useSearch(); const nav = useNavigate();
  const [cat, setCat] = useState(sp.cat ?? ""); const [lvl, setLvl] = useState(sp.lvl ?? 0);
  const page = sp.page ?? 0; const setPage = (n: number) => nav({ to: "/auction", search: { ...(sp.cat ? { cat: sp.cat } : {}), ...(sp.lvl ? { lvl: sp.lvl } : {}), ...(sp.mine ? { mine: true } : {}), ...(n > 0 ? { page: n } : {}) } });
  const { data } = useSuspenseQuery(auctionLotsQuery(sp.cat ?? "", sp.lvl ?? 0, sp.mine ? user.id : ""));
  const search = () => nav({ to: "/auction", search: { ...(cat ? { cat } : {}), ...(lvl ? { lvl } : {}), ...(sp.mine ? { mine: true } : {}) } });
  return <GameShell userId={user.id}>
    <div className="wap-title">{sp.mine ? "Menim Auksionum" : <>Mərkəz auksion<span className="auction-q">?</span></>}</div>
    <div className="auction-filter">
      <div>Tip:</div>
      <select value={cat} onChange={(e) => setCat(e.target.value)}>{auctionCategories.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</select>
      <div>Merhele:</div>
      <select value={lvl} onChange={(e) => setLvl(Number(e.target.value))}><option value={0}>Hamsı</option>{Array.from({ length: 20 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}</select>
      <div><Button className="wap-btn" onClick={search}>Axtar</Button></div>
    </div>
    {data.length === 0 && <div className="wap-title auction-empty">Hal Hazırda Auksiona bu növde eşya çıxartılmayıb</div>}
    {pageSlice(data, page).map((l) => <div className="game-bag-box" key={l.id}>
      {l.kind === "item" ? <span className={`rarity-frame ${rarityClass(l.rarity)}`}><RarityIcon src={l.icon_url} rarity={l.rarity} alt="" /></span> : l.icon_url ? <img src={l.icon_url} alt="" /> : null}
      <div>
        <Link to="/auction/$id" params={{ id: l.id }} className={`game-item-name ${rarityText(l.rarity)}`}>{l.name}{enhancementLabel(l.enhancement_pct)}</Link>
        <div>Qiymət: {l.bid || l.min_price} - {l.max_price} Qızıl</div>
        <div>Qalıb: {timeLeft(l.expires_at)}</div>
      </div>
    </div>)}
    <ListPager total={data.length} page={page} onPage={setPage} />
    <div className="auction-links">
      {sp.mine && <GameRow icon={a.auction}><Link to="/auction">Auksion</Link></GameRow>}
      {!sp.mine && <GameRow icon={a.auction}><Link to="/auction" search={{ mine: true }}>Menim Auksionum</Link></GameRow>}
      <GameRow icon={a.bag}><Link to="/bag">Satış Yeri</Link></GameRow>
    </div>
  </GameShell>;
}
