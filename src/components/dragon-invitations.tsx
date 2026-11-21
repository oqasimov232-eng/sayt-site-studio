import { useState } from "react";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { combatInvitesQuery } from "@/lib/combat-invites";
import { dragonAction } from "@/lib/dragon.functions";
import { Button } from "./ui/button";
export function DragonInvitations({ userId }: { userId: string }) {
  const location = useLocation(); const cache = useQueryClient(); const navigate = useNavigate(); const action = useServerFn(dragonAction);
  const visible = !location.pathname.startsWith("/castles/dragon/room/");
  const { data: invites = [] } = useQuery({ ...combatInvitesQuery(userId, "dragon"), enabled: visible });
  const [busy, setBusy] = useState(""); const [error, setError] = useState("");
  if (!visible) return null;
  return <>{invites.filter(i => i.status === "pending").map(i => <div key={i.id} className="game-inset"><div>{i.login} sizi Dragon Castle — {i.group_name} qrupuna çağırır.</div>{(["accept", "decline"] as const).map(choice => <Button key={choice} variant="wap" disabled={!!busy} onClick={async () => {
    if (!i.group_id || busy) return; setBusy(i.id); setError("");
    try { const result = await action({ data: { action: choice, group: i.group_id } }); await cache.invalidateQueries({ queryKey: ["combat-invites", userId] }); if (result.group) { cache.setQueryData(["dragon-access", userId], result.group); await cache.invalidateQueries({ queryKey: ["dragon", userId] }); await navigate({ to: "/castles/dragon/room/$id", params: { id: result.group } }); } }
    catch (e) { setError(e instanceof Error ? e.message : "Dəvət cavablandırılmadı"); } finally { setBusy(""); }
  }}>{choice === "accept" ? "Qəbul et" : "İmtina et"}</Button>)}</div>)}{error && <p className="wap-error" role="alert">{error}</p>}</>;
}