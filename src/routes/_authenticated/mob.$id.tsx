import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { rememberBattleEntry } from "@/lib/battle-entry";
import { toast } from "sonner";
import { GameShell } from "@/components/game-shell";
import { gameHead, profileQuery } from "@/lib/game-data";
import { mobQuery } from "@/lib/mobs-data";
import { mobNameClass } from "@/lib/mob-name";

export const Route = createFileRoute("/_authenticated/mob/$id")({
  staticData: { sitemap: false }, validateSearch: (s: Record<string, unknown>): { any?: number } => (s["any"] ? { any: 1 } : {}),
  loader: async ({ context, params }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(mobQuery(params.id))]); },
  head: () => gameHead("Mob", "Vəhşi mobun parametrləri."), component: MobPage,
});

function MobPage() {
  const { user } = Route.useRouteContext();
  const { id } = Route.useParams(); const { any } = Route.useSearch();
  const { data: m } = useSuspenseQuery(mobQuery(id));
  const navigate = useNavigate();
  const cache = useQueryClient();
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  async function attack() {
    if (!m || inFlight.current) return;
    inFlight.current = true; setBusy(true);
    try {
      const { data, error } = await supabase.rpc("start_mob_battle", { _mob: m.id, _any_level: any === 1 });
      if (error) { toast(error.message); return; }
      if (!data) return;
      if (any === 1) rememberBattleEntry(cache, user.id, data);
      await navigate({ to: "/battle/$id", params: { id: data } });
    } catch (error) { toast(error instanceof Error ? error.message : "Yenidən cəhd edin."); }
    finally { inFlight.current = false; setBusy(false); }
  }
  return <GameShell userId={user.id}>
    {!m ? <p className="game-inset">Mob tapılmadı.</p> : <div className="game-mob-detail">
      <div className={`game-mob-name ${mobNameClass(m.name)}`}>{m.name} [{m.level}]</div>
      {m.image_url && <img className="game-mob-photo" src={m.image_url} alt={m.name} style={{ width: 48 * (m.image_scale ?? 100) / 100, height: 48 * (m.image_scale ?? 100) / 100 }} />}
      <Button variant="wap" type="button" className="game-mob-attack" disabled={busy} aria-busy={busy} onClick={attack}>Hucum et</Button>
      <div>» <b>Merhele:</b> {m.level}</div>
      <div>» <b>Canı:</b> {m.hp}</div>
      <div>» <b>Müdafiesi:</b> {m.defense}</div>
      <div>» <b>Zerbesi:</b> {m.damage_min}-{m.damage_max}</div>
      <div>» krit:<span className="game-mob-stat">{m.crit} | 0% (0)</span></div>
      <div>» Uvorot:<span className="game-mob-stat">{m.dodge} | 0% (0)</span></div>
      <div>» Anti krit:<span className="game-mob-stat">{m.anti_crit} | 0% (0)</span></div>
      <div>» Anti uvorot:<span className="game-mob-stat">{m.anti_dodge} | 0% (0)</span></div>
    </div>}
    <div className="wap-divider" />
    <Link to="/mobs" className="game-mob-back">Vehşi Moblar</Link>
  </GameShell>;
}
