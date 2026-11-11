import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { GameShell, GameRow } from "./game-shell";
import { Button } from "./ui/button";
import { vipCastleQuery } from "@/lib/vip-castle-data";
import { vipCastleAction } from "@/lib/vip-castle.functions";
import { vipCastleCanClaim, vipCastleCanStart, vipCastleTime, vipCastleReward, VIP_CASTLE_HOURS } from "@/lib/vip-castle-rules";

export function VipCastle({ userId, scheme = false }: { userId: string; scheme?: boolean }) {
  const { data } = useSuspenseQuery(vipCastleQuery(userId));
  const action = useServerFn(vipCastleAction);
  const cache = useQueryClient();
  const [now, setNow] = useState(Date.parse(data.server_now));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    const serverNow = Date.parse(data.server_now); const origin = performance.now();
    setNow(serverNow);
    const timer = setInterval(() => setNow(serverNow + performance.now() - origin), 1000);
    return () => clearInterval(timer);
  }, [data.server_now]);
  async function run(kind: "start" | "claim") {
    if (busy) return;
    setBusy(true); setMessage("");
    try {
      const result = await action({ data: { action: kind } });
      cache.setQueryData(vipCastleQuery(userId).queryKey, result);
      if (kind === "claim") {
        setMessage(`${vipCastleReward.exp} Təcrübə, ${vipCastleReward.gold} Qızıl və ${result.run?.item_count ?? 0} əşya qazandınız.`);
        await Promise.all([cache.invalidateQueries({ queryKey: ["profile", userId] }), cache.invalidateQueries({ queryKey: ["owned", userId] }), cache.invalidateQueries({ queryKey: ["sysmsg", userId] })]);
      }
    } catch (error) { setMessage(error instanceof Error ? error.message : "Yenidən cəhd edin."); }
    finally { setBusy(false); }
  }
  const pending = data.run && !data.run.claimed_at ? data.run : null;
  const canStart = vipCastleCanStart(data, now);
  return <GameShell userId={userId}><section className="vip-castle">
    {message && <p role="status" className="game-flash">{message}</p>}
    {pending ? <div className="vip-castle-progress">
      {vipCastleCanClaim(data.run, now) ? <><p>Oyunçunuz Vip qalasındakı döyüşləri tamamladı.</p><Button variant="wap" disabled={busy} onClick={() => run("claim")}>Oyunçunu qaladan çıxart</Button></> : <><p>Sizin oyunçu Vip qalasına yola düşdü, 10 saat sonra oyunçunu qaladan çıxarta bilərsiz.</p><div>{vipCastleTime(pending.finishes_at, now)}</div></>}
    </div> : !data.vip ? <p className="vip-castle-denied">Daxil olmaq üçün Vip statusu tələb olunur.</p> : scheme && canStart ? <form className="vip-castle-scheme" onSubmit={event => { event.preventDefault(); void run("start"); }}>
      <label><b>Müddət</b><select className="wap-select" aria-label="Müddət" defaultValue={VIP_CASTLE_HOURS}><option value={VIP_CASTLE_HOURS}>10 saat</option></select></label>
      <div>Mob: {vipCastleReward.mobs}</div><div>Qələbə: {vipCastleReward.wins}</div><div>Təcrübə: {vipCastleReward.exp}</div><div>Qızıl: {vipCastleReward.gold}</div><div>Əşya: {vipCastleReward.minItems}-{vipCastleReward.maxItems}</div>
      <Button variant="wap" disabled={busy}>Başla »</Button>
    </form> : <div className="castle-intro vip-castle-intro">
      <div><b>Vip Castle</b></div><div><b>Qalanın adı:</b> Vip Castle</div>
      <div><b>Haqqında:</b> Qalaya yalnız Vip istifadəçilər daxil ola bilər. Sizin oyunçu 24 saat ərzində 1 dəfə qalaya daxil ola bilər. Qalada sizin qurduğunuz sxem əsasında oyunçunuz özü döyüşür, sizin müdaxiləniz olmadan. Bu vaxtı siz oyunun digər funksiyalarından istifadə edə bilərsiz</div>
      {canStart ? <Link className="castle-entry" to="/castles/vip/explore">Qalaya Giriş</Link> : data.run && <div className="vip-castle-cooldown">{vipCastleTime(data.run.next_entry_at, now)}</div>}
    </div>}
    {data.run?.claimed_at && message && <div className="vip-castle-rewards">{data.run.reward_items.map(item => <GameRow key={item.id}><Link to="/item/$id" params={{ id: item.id }}>{item.name}</Link></GameRow>)}<GameRow><Link to="/bag">Əşya çantası</Link></GameRow></div>}
    <GameRow><Link to="/castles">Geri</Link></GameRow>
  </section></GameShell>;
}