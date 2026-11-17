import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { GameShell, GameRow } from "@/components/game-shell";
import { clansQuery } from "@/lib/clans-data";
import { gameHead, profileQuery } from "@/lib/game-data";
export const Route = createFileRoute("/_authenticated/clans")({
  staticData: { sitemap: false }, loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(clansQuery)]); }, head: () => gameHead("Klanlar", "CLAN.AZ klanları, üzvləri və klan yaratmaq."), component: Clans });
function Clans() {
  const { user } = Route.useRouteContext(); const { data } = useSuspenseQuery(clansQuery);
  return <GameShell userId={user.id}><div className="clan-list-heading"><div className="wap-title">Klanlar ({data.length})</div></div><div className="clan-list">{data.map((c, i) => <div key={c.id}>{i + 1}){c.clan_emblems?.image_url && <img className="clan-emblem" src={c.clan_emblems.image_url} alt="" />}<Link to="/clan/$id" params={{ id: c.id }}>{c.name}</Link>({c.clan_members.length} üzv)</div>)}</div><div className="wap-divider" /><GameRow><Link to="/clans/create">Klan Yarat</Link></GameRow><Outlet /></GameShell>;
}