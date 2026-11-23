export const DRAGON_HP = 500000;
export const DRAGON_PLAYER_HP = 2000;
export const DRAGON_GROUP_LIMIT = 10;
export const DRAGON_MISTAKE_DAMAGE = 200;
export const dragonPositions = ["Yaxınlaş", "Geri çəkil", "Sağa çəkil", "Sola çəkil"] as const;
export const dragonInstructions = ["Yaxınlaşıb ox-u atın", "Geri çəkilib ox-u atın", "Sağa çəkilib ox-u atın", "Sola çəkilib ox-u atın"] as const;
export const dragonBoxes = [3000, 5000, 10000, 50000, 70000] as const;
export function dragonHealthPercent(hp: number, max: number) { return Math.min(100, Math.max(0, Math.ceil(hp / max * 100))); }
export function dragonCanOpenBox(damage: number, box: number, dragonHp: number, opened: number[]) { const cost = dragonBoxes[box - 1]; return cost !== undefined && dragonHp === 0 && damage >= cost && !opened.includes(box); }
export const dragonBoxContents = [
  "Səviyyənizə uyğun zəif əşya.",
  "Səviyyənizə uyğun əşya.",
  "30%-lik Can, Zərbə və ya Müdafiə məcunu, yaxud səviyyənizə uyğun əşya.",
  "40%-lik Can, Zərbə və ya Müdafiə məcunu, yaxud səviyyənizə uyğun əşya.",
  "Yaşıl Almaz, Qara Almaz, 40%-lik Can, Zərbə və ya Müdafiə məcunu.",
] as const;
export function dragonAllowsPath(groupId: string, pathname: string) { const base = `/castles/dragon/room/${groupId}`; return pathname.replace(/\/$/, "") === "/warrior" || [base, `${base}/rewards`, `${base}/invite`].includes(pathname.replace(/\/$/, "")); }
export function dragonIsOpen(date: Date) { const hour = (date.getUTCHours() + 4) % 24; return hour >= 21 && hour < 22; }
export function dragonCanContinue(date: Date, hp: number, createdAt: Date) {
  const local = new Date(date.getTime() + 4 * 3600000);
  const created = new Date(createdAt.getTime() + 4 * 3600000);
  if (local.toISOString().slice(0,10) !== created.toISOString().slice(0,10) || !dragonIsOpen(createdAt) || hp <= 0) return false;
  const hour = local.getUTCHours();
  return dragonIsOpen(date) || (hour === 22 && hp < DRAGON_HP * 0.3);
}
export type DragonGroup = { id: string; name: string; leader_id: string; hp: number; status: "active" | "won" | "closed"; created_at: string; count?: number };
export type DragonOwn = { group_id: string; user_id: string; hp: number; damage: number; spent: number; active: boolean; direction: number; version: number };
export type DragonPlayer = { id: string; login: string; level: number; side: string; hp: number; damage: number; active: boolean };
export type DragonReward = { box: number; reward_name: string; created_at: string };
export type DragonPendingGroup = { id: string; name: string; hp: number; damage: number; created_at: string; rewards: DragonReward[] };
export function dragonUnopenedBoxes(damage: number, hp: number, rewards: DragonReward[]) {
  return dragonBoxes.flatMap((_, i) => dragonCanOpenBox(damage, i + 1, hp, rewards.map(r => r.box)) ? [i + 1] : []);
}
export type DragonData = { is_open: boolean; groups: DragonGroup[]; group: DragonGroup | null; own: DragonOwn | null; members: DragonPlayer[]; chat: { id: string; body: string; user_id: string; login: string; level: number; side: string; created_at: string }[]; rewards: DragonReward[]; pending_rewards?: DragonPendingGroup[] };