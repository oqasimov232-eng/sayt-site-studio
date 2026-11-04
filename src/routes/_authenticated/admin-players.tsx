import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { GameShell, GameRow } from "@/components/game-shell";
import { gameHead, profileQuery } from "@/lib/game-data";
import { gameAssets as a } from "@/lib/game-assets";
import { isAdminQuery } from "@/lib/items-data";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/admin-players")({
  loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(isAdminQuery(context.user.id))]); },
  head: () => gameHead("Oyunçu redaktə", "Oyunçunun qızıl, brilyant, təcrübə və levelini dəyiş."), component: AdminPlayers,
});

type F = { gold: string; brilliant: string; exp: string; level: string };

function AdminPlayers() {
  const { user } = Route.useRouteContext();
  const { data: isAdmin } = useSuspenseQuery(isAdminQuery(user.id));
  const qc = useQueryClient();
  const [login, setLogin] = useState("");
  const [f, setF] = useState<F | null>(null);
  const [msg, setMsg] = useState("");

  async function find() {
    setMsg(""); setF(null);
    const { data } = await supabase.from("profiles").select("login,gold,brilliant,exp,level").ilike("login", login.trim()).maybeSingle();
    if (!data) return setMsg("Oyunçu tapılmadı");
    setLogin(data.login); setF({ gold: String(data.gold), brilliant: String(data.brilliant), exp: String(data.exp), level: String(data.level) });
  }
  async function save() {
    if (!f) return;
    const { error } = await supabase.rpc("admin_set_player", { _login: login, _gold: Number(f.gold) || 0, _brilliant: Number(f.brilliant) || 0, _exp: Number(f.exp) || 0, _level: Math.max(1, Number(f.level) || 1) });
    setMsg(error ? error.message : "Yadda saxlandı");
    if (!error) qc.invalidateQueries();
  }
  const fields: [keyof F, string][] = [["gold", "Qızıl"], ["brilliant", "Brilyant"], ["exp", "Təcrübə"], ["level", "Level"]];

  return <GameShell userId={user.id}>
    <GameRow icon={a.admin}><strong>Oyunçu redaktə et</strong></GameRow><div className="wap-divider" />
    {isAdmin ? <div className="game-inset">
      <p>Ləqəb:<br /><input className="wap-input" value={login} onChange={(e) => setLogin(e.target.value)} /><br /><button className="wap-btn" onClick={find}>Tap</button></p>
      {f && <>
        {fields.map(([k, l]) => <p key={k}>{l}:<br /><input className="wap-input" inputMode="numeric" value={f[k]} onFocus={(e) => e.target.select()} onChange={(e) => setF({ ...f, [k]: e.target.value.replace(/\D/g, "") })} /></p>)}
        <button className="wap-btn" onClick={save}>Yadda saxla</button>
      </>}
      {msg && <p>{msg}</p>}
    </div> : <p className="game-inset">Bu bölmə yalnız administrator üçündür.</p>}
  </GameShell>;
}
