import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { RefreshCw, Ticket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GameShell, GameRow } from "@/components/game-shell";
import { PlayerName } from "@/components/player-name";
import { gameHead, profileQuery } from "@/lib/game-data";
import { gameAssets } from "@/lib/game-assets";
import { lotteryQuery } from "@/lib/lottery-data";
import { buyLottery } from "@/lib/lottery.functions";
import { LOTTERY_PRICE, lotteryChance, lotteryPrize, lotteryRemaining } from "@/lib/lottery-rules";
import cover from "@/assets/lottery-cover.webp.asset.json";

const number = (n: number) => n.toLocaleString("az-AZ");
export const Route = createFileRoute("/_authenticated/lottery")({
  staticData: { sitemap: false },
  validateSearch: (search: Record<string, unknown>) => ({ page: Math.max(1, Math.min(100000, Math.floor(Number(search['page']) || 1))) }),
  loaderDeps: ({ search }) => ({ page: search.page }),
  loader: async ({ context, deps }) => { await Promise.all([context.queryClient.ensureQueryData(lotteryQuery(context.user.id, deps.page)), context.queryClient.ensureQueryData(profileQuery(context.user.id))]); },
  head: () => gameHead("Qızıl Lotereyası", "CLAN.AZ Qızıl Lotereyası: biletlər, açıq uduş şansları, Bakı vaxtı gecə tirajı və qaliblərin arxivi."),
  component: Lottery,
});
function Countdown({ closes, now }: { closes: string; now: string }) {
  const [left, setLeft] = useState(Math.max(0, Date.parse(closes) - Date.parse(now)));
  useEffect(() => {
    const start = performance.now(); const initial = Date.parse(closes) - Date.parse(now);
    const update = () => setLeft(Math.max(0, initial - (performance.now() - start)));
    update(); const timer = setInterval(update, 1000); return () => clearInterval(timer);
  }, [closes, now]);
  const seconds = Math.floor(left / 1000);
  return <span className="lottery-clock">{seconds === 0 ? "Tiraj vaxtı çatdı" : `${String(Math.floor(seconds / 3600)).padStart(2, "0")}:${String(Math.floor(seconds / 60) % 60).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`}</span>;
}
function Lottery() {
  const { user } = Route.useRouteContext(); const { page } = Route.useSearch();
  const queryClient = useQueryClient();
  const { data, refetch } = useSuspenseQuery(lotteryQuery(user.id, page));
  const { data: profile } = useSuspenseQuery(profileQuery(user.id));
  const [quantity, setQuantity] = useState(1); const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false); const gate = useRef(false);
  const [message, setMessage] = useState(""); const [error, setError] = useState("");
  const request = useRef<{ round: string; quantity: number; id: string } | null>(null);
  const remaining = lotteryRemaining(data.mine); const cost = quantity * LOTTERY_PRICE;
  const canBuy = remaining >= quantity && profile.gold >= cost && !busy;
  useEffect(() => { setConfirm(false); setQuantity(1); }, [data.round.id, data.mine]);
  async function refresh() {
    if (gate.current) return; gate.current = true; setBusy(true); setError("");
    try { const result = await refetch(); if (result.error) throw result.error; await queryClient.invalidateQueries({ queryKey: ["profile", user.id] }); }
    catch (e) { setError(e instanceof Error ? e.message : "Səhifə yenilənmədi"); }
    finally { gate.current = false; setBusy(false); }
  }
  async function buy() {
    if (gate.current || !canBuy) return;
    gate.current = true; setBusy(true); setError(""); setMessage("");
    if (request.current?.round !== data.round.id || request.current.quantity !== quantity) request.current = { round: data.round.id, quantity, id: crypto.randomUUID() };
    const current = request.current;
    try {
      const snapshot = await buyLottery({ data: { round: current.round, quantity: current.quantity, request: current.id } });
      queryClient.setQueryData(lotteryQuery(user.id, 1).queryKey, snapshot);
      if (page !== 1) queryClient.setQueryData(lotteryQuery(user.id, page).queryKey, { ...snapshot, history: data.history, page });
      request.current = null; setConfirm(false); setMessage(`${quantity} bilet alındı — ${number(cost)} Qızıl.`);
      await Promise.all([queryClient.invalidateQueries({ queryKey: ["profile", user.id] }), queryClient.invalidateQueries({ queryKey: ["lottery-fund"] })]);
    } catch (e) { setError(e instanceof Error ? e.message : "Bilet alınmadı. Yenidən yoxlayın."); }
    finally { gate.current = false; setBusy(false); }
  }
  const prize = lotteryPrize(data.round.fund, data.participants);
  const pages = Math.max(1, Math.ceil(data.history_count / 10));
  return <GameShell userId={user.id}>
    <h1 className="wap-title">Qızıl Lotereyası</h1>
    <img className="lottery-cover" src={cover.url} alt="Qızıl sandığı və lotereya biletləri" width={600} height={300} />
    <div className="lottery-toolbar"><b>Tiraj №{data.round.number}</b><Button variant="ghost" className="game-text-link lottery-refresh" onClick={refresh} disabled={busy} title="Səhifəni yenilə"><RefreshCw size={14} /> Yenilə</Button></div>
    <div className="lottery-summary">
      <div>Ümumi fond: <strong className="lottery-gold">{number(data.round.fund)} Qızıl</strong></div>
      <div>Qalibə çatacaq: <b className="game-player-name">{number(prize)} Qızıl</b></div>
      <div>İştirakçılar: <b>{data.participants}</b> · Biletlər: <b>{data.total}</b></div>
      <div>Komissiya: <b>{data.fee_pct}%</b> ({number(data.round.fund - (data.participants < 2 ? data.round.fund : prize))} Qızıl)</div>
      <div>Tiraj: <b>00:00, Bakı vaxtı</b> · <Countdown closes={data.round.closes_at} now={data.server_now} /></div>
      {data.participants < 2 && <p className="wap-note">Ən azı 2 fərqli iştirakçı olmalıdır. Əks halda fond və biletlər növbəti günə qalır, Qızıl silinmir.</p>}
    </div>
    <div className="wap-divider" /><h2 className="game-section-title">Sizin biletləriniz</h2>
    <div className="lottery-own"><div><b>{data.mine}/5 bilet</b> · Uduş şansınız: <b className="game-player-name">{lotteryChance(data.mine, data.total).toFixed(2)}%</b></div><div>Balansınız: {number(profile.gold)} Qızıl</div></div>
    {message && <p className="lottery-success" role="status">{message}</p>}{error && <p className="wap-error" role="alert">{error}</p>}
    <div className="lottery-buy">
      {remaining === 0 ? <b>Bu tirajın bilet həddi dolub (5/5).</b> : <>
        <label htmlFor="lottery-quantity">Bilet sayı</label><select id="lottery-quantity" className="wap-select" value={Math.min(quantity, remaining)} disabled={busy || confirm} onChange={e => { setQuantity(Number(e.target.value)); request.current = null; }}>
          {Array.from({ length: remaining }, (_, i) => <option key={i} value={i + 1}>{i + 1} bilet — {number((i + 1) * LOTTERY_PRICE)} Qızıl</option>)}
        </select>
        {confirm ? <><p>{quantity} bilet üçün {number(cost)} Qızıl çıxılsın?</p><div className="lottery-actions"><Button variant="wap" onClick={buy} disabled={!canBuy}>Təsdiq et</Button><Button variant="ghost" className="game-text-link" onClick={() => setConfirm(false)} disabled={busy}>İmtina et</Button></div></> : <Button variant="wap" className="lottery-buy-button" disabled={!canBuy} onClick={() => { setConfirm(true); setMessage(""); setError(""); }}><Ticket size={14} /> Bilet al</Button>}
        {profile.gold < cost && <p className="wap-error">Qızıl kifayət etmir.</p>}
      </>}
    </div>
    <div className="wap-divider" /><h2 className="game-section-title">İştirakçılar və şanslar</h2>
    {data.players.length === 0 ? <p className="lottery-empty">Hələ bilet alınmayıb.</p> : data.players.map(p => <div className="lottery-player" key={p.id}><Link to="/warrior" search={{ id: p.id }}><PlayerName player={p} /></Link><span>{p.tickets} bilet · <b>{lotteryChance(p.tickets, data.total).toFixed(2)}%</b></span></div>)}
    <div className="wap-divider" /><h2 className="game-section-title">Qaliblərin arxivi</h2>
    {data.history.length === 0 ? <p className="lottery-empty">Hələ tiraj keçirilməyib.</p> : data.history.map(h => <div className="lottery-history" key={h.id}>
      <div><b>№{h.number}</b> · {new Intl.DateTimeFormat("az-AZ", { timeZone: "Asia/Baku", dateStyle: "short", timeStyle: "short", hourCycle: "h23" }).format(new Date(h.finished_at))}</div>
      <div><Link to="/warrior" search={{ id: h.winner_id }}><PlayerName player={{ ...h, id: h.winner_id }} /></Link> — <b className="game-player-name">{number(h.prize)} Qızıl</b></div>
      <div>{h.winner_tickets} biletlə qalib · {h.participants} iştirakçı · {h.ticket_count} bilet</div><div>Fond: {number(h.fund)} · Silinən: {number(h.burned)} ({h.fee_pct}%)</div>
    </div>)}
    {pages > 1 && <nav className="lottery-pages" aria-label="Qaliblərin səhifələri">{page > 1 && <Link to="/lottery" search={{ page: page - 1 }}>Əvvəlki</Link>}<span>{page}/{pages}</span>{page < pages && <Link to="/lottery" search={{ page: page + 1 }}>Növbəti</Link>}</nav>}
    <div className="wap-divider" /><h2 className="game-section-title">Qaydalar</h2>
    <ul className="lottery-rules"><li>1 bilet = 20 000 Qızıl. Aktiv tirajda bir oyunçu ən çox 5 bilet ala bilər.</li><li>Tək iştirakçı olduqda fond sabaha qalır; bilet həddi sıfırlanmır.</li><li>2 iştirakçı: 20%, 3 iştirakçı: 35%, 4 və daha çox: 50% komissiya silinir.</li><li>Hər biletin şansı bərabərdir. 5 bilet almaq qələbəyə zəmanət vermir.</li><li>Tiraj Bakı vaxtı 00:00-da keçirilir. Uduş avtomatik Qızıl balansına əlavə olunur; uduzanın biletləri geri qaytarılmır.</li><li>Biletlər geri satılmır. Brilliant və almaz xərclənmir.</li></ul>
    <GameRow icon={gameAssets.city}><Link to="/game">Menyuya qayıt</Link></GameRow>
  </GameShell>;
}