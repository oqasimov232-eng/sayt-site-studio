import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useBlocker, useLocation, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { readZombieAccess, zombieAction } from "@/lib/zombie.functions";
import { zombieAllowsPath, type ZombieAccess } from "@/lib/zombie-access";
import { AlertDialog, AlertDialogContent, AlertDialogTitle, AlertDialogDescription } from "./ui/alert-dialog";
import { Button } from "./ui/button";
import { navigationQuery } from "@/lib/navigation-query";
import { dragonBackgroundInterval } from "@/lib/dragon-refresh";

const Departure = createContext<() => Promise<boolean>>(async () => false);
export const useZombieDeparture = () => useContext(Departure);

export function ZombieAccessGuard({ children }: { children: ReactNode }) {
  const cache = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const read = useServerFn(readZombieAccess);
  const action = useServerFn(zombieAction);
  const { data: user, isPending: sessionPending, error: sessionError } = useQuery({
    queryKey: ["zombie-guard-session"], queryFn: async () => {
      const { data } = await supabase.auth.getSession();
      return data.session?.user ?? null;
    }, retry: false, staleTime: 60_000,
  });
  const options = { queryKey: ["zombie-access", user?.id], queryFn: () => read(), staleTime: 5000 };
  const { data: access, isPending, error } = useQuery({ ...options, enabled: !!user, refetchInterval: (q) => dragonBackgroundInterval(location.pathname, q.state.data ? 5000 : 30000), retry: 2 });
  const [prompt, setPrompt] = useState<ZombieAccess>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const resolve = useRef<((allowed: boolean) => void) | null>(null);
  const showing = useRef(false);
  void sessionPending; void sessionError; void isPending; void error;
  const ready = !!access;
  const allowed = !access || zombieAllowsPath(access, location.pathname);

  function ask(current: NonNullable<ZombieAccess>) {
    if (showing.current) return Promise.resolve(false);
    showing.current = true;
    setMessage(""); setPrompt(current);
    return new Promise<boolean>(done => { resolve.current = done; });
  }
  async function requestDeparture() {
    if (!user) return true;
    const current = await navigationQuery(cache, options);
    return current ? ask(current) : true;
  }
  useBlocker({ enableBeforeUnload: !!access, shouldBlockFn: async ({ next }) => {
    if (!user) return false;
    if (access && zombieAllowsPath(access, next.pathname)) return false;
    try {
      const current = await navigationQuery(cache, options);
      if (!current || zombieAllowsPath(current, next.pathname)) return false;
      return !(await ask(current));
    } catch { return false; }
  } });

  useEffect(() => {
    if (!ready || allowed || !access || showing.current) return;
    void ask(access).then(leave => {
      if (!leave) void navigate({ to: "/castles/zombie/room/$id", params: { id: access.room }, replace: true });
    });
  }, [ready, allowed, access, location.pathname]);

  async function answer(leave: boolean) {
    if (busy || !prompt) return;
    if (leave) {
      setBusy(true);
      try {
        await action({ data: { action: "leave", room: prompt.room } });
        cache.setQueryData(options.queryKey, null);
        void cache.invalidateQueries({ queryKey: ["zombie"] });
      } catch (e) { setMessage(e instanceof Error ? e.message : "Qrupu tərk etmək mümkün deyil."); setBusy(false); return; }
      setBusy(false);
    }
    setPrompt(null); showing.current = false;
    resolve.current?.(leave); resolve.current = null;
  }
  return <Departure.Provider value={requestDeparture}>
    {allowed ? children : <div className="wap-shell" />}
    <AlertDialog open={!!prompt}>
      <AlertDialogContent>
        <AlertDialogTitle>Qrupu tərk etmək istəyirsiniz?</AlertDialogTitle>
        <AlertDialogDescription>Siz digər səhifələrə keçmək üçün qrupu tərk etməlisiniz!</AlertDialogDescription>
        {message && <p role="alert">{message}</p>}
        <div className="flex justify-center gap-3"><Button variant="wap" disabled={busy} onClick={() => answer(true)}>[Hə]</Button><Button variant="wap" disabled={busy} onClick={() => answer(false)}>[Yox]</Button></div>
      </AlertDialogContent>
    </AlertDialog>
  </Departure.Provider>;
}