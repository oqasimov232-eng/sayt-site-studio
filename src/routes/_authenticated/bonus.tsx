import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { GameShell } from "@/components/game-shell";
import { gameHead, profileQuery } from "@/lib/game-data";
import { ownedItemsQuery } from "@/lib/items-data";
import { supabase } from "@/integrations/supabase/client";
import { formatMinLevel, freeBonus } from "@/lib/bonus-rules";

export const Route = createFileRoute("/_authenticated/bonus")({
  staticData: { sitemap: false },
  loader: ({ context }) => Promise.all([
    context.queryClient.ensureQueryData(profileQuery(context.user.id)),
    context.queryClient.ensureQueryData(ownedItemsQuery(context.user.id)),
  ]),
  head: () => gameHead("Güc bonusları", "CLAN.AZ döyüşçü güc bonuslarının paylanması və format."),
  component: Bonus,
});

const row: React.CSSProperties = { borderBottom: "1px solid var(--border)", padding: "6px 0" };
const inp: React.CSSProperties = { width: 100, marginLeft: 4 };

function Bonus() {
  const { user } = Route.useRouteContext();
  const qc = useQueryClient();
  const { data: p } = useSuspenseQuery(profileQuery(user.id));
  const { data: owned } = useSuspenseQuery(ownedItemsQuery(user.id));
  const [n, setN] = useState<Record<string, string>>({});
  const [view, setView] = useState<"main" | "confirm" | "items" | "msg">("main");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const free = freeBonus(p as never);

  const done = async (text: string) => { setMsg(text); setView("msg"); await qc.invalidateQueries(); };
  const ok = async () => {
    setBusy(true);
    for (const stat of ["zerbe", "can", "krit", "uvorot"]) {
      const v = parseInt(n[stat] || "0", 10);
      if (!v || v < 1) continue;
      const { error } = await supabase.rpc("allocate_bonus" as never, { _stat: stat, _n: v } as never);
      if (error) { setBusy(false); setN({}); return done(error.message); }
    }
    setBusy(false); setN({}); await qc.invalidateQueries();
  };
  const openFormat = () => {
    if (p.level < formatMinLevel) { void done(`Format yalnız ${formatMinLevel} səviyyədən sonra mümkündür`); return; }
    setView(owned.some(o => o.equipped) ? "items" : "confirm");
  };
  const doFormat = async () => {
    const { error } = await supabase.rpc("format_bonuses" as never);
    done(error ? error.message : "Bonuslar geri qaytarıldı");
  };
  const field = (k: string) => <input className="wap-input" style={inp} inputMode="numeric" value={n[k] ?? "0"}
    onFocus={() => n[k] === undefined && setN({ ...n, [k]: "" })}
    onChange={e => setN({ ...n, [k]: e.target.value.replace(/\D/g, "") })} />;

  let body;
  if (view === "items") body = <><div style={row}>Format üçün bütün eşyalarınızı çıxartmalısız</div>
    <Button className="wap-btn" onClick={() => setView("main")}>Geri</Button></>;
  else if (view === "msg") body = <><div style={row}>{msg}</div>
    <Button className="wap-btn" onClick={() => setView("main")}>Geri</Button></>;
  else if (view === "confirm") body = <>
    <div style={row}>Siz hal hazırda olan parametrlernizden narazısızsa bu xidmetden istifade ederek bonusları geri qaytara bilersiz ve yeniden istediyiniz parametrleri artıra bilersiz<br /><br />
      <strong>Xidmetden 1 defe istifade etmek pulsuzdu<br />Növbeti defe xidmetin haqqi 200 Brilliant deyerindedir</strong></div>
    <div>Siz bu xidmetden istifade etmek isteyirsiz?<br />
      <a className="bonus-link" href="#" onClick={e => { e.preventDefault(); doFormat(); }}>He</a> / <a className="bonus-link" href="#" onClick={e => { e.preventDefault(); setView("main"); }}>Yox</a></div></>;
  else body = <>
    <div><strong>Size {free} Parametr artırmaq şansı verilib.</strong><br /><br />
      Siz <strong>zerbe</strong>nizi artırdıqda hemçinin <strong>müdafie</strong>nizde hemin sayda artır.<br />
      <strong>Can</strong>nınızı artırdıqda artırılan say 2-ye vurulur.Mes: <strong>Cana</strong> 10 artırdıqda 20 artır.<br />
      <strong>Krit</strong>nizi artırdıqda hemçinin <strong>Anti Krit</strong>nizde hemin sayda artır.<br />
      <strong>Uvorot</strong>unuzu artırdıqda hemçinin <strong>Anti Uvorot</strong>unuzda hemin sayda artır.</div>
    <div style={row}><strong>Zerbe:</strong> {p.damage_min},{p.damage_max} | <strong>Müdafie:</strong> {p.defense} + {field("zerbe")}</div>
    <div style={row}><strong>Can:</strong> {p.hp} ++ {field("can")}</div>
    <div style={row}><strong>Krit:</strong> {p.crit} + | <strong>Anti krit:</strong> {p.anti_crit} + {field("krit")}</div>
    <div style={row}><strong>Uvorot:</strong> {p.dodge} + | <strong>Anti uvorot:</strong> {p.anti_dodge} + {field("uvorot")}</div>
    <Button className="wap-btn" disabled={busy} onClick={ok}>Ok</Button>
    <div><a className="bonus-link" href="#" onClick={e => { e.preventDefault(); openFormat(); }}>Bonusları geri qaytar</a>(Format)</div></>;

  return <GameShell userId={user.id}><section className="game-brilliant-content">{body}</section></GameShell>;
}
