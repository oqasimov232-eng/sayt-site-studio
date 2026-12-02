import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { GameShell } from "@/components/game-shell";
import { Button } from "@/components/ui/button";
import { gameHead, profileQuery } from "@/lib/game-data";
import { bigCastleQuery } from "@/lib/castles-data";
import { bigCastleAction } from "@/lib/castles.functions";
import { mobQuery } from "@/lib/mobs-data";
import { BigCastleMap } from "@/components/big-castle-map";
import { BigCastleLootIcon } from "@/components/big-castle-loot-icon";
import { equippedItemsQuery } from "@/lib/items-data";
import { playerAvatarQuery } from "@/lib/visual-products-data";
import { NavigationError } from "@/components/navigation-error";
import rightIcon from "@/assets/big/ui-right.png.asset.json";
type Act = "up" | "down" | "left" | "right" | "search_up" | "search_down" | "search_left" | "search_right" | "change" | "attack";

export const Route = createFileRoute("/_authenticated/castles_/big_/explore")({
  staticData: { sitemap: false },
  loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(bigCastleQuery(context.user.id)), context.queryClient.ensureQueryData(equippedItemsQuery(context.user.id)), context.queryClient.ensureQueryData(playerAvatarQuery(context.user.id))]); },
  head: () => gameHead("Big Castle — Xəritə", "CLAN.AZ Big Castle xəritəsində hərəkət, maneələrdə axtarış, sandıq və açarlar."),
  component: Explore,
  errorComponent: NavigationError,
  notFoundComponent: () => <div role="alert">Qala tapılmadı.</div>,
});
function Explore() {
  const { user } = Route.useRouteContext();
  const { data: c } = useSuspenseQuery(bigCastleQuery(user.id));
  const { data: owned } = useSuspenseQuery(equippedItemsQuery(user.id));
  const { data: avatar } = useSuspenseQuery(playerAvatarQuery(user.id));
  const { data: mob } = useQuery({ ...mobQuery(c.mob ?? ""), enabled: Boolean(c.mob) });
  const action = useServerFn(bigCastleAction);
  const cache = useQueryClient(); const navigate = useNavigate();
  const [busy, setBusy] = useState<Act | null>(null); const [error, setError] = useState(""); const lock = useRef(false);
  const [waitSeconds, setWaitSeconds] = useState<number | null>(null);
  async function run(kind: Act) {
    if (lock.current) return;
    lock.current = true; setBusy(kind); setError("");
    try {
      const r = await action({ data: { action: kind } });
      if (r.wait_seconds) { setWaitSeconds(r.wait_seconds); return; }
      if (r.battle) { await navigate({ to: "/battle/$id", params: { id: r.battle } }); return; }
    } catch (e) { setError(e instanceof Error ? e.message : "Yenidən cəhd edin."); }
    finally { try { await cache.refetchQueries({ queryKey: bigCastleQuery(user.id).queryKey }); } finally { lock.current = false; setBusy(null); } }
  }
  return <GameShell userId={user.id}>{waitSeconds !== null ? <div className="big-castle-wait">
    <p role="status"><b>{waitSeconds}</b> san sonra bu maneəni axtara bilərsiniz.</p>
    <Button variant="ghost" className="game-text-link big-castle-wait-return" onClick={() => setWaitSeconds(null)}><img src={rightIcon.url} alt="" width={20} height={20} />Big Castle</Button>
  </div> : <div className="castle-explore">
    <div><b>Qalanın adı-</b>Big Castle</div>
    <div><b>Kordinat:</b>X{c.x} , Y{c.y}</div>
    {c.chest && <div className="big-castle-loot"><BigCastleLootIcon kind="chest" number={c.chest} /><span><b>Sandıq:</b> {c.chest} nömrəli sandıq</span><span><b>Axtarılır:</b> {c.chest} nömrəli açar</span><BigCastleLootIcon kind="key" number={c.chest} /></div>}
    <BigCastleMap tiles={c.tiles} layers={owned.filter(o => o.equipped).map(o => ({ key: o.id, ...o.item }))} avatar={avatar?.image_url} pressed={busy} encounter={Boolean(c.mob)} onAction={run} />
    {c.message && <div role="status" className="game-flash big-castle-loot">{c.lootVisual && <BigCastleLootIcon kind={c.lootVisual.kind} number={c.lootVisual.number} />}<span>{c.message}</span></div>}
    {c.mob ? <div className="castle-encounter">
      {mob?.image_url && <img className="castle-mob-image" src={mob.image_url} alt={mob.name} width={44 * (mob.image_scale ?? 100) / 100} height={44 * (mob.image_scale ?? 100) / 100} />}
      {mob && <div><Link to="/mob/$id" params={{ id: mob.id }}>{mob.name}</Link><b>[{mob.level}]</b> sizin qarşınızı kəsdi.</div>}
      <Button className="game-mob-attack" disabled={!mob} data-pressed={busy === "attack" || undefined} onClick={() => run("attack")}>Hucum et</Button>
      <Button variant="ghost" className="game-text-link castle-change" data-pressed={busy === "change" || undefined} onClick={() => run("change")}>Semtini Dəyiş</Button>
    </div> : null}
    {error && <p role="status" className="game-flash">{error}</p>}
  </div>}</GameShell>;
}
