import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { GameShell, GameRow } from "@/components/game-shell";
import { Button } from "@/components/ui/button";
import { PlayerName } from "@/components/player-name";
import { NavigationError } from "@/components/navigation-error";
import { gameHead, profileQuery } from "@/lib/game-data";
import { gameAssets as a } from "@/lib/game-assets";
import { myRolesQuery } from "@/lib/staff-data";
import { canModerate } from "@/lib/staff-rules";
import { giveCommunicationBan, reviewMail, readStaffBans, revokeCommunicationBan } from "@/lib/moderation.functions";
import { banDurations, banScopeLabel, banDurationLabel } from "@/lib/moderation-rules";

type Search = { player?: string; view?: "mail" };
export const Route = createFileRoute("/_authenticated/moderator")({
  staticData: { sitemap: false },
  validateSearch: (s: Record<string, unknown>): Search => {
    const player = s["player"];
    if (typeof player !== "string" || !/^[0-9a-f-]{36}$/i.test(player)) return {};
    return s["view"] === "mail" ? { player, view: "mail" } : { player };
  },
  loaderDeps: ({ search }) => ({ player: search.player }),
  loader: async ({ context, deps }) => {
    const cache = context.queryClient;
    await Promise.all([cache.ensureQueryData(profileQuery(context.user.id)), cache.ensureQueryData(myRolesQuery(context.user.id)), ...(deps.player ? [cache.ensureQueryData(profileQuery(deps.player))] : [])]);
  },
  head: () => gameHead("Otaq nəzarəti", "CLAN.AZ otaq nəzarətçisi: çat və şəxsi mesaj banı, yazışmaların yoxlanması."),
  component: Moderator,
  errorComponent: NavigationError,
  notFoundComponent: () => <div role="alert">Oyunçu tapılmadı.</div>,
});

function Moderator() {
  const { user } = Route.useRouteContext(); const { player, view } = Route.useSearch();
  const { data: roles } = useSuspenseQuery(myRolesQuery(user.id));
  return <GameShell userId={user.id}>
    <h1 className="wap-title">Otaq nəzarəti</h1>
    {!canModerate(roles) ? <p className="game-inset">Bu bölmə yalnız Otaq Nəzarətçisi üçündür.</p>
      : !player ? <p className="game-inset">Oyunçu seçilməyib. Çatdakı [Ban] və ya oyunçunun anketindəki linkdən daxil olun.</p>
      : <Panel key={player} player={player} mail={view === "mail"} />}
    {canModerate(roles) && <ActiveBans />}
  </GameShell>;
}

function ActiveBans() {
  const cache = useQueryClient(); const read = useServerFn(readStaffBans); const revoke = useServerFn(revokeCommunicationBan);
  const { data } = useQuery({ queryKey: ["moderation", "staff-bans"], queryFn: () => read(), staleTime: 15_000 });
  const open = useMutation({
    mutationFn: (id: string) => revoke({ data: { id } }),
    onSuccess: async () => { await Promise.all([cache.invalidateQueries({ queryKey: ["moderation"] }), cache.invalidateQueries({ queryKey: ["violations"] })]); },
  });
  if (!data) return null;
  return <>
    <div className="game-section-title">⭐ Aktiv banlar</div>
    {open.isError && <p role="alert" className="wap-error">{open.error instanceof Error ? open.error.message : "Ban açılmadı"}</p>}
    {open.isSuccess && <p role="status" className="game-flash">Ban açıldı</p>}
    {data.rows.length === 0 ? <p className="game-flash">Aktiv ban yoxdur.</p> : data.rows.map(b => <GameRow key={b.id}>
      {b.player ? <Link to="/warrior" search={{ id: b.user_id }}><PlayerName player={b.player} /></Link> : "Oyunçu"} — {banScopeLabel(b.scope)}, {banDurationLabel(b.duration_seconds)}<br />
      Səbəb: {b.reason}<br />Verən: {b.by ?? "Sistem"}<br />
      Bitir: {new Date(b.until_at).toLocaleString("az-AZ", { timeZone: "Asia/Baku", hourCycle: "h23" })}{" "}
      <Button variant="ghost" className="game-text-link" disabled={open.isPending} onClick={() => open.mutate(b.id)}>Banı aç</Button>
    </GameRow>)}
  </>;
}

function Panel({ player, mail }: { player: string; mail: boolean }) {
  const { data: target } = useSuspenseQuery(profileQuery(player));
  const cache = useQueryClient(); const giveBan = useServerFn(giveCommunicationBan); const readMail = useServerFn(reviewMail);
  const [seconds, setSeconds] = useState<3600 | 10800 | 86400 | 259200 | 604800>(3600);
  const [scope, setScope] = useState<"chat" | "mail" | "both">("chat"); const [reason, setReason] = useState("");
  const ban = useMutation({
    mutationFn: () => giveBan({ data: { player, seconds, scope, reason } }),
    onSuccess: async () => { setReason(""); await Promise.all([cache.invalidateQueries({ queryKey: ["violations"] }), cache.invalidateQueries({ queryKey: ["moderation"] })]); },
  });
  const letters = useQuery({ queryKey: ["staff-mail", player], queryFn: () => readMail({ data: { player } }), enabled: mail, staleTime: 60_000, retry: false });
  return <>
    <GameRow icon={a.warrior}><Link className={target.side === "vampir" ? "game-vampire-name" : "game-player-name"} to="/warrior" search={{ id: player }}><PlayerName player={target} /></Link></GameRow>
    <div className="game-section-title">⭐ Ban ver</div>
    <form className="community-form" onSubmit={e => { e.preventDefault(); if (!ban.isPending && reason.trim()) ban.mutate(); }}>
      <label>Ban bölməsi<select className="wap-select" value={scope} onChange={e => { const v = e.target.value; if (v === "chat" || v === "mail" || v === "both") setScope(v); }}><option value="chat">Yalnız çat</option><option value="mail">Yalnız şəxsi mesaj</option><option value="both">Çat və şəxsi mesaj</option></select></label>
      <label>Müddət<select className="wap-select" value={seconds} onChange={e => { const selected = banDurations.find(d => d.seconds === Number(e.target.value)); if (selected) setSeconds(selected.seconds); }}>{banDurations.map(d => <option key={d.seconds} value={d.seconds}>{d.label}</option>)}</select></label>
      <label>Səbəb<textarea className="wap-input" value={reason} onChange={e => setReason(e.target.value)} required maxLength={500} /></label>
      <Button variant="wap" disabled={ban.isPending || !reason.trim()}>Ban ver</Button>
    </form>
    {ban.isError && <p role="alert" className="wap-error">{ban.error instanceof Error ? ban.error.message : "Ban verilmədi"}</p>}
    {ban.isSuccess && <p role="status" className="game-flash">Ban verildi</p>}
    <div className="game-section-title">⭐ Şəxsi yazışma</div>
    {!mail ? <GameRow icon={a.chat}><Link to="/moderator" search={{ player, view: "mail" }}>Məktubları oxu</Link></GameRow>
      : letters.isError ? <p role="alert" className="wap-error">{letters.error instanceof Error ? letters.error.message : "Məktublar açılmadı"}</p>
      : letters.data?.length === 0 ? <p className="game-flash">Məktub yoxdur.</p>
      : letters.data?.map(m => <article className="forum-post" key={m.id}><b>{m.sender} → {m.recipient}</b><div>{new Date(m.created_at).toLocaleString("az-AZ", { timeZone: "Asia/Baku", hourCycle: "h23" })}</div><p className="whitespace-pre-wrap break-words">{m.body}</p></article>)}
  </>;
}
