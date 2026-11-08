import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { z } from "zod";
import { GameShell } from "@/components/game-shell";
import { Button } from "@/components/ui/button";
import { gameHead, profileQuery } from "@/lib/game-data";
import { smileysQuery } from "@/lib/smileys-data";
import { categoryCounts } from "@/lib/smiley-rules";

export const Route = createFileRoute("/_authenticated/smileys")({
  validateSearch: (s: Record<string, unknown>): { category?: string; mail?: string; page?: number } => ({ category: typeof s["category"] === "string" ? s["category"] : undefined, mail: z.string().uuid().safeParse(s["mail"]).success ? String(s["mail"]) : undefined, page: Math.max(1, Math.floor(Number(s["page"]) || 1)) }),
  loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(smileysQuery)]); },
  head: () => gameHead("Smaylikler", "CLAN.AZ smaylik kateqoriyaları və çat, şəxsi məktublar üçün smaylik kodları."),
  component: Smileys,
});
function Smileys() {
  const { user } = Route.useRouteContext();
  const { category, mail, page = 1 } = Route.useSearch();
  const { data } = useSuspenseQuery(smileysQuery);
  const rows = data.filter(s => s.category === category);
  const pages = Math.ceil(rows.length / 20);
  const current = Math.min(page, Math.max(1, pages));
  return <GameShell userId={user.id}>
    <div className="smiley-heading">{category ? `${category} smayıllar` : `Smayıllar (${data.length})`}</div>
    <div className="wap-divider" />
    {category ? <>
      {rows.slice((current - 1) * 20, current * 20).map(s => <div className="smiley-row" key={s.id}><img src={s.image_url} alt={s.code} /><span>{s.code}</span></div>)}
      {rows.length === 0 && <p className="mail-empty">Smaylik yoxdur.</p>}
      {pages > 0 && <nav className="smiley-pages" aria-label="Səhifələr">{Array.from({ length: pages }, (_, i) => <FragmentPage key={i} number={i + 1} current={current} category={category} mail={mail} />)}</nav>}
    </> : <nav className="smiley-categories" aria-label="Smaylik kateqoriyaları">{categoryCounts(data).map((c, i) => <div key={c.name}><Link to="/smileys" search={{ category: c.name, mail }}>{i + 1}) {c.name} ({c.count})</Link></div>)}</nav>}
    <div className="smiley-back"><Button asChild variant="wap">{category ? <Link to="/smileys" search={{ mail }}>Geri</Link> : mail ? <Link to="/mail/$id" params={{ id: mail }}>Geri</Link> : <Link to="/settings">Geri</Link>}</Button></div>
  </GameShell>;
}
function FragmentPage({ number, current, category, mail }: { number: number; current: number; category: string; mail?: string }) {
  return <>{number === current ? <strong>{number}</strong> : <Link to="/smileys" search={{ category, mail, page: number }}>{number}</Link>} | </>;
}