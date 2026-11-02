import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode, type PointerEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { GameShell, GameRow } from "@/components/game-shell";
import { gameHead, profileQuery } from "@/lib/game-data";
import { supabase } from "@/integrations/supabase/client";
import moneybag from "@/assets/game-bank-moneybag.png.asset.json";

const plans = [
  { id: "ani", name: "Ani Qazanc", pct: "1%", days: 1 },
  { id: "serfeli", name: "Sərfəli Qazanc", pct: "4%", days: 3 },
  { id: "normal", name: "Normal Qazanc", pct: "10%", days: 7 },
  { id: "tesadufi", name: "Təsadüfü Qazanc", pct: "1-50%", days: 15 },
  { id: "yuksek", name: "Yüksək Qazanc", pct: "50%", days: 30 },
] as const;
const planName = (id: string) => plans.find((p) => p.id === id)?.name ?? id;

const depositsQuery = queryOptions({
  queryKey: ["bank"], refetchInterval: 30000,
  queryFn: async () => {
    const { data, error } = await supabase.from("bank_deposits").select("id,user_id,plan,amount,percent,profit,created_at,matures_at,withdrawn_at,profiles(login,level)").order("created_at", { ascending: false }).limit(500);
    if (error) throw error;
    return data;
  },
});

export const Route = createFileRoute("/_authenticated/bank")({
  loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(depositsQuery)]); },
  head: () => gameHead("Bank Xidmətləri", "Banka qızıl qoy və daha çox qızıl götür."),
  component: Bank,
});

function left(ms: number) {
  if (ms <= 0) return "Vaxt bitib";
  const d = Math.floor(ms / 86400000), h = Math.floor((ms % 86400000) / 3600000), m = Math.floor((ms % 3600000) / 60000);
  return `${d} gün ${h} saat ${m} dəq`;
}

function BankShell({ userId, children }: { userId: string; children: ReactNode }) {
  const clearPress = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.querySelectorAll("[data-bank-pressed]").forEach((link) => link.removeAttribute("data-bank-pressed"));
  };
  return <GameShell userId={userId}><div className="game-bank-content"
    onPointerDownCapture={(event) => {
      clearPress(event);
      if (!(event.target instanceof Element)) return;
      const link = event.target.closest("a, button.game-text-link");
      if (link && event.currentTarget.contains(link)) link.setAttribute("data-bank-pressed", "true");
    }}
    onPointerUpCapture={clearPress}
    onPointerCancelCapture={clearPress}
    onPointerLeave={clearPress}
  >{children}</div></GameShell>;
}

function Bank() {
  const { user } = Route.useRouteContext();
  const { data } = useSuspenseQuery(depositsQuery);
  const cache = useQueryClient();
  const [view, setView] = useState<string>("menu");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const go = (v: string) => setView(v);
  const active = data.filter((d) => !d.withdrawn_at);
  const mine = active.find((d) => d.user_id === user.id);
  const earned = data.filter((d) => d.user_id === user.id && d.withdrawn_at).reduce((s, d) => s + d.profit, 0);
  const refresh = () => Promise.all([cache.invalidateQueries({ queryKey: ["bank"] }), cache.invalidateQueries({ queryKey: ["profile", user.id] }), cache.invalidateQueries({ queryKey: ["sysmsg", user.id] })]);

  async function deposit(plan: string) {
    const n = Number(amount);
    if (!Number.isInteger(n) || n < 100 || n > 1000000) { toast("Məbləğ 100 - 1 000 000 arası olmalıdır"); return; }
    setBusy(true);
    const { error } = await supabase.rpc("bank_deposit", { _plan: plan, _amount: n });
    setBusy(false);
    if (error) { toast(error.message); return; }
    await refresh(); setAmount(""); toast("Qızıl banka qoyuldu"); setView("account");
  }
  async function withdraw(id: string) {
    setBusy(true);
    const { error } = await supabase.rpc("bank_withdraw", { _id: id });
    setBusy(false);
    if (error) { toast(error.message); return; }
    await refresh(); toast("Qızıllar balansınıza köçürüldü");
  }

  const back = <><div className="wap-divider" />
    {view !== "menu" && <GameRow><Button variant="ghost" className="game-text-link" onClick={() => go("menu")}>Bank Xidmetleri</Button></GameRow>}
    <GameRow><Link to="/game">Menyu</Link></GameRow></>;

  const plan = plans.find((p) => p.id === view);
  if (plan) return <BankShell userId={user.id}>
    <div className="wap-title">{plan.name}</div>
    <div className="game-inset">Bank hesabına xoş gəldiz, siz {plan.name} əldə etmək istəyirsiniz, bunun üçün banka qoyduğunuz qızıl {plan.days} gün bankda qalmalıdır və {plan.days} gündən sonra siz {plan.pct} daha çox qızıl götürəcəksiniz.<br /><br />Qeyd: Qızılınızı götürmək üçün {plan.days} gün sonra banka daxil olmalısınız.</div>
    {mine ? <p className="game-inset">Sizin bankda artıq qızılınız var. Əvvəlcə onu götürün.</p> : <>
      <div>Nə qədər qızıl qoyursuz? (min: 100, max: 1 000 000)</div>
      <input className="wap-input" inputMode="numeric" placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} />
      <Button className="wap-btn" disabled={busy} onClick={() => deposit(plan.id)}>Təsdiq</Button>
    </>}
    {back}
  </BankShell>;

  if (view === "account") return <BankShell userId={user.id}>
    <div className="wap-title">Sizin Bank Hesabınız</div>
    {!mine ? <p className="game-inset">Hal hazırda sizin bankda qızılınız yoxdur</p> : <div className="game-inset">
      <div>Bölmə: <b>{planName(mine.plan)}</b> ({mine.percent}%)</div>
      <div>Qoyulan: <b>{mine.amount}</b> qızıl</div>
      <div>Qazanc: <b>{mine.profit}</b> qızıl</div>
      <div>Bitmə tarixi: {new Date(mine.matures_at).toLocaleString("az")}</div>
      <div>Qalan vaxt: {left(new Date(mine.matures_at).getTime() - Date.now())}</div>
      {new Date(mine.matures_at).getTime() <= Date.now() && <Button className="wap-btn" disabled={busy} onClick={() => withdraw(mine.id)}>Qızılları Götür ({mine.amount + mine.profit})</Button>}
    </div>}
    {back}
  </BankShell>;

  if (view === "users") return <BankShell userId={user.id}>
    <div className="wap-title">Bankdan istifadə edənlər ({active.length})</div>
    {active.length === 0 && <p className="game-inset">Hal hazırda heç kim bankdan istifadə etmir</p>}
    {active.map((d) => <div className="game-inset" key={d.id}>
      <div>Qızıl qoyan şəxs: <Link to="/warrior" search={{ id: d.user_id }}>{d.profiles?.login}</Link> [{d.profiles?.level}]</div>
      <div>Bölmə: {planName(d.plan)}</div>
      <div>Məbləğ: {d.amount} qızıl</div>
      <div>Qazanc: {d.profit} qızıl</div>
      <div>{new Date(d.matures_at).getTime() <= Date.now() ? "İstədiyi vaxt qızılını götürə bilər" : `Qalan vaxt: ${left(new Date(d.matures_at).getTime() - Date.now())}`}</div>
    </div>)}
    {back}
  </BankShell>;

  return <BankShell userId={user.id}>
    <div className="game-bank-head"><img src={moneybag.url} alt="" />Bank Sistemi</div>
    <GameRow><Button variant="ghost" className="game-text-link" onClick={() => go("account")}>Sizin Bank Hesabınız</Button></GameRow>
    <GameRow><Button variant="ghost" className="game-text-link" onClick={() => go("users")}>Bankdan istifade edenler({active.length})</Button></GameRow>
    <div style={{ marginTop: 14 }}>Banka qızıl qoy ve daha çox qızıl götür</div>
    {plans.map((p) => <div className="game-bank-plan" key={p.id}><Button variant="ghost" className="game-text-link" onClick={() => go(p.id)}>{p.name}({p.pct})</Button><div>müddet {p.days} gün(e)</div></div>)}
    <div style={{ marginTop: 14, fontWeight: "bold" }}>Bankdan qazandığınız qizillar({earned})</div>
  </BankShell>;
}
