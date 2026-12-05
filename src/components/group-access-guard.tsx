import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useBlocker, useLocation, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { groupAction } from "@/lib/group-battles.functions";
import { navigationQuery } from "@/lib/navigation-query";
import { dragonBackgroundInterval } from "@/lib/dragon-refresh";
import { AlertDialog, AlertDialogContent, AlertDialogTitle, AlertDialogDescription } from "./ui/alert-dialog";
import { Button } from "./ui/button";
import { isSharedItemPath } from "@/lib/chat-item-rules";

type GroupState = { room: string | null; invites: { id: string; login: string; room: string }[] };
const Notices = createContext<ReactNode>(null);
export const useGroupNotices = () => useContext(Notices);
const GroupHomeRoom = createContext<string | null>(null);
export const useGroupHomeRoom = () => useContext(GroupHomeRoom);
const allows = (room: string, path: string) => path === `/groups/${room}` || path.startsWith("/pvp/") || path === "/warrior" || path === "/mail" || path.startsWith("/mail/") || isSharedItemPath(path);
// Set while the member leaves/cancels the room themselves, so no exit prompt appears.
export const groupLeft = { current: false };

// Waiting-room members stay on their room page; invites show under the logo.
export function GroupAccessGuard({ children }: { children: ReactNode }) {
  const cache = useQueryClient(); const navigate = useNavigate(); const location = useLocation();
  const act = useServerFn(groupAction);
  const { data: user } = useQuery({ queryKey: ["zombie-guard-session"], queryFn: async () => (await supabase.auth.getSession()).data.session?.user ?? null, retry: false, staleTime: 60_000 });
  const options = { queryKey: ["group-access", user?.id], queryFn: async () => { const { data, error } = await supabase.rpc("group_my_state" as never); if (error) throw error; return data as unknown as GroupState; }, staleTime: 3000 };
  const { data } = useQuery({ ...options, enabled: !!user, refetchInterval: q => dragonBackgroundInterval(location.pathname, q.state.data?.room || q.state.data?.invites.length ? 5000 : 15000) });
  const room = data?.room ?? null;
  const [prompt, setPrompt] = useState<string | null>(null); const [busy, setBusy] = useState(false); const [message, setMessage] = useState("");
  const resolve = useRef<((leave: boolean) => void) | null>(null); const showing = useRef(false);
  const allowed = !room || allows(room, location.pathname);
  function ask(r: string) { if (showing.current) return Promise.resolve(false); showing.current = true; setMessage(""); setPrompt(r); return new Promise<boolean>(done => { resolve.current = done; }); }
  useBlocker({ enableBeforeUnload: false, shouldBlockFn: async ({ next }) => {
    if (!user) return false;
    if (groupLeft.current) return false;
    try { const s = await navigationQuery(cache, options); if (!s?.room || allows(s.room, next.pathname)) return false; if (location.pathname !== `/groups/${s.room}`) { void navigate({ to: "/groups/$id", params: { id: s.room }, ignoreBlocker: true }); return true; } return !(await ask(s.room)); } catch { return false; }
  } });
  useEffect(() => { if (room && !allowed && !showing.current) void navigate({ to: "/groups/$id", params: { id: room }, replace: true, ignoreBlocker: true }); }, [room, allowed, navigate]);
  async function answer(leave: boolean) {
    if (busy || !prompt) return;
    if (leave) {
      setBusy(true);
      try { await act({ data: { action: "leave", room: prompt } }); cache.setQueryData(options.queryKey, (o: GroupState | undefined) => ({ invites: o?.invites ?? [], room: null })); void cache.invalidateQueries({ queryKey: ["groups"] }); void cache.invalidateQueries({ queryKey: ["profile"] }); }
      catch (e) { setMessage(e instanceof Error ? e.message : "Qrupu tərk etmək mümkün deyil."); setBusy(false); return; }
      setBusy(false);
    }
    setPrompt(null); showing.current = false; resolve.current?.(leave); resolve.current = null;
  }
  async function reply(id: string, accept: boolean) {
    setBusy(true); setMessage("");
    try {
      const { data: r, error } = await supabase.rpc("group_invite_answer" as never, { _invite: id, _accept: accept } as never);
      if (error) throw error;
      await cache.invalidateQueries({ queryKey: ["group-access"] }); void cache.invalidateQueries({ queryKey: ["groups"] });
      const target = (r as { room: string | null } | null)?.room;
      if (accept && target) await navigate({ to: "/groups/$id", params: { id: target }, ignoreBlocker: true });
    } catch (e) { setMessage(e instanceof Error ? e.message : "Əməliyyat alınmadı."); }
    finally { setBusy(false); }
  }
  const back = room && location.pathname !== `/groups/${room}` ? <div className="game-inset"><a href={`/groups/${room}`} onClick={e => { e.preventDefault(); void navigate({ to: "/groups/$id", params: { id: room }, ignoreBlocker: true }); }}>Qrupa qayıt</a></div> : null;
  const notices = back ?? (!room && data?.invites.length ? <>{data.invites.map(i => <div className="game-inset" key={i.id} role="status"><b>{i.login}</b> sizi «{i.room}» qrup döyüşünə çağırır.<div><Button variant="wap" disabled={busy} onClick={() => reply(i.id, true)}>Qəbul et</Button> <Button variant="wap" disabled={busy} onClick={() => reply(i.id, false)}>İmtina et</Button></div></div>)}{!prompt && message && <p role="alert" className="wap-error">{message}</p>}</> : null);
  return <GroupHomeRoom.Provider value={room}><Notices.Provider value={notices}>
    {allowed ? children : <div className="wap-shell" />}
    <AlertDialog open={!!prompt}>
      <AlertDialogContent>
        <AlertDialogTitle>Qrupu tərk etmək istəyirsiniz?</AlertDialogTitle>
        <AlertDialogDescription>Başqa səhifəyə keçmək üçün qrupdan çıxmalı və ya qrupu ləğv etməlisiniz!</AlertDialogDescription>
        {message && <p role="alert">{message}</p>}
        <div className="flex justify-center gap-3"><Button variant="wap" disabled={busy} onClick={() => answer(true)}>[Hə]</Button><Button variant="wap" disabled={busy} onClick={() => answer(false)}>[Yox]</Button></div>
      </AlertDialogContent>
    </AlertDialog>
  </Notices.Provider></GroupHomeRoom.Provider>;
}
