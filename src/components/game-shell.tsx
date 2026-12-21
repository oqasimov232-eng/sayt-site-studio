import { AppInstall } from "@/components/app-install";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import letterIcon from "@/assets/mektub_1.png.asset.json";
import systemIcon from "@/assets/mektub-blue.png.asset.json";
import { Button } from "@/components/ui/button";
import { DragonChestGate } from "@/components/dragon-chest-gate";
import { WapLogo } from "@/components/wap";
import { getBrowserKey } from "@/lib/browser-entry";
import { supabase } from "@/integrations/supabase/client";
import { profileQuery, systemUnreadQuery } from "@/lib/game-data";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { gameAssets } from "@/lib/game-assets";
import { levelPercent } from "@/lib/level";
import { mailUnreadQuery } from "@/lib/mail-data";
import { VipPlayersProvider } from "./player-name";
import { useZombieDeparture } from "./zombie-access-guard";
import { usePvpHomeRoom, usePvpNotices } from "./pvp-access-guard";
import { useGroupHomeRoom, useGroupNotices } from "./group-access-guard";
import { gameHome } from "@/lib/game-home";
import { bakuClock } from "@/lib/game-time";
import { LanguageSwitch, useT } from "@/lib/i18n";
import { DragonInvitations } from "./dragon-invitations";
import { activityKey } from "@/lib/player-activity";
import { dragonBackgroundInterval } from "@/lib/dragon-refresh";
import { GameRouteWarmup } from "./game-route-warmup";
import { MobConfirmation } from "./mob-confirmation";

export function GameShell({ userId, children, locked = false, bare = false, dragonReturn = null, battleRoom = null }: { battleRoom?: string | null; dragonReturn?: string | null; userId: string; children: ReactNode; locked?: boolean; bare?: boolean }) {
  const { data: p } = useSuspenseQuery(profileQuery(userId));
  const { pathname } = useLocation();
  const pvpHomeRoom = usePvpHomeRoom();
  const groupHomeRoom = useGroupHomeRoom();
  const home = gameHome(battleRoom ?? pvpHomeRoom, groupHomeRoom);
  const systemOptions = systemUnreadQuery(userId);
  const mailOptions = mailUnreadQuery(userId);
  const { data: unreadNow } = useQuery({ ...systemOptions, refetchInterval: dragonBackgroundInterval(pathname, 30_000) });
  const { data: mailNow } = useQuery({ ...mailOptions, refetchInterval: dragonBackgroundInterval(pathname, 20_000) });
  const unread = unreadNow ?? 0, mailUnread = mailNow ?? 0;
  const cache = useQueryClient();
  const quiet = locked || pathname.startsWith("/castles/dragon/room/");
  // Badges follow navigation and real taps (never an idle timer): two image-free counts, skipped while still fresh.
  useEffect(() => {
    if (quiet) return;
    const check = (age: number) => {
      void cache.fetchQuery({ ...systemUnreadQuery(userId), staleTime: age }).catch(() => {});
      void cache.fetchQuery({ ...mailUnreadQuery(userId), staleTime: age }).catch(() => {});
    };
    check(5_000);
    const onInput = () => check(15_000);
    document.addEventListener("pointerdown", onInput, { passive: true });
    return () => document.removeEventListener("pointerdown", onInput);
  }, [cache, userId, pathname, quiet]);
  // A rising count means the cached list is missing the new letter: mark it stale so it opens complete.
  const seen = useRef<{ mail?: number; sys?: number }>({});
  useEffect(() => {
    const last = seen.current;
    if (mailNow !== undefined) {
      if (last.mail !== undefined && mailNow > last.mail) void cache.invalidateQueries({ predicate: q => q.queryKey[0] === "mail" && q.queryKey[1] === userId && q.queryKey[2] !== "unread" });
      last.mail = mailNow;
    }
    if (unreadNow !== undefined) {
      if (last.sys !== undefined && unreadNow > last.sys) void cache.invalidateQueries({ queryKey: ["sysmsg", userId, "page"] });
      last.sys = unreadNow;
    }
  }, [cache, userId, mailNow, unreadNow]);
  const [time, setTime] = useState("");
  const navigate = useNavigate();
  const departure = useZombieDeparture();
  const t = useT();
  const pvpNotices = usePvpNotices(); const groupNotices = useGroupNotices(); const notices = <>{pvpNotices}{groupNotices}<DragonInvitations userId={userId} /></>;
  const { data: serverTime } = useQuery<number>({ queryKey: ["game-heartbeat", userId], enabled: false });
  useEffect(() => {
    if (serverTime === undefined) return;
    const started = performance.now();
    const tick = () => setTime(bakuClock(serverTime + performance.now() - started));
    tick(); const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [serverTime]);
  return <VipPlayersProvider userId={userId}><GameRouteWarmup enabled={!locked && !bare && !dragonReturn && !pathname.startsWith("/castles/dragon/room/")} />{!locked && <DragonChestGate userId={userId} />}<div className="wap-shell game-shell">
    {!bare && <>{home.to !== "/game" || !locked ? <Link {...home} aria-label={home.to === "/game" ? "CLAN.AZ — Menu" : "CLAN.AZ — Döyüş otağı"} className="game-logo-link"><WapLogo /></Link> : <div className="game-logo-link"><WapLogo /></div>}
    <div className="wap-divider" />
    {notices}
     <div className="game-currency"><span><img src={gameAssets.coin} alt="Qızıl" /> {p.gold}</span> <span><img src={gameAssets.diamond} alt="Brilliant" /> {p.brilliant}</span> {locked ? <span><img src={gameAssets.energy} alt="Enerji" /> {p.energy}</span> : <Link to="/energy" className="game-energy-link" aria-label={`Enerji al (${p.energy})`}><img src={gameAssets.energy} alt="Enerji" /> {p.energy}</Link>}{!locked && unread > 0 && <Link to="/messages" className="game-mail-link" aria-label={`Sistem mesajı (${unread})`}><img src={systemIcon.url} alt="" width={16} height={16} /><span className="game-mail-count">+{unread}</span></Link>}{!locked && mailUnread > 0 && <Link to="/mail" className="game-mail-link" aria-label={`Yeni məktub (${mailUnread})`}><img src={letterIcon.url} alt="" width={16} height={16} /><span className="game-mail-count">+{mailUnread}</span></Link>}</div>
    <div className="game-exp"><span>{levelPercent(p.level, p.exp)}%</span><progress aria-label="Təcrübə" value={levelPercent(p.level, p.exp)} max={100} /></div></>}
    {bare && notices}
    <MobConfirmation userId={userId} required={p.mob_confirmation_due} />
    {children}
    {dragonReturn && <GameRow><Link to="/castles/dragon/room/$id" params={{ id: dragonReturn }}>Qalaya qayıt</Link></GameRow>}
    {!locked && !bare && !dragonReturn && <footer className="game-footer">
      <nav aria-label="Oyun keçidləri" className="game-footer-nav"><Link {...home}>{t("[Menu]")}</Link><Link to="/search" search={{}}>{t("[Axtarış]")}</Link><Link to="/forum" search={{}}>{t("[Forum]")}</Link><Link to="/settings" search={{}}>{t("[Qurğular]")}</Link></nav>
      <div className="game-footer-clock"><svg className="game-footer-clock-icon" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><circle cx="6" cy="6" r="5" fill="none" stroke="currentColor" strokeWidth="1.2" /><path d="M6 3.2 V6 L8.2 7.4" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" /></svg> {time}</div>
      <Button variant="ghost" className="game-exit" onClick={async () => { if (!await departure()) return; await Promise.allSettled([supabase.rpc("player_offline"), supabase.rpc("browser_entry_leave", { _key: getBrowserKey() })]); await supabase.auth.signOut({ scope: "local" }); localStorage.removeItem(activityKey(userId)); await navigate({ to: "/" }); }}>{t("Çıxış")} ({p.login})</Button>
      <AppInstall compact />
      <LanguageSwitch className="game-footer-language" />
      <div>Sciript name: Qanlı efsane(modern version)</div>
      <strong>© CLAN.AZ {new Date().getFullYear()}</strong>
      <div><Link to="/agreement" className="agreement-footer-link">Razılıq</Link></div>
    </footer>}
  </div></VipPlayersProvider>;
}
export function GameRow({ icon, children }: { icon?: string; children: ReactNode }) {
  return <div className="game-row">{icon && <img src={icon} alt="" />}{children}</div>;
}