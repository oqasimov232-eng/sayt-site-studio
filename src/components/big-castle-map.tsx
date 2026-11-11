import { Button } from "@/components/ui/button";
import { CharacterFigure, type Layer } from "@/components/character-figure";

const icons = import.meta.glob("/src/assets/big/t*.asset.json", { eager: true, import: "default" }) as Record<string, { url: string }>;
const tileUrl = (tile: string) => Object.entries(icons).find(([path]) => path.endsWith(`/t${tile}.png.asset.json`))?.[1].url;
const names: Record<string, string> = { "1": "Qala", "3": "Məbəd", "6": "Sığınacaq", "7": "Arena", "8": "Abidə", "11": "Su hövzəsi", "12": "Meşə", "16": "Təpə", "17": "Şəlalə", "18": "Mədən", "20": "Dağ", "21": "Çadır" };
export type MapAction = "up" | "down" | "left" | "right" | "search";

export function BigCastleMap({ tiles, layers, avatar, busy, encounter, onAction }: {
  tiles: (string | null)[][]; layers: Layer[]; avatar?: string | undefined; busy: boolean; encounter: boolean;
  onAction: (action: MapAction, searchAfter?: boolean) => void;
}) {
  const directions = [
    { action: "up" as const, label: "Yuxarı", rx: 1, ry: 0 },
    { action: "left" as const, label: "Sol", rx: 0, ry: 1 },
    { action: "right" as const, label: "Sağ", rx: 2, ry: 1 },
    { action: "down" as const, label: "Aşağı", rx: 1, ry: 2 },
  ];
  return <div className="big-castle-map" aria-label="Big Castle xəritəsi">
    <div className="big-castle-terrain">
      {tiles.map((row, ry) => row.map((tile, rx) => {
        const direction = directions.find(d => d.rx === rx && d.ry === ry);
        const searchable = tile && tile !== "empty" && tile !== "12";
        const reachable = (rx === 1 && ry === 1) || Boolean(direction);
        const image = tile && tile !== "empty" ? <img className="big-tile" src={tileUrl(tile)} alt={names[tile] ?? "Maneə"} /> : null;
        return <div key={`${rx}-${ry}`} className="big-castle-tile">
          {searchable && reachable ? <Button variant="ghost" className="big-castle-object" disabled={busy || encounter} aria-label={`${names[tile]} axtar`} onClick={() => onAction(direction?.action ?? "search", Boolean(direction))}>{image}</Button> : image}
        </div>;
      }))}
    </div>
    <div className="big-castle-player"><CharacterFigure layers={layers} avatar={avatar} /></div>
    {directions.map(({ action, label, rx, ry }) => {
      const tile = tiles[ry]?.[rx];
      return tile && tile !== "12" && !encounter ? <Button key={action} variant="ghost" className={`big-castle-arrow big-castle-arrow-${action}`} disabled={busy} aria-label={label} title={label} onClick={() => onAction(action)}><span aria-hidden="true" /></Button> : null;
    })}
  </div>;
}