import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { GameShell, GameRow } from "@/components/game-shell";
import { NavigationError } from "@/components/navigation-error";
import { PlayerName } from "@/components/player-name";
import { FactionFighter } from "@/components/faction-fighter";
import { Button } from "@/components/ui/button";
import { gameHead, profileQuery } from "@/lib/game-data";
import { gameAssets } from "@/lib/game-assets";
import { factionTournamentQuery } from "@/lib/faction-tournament-data";
import { actFactionTournament } from "@/lib/faction-tournament.functions";
import { factionCanBuy } from "@/lib/faction-tournament-rules";
import { positionClass } from "@/lib/player-position";
import cover from "@/assets/faction-tournament.webp.asset.json";

export const Route = createFileRoute("/_authenticated/faction-tournament")({
  staticData: { sitemap: false },
  loader: async ({ context }) => { await Promise.all([
    context.queryClient.ensureQueryData(factionTournamentQuery(context.user.id)),
    context.queryClient.ensureQueryData(profileQuery(context.user.id)),
  ]); },
  head: () => gameHead("İnsan vs Vampir", "CLAN.AZ gündəlik turniri: hər gün saat 20:00, bilet 20 000 Qızıl, İnsan və Vampir komandaları."),
  errorComponent: NavigationError,
  notFoundComponent: () => <p className="game-inset">Turnir tapılmadı.</p>,
  component: Tournament,
});
function Tournament() {
  const { user } = Route.useRouteContext();
  const cache = useQueryClient();
  const query = factionTournamentQuery(user.id);
  const { data, refetch, isFetching } = useSuspenseQuery(query);
  const { data: profile } = useSuspenseQuery(profileQuery(user.id));
  const act = useServerFn(actFactionTournament);
  const gate = useRef(false);
  const [confirm, setConfirm] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const mutation = useMutation({ mutationFn: act, retry: false,
    onSuccess: () => {
      cache.setQueryData(query.queryKey, { ...data, ticket: true });
      setConfirm(false); setNotice("Bilet alındı — 20 000 Qızıl. 20:05-də avtomatik döyüşə atılacaqsınız.");
      void cache.invalidateQueries({ queryKey: ["profile", user.id] });
      void cache.invalidateQueries({ queryKey: query.queryKey });
    },
    onError: e => setError(e instanceof Error ? e.message : "Əməliyyat alınmadı."),
    onSettled: () => { gate.current = false; },
  });
  function submit(action: "buy") {
    if (gate.current) return;
    gate.current = true; setError(""); setNotice(""); mutation.mutate({ data: { action } });
  }
  // At the start time the access guard re-reads the fight state and opens the battle by itself.
  useEffect(() => {
    const delay = Date.parse(data.enter_until) - Date.parse(data.server_now) + 2000;
    if (!data.ticket || !(delay > 0) || delay > 86400000) return;
    const timer = setTimeout(() => { void cache.invalidateQueries({ queryKey: ["faction-tournament", user.id] }); void cache.invalidateQueries({ queryKey: ["pvp", user.id] }); }, delay);
    return () => clearTimeout(timer);
  }, [data.enter_until, data.server_now, data.ticket, cache, user.id]);
  const canBuy = factionCanBuy(profile.level, profile.side, profile.gold, data.ticket, data.active_seconds ?? 0, data.sales_open === true);
  const eventDate = new Intl.DateTimeFormat("az-AZ", { timeZone: "Asia/Baku", day: "numeric", month: "long" }).format(new Date(data.event_at));
  return <GameShell userId={user.id}>
    <h1 className="wap-title">İnsan vs Vampir</h1>
    <img className="lottery-cover" src={cover.url} alt="İnsan və Vampir komandaları qala qarşısında" width={1760} height={880} fetchPriority="high" />
    <div className="faction-summary">
      <b>Gündəlik turnir · {eventDate} · 20:00 (Bakı)</b>
      <p>Ötən turun qalibi: <strong>{data.last?.winner_side === "insan" ? "İnsan" : data.last?.winner_side === "vampir" ? "Vampir" : "Hələ qalib yoxdur"}</strong></p>
      <p>Qalib tərəfin hər iştirakçısına: <b>7 Brilliant + 1000 təcrübə + 50 000 Qızıl</b>.</p>
      <Button variant="ghost" className="game-text-link" disabled={isFetching || mutation.isPending} onClick={() => { setError(""); void refetch().then(result => { if (result.error) setError("Turnir yenilənmədi."); }); }}>Yenilə</Button>
    </div>
    {notice && <p className="lottery-success" role="status">{notice}</p>}
    {error && <p className="wap-error" role="alert">{error}</p>}
    <div className="faction-summary">
      {data.ticket ? <b>Biletiniz var. 20:05-də avtomatik döyüşə atılacaqsınız.</b> : <>
        <p>Bilet: <b>20 000 Qızıl</b> · minimum <b>3-cü səviyyə</b> və bu gün <b>1 saat aktivlik</b>.</p>
        {confirm ? <><p>20 000 Qızıl çıxılsın?</p><Button variant="wap" disabled={!canBuy || mutation.isPending} onClick={() => submit("buy")}>Təsdiq et</Button> <Button variant="ghost" className="game-text-link" disabled={mutation.isPending} onClick={() => setConfirm(false)}>İmtina et</Button></> : <Button variant="wap" disabled={!canBuy || mutation.isPending} onClick={() => setConfirm(true)}>Bilet al</Button>}
        {!data.sales_open && <p className="wap-note">Bilet satışı yalnız turnir günü 00:00–20:00 arası açıqdır. Sabahkı turnir üçün gecə 00:00-dan sonra bilet ala bilərsiniz.</p>}
        {!canBuy && data.sales_open && <p className="wap-note">İnsan və Vampir mövqeyi, 3-cü səviyyə, 20 000 Qızıl və bu gün ən azı 1 saat aktivlik tələb olunur.</p>}
      </>}
      <p>Bugünkü aktivlik: <b>{Math.floor((data.active_seconds ?? 0) / 60)} / 60 dəqiqə</b>.</p>
      <p>Hər gün 20:00. Döyüş 20:05-də özü başlayır və bilet alan hər kəs birbaşa döyüşə atılır.</p>
      {data.active_battle && <p><Link to="/pvp/$id" params={{ id: data.active_battle }}>Döyüşə gir</Link></p>}
      {data.running && data.running !== data.active_battle && <p><Link to="/pvp/$id/watch" params={{ id: data.running }}>Turniri izlə</Link></p>}
    </div>
    <div className="wap-divider" />
    <div className="faction-teams">{(["insan", "vampir"] as const).map(side => {
      const players = data.players.filter(player => player.side === side);
      return <section key={side} aria-label={side === "insan" ? "İnsan komandası" : "Vampir komandası"}>
        <h2 className={`game-section-title ${positionClass(side)}`}>{side === "insan" ? "İnsanlar" : "Vampirlər"} ({players.length})</h2>
        {players.length === 0 ? <p className="faction-empty">Hələ bilet alan yoxdur.</p> : players.map(player => <div className="faction-player" key={player.id}>
          <Link to="/warrior" search={{ id: player.id }}><PlayerName player={player} /></Link>
          <FactionFighter playerId={player.id} /><span>{player.level} lvl</span>
        </div>)}
      </section>;
    })}</div>
    <div className="wap-divider" />
    <p className="faction-summary">Bir tərəfdə bilet alan olmasa turnir ləğv olunur və biletlər qaytarılır. Başlanğıcda mob, hücum və ya qrup döyüşündə olanın həmin döyüşü ləğv edilir və o, turnirə atılır. Oyunda olmayan da komandasına yazılır və girən kimi döyüşə düşür.</p>
    <GameRow icon={gameAssets.city}><Link to="/game">Menyuya qayıt</Link></GameRow>
  </GameShell>;
}