import { gameAssets } from "@/lib/game-assets";
import { hasBodyLayer, slotInfo } from "@/lib/items-data";

export type Layer = { key: string; slot: string; layer_url: string; layer_x: number; layer_y: number; layer_scale: number };

/** Base mannequin (100x160) with calibrated item overlays. Same box in admin and warrior so pixels match. */
export function CharacterFigure({ layers }: { layers: Layer[] }) {
  return <div className="game-figure">
    <img className="game-figure-base" src={gameAssets.character} alt="Döyüşçü" />
    {layers.filter((l) => l.layer_url && hasBodyLayer(l.slot)).map((l) => <img key={l.key} src={l.layer_url} alt="" className="game-figure-layer"
      style={{ left: l.layer_x, top: l.layer_y, width: `${l.layer_scale}%`, zIndex: slotInfo(l.slot).z }} />)}
  </div>;
}
