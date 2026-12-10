export type QuestKey = "mobs300" | "coord100" | "coord250" | "coord550";
export const dailyQuests: { key: QuestKey; text: string; target: number; kind: "mobs" | "coord"; gold: number; exp: number }[] = [
  { key: "mobs300", text: "300 dənə Mob (heyvan) öldürmək.", target: 300, kind: "mobs", gold: 1500, exp: 0 },
  { key: "coord100", text: "The Castle of Light-da 100 kordinat keçmək.", target: 100, kind: "coord", gold: 800, exp: 0 },
  { key: "coord250", text: "The Castle of Light-da 250 kordinat keçmək.", target: 250, kind: "coord", gold: 0, exp: 150 },
  { key: "coord550", text: "The Castle of Light-da 550 kordinat keçmək.", target: 550, kind: "coord", gold: 0, exp: 400 },
];
export const questPercent = (value: number, target: number) => Math.min(100, Math.floor((Math.max(0, value) / target) * 100));
/** Exact goal coordinates for one player: the day's start plus or minus the target; coordinates below 1 do not exist. */
export function questText(q: { text: string; target: number; kind: "mobs" | "coord" }, start: number) {
  if (q.kind !== "coord") return q.text;
  const forward = start + q.target, back = start - q.target;
  return back >= 1 ? `The Castle of Light-da ${forward} və ya ${back} kordinatına çatmaq.` : `The Castle of Light-da ${forward} kordinatına çatmaq.`;
}
export const questNotice = (won: { gold: number; exp: number }[]) => `Təbriklər! Günün tapşırığı yerinə yetirildi: ${won.map(w => w.gold > 0 ? `+${w.gold} Qızıl` : `+${w.exp} Təcrübə`).join(", ")}`;
/** Players who finished one quest today, in the order the server returned them. */
export const questCompleters = <T extends { quest: string }>(all: T[], key: string) => all.filter(c => c.quest === key);
