import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "./ui/button";

type Msg = { id: number; body: string; profiles: { login: string } | null };
// Waiting-room chat; refreshed with the room page and after sending.
export function GroupChat({ room }: { room: string }) {
  const cache = useQueryClient(); const key = ["group-chat", room];
  const { data = [] } = useQuery({ queryKey: key, queryFn: async () => { const { data, error } = await supabase.from("group_chat" as never).select("id,body,profiles(login)").eq("room_id", room).order("created_at", { ascending: false }).limit(30); if (error) throw error; return data as unknown as Msg[]; }, refetchInterval: 5000 });
  const [text, setText] = useState(""); const [busy, setBusy] = useState(false);
  async function send(e: React.FormEvent) {
    e.preventDefault(); const body = text.trim(); if (!body || busy) return; setBusy(true);
    const { data: u } = await supabase.auth.getSession();
    const { error } = await supabase.from("group_chat" as never).insert({ room_id: room, user_id: u.session?.user.id, body } as never);
    setBusy(false); if (!error) { setText(""); void cache.invalidateQueries({ queryKey: key }); }
  }
  return <div className="group-chat"><form onSubmit={send}><input maxLength={300} value={text} onChange={e => setText(e.target.value)} /> <Button variant="wap" disabled={busy}>Yaz</Button></form>
    {data.map(m => <div key={m.id}><b>{m.profiles?.login}</b>: {m.body}</div>)}</div>;
}
