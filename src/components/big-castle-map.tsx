import { Button } from "@/components/ui/button";
import type { Layer } from "@/components/character-figure";
import warrior from "@/assets/big/ui-warrior.png.asset.json";
import upIcon from "@/assets/big/ui-up.png.asset.json";
import downIcon from "@/assets/big/ui-down.png.asset.json";
import leftIcon from "@/assets/big/ui-left.png.asset.json";
import rightIcon from "@/assets/big/ui-right.png.asset.json";
const arrowIcons = { up: upIcon.url, down: downIcon.url, left: leftIcon.url, right: rightIcon.url };

const icons = import.meta.glob("/src/assets/big/t*.asset.json", { eager: true, import: "default" }) as Record<string, { url: string }>;
const tileUrl = (tile: string) => Object.entries(icons).find(([path]) => path.endsWith(`/t${tile}.png.asset.json`))?.[1].url;
const names: Record<string, string> = { "1": "Qala", "3": "Məbəd", "6": "Sığınacaq", "7": "Arena", "8": "Abidə", "11": "Su hövzəsi", "12": "Meşə", "16": "Təpə", "17": "Şəlalə", "18": "Mədən", "20": "Dağ", "21": "Çadır" };
export type MapAction = "up" | "down" | "left" | "right" | "search_up" | "search_down" | "search_left" | "search_right";

export function BigCastleMap({ tiles, layers, avatar, pressed, encounter, onAction }: {
  tiles: (string | null)[][]; layers: Layer[]; avatar?: string | undefined; pressed: string | null; encounter: boolean;
  onAction: (action: MapAction) => void;
}) {
  const directions = [
    { action: "up" as const, label: "Yuxarı", rx: 2, ry: 1 },
    { action: "left" as const, label: "Sol", rx: 1, ry: 2 },
    { action: "right" as const, label: "Sağ", rx: 3, ry: 2 },
    { action: "down" as const, label: "Aşağı", rx: 2, ry: 3 },
  ];
  return <div className="big-castle-map" aria-label="Big Castle xəritəsi">
    <div className="big-castle-terrain">
      {tiles.map((row, ry) => row.map((tile, rx) => {
        const direction = directions.find(d => d.rx === rx && d.ry === ry);
        const searchable = tile && tile !== "empty" && tile !== "12";
        const inner = tiles[ry + Math.sign(2 - ry)]?.[rx + Math.sign(2 - rx)];
        const shown = tile ?? (inner === null ? "empty" : "16");
        const image = shown !== "empty" ? <img className="big-tile" src={tileUrl(shown)} alt={names[shown] ?? "Maneə"} /> : null;
        return <div key={`${rx}-${ry}`} className="big-castle-tile">
          {searchable && direction ? <Button variant="ghost" className="big-castle-object" disabled={encounter} data-pressed={pressed === `search_${direction.action}` || undefined} aria-label={`${names[tile] ?? "Maneə"} axtar`} onClick={() => onAction(`search_${direction.action}` as MapAction)}>{image}</Button> : image}
        </div>;
      }))}
    </div>
    <img className="big-castle-player" src={warrior.url} alt="Döyüşçü" width={30} height={30} />
    {directions.map(({ action, label, rx, ry }) => {
      const tile = tiles[ry]?.[rx];
      return tile === "empty" && !encounter ? <Button key={action} variant="ghost" className={`big-castle-arrow big-castle-arrow-${action}`} data-pressed={pressed === action || undefined} aria-label={label} title={label} onClick={() => onAction(action)}><img src={arrowIcons[action]} alt="" width={40} height={40} /></Button> : null;
    })}
  </div>;
}