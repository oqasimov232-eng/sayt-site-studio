import { isSharedItemPath } from "./chat-item-rules";

export const shieldPlans = [
  { hours: 1, gold: 5000, label: "1 saat" },
  { hours: 3, gold: 50000, label: "3 saat" },
  { hours: 24, gold: 50000, label: "1 gün" },
] as const;
export const shieldOpening = [
  { minutes: 30, gold: 10000 },
  { minutes: 10, gold: 50000 },
  { minutes: 0, gold: 100000 },
] as const;
export const pvpRank = (a: string, b: string) => a === b ? 1 : 4;
export const pvpLevelAllowed = (level: number, opponentLevel: number) => Math.abs(level - opponentLevel) <= 1;
export const pvpCanHelp = (side: string, level: number, helperSide: string, helperLevel: number, opponentLevel = level) => side === helperSide && helperLevel >= Math.min(level, opponentLevel) - 1 && helperLevel <= Math.max(level, opponentLevel) + 1;
export const pvpAllowsPath = (battle: string, path: string) => ["", "/", "/strike", "/history", "/help"].some(suffix => path === `/pvp/${battle}${suffix}`) || path === "/warrior" || path === "/mail" || path.startsWith("/mail/") || isSharedItemPath(path);
// Duelists stay on their strike or history pages, never the room/chat or help page.
export const duelAllowsPath = (battle: string, path: string) => ["/strike", "/history"].some(suffix => path === `/pvp/${battle}${suffix}`);
export const shieldSeconds = (until: string | null, now: number) => until ? Math.max(0, Math.ceil((Date.parse(until) - now) / 1000)) : 0;
export function shieldClock(seconds: number) {
  return [Math.floor(seconds / 3600), Math.floor(seconds % 3600 / 60), seconds % 60].map(n => String(n).padStart(2, "0")).join(":");
}
export const pvpSwitchSeconds = (switchedAt: string | null, now: number) => switchedAt ? Math.max(0, Math.ceil((Date.parse(switchedAt) + 60_000 - now) / 1000)) : 0;
export const pvpCanHandover = (duel: boolean, seconds: number, mine: boolean, theirs: boolean) => !duel && seconds === 0 && !(mine && theirs);
// Go belongs to the original attacker/defender only, alive or dead; helpers never swap fighters.
export const pvpCanSwitch = (active: boolean, captain: boolean) => active && captain;
// A fighter who last saw another rival must re-enter the fight before choosing a strike.
export const pvpRivalChanged = (seen: string | null, rival: string | undefined) => seen !== null && rival !== undefined && seen !== rival;
// Room lists keep the original attacker/defender at the bottom, helpers above in join order.
export const pvpRoomOrder = <T extends { user_id: string }>(members: readonly T[], principal: string) => [...members.filter(m => m.user_id !== principal), ...members.filter(m => m.user_id === principal)];
export const pvpFighters = (members: PvpMember[]) => members.filter(member => member.fighting);
export const pvpWaitingForOpponent = (battle: PvpBattle, own: PvpMember) => battle.status === "active" && own.fighting && own.hp > 0 && own.attack !== null;
export const pvpTurnNotice = (mine: boolean, theirs: boolean, seconds: number) => mine && !theirs ? `Rəqibin zərbə atmaq üçün ${seconds} saniyə vaxtı qalıb.` : !mine && theirs ? `Sizin qrup üzvünün zərbə atmaq üçün ${seconds} saniyə vaxtı qalıb.` : `Hər iki tərəfin zərbə atmaq üçün ${seconds} saniyə vaxtı qalıb.`;
export const pvpRefreshOpensStrike = (battle: PvpBattle, own: PvpMember, view: "room" | "strike" | "history" | "help" = "strike") => view !== "room" && battle.status === "active" && own.fighting && own.hp > 0 && own.attack === null;
export type PvpMember = { user_id: string; team: number; hp: number; dead_hp?: number | null; max_hp: number; fighting: boolean; switched_at: string | null; attack: number | null; defend: number | null; struck?: boolean; login: string; side: string; level: number };
export type PvpBattle = { is_duel?: boolean; is_group?: boolean; id: string; attacker_id: string; defender_id: string; status: string; winner: number | null; round: number; deadline: string; rank_reward: number; log: { round: number; lines: string[] }[] };
export type DuelRequest = { id: string; sender_id: string; recipient_id: string; login: string; expires_at: string };
export type PvpData = { active_is_duel?: boolean; duel_requests?: DuelRequest[]; last_finished?: string | null; server_now: string; active: string | null; battle: PvpBattle | null; members: PvpMember[]; candidates: { id: string; login: string; side: string; level: number }[]; invitations: { id: string; battle_id: string; login: string }[] };
type PvpPrincipal = { id: string; login: string; side: string; level: number };
export type PvpArenaBattle = { id: string; members: PvpMember[]; is_duel?: boolean; is_group?: boolean; size?: number; attacker?: PvpPrincipal | null; defender?: PvpPrincipal | null };
export type PvpAttackBattle = { id: string; size: number; attacker: PvpPrincipal; defender: PvpPrincipal };
// Only ordinary attacks accept direct helpers; duels and group battles never appear in the joinable list.
export const pvpAttackBattles = (battles: readonly PvpArenaBattle[]): PvpAttackBattle[] => battles.flatMap(b => !b.is_duel && !b.is_group && b.attacker && b.defender ? [{ id: b.id, size: b.size ?? 2, attacker: b.attacker, defender: b.defender }] : []);
export type PvpWatchMember = Omit<PvpMember, "attack" | "defend">;
export type PvpWatchData = { server_now: string; battle: PvpBattle; members: PvpWatchMember[] };
export type ArenaEntry = { id: string; user_id: string; player_hp: number | null; player_max: number | null; mob_hp: number | null; mob_max: number | null; vip: boolean; created_at: string; profile: { id: string; login: string; level: number; side: string }; mob: { id: string; name: string; level: number } };
export type ShieldData = { until: string | null; server_now: string; mob?: { id: string; name: string; level: number; hp: number; max_hp: number } | null; duel?: { id: string; is_duel?: boolean; is_group?: boolean; finished?: boolean; player?: { id: string; login: string; side: string; level: number }; opponents: { id: string; login: string; side: string; level: number }[] } | null; online?: boolean; attacked_by?: { id: string; login: string; side: string; level: number } | null };