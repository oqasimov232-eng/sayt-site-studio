import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { GameShell } from "@/components/game-shell";
import { Button } from "@/components/ui/button";
import { gameHead, profileQuery } from "@/lib/game-data";
import { bigCastleQuery } from "@/lib/castles-data";
import { bigCastleAction } from "@/lib/castles.functions";
import { mobQuery } from "@/lib/mobs-data";

const icons = import.meta.glob("/src/assets/big/*.asset.json", { eager: true, import: "default" }) as Record<string, { url: string }>;
const tileUrl = (t: string) => Object.entries(icons).find(([k]) => k.endsWith(`/t${t}.png.asset.json`))?.[1].url ?? "";
type Act = "up" | "down" | "left" | "right" | "search" | "change" | "attack";

export const Route = createFileRoute("/_authenticated/castles_/big_/explore")({
  loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(bigCastleQuery(context.user.id))]); },
  head: () => gameHead("Big Castle — Xəritə", "CLAN.AZ Big Castle xəritəsində hərəkət, maneələrdə axtarış, sandıq və açarlar."),
  component: Explore,
});
function Explore() {
  const { user } = Route.useRouteContext();
  const { data: c } = useSuspenseQuery(bigCastleQuery(user.id));
  const { data: mob } = useQuery({ ...mobQuery(c.mob ?? ""), enabled: Boolean(c.mob) });
  const action = useServerFn(bigCastleAction);
  const cache = useQueryClient(); const navigate = useNavigate();
  const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const open = (t: string | null | undefined) => !!t && t !== "12";
  const here = c.tiles[1]?.[1];
  async function run(kind: Act) {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const r = await action({ data: { action: kind } });
      if (r.battle) { await navigate({ to: "/battle/$id", params: { id: r.battle } }); return; }
      await cache.invalidateQueries({ queryKey: bigCastleQuery(user.id).queryKey });
    } catch (e) { setError(e instanceof Error ? e.message : "Yenidən cəhd edin."); }
    finally { setBusy(false); }
  }
  const arrow = (d: Act, label: string, show: boolean, area: string) => <div style={{ gridArea: area }}>{show && !c.mob && <button className="big-castle-arrow" disabled={busy} aria-label={d} onClick={() => run(d)}>{label}</button>}</div>;
  return <GameShell userId={user.id}><div className="castle-explore">
    <div><b>Qalanın adı-</b>Big Castle</div>
    <div><b>Kordinat-</b>X:{c.x} Y:{c.y}</div>
    {c.chest && <div><b>Sandıq:</b> {c.chest} nömrəli sandıq (açarı axtarılır)</div>}
    <div className="big-castle-map">
      {arrow("up", "▲", open(c.tiles[0]?.[1]), "1 / 3")}
      {arrow("left", "◀", open(c.tiles[1]?.[0]), "3 / 1")}
      {arrow("right", "▶", open(c.tiles[1]?.[2]), "3 / 5")}
      {arrow("down", "▼", open(c.tiles[2]?.[1]), "5 / 3")}
      {c.tiles.map((row, ry) => row.map((t, rx) => <div key={`${rx}-${ry}`} className={`big-castle-tile${rx === 1 && ry === 1 ? " is-player" : ""}`} style={{ gridArea: `${ry + 2} / ${rx + 2}` }}>
        {t && <img className="big-tile" src={tileUrl(t)} alt="" />}
      </div>))}
    </div>
    {c.message && <p role="status" className="game-flash">{c.message}</p>}
    {c.mob ? <div className="castle-encounter">
      {mob?.image_url && <img className="castle-mob-image" src={mob.image_url} alt={mob.name} width={44 * (mob.image_scale ?? 100) / 100} height={44 * (mob.image_scale ?? 100) / 100} />}
      {mob && <div><Link to="/mob/$id" params={{ id: mob.id }}>{mob.name}</Link><b>[{mob.level}]</b> sizin qarşınızı kəsdi.</div>}
      <Button className="game-mob-attack" disabled={busy || !mob} onClick={() => run("attack")}>Hucum et</Button>
      <Button variant="ghost" className="game-text-link castle-change" disabled={busy} onClick={() => run("change")}>Semtini Dəyiş</Button>
    </div> : here && here !== "empty" && <Button variant="ghost" className="game-text-link" disabled={busy} onClick={() => run("search")}>Maneəni axtar</Button>}
    {error && <p role="status" className="game-flash">{error}</p>}
  </div></GameShell>;
}
