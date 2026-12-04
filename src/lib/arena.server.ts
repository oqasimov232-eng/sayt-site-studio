import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { MATCH_MS, TICK, arenaTourWinner, simulate, sortDeploys, type CardId, type Lane } from "@/lib/arena-sim";

/** Cards take effect one second after they are sent, so replaying this far ahead cannot miss one. */
const LOOKAHEAD_MS = 800;

/**
 * Replays a battle from its recorded cards and stores the winner. The players' browsers are never trusted
 * with the result. Returns false while the battle is still undecided.
 */
export async function settleArenaMatch(matchId: string, userId?: string) {
  const { data: m } = await supabaseAdmin.from("arena_matches").select("id,p1,p2,status,started_at,tournament_id").eq("id", matchId).maybeSingle();
  if (!m || m.status !== "active" || !m.started_at) return false;
  if (userId && !m.tournament_id && m.p1 !== userId && m.p2 !== userId) return false;
  const elapsed = Date.now() - new Date(m.started_at).getTime() + LOOKAHEAD_MS;
  if (elapsed <= 0) return false;
  const { data: rows } = await supabaseAdmin.from("arena_deploys").select("id,user_id,card,lane,at_ms,x,y").eq("match_id", matchId).order("id");
  const deploys = sortDeploys((rows ?? []).map((r) => ({ id: Number(r.id), side: r.user_id === m.p1 ? 0 as const : 1 as const, card: r.card as CardId, lane: r.lane as Lane, at: r.at_ms, x: r.x, y: r.y })));
  const end = simulate(deploys, Math.floor(Math.min(elapsed, MATCH_MS) / TICK));
  if (end.winner === null) return false;
  const winner = m.tournament_id ? arenaTourWinner(end.winner, m.id) : end.winner;
  const { error } = await supabaseAdmin.rpc("arena_settle", { _match: m.id, _winner: winner });
  return !error;
}
