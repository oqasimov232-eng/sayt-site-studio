import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { GameShell, GameRow } from "@/components/game-shell";
import { gameHead, profileQuery, systemMessagesQuery } from "@/lib/game-data";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/messages")({
  staticData: { sitemap: false },
  validateSearch: (s: Record<string, unknown>): { page?: number | undefined } => ({ page: Number.isFinite(Number(s['page'])) ? Math.max(1, Math.floor(Number(s['page']))) : 1 }),
  loaderDeps: ({ search }) => ({ page: search.page ?? 1 }),
  loader: async ({ context, deps }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(systemMessagesQuery(context.user.id, deps.page))]); },
  errorComponent: MessagesError,
  notFoundComponent: () => <p className="game-inset">Mesaj tapılmadı.</p>,
  head: () => gameHead("Sistem mesajları", "Alış və satış haqqında sistem mesajları."), component: Messages,
});
function MessagesError() {
  const router = useRouter();
  return <div className="wap-shell game-inset"><p role="alert">Mesajlar açılmadı.</p><Button variant="wap" onClick={() => router.invalidate()}>Yenidən cəhd et</Button></div>;
}
function Messages() {
  const { user } = Route.useRouteContext(); const cache = useQueryClient();
  const { page = 1 } = Route.useSearch();
  const { data: result } = useSuspenseQuery(systemMessagesQuery(user.id, page));
  const data = result.messages;
  useEffect(() => { if (data.some(m => !m.is_read)) void supabase.rpc("mark_system_read").then(() => cache.invalidateQueries({ queryKey: ["sysmsg", user.id] })); }, [data, cache, user.id]);
  const del = async (id: string) => { await supabase.from("system_messages").delete().eq("id", id); await cache.invalidateQueries({ queryKey: ["sysmsg", user.id] }); };
  const answer = async (id: string, accept: boolean) => { await supabase.rpc("answer_friend_request", { _msg: id, _accept: accept }); await cache.invalidateQueries({ queryKey: ["sysmsg", user.id] }); await cache.invalidateQueries({ queryKey: ["community"] }); };
  return <GameShell userId={user.id}>
    <div className="wap-title">Sistem mesajları</div>
    {data.length === 0 && <p className="game-inset">Mesaj yoxdur.</p>}
    {data.map(m => <div key={m.id} className="game-inset game-sysmsg">
      <div><b>Sistem mesajı</b> <small>{new Date(m.created_at).toLocaleString("az-AZ", { timeZone: "Asia/Baku", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })}</small></div>
      <div>{m.body}</div>
      {m.friend_from && <div><Button variant="ghost" className="game-text-link" onClick={() => answer(m.id, true)}>[Hə]</Button> <Button variant="ghost" className="game-text-link" onClick={() => answer(m.id, false)}>[Yox]</Button></div>}
      <Button variant="ghost" className="game-text-link" onClick={() => del(m.id)}>[Sil]</Button>
    </div>)}
    <div className="game-inset">
      {page > 1 && <Link to="/messages" search={{ page: page - 1 }}>« Əvvəlki</Link>}
      {page > 1 && result.hasNext && " | "}
      {result.hasNext && <Link to="/messages" search={{ page: page + 1 }}>Sonrakı »</Link>}
    </div>
    <div className="wap-divider" /><GameRow><Link to="/game">Menu</Link></GameRow>
  </GameShell>;
}
