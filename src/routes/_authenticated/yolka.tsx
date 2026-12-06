import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { GameShell } from "@/components/game-shell";
import { PlayerName } from "@/components/player-name";
import { Button } from "@/components/ui/button";
import { gameHead } from "@/lib/game-data";
import { yolkaAssets } from "@/lib/yolka-assets";
import { YOLKA_DROP_PERCENT, YOLKA_END_TEXT, yolkaOrnaments, yolkaPrizeLines } from "@/lib/yolka-rules";
import { giveYolka, readYolka } from "@/lib/yolka.functions";

const yolkaQuery = (id: string) => queryOptions({ queryKey: ["yolka", id], queryFn: () => readYolka(), staleTime: 0 });

export const Route = createFileRoute("/_authenticated/yolka")({
  staticData: { sitemap: false },
  loader: ({ context }) => context.queryClient.fetchQuery(yolkaQuery(context.user.id)),
  head: () => gameHead("Yeni İl Yolkası", "CLAN.AZ Yeni İl Yolkası: moblardan bəzək topla, Şaxta Babaya təhvil ver və bayram mükafatı qazan."),
  component: Yolka,
});

function Yolka() {
  const { user } = Route.useRouteContext();
  const client = useQueryClient();
  const { data } = useSuspenseQuery(yolkaQuery(user.id));
  const give = useServerFn(giveYolka);
  const hand = useMutation({
    mutationFn: () => give(),
    onSuccess: next => { client.setQueryData(yolkaQuery(user.id).queryKey, next); toast("Bəzəklər Şaxta Babaya təhvil verildi"); },
    onError: error => toast(error instanceof Error ? error.message : "Təhvil verilmədi"),
  });
  const inHand = data.counts.reduce((sum, n) => sum + n, 0);
  const slots = Array.from({ length: 10 }, (_, i) => data.top[i] ?? null);
  return <GameShell userId={user.id}>
    <h1 className="wap-title">Yeni İl Yolkası</h1>
    <p className="yolka-note">{data.ended ? "Yarış bitdi. Yeni iliniz mübarək!" : <>Mükafatlar <b>{YOLKA_END_TEXT}</b>-da avtomatik verilir.</>}</p>
    <div className="yolka-tree">
      <img src={yolkaAssets.tree} alt="Yeni İl Yolkası" width={600} height={900} />
      <ol>{slots.map((p, i) => <li key={i} style={{ maxWidth: `${52 + i * 5}%` }}>
        <img src={yolkaAssets.gift} alt="" width={18} height={18} />
        <b>{i + 1}.</b>
        {p ? <><Link className={p.side === "vampir" ? "game-vampire-name" : "game-player-name"} to="/warrior" search={{ id: p.user_id }}><PlayerName player={{ id: p.user_id, login: p.login, level: p.level, side: p.side, vip_until: p.vip_until }} /></Link><span>{p.points}</span></> : <i>boş yer</i>}
      </li>)}</ol>
    </div>
    <div className="wap-divider" />
    {data.settled && data.place !== null && data.place <= 10 && <p className="yolka-note game-result-victory">Təbriklər! Siz {data.place}-ci yeri tutdunuz, mükafatınız hesabınıza yükləndi.</p>}
    <p className="yolka-note">Sizin xalınız: <b>{data.points}</b>{data.place ? <> · Yeriniz: <b>{data.place}</b></> : null}</p>
    <div className="yolka-santa">
      <img src={yolkaAssets.santa} alt="Şaxta Baba" width={110} height={120} />
      <div>
        <b>Şaxta Babanın kisəsi</b>
        <ul>{yolkaOrnaments.map((name, i) => <li key={name}><img src={yolkaAssets.ornaments[i]} alt="" width={24} height={24} /> {name}: <b>{data.counts[i] ?? 0}</b></li>)}</ul>
        {!data.ended && <Button variant="ghost" className="pvp-attack-btn yolka-give" disabled={hand.isPending || inHand === 0} onClick={() => hand.mutate()}>Təhvil ver ({inHand})</Button>}
      </div>
    </div>
    <div className="wap-divider" />
    <h2 className="wap-title">Mükafatlar</h2>
    <ul className="yolka-prizes">{yolkaPrizeLines.map(([place, prize]) => <li key={place}><b>{place}:</b> {prize}</li>)}</ul>
    <div className="wap-divider" />
    <p className="yolka-note"><b>Qayda:</b> Öz səviyyənizə bərabər və ya yuxarı <Link to="/mobs">moblara</Link> qalib gələndə {YOLKA_DROP_PERCENT}% ehtimalla 5 bəzəkdən biri düşür. Hər təhvil verilən bəzək 1 xaldır; xallar bərabər olanda həmin xala əvvəl çatan yuxarıda olur.</p>
  </GameShell>;
}
