export const DRAGON_HP = 500000;
export const DRAGON_PLAYER_HP = 2000;
export const DRAGON_GROUP_LIMIT = 10;
export const DRAGON_MISTAKE_DAMAGE = 200;
export const dragonPositions = ["Yaxınlaş", "Geri çəkil", "Sağa çəkil", "Sola çəkil"] as const;
export const dragonInstructions = ["Yaxınlaşıb ox-u atın", "Geri çəkilib ox-u atın", "Sağa çəkilib ox-u atın", "Sola çəkilib ox-u atın"] as const;
export const dragonBoxes = [3000, 5000, 10000, 50000, 70000] as const;
export function dragonHealthPercent(hp: number, max: number) { return Math.min(100, Math.max(0, Math.ceil(hp / max * 100))); }
export function dragonCanOpenBox(damage: number, spent: number, box: number) { const cost = dragonBoxes[box - 1]; return cost !== undefined && damage - spent >= cost; }
export function dragonIsOpen(_date: Date) { return true; }
export type DragonGroup = { id: string; name: string; leader_id: string; hp: number; status: "active" | "won" | "closed"; created_at: string; count?: number };
export type DragonOwn = { group_id: string; user_id: string; hp: number; damage: number; spent: number; active: boolean; direction: number; version: number };
export type DragonPlayer = { id: string; login: string; level: number; side: string; hp: number; damage: number; active: boolean };
export type DragonData = { groups: DragonGroup[]; group: DragonGroup | null; own: DragonOwn | null; members: DragonPlayer[]; chat: { id: string; body: string; user_id: string; login: string; level: number; side: string; created_at: string }[]; rewards: { box: number; reward_name: string; created_at: string }[] };