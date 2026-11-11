export type QuestKey = "mobs300" | "coord100" | "coord250" | "coord550";
export const dailyQuests: { key: QuestKey; text: string; target: number; kind: "mobs" | "coord"; gold: number; exp: number }[] = [
  { key: "mobs300", text: "300 dənə Mob (heyvan) öldürmək.", target: 300, kind: "mobs", gold: 1500, exp: 0 },
  { key: "coord100", text: "The Castle of Light-da öz kordinatından 100 kordinat irəli və ya geri getmək.", target: 100, kind: "coord", gold: 800, exp: 0 },
  { key: "coord250", text: "The Castle of Light-da öz kordinatından 250 kordinat irəli və ya geri getmək.", target: 250, kind: "coord", gold: 0, exp: 150 },
  { key: "coord550", text: "The Castle of Light-da öz kordinatından 550 kordinat irəli və ya geri getmək.", target: 550, kind: "coord", gold: 0, exp: 400 },
];
export const questPercent = (value: number, target: number) => Math.min(100, Math.floor((Math.max(0, value) / target) * 100));
