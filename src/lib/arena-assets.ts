import field from "@/assets/arena/field.webp.asset.json";
import kingBlue from "@/assets/arena/king-blue.webp.asset.json";
import kingRed from "@/assets/arena/king-red.webp.asset.json";
import towerBlue from "@/assets/arena/tower-blue.webp.asset.json";
import towerRed from "@/assets/arena/tower-red.webp.asset.json";
import skeleton from "@/assets/arena/skeleton.webp.asset.json";
import archer from "@/assets/arena/archer.webp.asset.json";
import knight from "@/assets/arena/knight.webp.asset.json";
import vampire from "@/assets/arena/vampire.webp.asset.json";
import golem from "@/assets/arena/golem.webp.asset.json";
import fireball from "@/assets/arena/fireball.webp.asset.json";
import skeletonBack from "@/assets/arena/skeleton-back.webp.asset.json";
import archerBack from "@/assets/arena/archer-back.webp.asset.json";
import knightBack from "@/assets/arena/knight-back.webp.asset.json";
import vampireBack from "@/assets/arena/vampire-back.webp.asset.json";
import golemBack from "@/assets/arena/golem-back.webp.asset.json";
import gate from "@/assets/arena/gate.webp.asset.json";
import type { CardId } from "@/lib/arena-sim";

export const arenaField = field.url;
export const arenaGate = gate.url;
export const arenaBuildings = { king: [kingBlue.url, kingRed.url], tower: [towerBlue.url, towerRed.url] } as const;
export const arenaCards: Record<CardId, string> = { skeleton: skeleton.url, archer: archer.url, knight: knight.url, vampire: vampire.url, golem: golem.url, fireball: fireball.url };
/** Back views, shown for the viewer's own fighters, which walk away from the camera. */
export const arenaBacks: Record<CardId, string> = { skeleton: skeletonBack.url, archer: archerBack.url, knight: knightBack.url, vampire: vampireBack.url, golem: golemBack.url, fireball: fireball.url };
