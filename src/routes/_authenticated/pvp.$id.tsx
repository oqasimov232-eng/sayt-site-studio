import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { GameShell } from "@/components/game-shell";
import { PlayerName } from "@/components/player-name";
import { Button } from "@/components/ui/button";
import { profileQuery, gameHead } from "@/lib/game-data";
import { pvpQuery } from "@/lib/pvp-data";
import { pvpAction } from "@/lib/pvp.functions";

export const Route = createFileRoute("/_authenticated/pvp/$id")({
  loader: async ({ context,params }) => { await Promise.all([context.queryClient.ensureQueryData(profileQuery(context.user.id)),context.queryClient.ensureQueryData(pvpQuery(context.user.id,params.id))]); },
  head: () => gameHead("Oyunçulararası döyüş", "Canlı döyüş otağı, taktiki zərbələr və Rank nəticəsi."), component: Pvp,
});
function strike(line: string) { const match=line.match(/\d+\(krit\)/); if(!match || match.index===undefined) return line; return <>{line.slice(0,match.index)}<b className="game-battle-crit">{match[0]}</b>{line.slice(match.index+match[0].length)}</>; }
function Pvp() {
  const { user } = Route.useRouteContext(); const { id } = Route.useParams(); const cache = useQueryClient();
  const { data } = useSuspenseQuery(pvpQuery(user.id,id)); const b=data.battle; const own=data.members.find(m => m.user_id===user.id);
  const [attack,setAttack] = useState(0); const [defend,setDefend] = useState(0); const [busy,setBusy] = useState(false); const [message,setMessage] = useState(""); const [help,setHelp] = useState(false); const [elapsed,setElapsed] = useState(0);
  useEffect(() => { setElapsed(0); const timer=setInterval(() => setElapsed(v=>v+1000),1000); return () => clearInterval(timer); }, [data.server_now]);
  useEffect(() => { if(b?.status==="finished") { void cache.invalidateQueries({ queryKey:["profile",user.id] }); void cache.invalidateQueries({ queryKey:["pvp",user.id,"access"] }); } }, [b?.status,cache,user.id]);
  async function run(action: "hit" | "invite", target?: string) {
    if(!b) return; setBusy(true); setMessage("");
    try { await pvpAction({ data: { action,battle:id,...(target ? { target } : { attack,defend,round:b.round }) } }); await cache.invalidateQueries({ queryKey:["pvp"] }); if(action==="invite") setMessage("Kömək çağırışı göndərildi."); }
    catch(e) { setMessage(e instanceof Error ? e.message : "Əməliyyat alınmadı."); } finally { setBusy(false); }
  }
  if(!b || !own) return <GameShell userId={user.id}><p className="game-inset">Döyüş tapılmadı.</p></GameShell>;
  const active=b.status==="active"; const last=b.log[0]; const remaining=Math.max(0,Math.ceil((Date.parse(b.deadline)-Date.parse(data.server_now)-elapsed)/1000));
  return <GameShell userId={user.id} locked={active}><div className="wap-title">Döyüş otağı</div><div className="game-battle">
    {!active && <div className={b.winner===own.team ? "game-battle-win" : "game-battle-lose"}>{b.winner===null ? "Heç-heçə" : b.winner===own.team ? "Qələbə!" : "Məğlubiyyət"}</div>}
    {[0,1].map(team => <div key={team} className="w-full">{team===1 && <div className="game-battle-vs">vs</div>}{data.members.filter(m=>m.team===team).map(m=><div key={m.user_id}><div className="game-battle-box"><PlayerName player={{ id:m.user_id,login:m.login,side:m.side }}>{m.login}</PlayerName> [{m.level}]</div><div className="game-result-health"><span>Can:</span><span className="game-result-meter"><progress aria-label={`${m.login} can`} value={m.hp} max={m.max_hp} /><span>{m.hp}/{m.max_hp}</span></span></div></div>)}</div>)}
    {last?.lines.map((line,index)=><div className="game-battle-last" key={index}>{strike(line)}</div>)}
    {active ? <><div className="game-battle-round">Raund: {b.round} — {remaining} san.</div>{own.hp>0 && own.attack===null ? <><label htmlFor="pvp-attack">Hücum:</label><select id="pvp-attack" className="game-battle-select" value={attack} onChange={e=>setAttack(Number(e.target.value))}>{["Başdan","Sinədən","Gövdədən","Ayaqdan"].map((name,i)=><option value={i} key={name}>{name}</option>)}</select><label htmlFor="pvp-defend">Müdafiə:</label><select id="pvp-defend" className="game-battle-select" value={defend} onChange={e=>setDefend(Number(e.target.value))}>{["Baş və Sinə","Sinə və Gövdə","Gövdə və Ayaq","Ayaq və Baş"].map((name,i)=><option value={i} key={name}>{name}</option>)}</select><Button className="game-mob-attack" disabled={busy} onClick={()=>run("hit")}>Vur</Button></> : <p>{own.hp<=0 ? "Komandanızın döyüşü davam edir." : "Rəqibin seçimi gözlənilir…"}</p>}
    {own.hp>0 && <><Button variant="ghost" className="game-text-link" onClick={()=>setHelp(v=>!v)}>[Kömək çağır]</Button>{help && <div>{data.candidates.length===0 ? <p>Uyğun köməkçi yoxdur.</p> : data.candidates.map(c=><div key={c.id}><PlayerName player={c} /> <Button variant="ghost" className="game-text-link" disabled={busy} onClick={()=>run("invite",c.id)}>[Çağır]</Button></div>)}</div>}</>}
    </> : <><p>Qazanılan Rank: <b className="game-stat">+{b.winner===own.team ? b.rank_reward : 0}</b></p><Link to="/warrior">Döyüşçüm</Link><Link to="/game">Menu</Link></>}
    {message && <p role="status" className="game-inset">{message}</p>}
  </div></GameShell>;
}