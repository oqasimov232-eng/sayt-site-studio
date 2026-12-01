import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { GameShell, GameRow } from "@/components/game-shell";
import { gameHead, profileQuery } from "@/lib/game-data";
import { gameAssets as a } from "@/lib/game-assets";
import { isAdminQuery } from "@/lib/items-data";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { readPlayerAccess } from "@/lib/player-access.functions";
import { adminSetPassword } from "@/lib/admin-password.functions";
import type { AccessReport } from "@/lib/access-metadata";
import { adminGameBan, adminBanAndRelease, readGameBan } from "@/lib/game-ban.functions";

export const Route = createFileRoute("/_authenticated/admin-players")({
  staticData: { sitemap: false },
  loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)), context.queryClient.ensureQueryData(isAdminQuery(context.user.id))]); },
  head: () => gameHead("Oyunçu redaktə", "Oyunçunun qızıl, brilyant, təcrübə və levelini dəyiş."), component: AdminPlayers,
});

type F = { gold: string; brilliant: string; exp: string; level: string };

function AdminPlayers() {
  const { user } = Route.useRouteContext();
  const { data: isAdmin } = useSuspenseQuery(isAdminQuery(user.id));
  const qc = useQueryClient();
  const [login, setLogin] = useState("");
  const [f, setF] = useState<F | null>(null);
  const [msg, setMsg] = useState("");
  const readAccess = useServerFn(readPlayerAccess);
  const [access, setAccess] = useState<AccessReport | null>(null);
  const [accessError, setAccessError] = useState("");
  const [busy, setBusy] = useState(false);
  const setPass = useServerFn(adminSetPassword);
  const [pid, setPid] = useState("");
  const [pass, setPassVal] = useState("");
  const [passMsg, setPassMsg] = useState("");
  const banAction = useServerFn(adminGameBan);
  const banAndRelease = useServerFn(adminBanAndRelease);
  const getBan = useServerFn(readGameBan);
  const [banned, setBanned] = useState(false);
  const [banReady, setBanReady] = useState(false);
  const [banIp, setBanIp] = useState(false);
  const [banDevice, setBanDevice] = useState(true);
  const [banReason, setBanReason] = useState("");
  const [banMessage, setBanMessage] = useState("");
  async function banAndDelete(player: string, nickname: string) {
    if (busy) return;
    if (!window.confirm(`${nickname} IP/brauzer üzrə ban edilsin və ləqəbi silinsin?\nEyni IP-dəki digər oyunçular da bloklana bilər. Ləqəb başqa hesab üçün açılacaq; ban açılanda köhnə ad bərpa olunmur.`)) return;
    setBusy(true); setBanMessage("");
    try {
      const result = await banAndRelease({ data: { player } });
      if (player === pid) { setBanned(true); setLogin(result.login); }
      setAccess(current => current ? { ...current, matches: current.matches.map(match => match.id === player ? { ...match, login: result.login } : match) } : current);
      setBanMessage(`${nickname}: IP/brauzer qadağası tətbiq edildi, ləqəb silindi.`);
      void qc.invalidateQueries({ queryKey: ["profile", player] });
    } catch (e) { setBanMessage(e instanceof Error ? e.message : "Əməliyyat tamamlanmadı"); }
    finally { setBusy(false); }
  }
  async function changeBan(revoke: boolean) {
    if (busy || !banReady) return;
    if (!revoke && banReason.trim().length < 3) return setBanMessage("Səbəb ən azı 3 simvol olmalıdır");
    if (!window.confirm(revoke ? `${login} üçün qadağa açılsın?` : `${login} oyundan qadağan edilsin?${banIp ? "\nEyni IP-dəki digər oyunçular da bloklana bilər." : ""}`)) return;
    setBusy(true); setBanMessage("");
    try {
      await banAction({ data: { player: pid, ip: banIp, device: banDevice, reason: banReason.trim() || "Qadağa açılır", revoke } });
      setBanned(!revoke); setBanMessage(revoke ? "Qadağa açıldı" : "Oyun qadağası tətbiq edildi");
    } catch (e) { setBanMessage(e instanceof Error ? e.message : "Qadağa dəyişdirilmədi"); }
    finally { setBusy(false); }
  }
  async function changePass() {
    setPassMsg("");
    if (pass.length < 6) return setPassMsg("Parol ən azı 6 simvol olmalıdır");
    try { await setPass({ data: { player: pid, password: pass } }); setPassMsg("Parol dəyişdirildi, oyunçu bütün cihazlardan çıxarıldı"); setPassVal(""); }
    catch (e) { setPassMsg(e instanceof Error ? e.message : "Parol dəyişdirilmədi"); }
  }
  const date = (value: string) => new Intl.DateTimeFormat("az-AZ", { timeZone: "Asia/Baku", dateStyle: "short", timeStyle: "short" }).format(new Date(value));

  async function find() {
    if (busy) return;
    setMsg(""); setF(null); setAccess(null); setAccessError(""); setBusy(true); setBanReady(false); setBanMessage(""); setBanReason("");
    try {
    const { data } = await supabase.from("profiles").select("id,login,gold,brilliant,exp,level").ilike("login", login.trim().replace(/[%_]/g, "\\$&")).maybeSingle();
    if (!data) return setMsg("Oyunçu tapılmadı");
    setPid(data.id); setPassMsg(""); setLogin(data.login); setF({ gold: String(data.gold), brilliant: String(data.brilliant), exp: String(data.exp), level: String(data.level) });
    try {
      const [report, ban] = await Promise.all([readAccess({ data: { player: data.id } }), getBan({ data: { player: data.id } })]);
      setAccess(report); setBanned(!!ban); setBanReady(true); setBanReason(ban?.reason ?? "");
    }
    catch { setAccessError("Giriş məlumatları açılmadı. Yenidən yoxlayın."); }
    } catch { setMsg("Oyunçu məlumatları açılmadı"); }
    finally { setBusy(false); }
  }
  async function save() {
    if (!f) return;
    const { error } = await supabase.rpc("admin_set_player", { _login: login, _gold: Number(f.gold) || 0, _brilliant: Number(f.brilliant) || 0, _exp: Number(f.exp) || 0, _level: Math.max(1, Number(f.level) || 1) });
    setMsg(error ? error.message : "Yadda saxlandı");
    if (!error) qc.invalidateQueries();
  }
  const fields: [keyof F, string][] = [["gold", "Qızıl"], ["brilliant", "Brilyant"], ["exp", "Təcrübə"], ["level", "Level"]];

  return <GameShell userId={user.id}>
    <GameRow icon={a.admin}><strong>Oyunçu redaktə et</strong></GameRow><div className="wap-divider" />
    {isAdmin ? <div className="game-inset">
      <p>Ləqəb:<br /><input className="wap-input" value={login} onChange={(e) => setLogin(e.target.value)} /><br /><Button variant="wap" disabled={busy} onClick={find}>Tap</Button></p>
      {f && <>
        <GameRow><strong>{login}</strong><br /><Button variant="wap" disabled={busy || !banReady} onClick={() => banAndDelete(pid, login)}>IP/brauzerdən ban et və ləqəbi sil</Button></GameRow>
        <section aria-label="Oyun qadağası">
          <GameRow><strong>Oyun qadağası{banned ? " · Aktiv" : ""}</strong></GameRow>
          <p><label><input type="checkbox" checked={banIp} onChange={e => setBanIp(e.target.checked)} /> IP-ni də qadağan et</label><br />
          <label><input type="checkbox" checked={banDevice} onChange={e => setBanDevice(e.target.checked)} /> Brauzer qeydini də qadağan et</label></p>
          <p><label>Səbəb:<br /><input className="wap-input" maxLength={200} value={banReason} onChange={e => setBanReason(e.target.value)} /></label></p>
          <Button variant="wap" disabled={busy || !banReady} onClick={() => changeBan(false)}>Oyundan ban et</Button>{" "}
          {banned && <Button variant="wap" disabled={busy || !banReady} onClick={() => changeBan(true)}>Banı aç</Button>}
          {banMessage && <p role="status">{banMessage}</p>}
        </section>
        {access && <section aria-label="Giriş və uyğun niklər">
          <GameRow><strong>Son girişlər · 30 gün</strong></GameRow>
          {access.records.length === 0 && <p>Hələ giriş qeydi yoxdur; məlumatlar bu yenilikdən sonrakı girişlərdə toplanır.</p>}
          {access.records.map((record, i) => <div className="game-row" key={i}>
            <div>IP: {record.ip ?? "Müəyyən edilmədi"}</div>
            <div>Cihaz: {record.device}</div>
            <div>İlk: {date(record.first_seen)}</div><div>Son: {date(record.last_seen)}</div>
          </div>)}
          <GameRow><strong>Uyğun gələn digər niklər</strong></GameRow>
          {access.matches.length === 0 && <p>Uyğun nik tapılmadı.</p>}
          {access.matches.map(match => <div className="game-row" key={match.id}>
            <Link to="/warrior" search={{ id: match.id }}>{match.login}</Link>
            <div><Button variant="wap" disabled={busy || !banReady} onClick={() => banAndDelete(match.id, match.login)}>IP/brauzerdən ban et və ləqəbi sil</Button></div>
            <div>{[match.same_device && "Eyni brauzer qeydi", match.same_ip && "Eyni IP"].filter(Boolean).join(" · ")}</div>
            <div>Son: {date(match.last_seen)}</div>
          </div>)}
          <p>Uyğunluq eyni şəxs olduğunu sübut etmir. Ortaq internet və cihaz ola bilər; telefon modeli həmişə müəyyən edilmir.</p>
        </section>}
        {accessError && <p role="status">{accessError}</p>}
        {fields.map(([k, l]) => <p key={k}>{l}:<br /><input className="wap-input" inputMode="numeric" value={f[k]} onFocus={(e) => e.target.select()} onChange={(e) => setF({ ...f, [k]: e.target.value.replace(/\D/g, "") })} /></p>)}
        <Button variant="wap" onClick={save}>Yadda saxla</Button>
        <p>Yeni parol:<br /><input className="wap-input" value={pass} onChange={(e) => setPassVal(e.target.value)} /></p>
        <Button variant="wap" onClick={changePass}>Parolu dəyiş</Button>
        {passMsg && <p role="status">{passMsg}</p>}
      </>}
      {msg && <p>{msg}</p>}
    </div> : <p className="game-inset">Bu bölmə yalnız administrator üçündür.</p>}
  </GameShell>;
}
