import { queryOptions } from "@tanstack/react-query";
import { labyrinthAction } from "@/lib/labyrinth.functions";
import bossAsset from "@/assets/labyrinth/boss.webp.asset.json";
import mob0Asset from "@/assets/labyrinth/mob-skeleton.webp.asset.json";
import mob1Asset from "@/assets/labyrinth/mob-wolf.webp.asset.json";
import mob2Asset from "@/assets/labyrinth/mob-wraith.webp.asset.json";

export type LabyrinthResult = { finished: boolean; timeout?: boolean; gold?: number; item?: string; rarity?: string; stone?: string; note?: string; chests: number; mobs: number; seconds: number; loot: string[] };
export type LabyrinthRun = { seed: number; started_at: string; ends_at: string; chests: number[]; mobs: number[]; boss_dead: boolean; pos: number | null; dir: number | null; loot: string[] };
export type LabyrinthState = { open: boolean; now?: string; entries?: number; max?: number; price?: number; message?: string | null; battle?: string | null; last_result?: LabyrinthResult | null; run?: LabyrinthRun | null };

export const labyrinthQuery = (userId: string) => queryOptions({ queryKey: ["labyrinth", userId], queryFn: () => labyrinthAction({ data: { action: "read" } }), staleTime: 0 });

/** Creature pictures by the kind stored with a labyrinth battle: skeleton, wolf, wraith, forest king. */
export const LAB_FOES = [mob0Asset.url, mob1Asset.url, mob2Asset.url, bossAsset.url] as const;
export type LabFoe = { name: string; level: number; kind: number };
export const labEntryLabel = (entries: number, max: number, price: number) => entries >= max ? null : entries === 0 ? "Qalaya Giriş (pulsuz)" : `Qalaya Giriş (${price} Brilliant)`;

/** Seconds a walk has left, measured only between two server timestamps so a wrong device clock cannot shift it. */
export const labSecondsLeft = (endsAt: string, serverNow?: string) => Math.max(0, Math.round((Date.parse(endsAt) - (serverNow ? Date.parse(serverNow) : Date.now())) / 1000));
export const labClock = (seconds: number) => `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
export type LabyrinthLog = { total: number; rows: { id: number; user_id: string; login: string; kind: string; body: string; created_at: string }[] };
