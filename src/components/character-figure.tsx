import baseBody from "@/assets/game-base-body-wide.png.asset.json";
import { hasBodyLayer, slotInfo } from "@/lib/items-data";
import { useContext } from "react";
import { EnemyHonors } from "./player-name";
import { enemyHonorAssets } from "@/lib/enemy-honor-assets";
import leaderBody from "@/assets/leader-base-body.png.asset.json";
import { visibleEnemyHonorAvatar } from "@/lib/enemy-honors";

export type Layer = { key: string; slot: string; layer_url: string; layer_x: number; layer_y: number; layer_scale: number };

/** Bare base mannequin (140x280, native pixels) with calibrated item overlays. Same box in admin and warrior so pixels match. */
export function CharacterFigure({ layers, avatar, playerId }: { layers: Layer[]; avatar?: string | undefined; playerId?: string }) {
  const place = useContext(EnemyHonors).get(playerId ?? "");
  const visibleAvatar = visibleEnemyHonorAvatar(avatar, place);
  const backdrop = place ? <img className="enemy-honor-background" src={enemyHonorAssets[place].background} alt="" /> : null;
  if (visibleAvatar) return <div className={`game-figure-frame${place ? " enemy-honor-figure" : ""}`}>{backdrop}<img className="game-active-avatar" src={visibleAvatar} alt="Döyüşçünün avatarı" width={100} height={160} /></div>;
  return <div className={`game-figure-frame${place ? " enemy-honor-figure" : ""}`}>{backdrop}<div className="game-figure">
    <img className="game-figure-base" src={place ? leaderBody.url : baseBody.url} alt="Döyüşçü" width={140} height={280} />
    {layers.filter((l) => l.layer_url && hasBodyLayer(l.slot)).map((l) => <img key={l.key} src={l.layer_url} alt="" className={`game-figure-layer game-figure-layer-${l.slot}`}
      style={{ left: l.layer_x, top: l.layer_y, width: `${l.layer_scale}%`, zIndex: slotInfo(l.slot).z }} />)}
  </div></div>;
}
