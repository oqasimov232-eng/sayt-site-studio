import { statIcons as si } from "@/lib/stat-icons";

export const formatPresenceTime = (iso: string) => new Intl.DateTimeFormat("az-AZ", { timeZone: "Asia/Baku", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));

export function WarriorPresence({ online, lastSeen }: { online: boolean; lastSeen: string | null }) {
  return <div><img className="stat-icon" src={online ? si.online : si.offline} alt="" width={16} height={16} loading="lazy" /> <span className="game-stat">{online ? "Hal hazırda oyundadır" : `Son giriş: ${lastSeen ? formatPresenceTime(lastSeen) : "—"}`}</span></div>;
}