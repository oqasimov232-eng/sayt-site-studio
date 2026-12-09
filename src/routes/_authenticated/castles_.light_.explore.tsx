import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { GameShell } from "@/components/game-shell";
import { readMobConfirmation } from "@/lib/mob-confirmation.functions";
import { Button } from "@/components/ui/button";
import { gameHead, profileQuery } from "@/lib/game-data";
import { lightCastleQuery } from "@/lib/castles-data";
import { lightCastleAction } from "@/lib/castles.functions";
import { castleDirections, LIGHT_CASTLE } from "@/lib/castle-rules";
import { mobQuery } from "@/lib/mobs-data";
import { questNotice } from "@/lib/daily-quests-rules";
import { rememberBattleEntry } from "@/lib/battle-entry";

export const Route = createFileRoute("/_authenticated/castles_/light_/explore")({
  staticData: { sitemap: false },
  loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(lightCastleQuery(context.user.id))]); },
  head: () => gameHead("The Castle of Light — Kordinat", "CLAN.AZ qalada hərəkət, səviyyənizə uyğun moblar və qaldığınız kordinatdan davam."),
  component: Explore,
});
function Explore() {
  const { user } = Route.useRouteContext();
  const { data: c } = useSuspenseQuery(lightCastleQuery(user.id));
  const { data: mob } = useQuery({ ...mobQuery(c.mob ?? ""), enabled: Boolean(c.mob) });
  const action = useServerFn(lightCastleAction);
  const cache = useQueryClient(); const navigate = useNavigate();
  const [busy, setBusy] = useState(false); const [error, setError] = useState(""); const [notice, setNotice] = useState("");
  const directions = castleDirections(c.coordinate);
  async function run(kind: "forward" | "back" | "change" | "attack") {
    if (busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await action({ data: { action: kind } });
      // Go straight to the round; updating the castle first flashes the direction links.
      if (result.battle) { rememberBattleEntry(cache, user.id, result.battle); await navigate({ to: "/battle/$id", params: { id: result.battle } }); cache.setQueryData(lightCastleQuery(user.id).queryKey, result); return; }
      cache.setQueryData(lightCastleQuery(user.id).queryKey, result);
      // The server already paid the quest; refresh the balance in the background, never blocking the next step.
      if (result.quest?.length) { setNotice(questNotice(result.quest)); void cache.invalidateQueries({ queryKey: ["profile", user.id] }); void cache.invalidateQueries({ queryKey: ["daily-quests", user.id] }); }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Yenidən cəhd edin.");
      // A blocked attack may mean the 50-win confirmation is due; show it without a reload.
      void cache.fetchQuery({ queryKey: ["mob-confirmation", user.id], queryFn: () => readMobConfirmation(), staleTime: 0 }).catch(() => {});
      void cache.invalidateQueries({ queryKey: ["profile", user.id] });
    }
    finally { setBusy(false); }
  }
  return <GameShell userId={user.id}><div className="castle-explore">
    <div><b>Qalanın adı-</b>{LIGHT_CASTLE}</div>
    <div><b>Dayandığınız Kordinat-</b>{c.mob && c.previous !== null ? c.previous : c.coordinate}</div>
    {c.mob && <div><b>Yolunuz {c.previous !== null && c.coordinate < c.previous ? "geriyə" : "ireliye"} Kordinat-</b>{c.coordinate}</div>}
    {c.mob ? <div className="castle-encounter">
      {mob?.image_url && <img className="castle-mob-image" src={mob.image_url} alt={mob.name} width={44 * (mob.image_scale ?? 100) / 100} height={44 * (mob.image_scale ?? 100) / 100} />}
      {mob && <div><Link to="/mob/$id" params={{ id: mob.id }}>{mob.name}</Link><b>[{mob.level}]</b> sizin qarşınızı kəsdi.</div>}
      <Button className="game-mob-attack" disabled={busy || !mob} onClick={() => run("attack")}>Hucum et</Button>
      <Button variant="ghost" className="game-text-link castle-change" disabled={busy} onClick={() => run("change")}>Semtini Dəyiş</Button>
    </div> : <div className="castle-directions">
      {directions.forward && <Button variant="ghost" className="game-text-link" disabled={busy} onClick={() => run("forward")}>İreli »</Button>}
      {directions.back && <Button variant="ghost" className="game-text-link" disabled={busy} onClick={() => run("back")}>« Geri</Button>}
    </div>}
    {notice && <p role="status" className="game-flash">{notice}</p>}
    {error && <p role="status" className="game-flash">{error}</p>}
  </div></GameShell>;
}