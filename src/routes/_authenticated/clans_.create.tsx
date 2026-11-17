import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { GameShell } from "@/components/game-shell";
import { ClanNavigation } from "@/components/clan-navigation";
import { Button } from "@/components/ui/button";
import { profileQuery, gameHead } from "@/lib/game-data";
import { membershipQuery } from "@/lib/clans-data";
import { clanCreateSchema } from "@/lib/clan-rules";
import { createClan } from "@/lib/clans.functions";
export const Route = createFileRoute("/_authenticated/clans_/create")({
  staticData: { sitemap: false }, loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(membershipQuery(context.user.id))]); }, head: () => gameHead("Klan Yarat", "500 Brilliant ilə öz klanınızı yaradın."), component: CreateClan });
function CreateClan() {
  const { user } = Route.useRouteContext(); const { data: membership } = useSuspenseQuery(membershipQuery(user.id));
  const create = useServerFn(createClan); const cache = useQueryClient(); const [name, setName] = useState(""); const [about, setAbout] = useState(""); const [created, setCreated] = useState(""); const [message, setMessage] = useState(""); const [busy, setBusy] = useState(false);
  return <GameShell userId={user.id}>{created ? <div className="clan-created">Klan yaradıldı.<p><Link to="/clan/$id" params={{ id: created }}>Sizin Klan</Link> |</p></div> : membership ? <div className="game-inset">Artıq klana üzvsünüz. <Link to="/clan/$id" params={{ id: membership.clan_id }}>Sizin Klan</Link></div> : <><p>Klan Yaratmaq <b>500 Brilliant</b> dəyərindədir</p><form className="clan-create-form" onSubmit={async e => { e.preventDefault(); const parsed = clanCreateSchema.safeParse({ name, about }); if (!parsed.success) { setMessage("Klan adı 5–20 simvol, haqqında maksimum 500 simvol olmalıdır"); return; } setBusy(true); setMessage(""); try { const id = await create({ data: parsed.data }); setCreated(id); await cache.invalidateQueries(); } catch (err) { setMessage(err instanceof Error ? err.message : "Klan yaradılmadı"); } finally { setBusy(false); } }}><label>Klanın Adı<input required minLength={5} maxLength={20} value={name} onChange={e => setName(e.target.value)} /></label><label>Klan Haqqında<input maxLength={500} value={about} onChange={e => setAbout(e.target.value)} /></label><Button variant="wap" disabled={busy} type="submit">{busy ? "Gözləyin..." : "Ok"}</Button></form></>}{message && <p className="wap-error" role="alert">{message}</p>}<ClanNavigation /></GameShell>;
}