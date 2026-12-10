import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

// Duel/help notices render under the logo inside GameShell.
const PvpNotices = createContext<ReactNode>(null);
export const usePvpNotices = () => useContext(PvpNotices);
const PvpHomeRoom = createContext<string | null>(null);
export const usePvpHomeRoom = () => useContext(PvpHomeRoom);
import { useBlocker, useLocation, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { pvpQuery } from "@/lib/pvp-data";
import { duelAction, pvpAction } from "@/lib/pvp.functions";
import { duelAllowsPath, pvpAllowsPath } from "@/lib/pvp-rules";
import { Button } from "./ui/button";
import { useServerFn } from "@tanstack/react-start";
import { navigationQuery } from "@/lib/navigation-query";
import { dragonBackgroundInterval } from "@/lib/dragon-refresh";

export function PvpAccessGuard({ children }: { children: ReactNode }) {
  const cache = useQueryClient(); const navigate = useNavigate(); const location = useLocation();
  const { data: user } = useQuery({ queryKey: ["zombie-guard-session"], queryFn: async () => (await supabase.auth.getSession()).data.session?.user ?? null, retry: false, staleTime: 60000 });
  const options = pvpQuery(user?.id ?? "");
  const state = useQuery({ ...options, enabled: !!user, refetchInterval: q => dragonBackgroundInterval(location.pathname, q.state.data?.active || q.state.data?.invitations.length || q.state.data?.duel_requests?.length ? 3000 : 10000) });
  const active = state.data?.active;
  // Outside the room (profile/mail), still notice a (Go) handover and open the strike page.
  const outside = !!active && !state.data?.active_is_duel && !location.pathname.startsWith(`/pvp/${active}`);
  const room = useQuery({ ...pvpQuery(user?.id ?? "", active ?? ""), enabled: !!user && outside });
  const mine = room.data?.members.find(m => m.user_id === user?.id)?.fighting;
  const [wasFighting, setWasFighting] = useState<boolean | undefined>(undefined);
  useEffect(() => {
    if (!outside || mine === undefined) { setWasFighting(undefined); return; }
    if (mine && wasFighting === false && active) void navigate({ to: "/pvp/$id/strike", params: { id: active }, ignoreBlocker: true });
    setWasFighting(mine);
  }, [mine, outside, active, navigate]);
  const duel = useServerFn(duelAction);
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => { setElapsed(0); if (!state.data?.duel_requests?.length) return; const timer = setInterval(() => setElapsed(v => v+1000),1000); return () => clearInterval(timer); }, [state.data?.server_now, state.data?.duel_requests?.length]);
  const now = Date.parse(state.data?.server_now ?? "") + elapsed;
  const allows = (id: string, path: string, isDuel?: boolean) => isDuel ? duelAllowsPath(id,path) : pvpAllowsPath(id,path);
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  const allowed = !active || allows(active, location.pathname,state.data?.active_is_duel);
  useBlocker({ enableBeforeUnload: !!active, shouldBlockFn: async ({ next }) => {
    if (!user) return false;
    if (active) return !allows(active, next.pathname,state.data?.active_is_duel);
    try { const fresh = await navigationQuery(cache, options); return !!fresh.active && !allows(fresh.active, next.pathname,fresh.active_is_duel); }
    catch { return true; }
  } });
  useEffect(() => {
    if (active && !allowed) void navigate({ to: state.data?.active_is_duel ? "/pvp/$id/strike" : "/pvp/$id", params: { id: active }, replace: true, ignoreBlocker: true });
  }, [active, allowed, navigate, state.data?.active_is_duel]);
  // Re-open the finished group battle result once after re-login.
  useEffect(() => {
    const id = state.data?.last_finished;
    if (!id || active) return;
    try { if (localStorage.getItem(`pvp-seen-${id}`)) return; localStorage.setItem(`pvp-seen-${id}`, "1"); } catch { return; }
    void navigate({ to: "/pvp/$id", params: { id }, ignoreBlocker: true });
  }, [state.data?.last_finished, active, navigate]);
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
  async function answerDuel(id: string, action: "accept" | "decline" | "cancel") {
    setBusy(true); setError("");
    try {
      const result = await duel({ data: { action, request: id } });
      if (result.battle && user) {
        cache.setQueryData(options.queryKey, (old: typeof state.data) => old ? { ...old, active: result.battle, active_is_duel: true, duel_requests: [] } : old);
        await navigate({ to: "/pvp/$id/strike", params: { id: result.battle }, ignoreBlocker: true });
      }
      await cache.invalidateQueries({ queryKey: ["pvp"] });
    } catch(e) { setError(e instanceof Error ? e.message : "Duel qəbul edilmədi."); }
    finally { setBusy(false); }
  }
  const notices = <>
    {!active && state.data?.duel_requests?.filter(r => Date.parse(r.expires_at)>now).map(r => <div className="game-inset" key={r.id} role="status">
      {r.sender_id === user?.id ? <><b>{r.login}</b>: cavab gözlənilir.</> : <><b>{r.login}</b> sizi duelə çağırır.</>} {Math.max(0,Math.ceil((Date.parse(r.expires_at)-now)/1000))} saniyə.
      <div>{r.sender_id === user?.id ? <Button variant="wap" disabled={busy} onClick={() => answerDuel(r.id,"cancel")}>Ləğv et</Button> : <><Button variant="wap" disabled={busy} onClick={() => answerDuel(r.id,"accept")}>Qəbul et</Button> <Button variant="wap" disabled={busy} onClick={() => answerDuel(r.id,"decline")}>İmtina et</Button></>}</div>
    </div>)}
    {!active && state.data?.invitations.map(i => <div className="pvp-help-invite" key={i.id} role="status"><p><b>{i.login}</b> Sizi köməyə çağırır.</p>
      <div><Button variant="ghost" type="button" className="game-text-link" disabled={busy} onClick={() => answer(i.id,true)}>[Qəbul edirəm]</Button></div>
      <div><Button variant="ghost" type="button" className="game-text-link" disabled={busy} onClick={() => answer(i.id,false)}>[İmtina edirəm]</Button></div>
    </div>)}
  </>;
  return <PvpHomeRoom.Provider value={active && !state.data?.active_is_duel ? active : null}><PvpNotices.Provider value={notices}>
    {!waiting && allowed ? children : <div className="wap-shell">{state.isError && <><p role="alert" className="game-inset">Döyüş statusu yoxlanılmadı.</p><Button variant="wap" onClick={() => state.refetch()}>Yenidən yoxla</Button></>}</div>}
    {error && <p role="alert" className="wap-error">{error}</p>}
  </PvpNotices.Provider></PvpHomeRoom.Provider>;
}