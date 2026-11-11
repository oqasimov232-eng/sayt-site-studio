import { createContext, useContext, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { isVip } from "@/lib/vip-rules";
import { clanBadgesQuery } from "@/lib/clans-data";

const VipPlayers = createContext<Map<string, string | null>>(new Map());
const ClanBadges = createContext<Map<string, { clan_id: string; clan_name: string; image_url: string | null }>>(new Map());
const NeutralPlayers = createContext<Set<string>>(new Set());
export function VipPlayersProvider({ children }: { children: ReactNode }) {
  const { data: badges } = useQuery(clanBadgesQuery);
  const { data: neutral } = useQuery({ queryKey: ["neutral-players"], refetchInterval: 30000, queryFn: async () => {
    const { data, error } = await supabase.from("profiles").select("id").eq("side", "neytral");
    if (error) throw error;
    return data;
  } });
  const { data } = useQuery({ queryKey: ["vip-players"], refetchInterval: 30000, queryFn: async () => {
    const { data, error } = await supabase.from("profiles").select("id,vip_until").gt("vip_until", new Date().toISOString());
    if (error) throw error;
    return data;
  } });
  return <NeutralPlayers.Provider value={new Set(neutral?.map(p => p.id))}><VipPlayers.Provider value={new Map(data?.map(p => [p.id, p.vip_until]))}><ClanBadges.Provider value={new Map(badges?.map(b => [b.user_id, b]))}>{children}</ClanBadges.Provider></VipPlayers.Provider></NeutralPlayers.Provider>;
}
export function PlayerName({ player, id, children }: { player?: { id?: string; login?: string; level?: number; side?: string; vip_until?: string | null } | null | undefined; id?: string | undefined; children?: ReactNode }) {
  const players = useContext(VipPlayers);
  const neutral = useContext(NeutralPlayers);
  const navigate = useNavigate();
  const badges = useContext(ClanBadges);
  const badge = badges.get(id ?? player?.id ?? "");
  const until = player?.vip_until ?? players.get(id ?? player?.id ?? "");
  const side = player?.side === "neytral" || neutral.has(id ?? player?.id ?? "") ? "game-neutral-name" : player?.side === "vampir" ? "game-vampire-name" : "game-player-name";
  return <span className={`${side}${isVip(until) ? " vip-nick" : ""}`}>{badge?.image_url && <img className="clan-name-emblem clan-name-emblem-link" role="link" tabIndex={0} src={badge.image_url} alt={badge.clan_name} onClick={e => { e.preventDefault(); e.stopPropagation(); void navigate({ to: "/clan/$id", params: { id: badge.clan_id } }); }} />}{children ?? <>{player?.login}{player?.level !== undefined && <> [{player.level}]</>}</>}</span>;
}