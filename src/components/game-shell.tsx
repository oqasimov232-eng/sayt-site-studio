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

export function GameShell({ userId, children }: { userId: string; children: ReactNode }) {
  const { data: p } = useSuspenseQuery(profileQuery(userId));
  const { data: msgs = [] } = useQuery(systemMessagesQuery(userId));
  const unread = msgs.filter(m => !m.is_read).length;
  const { data: mail = [] } = useQuery(mailQuery(userId));
  const mailUnread = mail.filter(m => m.recipient_id === userId && !m.is_read).length;
  const [time, setTime] = useState("");
  const navigate = useNavigate();
  const cache = useQueryClient();
  useEffect(() => {
    const beat = async () => {
      await supabase.rpc("player_heartbeat");
      cache.invalidateQueries({ queryKey: ["online"] });
      setTime(new Date().toLocaleTimeString("az-AZ", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Baku" }));
    };
    void beat(); const timer = setInterval(beat, 30000);
    return () => clearInterval(timer);
  }, [cache]);
  return <VipPlayersProvider><div className="wap-shell game-shell" onTouchStart={() => {}}>
    <Link to="/game" aria-label="CLAN.AZ — Menu" className="game-logo-link"><WapLogo /></Link>
    <div className="wap-divider" />
     <div className="game-currency"><span><img src={gameAssets.coin} alt="Qızıl" /> {p.gold}</span> <span><img src={gameAssets.diamond} alt="Brilliant" /> {p.brilliant}</span> <Link to="/energy" className="game-energy-link" aria-label={`Enerji al (${p.energy})`}><img src={gameAssets.energy} alt="Enerji" /> {p.energy}</Link>{unread > 0 && <Link to="/messages" className="game-mail-link" aria-label={`Sistem mesajı (${unread})`}><img src={systemIcon.url} alt="" width={16} height={16} /><span className="game-mail-count">+{unread}</span></Link>}{mailUnread > 0 && <Link to="/mail" className="game-mail-link" aria-label={`Yeni məktub (${mailUnread})`}><img src={letterIcon.url} alt="" width={16} height={16} /><span className="game-mail-count">+{mailUnread}</span></Link>}</div>
    <div className="game-exp"><span>{levelPercent(p.level, p.exp)}%</span><progress aria-label="Təcrübə" value={levelPercent(p.level, p.exp)} max={100} /></div>
    {children}
    <footer className="game-footer">
      <nav aria-label="Oyun keçidləri" className="game-footer-nav"><Link to="/game">[Menu]</Link><Link to="/search" search={{}}>[Axtarış]</Link><Link to="/forum" search={{}}>[Forum]</Link><Link to="/settings" search={{}}>[Qurğular]</Link></nav>
      <div className="game-footer-clock">◷ {time}</div>
      <Button variant="ghost" className="game-exit" onClick={async () => { const { data: zm } = await supabase.from("zombie_members").select("room_id").eq("user_id", p.id).eq("active", true).limit(1); if (zm?.length) { if (!window.confirm("Siz diger sehifelere kecmek ucun qrupu terk etmelisiz! Qrupu terk etmek isteyirsiz ?")) return; const { error } = await supabase.rpc("zombie_action", { _action: "leave", _room: zm[0]!.room_id }); if (error) return; } await supabase.rpc("player_offline"); await supabase.auth.signOut(); await navigate({ to: "/" }); }}>Çıxış ({p.login})</Button>
      <div className="game-footer-language">Türkce: <span className="underline">türkce</span></div>
      <div>Sciript name: Qanlı efsane(modern version)</div>
      <strong>© CLAN.AZ {new Date().getFullYear()}</strong>
    </footer>
  </div></VipPlayersProvider>;
}
export function GameRow({ icon, children }: { icon?: string; children: ReactNode }) {
  return <div className="game-row">{icon && <img src={icon} alt="" />}{children}</div>;
}