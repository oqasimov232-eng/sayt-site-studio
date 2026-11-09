import baseBody from "@/assets/game-base-body-wide.png.asset.json";
import { hasBodyLayer, slotInfo } from "@/lib/items-data";

export type Layer = { key: string; slot: string; layer_url: string; layer_x: number; layer_y: number; layer_scale: number };

/** Bare base mannequin (140x280, native pixels) with calibrated item overlays. Same box in admin and warrior so pixels match. */
export function CharacterFigure({ layers, avatar }: { layers: Layer[]; avatar?: string | undefined }) {
  if (avatar) return <div className="game-figure-frame"><img className="game-active-avatar" src={avatar} alt="Döyüşçünün avatarı" width={100} height={160} /></div>;
  return <div className="game-figure-frame"><div className="game-figure">
    <img className="game-figure-base" src={baseBody.url} alt="Döyüşçü" width={140} height={280} />
    {layers.filter((l) => l.layer_url && hasBodyLayer(l.slot)).map((l) => <img key={l.key} src={l.layer_url} alt="" className="game-figure-layer"
      style={{ left: l.layer_x, top: l.layer_y, width: `${l.layer_scale}%`, zIndex: slotInfo(l.slot).z }} />)}
  </div></div>;
}
