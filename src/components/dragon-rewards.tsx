import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "./ui/button";
import { GameRow } from "./game-shell";
import { dragonAction } from "@/lib/dragon.functions";
import { dragonPendingRewardsQuery } from "@/lib/dragon-data";
import { dragonBoxes, dragonBoxContents, dragonCanOpenBox, type DragonReward, type DragonPendingGroup } from "@/lib/dragon-rules";
import box1 from "@/assets/zombie/box-1.png.asset.json";
import box2 from "@/assets/zombie/box-2.png.asset.json";
import box3 from "@/assets/zombie/box-3.png.asset.json";
import box4 from "@/assets/zombie/box-4.png.asset.json";
import box5 from "@/assets/zombie/box-5.png.asset.json";
const images = [box1, box2, box3, box4, box5];

export function DragonBoxes({ damage, hp, rewards, busy, onOpen }: { damage: number; hp: number; rewards: DragonReward[]; busy: boolean; onOpen: (box: number) => void }) {
  const [shown, setShown] = useState<number | null>(null);
  return <>
    <div className="dragon-about">Cəmi vurduğum Zərbə: <b>{damage}</b></div>
    {hp > 0 && <p className="dragon-about">Qutular yalnız Əjdahanın canı 0 olduqda açılır.</p>}
    {dragonBoxes.map((cost, i) => {
      const opened = rewards.some(r => r.box === i + 1);
      const can = dragonCanOpenBox(damage, i + 1, hp, rewards.map(r => r.box));
      return <div key={cost} className="dragon-box">
        <Button variant="ghost" className="zombie-gift" onClick={() => setShown(shown === i ? null : i)}><img src={images[i]?.url} alt={`${i + 1}-ci qutu`} width={50} height={50} /><span className="zombie-gift-description"><span>= ({cost} Zərbə)</span><span>{opened ? "Açılıb" : can ? "Açmaq olar" : "Bağlıdır"}</span></span></Button>
        {can && <Button variant="wap" disabled={busy} onClick={() => onOpen(i + 1)}>Qutunu aç</Button>}
        {shown === i && <div className="dragon-about"><b>Çıxa bilər:</b> {dragonBoxContents[i]}</div>}
      </div>;
    })}
    {rewards.length > 0 && <><h2 className="wap-title">Aldığım hədiyyələr</h2>{rewards.map(r => <GameRow key={r.box}>{r.box}-ci qutu: {r.reward_name}</GameRow>)}</>}
  </>;
}

export function DragonPendingRewards({ userId, groups }: { userId: string; groups?: DragonPendingGroup[] }) {
  const { data = [] } = useQuery({ ...dragonPendingRewardsQuery(userId), enabled: groups === undefined });
  const action = useServerFn(dragonAction);
  const cache = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function open(group: string, box: number) {
    if (busy) return;
    setBusy(true); setError("");
    try {
      await action({ data: { action: "box", group, box } });
      await Promise.all(["dragon-rewards", "dragon", "owned", "consumables-owned", "profile"].map(key => cache.invalidateQueries({ queryKey: [key, userId] })));
    } catch (e) { setError(e instanceof Error ? e.message : "Yenidən cəhd edin."); }
    finally { setBusy(false); }
  }
  const pending = groups ?? data;
  if (!pending.length && !error) return null;
  return <section>
    <h2 className="wap-title">Əjdaha — Açılmamış qutular</h2>
    {error && <p className="game-flash" role="alert">{error}</p>}
    {pending.map(g => <div key={g.id}>
      <GameRow><Link to="/castles/dragon/room/$id/rewards" params={{ id: g.id }}>{g.name}</Link></GameRow>
      <DragonBoxes damage={g.damage} hp={g.hp} rewards={g.rewards} busy={busy} onOpen={box => void open(g.id, box)} />
      <div className="wap-divider" />
    </div>)}
  </section>;
}