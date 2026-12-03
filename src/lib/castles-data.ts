import { queryOptions } from "@tanstack/react-query";
import { readLightCastle, readBigCastle } from "@/lib/castles.functions";
import light from "@/assets/castle-light.png.asset.json";
import big from "@/assets/castle-big.png.asset.json";
import zombie from "@/assets/castle-zombie.png.asset.json";
import vip from "@/assets/castle-vip.png.asset.json";
import dragon from "@/assets/castle-dragon.png.asset.json";
import royal from "@/assets/arena/castle-royal.png.asset.json";
export const castles = [
  { name: "The Castle of Light", image: light.url },
  { name: "Big Castle", image: big.url },
  { name: "Zombie Castle", image: zombie.url },
  { name: "Vip Castle", image: vip.url },
  { name: "Dragon Castle", image: dragon.url },
  { name: "Royal Castle", image: royal.url },
];
export const lightCastleQuery = (userId: string) => queryOptions({ queryKey: ["castle-light", userId], queryFn: () => readLightCastle() });
export const bigCastleQuery = (userId: string) => queryOptions({ queryKey: ["castle-big", userId], queryFn: () => readBigCastle() });
