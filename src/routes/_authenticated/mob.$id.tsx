import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { useSuspenseQuery } from "@tanstack/react-query";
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
  return <GameShell userId={user.id}>
    {!m ? <p className="game-inset">Mob tapılmadı.</p> : <div className="game-mob-detail">
      <div className={`game-mob-name ${mobNameClass(m.name)}`}>{m.name} [{m.level}]</div>
      {m.image_url && <img className="game-mob-photo" src={m.image_url} alt={m.name} style={{ width: 48 * (m.image_scale ?? 100) / 100, height: 48 * (m.image_scale ?? 100) / 100 }} />}
      <button type="button" className="game-mob-attack" onClick={async () => { const { data, error } = await supabase.rpc("start_mob_battle", { _mob: m.id, _any_level: any === 1 }); if (error) { toast(error.message); return; } await navigate({ to: "/battle/$id", params: { id: data } }); }}>Hucum et</button>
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
