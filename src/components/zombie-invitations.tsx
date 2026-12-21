import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { zombieQuery } from "@/lib/zombie-data";
import { zombieAction } from "@/lib/zombie.functions";
import { PlayerName } from "./player-name";
import { Button } from "./ui/button";
export function ZombieInvitations({ userId }: { userId: string }) {
  const { data } = useQuery(zombieQuery(userId)); const action = useServerFn(zombieAction); const cache = useQueryClient(); const navigate = useNavigate();
  const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  async function answer(room: string, accept: boolean) {
    setBusy(true); setError("");
    try { const result = await action({ data: { action: accept ? "accept" : "decline", room } }); await cache.invalidateQueries({ queryKey: ["zombie", userId] }); if (accept && result.room) await navigate({ to: "/castles/zombie/room/$id", params: { id: result.room } }); }
    catch (e) { setError(e instanceof Error ? e.message : "Dəvət açılmadı."); } finally { setBusy(false); }
  }
  return <>{data?.invites.filter(i => data.rooms.some(r => r.id === i.room_id && r.status === "waiting")).map(i => <div className="game-flash" key={i.id}><b>[Zombi Qalası]</b><br /><PlayerName player={i.profiles} /> sizi {data.rooms.find(r => r.id === i.room_id)?.name} otağına çağırır.<br /><Button variant="ghost" className="game-text-link" disabled={busy} onClick={() => answer(i.room_id, true)}>[Qəbul et]</Button> <Button variant="ghost" className="game-text-link" disabled={busy} onClick={() => answer(i.room_id, false)}>[İmtina et]</Button></div>)}{error && <p role="status" className="game-flash">{error}</p>}</>;
}