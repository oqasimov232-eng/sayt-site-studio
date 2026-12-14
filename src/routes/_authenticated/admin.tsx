import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery, useQueryClient, useQuery, useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { adminPositions, isAdminPosition, positionLabel } from "@/lib/player-position";
import { GameShell, GameRow } from "@/components/game-shell";
import { gameHead, profileQuery } from "@/lib/game-data";
import { gameAssets as a } from "@/lib/game-assets";
import { isAdminQuery } from "@/lib/items-data";
import { PlayerName } from "@/components/player-name";
import { staffListQuery } from "@/lib/staff-data";
import { ROOM_MODERATOR } from "@/lib/staff-rules";
import { adminSetAnnouncement } from "@/lib/announcement-data";
import { ANNOUNCEMENT_MAX, cleanAnnouncement } from "@/lib/announcement-rules";
import { announcementZombie } from "@/components/announcement-notice";

export const Route = createFileRoute("/_authenticated/admin")({
  staticData: { sitemap: false },
  loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(isAdminQuery(context.user.id))]); },
  head: () => gameHead("Admin panel", "Əşya və mob idarəetməsi."), component: AdminHome,
});

function AdminHome() {
  const { user } = Route.useRouteContext();
  const { data: isAdmin } = useSuspenseQuery(isAdminQuery(user.id));
  const { data: profile } = useSuspenseQuery(profileQuery(user.id));
  const cache = useQueryClient();
  const [position, setPosition] = useState(profile.side);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  return <GameShell userId={user.id}>
    <GameRow icon={a.admin}><strong>Admin panel</strong></GameRow><div className="wap-divider" />
    {isAdmin ? <>
      <GameRow icon={a.warrior}><strong>Adminin mövqeyi</strong></GameRow>
      <form className="game-inset game-admin-form" onSubmit={async e => {
        e.preventDefault();
        if (busy || !isAdminPosition(position)) return;
        setBusy(true); setMessage("");
        try {
          const { error } = await supabase.rpc("admin_set_position", { _side: position });
          if (error) throw error;
          await cache.invalidateQueries();
          setMessage("Mövqe yadda saxlandı");
        } catch (error) { setMessage(error instanceof Error ? error.message : "Mövqe dəyişmədi"); }
        finally { setBusy(false); }
      }}>
        <label>Mövqe<select className="wap-input" value={position} disabled={busy} onChange={e => setPosition(e.target.value)}>{adminPositions.map(side => <option key={side} value={side}>{positionLabel(side)}</option>)}</select></label>
        <Button variant="wap" type="submit" disabled={busy}>{busy ? "Gözləyin..." : "Yadda saxla"}</Button>
        {message && <p role="status">{message}</p>}
      </form>
      <GameRow icon={a.admin}><strong>Otaq Nəzarətçisi</strong></GameRow>
      <RoomModerators />
      <GameRow icon={a.chat}><strong>Hamıya elan (menyuda görünür)</strong></GameRow>
      <AnnouncementForm />
      <GameRow icon={a.shop}><Link to="/admin-items">Əşya əlavə et</Link></GameRow>
      <GameRow icon={a.shop}><Link to="/admin-stones">Almaz əlavə et</Link></GameRow>
      <GameRow icon={a.shop}><Link to="/admin-potions">Məcun əlavə et</Link></GameRow>
      <GameRow icon={a.chat}><Link to="/admin-smileys">Smaylik əlavə et</Link></GameRow>
      <GameRow icon={a.shop}><Link to="/admin-medals">Medal əlavə et</Link></GameRow>
      <GameRow icon={a.clan}><Link to="/admin-clans">Klan Znakları</Link></GameRow>
       <GameRow icon={a.shop}><Link to="/admin-gifts">Hədiyyə əlavə et</Link></GameRow>
       <GameRow icon={a.warrior}><Link to="/admin-avatars">Avatar əlavə et</Link></GameRow>
      <GameRow icon={a.mob}><Link to="/admin-mobs">Mob əlavə et</Link></GameRow>
      <GameRow icon={a.warrior}><Link to="/admin-players">Oyunçu redaktə et</Link></GameRow>
      <GameRow icon={a.warrior}><Link to="/admin-app">Tətbiq istifadəçiləri</Link></GameRow>
      <GameRow icon={a.mob}><Link to="/admin-labyrinth">Meşə Labirinti (nümunə)</Link></GameRow>
      <GameRow icon={a.chat}><Link to="/admin-moderation">Çat, forum və məktub nəzarəti</Link></GameRow>
      <GameRow icon={a.chat}><Link to="/admin-reports">Şikayətlər</Link></GameRow>
    </> : <p className="game-inset">Bu bölmə yalnız administrator üçündür.</p>}
  </GameShell>;
}

function RoomModerators() {
  const cache = useQueryClient(); const [login, setLogin] = useState("");
  const { data: staff } = useQuery(staffListQuery);
  const change = useMutation({
    mutationFn: async (input: { login: string; grant: boolean }) => {
      const { error } = await supabase.rpc("admin_set_room_moderator", { _login: input.login, _grant: input.grant });
      if (error) throw new Error(error.message);
      return input.grant;
    },
    onSuccess: async () => { setLogin(""); await cache.invalidateQueries({ queryKey: ["staff-list"] }); },
  });
  return <>
    <form className="game-inset game-admin-form" onSubmit={e => { e.preventDefault(); if (change.isPending || !login.trim()) return; change.mutate({ login, grant: true }); }}>
      <label>Oyunçunun niki<input className="wap-input" required maxLength={30} value={login} onChange={e => setLogin(e.target.value)} /></label>
      <Button variant="wap" type="submit" disabled={change.isPending}>{change.isPending ? "Gözləyin..." : "Rütbə ver"}</Button>
      {change.isError && <p role="alert">{change.error.message}</p>}
      {change.isSuccess && <p role="status">{change.data ? "Otaq Nəzarətçisi rütbəsi verildi" : "Rütbə geri alındı"}</p>}
    </form>
    {(staff ?? []).filter(s => s.role === ROOM_MODERATOR).map(s => <div className="game-online-player" key={s.id}><PlayerName player={s} /> (Otaq Nəzarətçisi) <Button variant="ghost" className="game-text-link" disabled={change.isPending} onClick={() => { if (window.confirm(`${s.login} adlı oyunçudan rütbə geri alınsın?`)) change.mutate({ login: s.login, grant: false }); }}>[Rütbəni al]</Button></div>)}
  </>;
}

function AnnouncementForm() {
  const cache = useQueryClient(); const [body, setBody] = useState("");
  const { data: current } = useQuery({
    queryKey: ["announcement-admin"], staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("game_announcements").select("id, body, created_at").eq("active", true).order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (error) throw new Error(error.message);
      return data;
    },
  });
  const save = useMutation({
    mutationFn: async (text: string) => { await adminSetAnnouncement(text); return text !== ""; },
    onSuccess: async () => { setBody(""); await Promise.all([cache.invalidateQueries({ queryKey: ["announcement-admin"] }), cache.invalidateQueries({ queryKey: ["announcement"] })]); },
  });
  return <>
    <form className="game-inset game-admin-form" onSubmit={e => { e.preventDefault(); const text = cleanAnnouncement(body); if (save.isPending || !text) return; save.mutate(text); }}>
      <label>Elanın mətni<textarea className="wap-input" required rows={5} maxLength={ANNOUNCEMENT_MAX} value={body} onChange={e => setBody(e.target.value)} /></label>
      <Button variant="wap" type="submit" disabled={save.isPending}>{save.isPending ? "Gözləyin..." : "Hamıya göndər"}</Button>
      {save.isError && <p role="alert">{save.error.message}</p>}
      {save.isSuccess && <p role="status">{save.data ? "Elan hamıya göndərildi" : "Elan silindi"}</p>}
    </form>
    {current && <section className="yolka-notice" aria-label="Hazırkı elan">
      <img src={announcementZombie} alt="" width={74} height={80} />
      <p className="announcement-body">{current.body}</p>
      <Button variant="ghost" className="game-text-link yolka-notice-read" disabled={save.isPending} onClick={() => { if (window.confirm("Hazırkı elan hamıdan silinsin?")) save.mutate(""); }}>[Elanı sil]</Button>
    </section>}
  </>;
}
