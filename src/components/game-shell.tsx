import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import letterIcon from "@/assets/mektub_1.png.asset.json";
import systemIcon from "@/assets/mektub-blue.png.asset.json";
import { Button } from "@/components/ui/button";
import { WapLogo } from "@/components/wap";
import { supabase } from "@/integrations/supabase/client";
import { profileQuery, systemMessagesQuery } from "@/lib/game-data";
import { useQuery } from "@tanstack/react-query";
import { gameAssets } from "@/lib/game-assets";
import { levelPercent } from "@/lib/level";
import { mailQuery } from "@/lib/mail-data";
import { VipPlayersProvider } from "./player-name";
import { useZombieDeparture } from "./zombie-access-guard";
import { gameHeartbeat } from "@/lib/game-time.functions";
import { bakuClock } from "@/lib/game-time";
import { useServerFn } from "@tanstack/react-start";
import { LanguageSwitch, useT } from "@/lib/i18n";

export function GameShell({ userId, children, locked = false }: { userId: string; children: ReactNode; locked?: boolean }) {
  const { data: p } = useSuspenseQuery(profileQuery(userId));
  const { data: msgs = [] } = useQuery(systemMessagesQuery(userId));
  const unread = msgs.filter(m => !m.is_read).length;
  const { data: mail = [] } = useQuery(mailQuery(userId));
  const mailUnread = mail.filter(m => m.recipient_id === userId && !m.is_read).length;
  const [time, setTime] = useState("");
  const navigate = useNavigate();
  const cache = useQueryClient();
  const departure = useZombieDeparture();
  const t = useT();
  const heartbeat = useServerFn(gameHeartbeat);
  useEffect(() => {
    const beat = async () => {
      try {
        const now = await cache.fetchQuery({ queryKey: ["game-heartbeat", userId], queryFn: () => heartbeat(), staleTime: 20_000 });
        setTime(bakuClock(now));
        void cache.invalidateQueries({ queryKey: ["online"] });
        void cache.invalidateQueries({ queryKey: ["presence", userId] });
        void cache.invalidateQueries({ queryKey: ["mail-online", userId] });
      } catch { setTime("—"); }
    };
    const resume = () => { if (document.visibilityState === "visible") void beat(); };
    document.addEventListener("visibilitychange", resume);
    void beat(); const timer = setInterval(beat, 30000);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", resume); };
  }, [cache, heartbeat, userId]);
  return <VipPlayersProvider><div className="wap-shell game-shell" onTouchStart={() => {}}>
    {locked ? <div className="game-logo-link"><WapLogo /></div> : <Link to="/game" aria-label="CLAN.AZ — Menu" className="game-logo-link"><WapLogo /></Link>}
    <div className="wap-divider" />
     <div className="game-currency"><span><img src={gameAssets.coin} alt="Qızıl" /> {p.gold}</span> <span><img src={gameAssets.diamond} alt="Brilliant" /> {p.brilliant}</span> {locked ? <span><img src={gameAssets.energy} alt="Enerji" /> {p.energy}</span> : <Link to="/energy" className="game-energy-link" aria-label={`Enerji al (${p.energy})`}><img src={gameAssets.energy} alt="Enerji" /> {p.energy}</Link>}{!locked && unread > 0 && <Link to="/messages" className="game-mail-link" aria-label={`Sistem mesajı (${unread})`}><img src={systemIcon.url} alt="" width={16} height={16} /><span className="game-mail-count">+{unread}</span></Link>}{!locked && mailUnread > 0 && <Link to="/mail" className="game-mail-link" aria-label={`Yeni məktub (${mailUnread})`}><img src={letterIcon.url} alt="" width={16} height={16} /><span className="game-mail-count">+{mailUnread}</span></Link>}</div>
    <div className="game-exp"><span>{levelPercent(p.level, p.exp)}%</span><progress aria-label="Təcrübə" value={levelPercent(p.level, p.exp)} max={100} /></div>
    {children}
    {!locked && <footer className="game-footer">
      <nav aria-label="Oyun keçidləri" className="game-footer-nav"><Link to="/game">{t("[Menu]")}</Link><Link to="/search" search={{}}>{t("[Axtarış]")}</Link><Link to="/forum" search={{}}>{t("[Forum]")}</Link><Link to="/settings" search={{}}>{t("[Qurğular]")}</Link></nav>
      <div className="game-footer-clock">◷ {time}</div>
      <Button variant="ghost" className="game-exit" onClick={async () => { if (!await departure()) return; await supabase.rpc("player_offline"); await supabase.auth.signOut(); await navigate({ to: "/" }); }}>{t("Çıxış")} ({p.login})</Button>
      <LanguageSwitch className="game-footer-language" />
      <div>Sciript name: Qanlı efsane(modern version)</div>
      <strong>© CLAN.AZ {new Date().getFullYear()}</strong>
    </footer>}
  </div></VipPlayersProvider>;
}
export function GameRow({ icon, children }: { icon?: string; children: ReactNode }) {
  return <div className="game-row">{icon && <img src={icon} alt="" />}{children}</div>;
}