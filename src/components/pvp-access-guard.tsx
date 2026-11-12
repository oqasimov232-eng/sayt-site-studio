import { useEffect, useState, type ReactNode } from "react";
import { useBlocker, useLocation, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { pvpQuery } from "@/lib/pvp-data";
import { pvpAction } from "@/lib/pvp.functions";
import { pvpAllowsPath } from "@/lib/pvp-rules";
import { Button } from "./ui/button";
import { navigationQuery } from "@/lib/navigation-query";

export function PvpAccessGuard({ children }: { children: ReactNode }) {
  const cache = useQueryClient(); const navigate = useNavigate(); const location = useLocation();
  const { data: user } = useQuery({ queryKey: ["zombie-guard-session"], queryFn: async () => (await supabase.auth.getSession()).data.session?.user ?? null, retry: false, staleTime: 60000 });
  const options = pvpQuery(user?.id ?? "");
  const state = useQuery({ ...options, enabled: !!user, refetchInterval: 3000 });
  const active = state.data?.active;
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  const allowed = !active || pvpAllowsPath(active, location.pathname);
  useBlocker({ enableBeforeUnload: !!active, shouldBlockFn: async ({ next }) => {
    if (!user) return false;
    if (active) return !pvpAllowsPath(active, next.pathname);
    try { const fresh = await navigationQuery(cache, options); return !!fresh.active && !pvpAllowsPath(fresh.active, next.pathname); }
    catch { return true; }
  } });
  useEffect(() => {
    if (active && !allowed) void navigate({ to: "/pvp/$id", params: { id: active }, replace: true, ignoreBlocker: true });
  }, [active, allowed, navigate]);
  const waiting = user === undefined || (!!user && !state.data && (state.isPending || state.isError));
  async function answer(id: string, accept: boolean) {
    setBusy(true); setError("");
    try {
      const result = await pvpAction({ data: { action: accept ? "accept" : "decline", invitation: id } });
      await cache.invalidateQueries({ queryKey: ["pvp"] });
      if (accept && result.battle) await navigate({ to: "/pvp/$id", params: { id: result.battle }, ignoreBlocker: true });
    } catch (e) { setError(e instanceof Error ? e.message : "Çağırış qəbul edilmədi."); }
    finally { setBusy(false); }
  }
  return <>
    {!waiting && allowed ? children : <div className="wap-shell">{state.isError && <><p role="alert" className="game-inset">Döyüş statusu yoxlanılmadı.</p><Button variant="wap" onClick={() => state.refetch()}>Yenidən yoxla</Button></>}</div>}
    {!active && state.data?.invitations.map(i => <div className="wap-shell game-inset" key={i.id}><b>{i.login}</b> sizi döyüşə köməyə çağırır.<div><Button variant="wap" disabled={busy} onClick={() => answer(i.id,true)}>Qəbul et</Button> <Button variant="wap" disabled={busy} onClick={() => answer(i.id,false)}>İmtina et</Button></div></div>)}
    {error && <p role="alert" className="wap-error">{error}</p>}
  </>;
}