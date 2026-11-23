import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import letterIcon from "@/assets/mektub_1.png.asset.json";
import systemIcon from "@/assets/mektub-blue.png.asset.json";
import { Button } from "@/components/ui/button";
import { WapLogo } from "@/components/wap";
import { supabase } from "@/integrations/supabase/client";
import { profileQuery, systemUnreadQuery } from "@/lib/game-data";
import { useQuery } from "@tanstack/react-query";
import { gameAssets } from "@/lib/game-assets";
import { levelPercent } from "@/lib/level";
import { mailUnreadQuery } from "@/lib/mail-data";
import { VipPlayersProvider } from "./player-name";
import { useZombieDeparture } from "./zombie-access-guard";
import { usePvpNotices } from "./pvp-access-guard";
import { useGroupNotices } from "./group-access-guard";
import { bakuClock } from "@/lib/game-time";
import { LanguageSwitch, useT } from "@/lib/i18n";
import { DragonInvitations } from "./dragon-invitations";
import { activityKey } from "@/lib/player-activity";
import { dragonBackgroundInterval } from "@/lib/dragon-refresh";
import { GameRouteWarmup } from "./game-route-warmup";

export function GameShell({ userId, children, locked = false, bare = false, dragonReturn = null }: { dragonReturn?: string | null; userId: string; children: ReactNode; locked?: boolean; bare?: boolean }) {
  const { data: p } = useSuspenseQuery(profileQuery(userId));
  const { pathname } = useLocation();
  const systemOptions = systemUnreadQuery(userId);
  const mailOptions = mailUnreadQuery(userId);
  const { data: unread = 0 } = useQuery({ ...systemOptions, refetchInterval: dragonBackgroundInterval(pathname, 30_000) });
  const { data: mailUnread = 0 } = useQuery({ ...mailOptions, refetchInterval: dragonBackgroundInterval(pathname, 20_000) });
  const qc = useQueryClient();
  useEffect(() => {
    if (pathname.startsWith("/castles/dragon/room/")) return;
    const w = window as unknown as { __shellRefresh?: number }; const now = Date.now();
    if (w.__shellRefresh && now - w.__shellRefresh < 15_000) return; w.__shellRefresh = now;
    const o = { cancelRefetch: false } as const;
    void qc.invalidateQueries({ queryKey: ["profile", userId] }), o).catch(() => {});
    void qc.invalidateQueries({ queryKey: ["owned", userId, "count"] }), o).catch(() => {});
    void qc.invalidateQueries({ queryKey: ["consumables-owned", userId, "stones-count"] }), o).catch(() => {});
  }, [pathname, userId, qc]);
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
  return <VipPlayersProvider><GameRouteWarmup enabled={!locked && !bare && !dragonReturn && !pathname.startsWith("/castles/dragon/room/")} /><div className="wap-shell game-shell">
    {!bare && <>{locked ? <div className="game-logo-link"><WapLogo /></div> : <Link to="/game" aria-label="CLAN.AZ — Menu" className="game-logo-link"><WapLogo /></Link>}
    <div className="wap-divider" />
    {notices}
     <div className="game-currency"><span><img src={gameAssets.coin} alt="Qızıl" /> {p.gold}</span> <span><img src={gameAssets.diamond} alt="Brilliant" /> {p.brilliant}</span> {locked ? <span><img src={gameAssets.energy} alt="Enerji" /> {p.energy}</span> : <Link to="/energy" className="game-energy-link" aria-label={`Enerji al (${p.energy})`}><img src={gameAssets.energy} alt="Enerji" /> {p.energy}</Link>}{!locked && unread > 0 && <Link to="/messages" className="game-mail-link" aria-label={`Sistem mesajı (${unread})`}><img src={systemIcon.url} alt="" width={16} height={16} /><span className="game-mail-count">+{unread}</span></Link>}{!locked && mailUnread > 0 && <Link to="/mail" className="game-mail-link" aria-label={`Yeni məktub (${mailUnread})`}><img src={letterIcon.url} alt="" width={16} height={16} /><span className="game-mail-count">+{mailUnread}</span></Link>}</div>
    <div className="game-exp"><span>{levelPercent(p.level, p.exp)}%</span><progress aria-label="Təcrübə" value={levelPercent(p.level, p.exp)} max={100} /></div></>}
    {bare && notices}
    {children}
    {dragonReturn && <GameRow><Link to="/castles/dragon/room/$id" params={{ id: dragonReturn }}>Qalaya qayıt</Link></GameRow>}
    {!locked && !bare && !dragonReturn && <footer className="game-footer">
      <nav aria-label="Oyun keçidləri" className="game-footer-nav"><Link to="/game">{t("[Menu]")}</Link><Link to="/search" search={{}}>{t("[Axtarış]")}</Link><Link to="/forum" search={{}}>{t("[Forum]")}</Link><Link to="/settings" search={{}}>{t("[Qurğular]")}</Link></nav>
      <div className="game-footer-clock">◷ {time}</div>
      <Button variant="ghost" className="game-exit" onClick={async () => { if (!await departure()) return; await supabase.rpc("player_offline"); await supabase.auth.signOut(); localStorage.removeItem(activityKey(userId)); await navigate({ to: "/" }); }}>{t("Çıxış")} ({p.login})</Button>
      <LanguageSwitch className="game-footer-language" />
      <div>Sciript name: Qanlı efsane(modern version)</div>
      <strong>© CLAN.AZ {new Date().getFullYear()}</strong>
    </footer>}
  </div></VipPlayersProvider>;
}
export function GameRow({ icon, children }: { icon?: string; children: ReactNode }) {
  return <div className="game-row">{icon && <img src={icon} alt="" />}{children}</div>;
}