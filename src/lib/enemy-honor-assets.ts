import goldBadge from "@/assets/enemy-badge-1.png.asset.json";
import silverBadge from "@/assets/enemy-badge-2.png.asset.json";
import bronzeBadge from "@/assets/enemy-badge-3.png.asset.json";
import goldBackground from "@/assets/enemy-background-1.webp.asset.json";
import silverBackground from "@/assets/enemy-background-2.webp.asset.json";
import bronzeBackground from "@/assets/enemy-background-3.webp.asset.json";
import type { EnemyPlace } from "./enemy-honors";
export const enemyHonorAssets: Record<EnemyPlace, { badge: string; background: string }> = {
  1: { badge: goldBadge.url, background: goldBackground.url },
  2: { badge: silverBadge.url, background: silverBackground.url },
  3: { badge: bronzeBadge.url, background: bronzeBackground.url },
};