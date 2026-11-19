import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { GameShell } from "@/components/game-shell";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { gameHead } from "@/lib/game-data";

export const Route = createFileRoute("/_authenticated/admin-reports")({
  staticData: { sitemap: false },
  head: () => gameHead("Şikayətlər", "CLAN.AZ çat şikayətləri."),
  component: Page,
});

type Row = { id: string; body: string; channel: string; created_at: string; target_id: string; reporter_id: string; reporter: { login: string } | null; target: { login: string } | null };

function Page() {
  const { user } = Route.useRouteContext();
  const cache = useQueryClient();
  const { data = [], isFetched } = useQuery({
    queryKey: ["chat-reports"],
    queryFn: async () => {
      const { data, error } = await supabase.from("chat_reports").select("id,body,channel,created_at,target_id,reporter_id,reporter:profiles!chat_reports_reporter_id_fkey(login),target:profiles!chat_reports_target_id_fkey(login)").order("created_at", { ascending: false }).limit(100);
      if (error) throw error;
      return data as unknown as Row[];
    },
  });
  return <GameShell userId={user.id}>
    <div className="game-inset"><b>Şikayətlər</b></div>
    {isFetched && data.length === 0 && <p className="game-inset">Şikayət yoxdur.</p>}
    {data.map(r => <article className="game-inset game-message" key={r.id}>
      <div><Link to="/warrior" search={{ id: r.reporter_id }}>{r.reporter?.login ?? "?"}</Link> → <Link to="/warrior" search={{ id: r.target_id }}>{r.target?.login ?? "?"}</Link> ({r.channel === "clan" ? "Klan çatı" : "Ümumi çat"}, {new Date(r.created_at).toLocaleString("az-AZ", { timeZone: "Asia/Baku" })})</div>
      <div>« {r.body} »</div>
      <Link to="/admin-moderation" search={{ player: r.target_id }}>[Ban]</Link> <Button variant="ghost" className="game-text-link" onClick={async () => { await supabase.from("chat_reports").delete().eq("id", r.id); await cache.invalidateQueries({ queryKey: ["chat-reports"] }); }}>[Sil]</Button>
    </article>)}
    <Link to="/admin">Admin panel</Link>
  </GameShell>;
}
