import { createContext, useContext, useEffect, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { isVip } from "@/lib/vip-rules";
import { clanBadgesQuery } from "@/lib/clans-data";
import { positionClass } from "@/lib/player-position";
import { dragonBackgroundInterval } from "@/lib/dragon-refresh";
import { leaderboardQuery } from "@/lib/ranking-data";
import { enemyHonors, enemyHonorDay, type EnemyPlace } from "@/lib/enemy-honors";
import { enemyHonorAssets } from "@/lib/enemy-honor-assets";

const VipPlayers = createContext<Map<string, string | null>>(new Map());
const ClanBadges = createContext<Map<string, { clan_id: string; clan_name: string; image_url: string | null }>>(new Map());
const PlayerSides = createContext<Map<string, string>>(new Map());
export const EnemyHonors = createContext<Map<string, EnemyPlace>>(new Map());
export function VipPlayersProvider({ children, userId }: { children: ReactNode; userId: string }) {
  const { pathname } = useLocation();
  const cache = useQueryClient();
  const day = enemyHonorDay();
  const quiet = pathname.startsWith("/castles/dragon/room/");
  const { data: leaders } = useQuery({ ...leaderboardQuery(userId, "enemies"), enabled: !quiet });
  useEffect(() => {
    if (!quiet) void cache.fetchQuery(leaderboardQuery(userId, "enemies")).catch(() => {});
  }, [cache, userId, pathname, quiet, day]);
  const refetchInterval = dragonBackgroundInterval(pathname, 30_000);
  const { data: badges } = useQuery(clanBadgesQuery);
  const { data: sides } = useQuery({ queryKey: ["player-sides"], refetchInterval, queryFn: async () => {
    const { data, error } = await supabase.from("profiles").select("id,side").neq("side", "insan").limit(10000);
    if (error) throw error;
    return data;
  } });
  const { data } = useQuery({ queryKey: ["vip-players"], refetchInterval, queryFn: async () => {
    const { data, error } = await supabase.from("profiles").select("id,vip_until").gt("vip_until", new Date().toISOString());
    if (error) throw error;
    return data;
  } });
  return <EnemyHonors.Provider value={enemyHonors(leaders ?? [])}><PlayerSides.Provider value={new Map(sides?.map(p => [p.id, p.side]))}><VipPlayers.Provider value={new Map(data?.map(p => [p.id, p.vip_until]))}><ClanBadges.Provider value={new Map(badges?.map(b => [b.user_id, b]))}>{children}</ClanBadges.Provider></VipPlayers.Provider></PlayerSides.Provider></EnemyHonors.Provider>;
}
export function PlayerName({ player, id, children }: { player?: { id?: string; login?: string; level?: number; side?: string; vip_until?: string | null } | null | undefined; id?: string | undefined; children?: ReactNode }) {
  const players = useContext(VipPlayers);
  const place = useContext(EnemyHonors).get(id ?? player?.id ?? "");
  const sides = useContext(PlayerSides);
  const navigate = useNavigate();
  const badges = useContext(ClanBadges);
  const badge = badges.get(id ?? player?.id ?? "");
  const until = player?.vip_until ?? players.get(id ?? player?.id ?? "");
  const side = positionClass(player?.side ?? sides.get(id ?? player?.id ?? "") ?? "insan");
  return <span className={`${side}${isVip(until) ? " vip-nick" : ""}`}>{badge?.image_url && <img className="clan-name-emblem clan-name-emblem-link" role="link" tabIndex={0} src={badge.image_url} alt={badge.clan_name} onClick={e => { e.preventDefault(); e.stopPropagation(); void navigate({ to: "/clan/$id", params: { id: badge.clan_id } }); }} />}{children ?? <>{player?.login}{player?.level !== undefined && <> [{player.level}]</>}</>}{place && <img className="enemy-honor-badge" src={enemyHonorAssets[place].badge} alt={`${place}-ci yer`} title={`Günün ən çox düşmən öldürənləri: ${place}-ci yer`} width={16} height={18} />}</span>;
}