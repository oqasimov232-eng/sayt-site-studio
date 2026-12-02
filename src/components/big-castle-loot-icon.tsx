import chest1 from "@/assets/big/chest-1.png.asset.json";
import chest2 from "@/assets/big/chest-2.png.asset.json";
import chest3 from "@/assets/big/chest-3.png.asset.json";
import chest4 from "@/assets/big/chest-4.png.asset.json";
import chest5 from "@/assets/big/chest-5.png.asset.json";
import key1 from "@/assets/big/key-1.png.asset.json";
import key2 from "@/assets/big/key-2.png.asset.json";
import key3 from "@/assets/big/key-3.png.asset.json";
import key4 from "@/assets/big/key-4.png.asset.json";
import key5 from "@/assets/big/key-5.png.asset.json";

const images = { chest: [chest1, chest2, chest3, chest4, chest5], key: [key1, key2, key3, key4, key5] };

export function BigCastleLootIcon({ kind, number }: { kind: "chest" | "key"; number: number }) {
  const asset = images[kind][number - 1];
  if (!asset) return null;
  return <span className="big-castle-loot-icon"><img src={asset.url} alt={`${number} nömrəli ${kind === "chest" ? "sandıq" : "açar"}`} width={48} height={48} /><b>№{number}</b></span>;
}