import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { GameShell } from "@/components/game-shell";
import { gameHead, profileQuery } from "@/lib/game-data";
import { supabase } from "@/integrations/supabase/client";
import { formatCost, formatMinLevel, freeBonus } from "@/lib/bonus-rules";

export const Route = createFileRoute("/_authenticated/bonus")({
  loader: ({ context }) => context.queryClient.ensureQueryData(profileQuery(context.user.id)),
  head: () => gameHead("Güc bonusları", "KLAN.AZ döyüşçü güc bonuslarının paylanması və format."),
  component: Bonus,
});

function Bonus() {
  const { user } = Route.useRouteContext();
  const qc = useQueryClient();
  const { data: p } = useSuspenseQuery(profileQuery(user.id));
  const [n, setN] = useState<Record<string, string>>({});
  const [confirm, setConfirm] = useState(false);
  const free = freeBonus(p as never);
  const refresh = () => qc.invalidateQueries();
  const add = async (stat: string) => {
    const v = parseInt(n[stat] || "1", 10);
    const { error } = await supabase.rpc("allocate_bonus" as never, { _stat: stat, _n: v } as never);
    if (error) { toast.error(error.message); return; }
    toast.success("Bonus əlavə olundu"); setN({ ...n, [stat]: "" }); refresh();
  };
  const doFormat = async () => {
    const { error } = await supabase.rpc("format_bonuses" as never);
    setConfirm(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Parametrlər formatlandı"); refresh();
  };
  const rows: [string, string, string][] = [
    ["zerbe", "Zərbə", `${p.damage_min}-${p.damage_max} / Müdafiə ${p.defense}`],
    ["can", "Can (+2)", `${p.hp}`],
    ["krit", "Krit", `${p.crit} / Anti Krit ${p.anti_crit}`],
    ["uvorot", "Uvorot", `${p.dodge} / Anti Uvorot ${p.anti_dodge}`],
  ];
  const cost = formatCost((p as { format_count?: number }).format_count ?? 0);
  return <GameShell userId={user.id}>
    <section className="game-brilliant-content">
      <h1 className="wap-title">Güc bonusları</h1>
      <p>Paylanmamış xal: <strong>{free}</strong></p>
      {rows.map(([k, label, val]) => <div key={k} style={{ margin: "6px 0" }}>
        <div>{label}: <strong>{val}</strong></div>
        {free > 0 && <div style={{ display: "flex", gap: 4 }}>
          <input type="number" min={1} max={free} value={n[k] ?? ""} placeholder="1" onChange={e => setN({ ...n, [k]: e.target.value })} style={{ width: 60 }} />
          <Button size="sm" onClick={() => add(k)}>Əlavə et</Button>
        </div>}
      </div>)}
      <div className="wap-divider" />
      <h2>Format</h2>
      <p>Bütün bonuslar ilkin vəziyyətə qayıdır. Minimum {formatMinLevel} səviyyə, bütün əşyalar çıxarılmalıdır. Qiymət: {cost === 0 ? "pulsuz (1-ci dəfə)" : `${cost} Brilliant`}.</p>
      {p.level < formatMinLevel ? <p>Format {formatMinLevel} səviyyədən sonra açılır.</p>
        : confirm ? <div style={{ display: "flex", gap: 6 }}><Button size="sm" onClick={doFormat}>Bəli, formatla</Button><Button size="sm" variant="outline" onClick={() => setConfirm(false)}>Xeyr</Button></div>
        : <Button size="sm" onClick={() => setConfirm(true)}>Format et</Button>}
    </section>
  </GameShell>;
}
