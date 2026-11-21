import { useEffect, useRef, useState, type ReactNode } from "react";
import { useBlocker, useLocation, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { dragonAction } from "@/lib/dragon.functions";
import { dragonAllowsPath } from "@/lib/dragon-rules";
import { AlertDialog, AlertDialogContent, AlertDialogTitle, AlertDialogDescription } from "./ui/alert-dialog";
import { Button } from "./ui/button";
import { navigationQuery } from "@/lib/navigation-query";
import { dragonManualRefresh } from "@/lib/dragon-refresh";

export function DragonAccessGuard({ children }: { children: ReactNode }) {
  const cache = useQueryClient(); const navigate = useNavigate(); const location = useLocation();
  const action = useServerFn(dragonAction);
  const { data: user } = useQuery({ queryKey: ["zombie-guard-session"], queryFn: async () => (await supabase.auth.getSession()).data.session?.user ?? null, retry: false, staleTime: 60_000 });
  const options = { queryKey: ["dragon-access", user?.id], queryFn: async () => { const { data, error } = await supabase.rpc("dragon_my_active_group"); if (error) throw error; return (data as string | null) ?? null; }, staleTime: 5000 };
  const { data: group } = useQuery({ ...dragonManualRefresh, ...options, refetchOnMount: true, enabled: !!user, refetchInterval: (q) => (q.state.data && dragonAllowsPath(q.state.data, location.pathname) ? false : q.state.data ? 10000 : 30000) });
  const [prompt, setPrompt] = useState<string | null>(null); const [busy, setBusy] = useState(false); const [message, setMessage] = useState("");
  const resolve = useRef<((leave: boolean) => void) | null>(null); const showing = useRef(false);
  const allowed = !group || dragonAllowsPath(group, location.pathname);
  function ask(g: string) { if (showing.current) return Promise.resolve(false); showing.current = true; setMessage(""); setPrompt(g); return new Promise<boolean>(done => { resolve.current = done; }); }
  useBlocker({ enableBeforeUnload: !!group, shouldBlockFn: async ({ next }) => {
    if (!user) return false;
    if (group && dragonAllowsPath(group, next.pathname)) return false;
    try { const g = await navigationQuery(cache, options); if (!g || dragonAllowsPath(g, next.pathname)) return false; return !(await ask(g)); } catch { return false; }
  } });
  useEffect(() => {
    if (!group || allowed || showing.current) return;
    void ask(group).then(leave => { if (!leave) void navigate({ to: "/castles/dragon/room/$id", params: { id: group }, replace: true }); });
  }, [group, allowed, location.pathname]);
  async function answer(leave: boolean) {
    if (busy || !prompt) return;
    if (leave) {
      setBusy(true);
      try { await action({ data: { action: "leave", group: prompt } }); cache.setQueryData(options.queryKey, null); void cache.invalidateQueries({ queryKey: ["dragon"] }); }
      catch (e) { setMessage(e instanceof Error ? e.message : "Qrupu tərk etmək mümkün deyil."); setBusy(false); return; }
      setBusy(false);
    }
    setPrompt(null); showing.current = false; resolve.current?.(leave); resolve.current = null;
  }
  return <>
    {allowed ? children : <div className="wap-shell" />}
    <AlertDialog open={!!prompt}><AlertDialogContent>
      <AlertDialogTitle>Qrupu tərk etmək istəyirsiniz?</AlertDialogTitle>
      <AlertDialogDescription>Siz digər səhifələrə keçmək üçün qrupu tərk etməlisiniz!</AlertDialogDescription>
      {message && <p role="alert">{message}</p>}
      <div className="flex justify-center gap-3"><Button variant="wap" disabled={busy} onClick={() => answer(true)}>[Hə]</Button><Button variant="wap" disabled={busy} onClick={() => answer(false)}>[Yox]</Button></div>
    </AlertDialogContent></AlertDialog>
  </>;
}
