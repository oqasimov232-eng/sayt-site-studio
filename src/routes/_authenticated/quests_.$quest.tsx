import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { GameShell } from "@/components/game-shell";
import { gameHead } from "@/lib/game-data";
import { questsQuery } from "@/lib/daily-quests-data";
import { dailyQuests, questCompleters, questText } from "@/lib/daily-quests-rules";

export const Route = createFileRoute("/_authenticated/quests_/$quest")({
  staticData: { sitemap: false },
  loader: ({ context, params }) => {
    if (!dailyQuests.some(q => q.key === params.quest)) throw notFound();
    return context.queryClient.fetchQuery(questsQuery(context.user.id));
  },
  head: () => gameHead("Tapşırığı keçənlər", "CLAN.AZ günün tapşırığını bu gün yerinə yetirən oyunçuların siyahısı."),
  notFoundComponent: () => <p>Belə tapşırıq yoxdur. <Link to="/quests">Günün Tapşırıqları</Link></p>,
  component: QuestCompleters,
});
function QuestCompleters() {
  const { user } = Route.useRouteContext();
  const { quest } = Route.useParams();
  const { data } = useSuspenseQuery(questsQuery(user.id));
  const q = dailyQuests.find(x => x.key === quest);
  const list = questCompleters(data.completers, quest);
  return <GameShell userId={user.id}><h1 className="wap-title">Tapşırığı keçənlər</h1>
    {q && <div><b>Tapşırıq:</b> {questText(q, data.start)}</div>}
    <div className="wap-divider" />
    {list.length === 0 ? <p>Bu gün hələ heç kim keçməyib.</p> : list.map((c, i) => <div key={c.user_id}>{i + 1}. <Link to="/warrior" search={{ id: c.user_id }}>{c.login}</Link></div>)}
    <div className="wap-divider" />
    <Link to="/quests">« Günün Tapşırıqları</Link>
  </GameShell>;
}
