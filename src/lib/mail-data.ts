import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { readGameTime } from "./game-time.functions";
import { playerIsOnline } from "./game-time";

type Person = { id: string; login: string; level: number; side: string } | null;
export type MailRow = { id: string; sender_id: string; recipient_id: string; body: string; message_color?: string; created_at: string; is_read: boolean; read_at: string | null; sender: Person; recipient: Person };

const select = "id,sender_id,recipient_id,body,message_color,created_at,is_read,read_at,sender:profiles!player_mail_sender_id_fkey(id,login,level,side),recipient:profiles!player_mail_recipient_id_fkey(id,login,level,side)";

export const mailUnreadQuery = (me: string) => queryOptions({
  queryKey: ["mail", me, "unread"], staleTime: 20_000, refetchInterval: 20_000,
  queryFn: async () => {
    const { count, error } = await supabase.from("player_mail").select("id", { count: "exact", head: true }).eq("recipient_id", me).eq("is_read", false);
    if (error) throw error;
    return count ?? 0;
  },
});

export const mailQuery = (me: string) => queryOptions({
  queryKey: ["mail", me], refetchInterval: 20000,
  queryFn: async () => {
    const { data, error } = await supabase.from("player_mail").select(select).or(`sender_id.eq.${me},recipient_id.eq.${me}`).order("created_at", { ascending: false }).limit(500);
    if (error) throw error;
    return (data ?? []) as unknown as MailRow[];
  },
});

export type Dialog = { other: NonNullable<Person>; last: MailRow; unread: number };
/** Groups messages into one dialog per other player, newest first. */
export function dialogs(rows: MailRow[], me: string): Dialog[] {
  const map = new Map<string, Dialog>();
  for (const m of rows) {
    const other = m.sender_id === me ? m.recipient : m.sender;
    if (!other) continue;
    const d = map.get(other.id) ?? { other, last: m, unread: 0 };
    if (m.recipient_id === me && !m.is_read) d.unread++;
    map.set(other.id, d);
  }
  return [...map.values()];
}

export const presenceQuery = (id: string) => queryOptions({
  queryKey: ["mail-online", id], refetchInterval: 30000,
  queryFn: async () => {
    const now = await readGameTime();
    const { data, error } = await supabase.from("player_presence").select("last_seen").eq("user_id", id).maybeSingle();
    if (error) throw error;
    return playerIsOnline(data?.last_seen ?? null, now);
  },
});

const bakuDay = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Baku" });
export const mailTime = (iso: string) => new Date(iso).toLocaleTimeString("az-AZ", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Baku", hourCycle: "h23" });
export function mailStamp(iso: string) {
  const d = new Date(iso);
  if (bakuDay(d) === bakuDay(new Date())) return `(Bugün |${mailTime(iso)})`;
  const [y, m, day] = bakuDay(d).split("-");
  return `${day}.${m}.${y?.slice(2)} |${mailTime(iso)}`;
}
