import { createFileRoute, Link, Outlet, useMatchRoute, useNavigate } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { GameShell, GameRow } from "@/components/game-shell";
import { gameHead, profileQuery } from "@/lib/game-data";
import { auctionCategories, auctionLotsQuery, timeLeft } from "@/lib/auction-data";
import { rarityClass, rarityText, enhancementLabel } from "@/lib/items-data";
import { RarityIcon } from "@/components/rarity-icon";
import { gameAssets as a } from "@/lib/game-assets";

export const Route = createFileRoute("/_authenticated/auction")({
  validateSearch: (s: Record<string, unknown>): { cat?: string } => typeof s["cat"] === "string" && auctionCategories.some((c) => c.key === s["cat"]) ? { cat: s["cat"] } : {},
  loaderDeps: ({ search }) => ({ cat: search.cat ?? "" }),
  loader: async ({ context, deps }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(auctionLotsQuery(deps.cat))]); },
  head: () => gameHead("Auksion mərkəzi", "Oyunçuların auksiona çıxardığı eşyalar, almazlar və məcunlar."), component: Auction,
});

function Auction() {
  const match = useMatchRoute();
  if (match({ to: "/auction/$id", fuzzy: true })) return <Outlet />;
  return <List />;
}

function List() {
  const { user } = Route.useRouteContext(); const cat = Route.useSearch().cat ?? ""; const nav = useNavigate();
  const { data } = useSuspenseQuery(auctionLotsQuery(cat));
  return <GameShell userId={user.id}>
    <div className="wap-title">Auksion mərkəzi</div>
    <div className="game-item-block auction-form">
      <label>Növ:<br /><select value={cat} onChange={(e) => nav({ to: "/auction", search: e.target.value ? { cat: e.target.value } : {} })}>{auctionCategories.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</select></label>
    </div>
    <div className="wap-divider" />
    {data.length === 0 && <p className="game-inset">Auksionda eşya yoxdur.</p>}
    {data.map((l) => <div className="game-bag-box" key={l.id}>
      {l.kind === "item" ? <span className={`rarity-frame ${rarityClass(l.rarity)}`}><RarityIcon src={l.icon_url} rarity={l.rarity} alt="" /></span> : l.icon_url ? <img src={l.icon_url} alt="" /> : null}
      <div>
        <Link to="/auction/$id" params={{ id: l.id }} className={`game-item-name ${rarityText(l.rarity)}`}>{l.name}{enhancementLabel(l.enhancement_pct)}</Link>
        <div>Qiymət: {l.bid || l.min_price} - {l.max_price} Qızıl</div>
        <div>Qalıb: {timeLeft(l.expires_at)}</div>
      </div>
    </div>)}
    <div className="wap-divider" />
    <GameRow icon={a.bag}><Link to="/bag">Eşya çantası</Link></GameRow>
    <GameRow><Link to="/game">Menu</Link></GameRow>
  </GameShell>;
}
