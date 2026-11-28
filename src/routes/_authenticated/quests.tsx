import type React from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { GameShell } from "@/components/game-shell";
import { gameHead } from "@/lib/game-data";
import { gameAssets } from "@/lib/game-assets";
import { readDailyQuests, readDailyLeaders, type DailyLeader } from "@/lib/daily-quests.functions";
import { PlayerName } from "@/components/player-name";
import { statIcons } from "@/lib/stat-icons";
import diamondIcon from "@/assets/daily-diamond.png.asset.json";
import { dailyQuests, questPercent } from "@/lib/daily-quests-rules";

const questsQuery = (id: string) => queryOptions({ queryKey: ["daily-quests", id], queryFn: () => readDailyQuests(), staleTime: 0 });
const leadersQuery = queryOptions({ queryKey: ["daily-leaders"], queryFn: () => readDailyLeaders(), staleTime: 0, refetchInterval: 30000 });
const fmt = (s: number) => `${Math.floor(s / 3600)} saat ${Math.floor((s % 3600) / 60)} dəq`;
function Leader({ title, l, value, reward }: { title: string; l: DailyLeader; value: (v: number) => string; reward: React.ReactNode }) {
  return <div className="daily-quest"><div className="wap-divider" /><div><b>{title}:</b> {l ? <><img src="/img/top1.gif" alt="1" style={{ verticalAlign: "middle" }} /> <Link className={l.side === "vampir" ? "game-vampire-name" : "game-player-name"} to="/warrior" search={{ id: l.user_id }}><PlayerName player={{ id: l.user_id, login: l.login, level: l.level ?? 1, side: l.side ?? "insan", vip_until: l.vip_until ?? null }} /></Link> — {value(l.value)}</> : "hələ yoxdur"}</div><div><b>Hədiyyə:</b> {reward} (günün sonunda)</div></div>;
}
export const Route = createFileRoute("/_authenticated/quests")({
  staticData: { sitemap: false },
  loader: ({ context }) => Promise.all([context.queryClient.ensureQueryData(questsQuery(context.user.id)), context.queryClient.ensureQueryData(leadersQuery)]),
  head: () => gameHead("Günün Tapşırıqları", "CLAN.AZ günün tapşırıqları: mob öldür, Castle of Light kordinatlarını keç, qızıl və təcrübə qazan."),
  component: Quests,
});
function Quests() {
  const { user } = Route.useRouteContext();
  const { data } = useSuspenseQuery(questsQuery(user.id));
  const { data: top } = useSuspenseQuery(leadersQuery);
  const names = Object.fromEntries(dailyQuests.map(q => [q.key, q]));
  return <GameShell userId={user.id}><h1 className="wap-title">Günün Tapşırıqları</h1>
    <Leader title="Günün ən aktiv oyunçusu" l={top.active} value={fmt} reward={<><img src={diamondIcon.url} alt="" width={14} height={14} style={{ verticalAlign: "middle" }} /> 25 Brilliant</>} />
    <Leader title="Günün ən çox mob öldürəni" l={top.mobs} value={v => `${v} mob`} reward={<><img src={statIcons.tec} alt="" width={14} height={14} style={{ verticalAlign: "middle" }} /> 2000 Təcrübə</>} />
    {dailyQuests.map(q => {
      const value = q.kind === "mobs" ? data.kills : data.distance;
      const pct = questPercent(value, q.target);
      const count = data.completers.filter(c => c.quest === q.key).length;
      return <div key={q.key} className="daily-quest"><div className="wap-divider" />
        <div><b>Tapşırıq:</b> {q.kind === "mobs" ? <Link to="/mobs">{q.text}</Link> : <Link to="/castles/light">{q.text}</Link>}</div>
        <div><b>Hədiyyə:</b> <span className="daily-quest-reward">({q.gold > 0 ? <>{q.gold} <span className="daily-quest-gold"><img src={gameAssets.coin} alt="" width={14} height={14} /> Qızıl</span></> : <>{q.exp} Təcrübə</>})</span></div>
        <div className="daily-quest-progress"><span style={{ width: `${pct}%` }} /></div> {value}/{q.target} ({pct}%)
        <div><b>Tapşırığı keçənlər:</b> {count}</div>
      </div>;
    })}
    <div className="wap-divider" />
    <p><b>Qeyd:</b> Kordinat keçmək üçün <Link to="/castles">Qorxulu Qalalar</Link>-a daxil olmalısız. Başlanğıc kordinatınız bu gün: {data.start}, indiki: {data.coordinate}. Tapşırıqlar hər gün saat 00:00-da (Bakı) yenilənir, hədiyyə bu səhifəyə girəndə verilir.</p>
    <div className="wap-divider" />
    <h2 className="wap-title">Tapşırığı keçənlər</h2>
    {data.completers.length === 0 ? <p>Bu gün hələ heç kim keçməyib.</p> : data.completers.map((c, i) => <div key={i}>{i + 1}. <Link to="/warrior" search={{ id: c.user_id }}>{c.login}</Link> — {names[c.quest]?.text} — {c.gold > 0 ? `${c.gold} Qızıl` : `${c.exp} Təcrübə`}</div>)}
  </GameShell>;
}
