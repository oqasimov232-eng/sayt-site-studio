import { Link } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { GameShell } from "./game-shell";
import { PlayerName } from "./player-name";
import { SmileyText } from "./smiley-text";
import { Button } from "./ui/button";
import { pvpChatQuery, pvpQuery } from "@/lib/pvp-data";
import { pvpAction, sendPvpChat } from "@/lib/pvp.functions";
import type { PvpMember } from "@/lib/pvp-rules";

export function PvpStrikeLine({ line }: { line:string }) {
  const match=line.match(/\d+\(krit\)/); if(!match || match.index===undefined) return <>{line}</>;
  return <>{line.slice(0,match.index)}<b className="game-battle-crit">{match[0]}</b>{line.slice(match.index+match[0].length)}</>;
}
function Member({ player:p }: { player:PvpMember }) {
  return <div className="pvp-room-member"><PlayerName id={p.user_id} player={{login:p.login,side:p.side}}>{p.login}</PlayerName> [{p.level}] <span className="game-result-meter"><progress aria-label={`${p.login} can`} value={p.hp} max={p.max_hp}/><span>{p.hp}/{p.max_hp}</span></span></div>;
}
export function PvpRoom({ id,userId,view="room" }: { id:string;userId:string;view?:"room"|"strike"|"history"|"help" }) {
  const {data}=useSuspenseQuery(pvpQuery(userId,id)); const b=data.battle; const own=data.members.find(m=>m.user_id===userId); const cache=useQueryClient();
  const action=useServerFn(pvpAction); const send=useServerFn(sendPvpChat);
  const [attack,setAttack]=useState(0); const [defend,setDefend]=useState(0); const [busy,setBusy]=useState(false); const [message,setMessage]=useState(""); const [body,setBody]=useState(""); const [elapsed,setElapsed]=useState(0);
  const {data:chat}=useSuspenseQuery(pvpChatQuery(id));
  useEffect(()=>{setElapsed(0);const timer=setInterval(()=>setElapsed(v=>v+1000),1000);return()=>clearInterval(timer);},[data.server_now]);
  useEffect(()=>{if(b?.status==="finished"){void cache.invalidateQueries({queryKey:["profile",userId]});void cache.invalidateQueries({queryKey:["pvp",userId,"access"]});}},[b?.status,cache,userId]);
  async function run(target?:string){if(!b)return;setBusy(true);setMessage("");try{await action({data:{battle:id,action:target?"invite":"hit",...(target?{target}:{attack,defend,round:b.round})}});await cache.invalidateQueries({queryKey:["pvp"]});if(target)setMessage("Kömək çağırışı göndərildi.");}catch(e){setMessage(e instanceof Error?e.message:"Əməliyyat alınmadı.");}finally{setBusy(false);}}
  if(!b||!own)return <GameShell userId={userId}><p className="game-inset">Döyüş tapılmadı.</p></GameShell>;
  const active=b.status==="active"; const remaining=Math.max(0,Math.ceil((Date.parse(b.deadline)-Date.parse(data.server_now)-elapsed)/1000));
  return <GameShell userId={userId} locked={active}>
    <div className="wap-title">{view==="strike"?"Döyüş":view==="history"?"Oyunun gedişatı":view==="help"?"Kömək çağır":"Döyüş otağı"}</div>
    {view==="room" && active && <><div className="pvp-timer">Rəqibə zərbə atmaq üçün {remaining} saniyə vaxt qalıb. Döyüşə daxil olun</div><div className="pvp-center"><Link className="pvp-pill" to="/pvp/$id/strike" params={{id}}>Zərbə vur</Link></div></>}
    {!active && <div className={`game-inset ${b.winner===own.team?"game-result-victory":"game-result-defeat"}`}>{b.winner===null?"Heç-heçə!":b.winner===own.team?"Siz qalib gəldiniz!":"Siz məğlub oldunuz!"} <div>Rank: +{b.winner===own.team?b.rank_reward:0}</div></div>}
    {view==="strike" ? <div className="game-battle game-inset pvp-strike">
      {[own.team,own.team===0?1:0].map((team,i)=><div className="w-full" key={team}>{i===1&&<div className="game-battle-vs">vs</div>}{data.members.filter(p=>p.team===team).map(p=><Member key={p.user_id} player={p}/>)}</div>)}
      {b.log[0]?.lines.map((line,i)=><div className="game-battle-last" key={i}><PvpStrikeLine line={line}/></div>)}
      {active && <><div className="game-battle-round">Raund: {b.round} — {remaining} san.</div>{own.hp>0&&own.attack===null?<><label htmlFor="pvp-attack">Hücum:</label><select id="pvp-attack" className="game-battle-select" value={attack} onChange={e=>setAttack(Number(e.target.value))}>{["Başdan","Sinədən","Gövdədən","Ayaqdan"].map((s,i)=><option key={s} value={i}>{s}</option>)}</select><label htmlFor="pvp-defend">Müdafiə:</label><select id="pvp-defend" className="game-battle-select" value={defend} onChange={e=>setDefend(Number(e.target.value))}>{["Baş və Sinə","Sinə və Gövdə","Gövdə və Ayaq","Ayaq və Baş"].map((s,i)=><option key={s} value={i}>{s}</option>)}</select><Button variant="wap" className="pvp-pill" disabled={busy} onClick={()=>run()}>Zərbə vur</Button></>:<p>{own.hp<=0?"Komandanızın döyüşü davam edir.":"Rəqibin seçimi gözlənilir…"}</p>}</>}
    </div>:<>
      <div className="pvp-group-title">Sizin qrupun üzvləri</div>{data.members.filter(p=>p.team===own.team).map(p=><Member key={p.user_id} player={p}/>)}
      <div className="pvp-group-title">Rəqib qrupun üzvləri</div>{data.members.filter(p=>p.team!==own.team).map(p=><Member key={p.user_id} player={p}/>)}
    </>}
    {view!=="room" && <div className="pvp-center"><Link className="pvp-pill-link" to="/pvp/$id" params={{id}}>Otağa qayıt</Link></div>}
    {view==="history" && <div className="game-inset">{b.log.length===0?<p>Hələ zərbə vurulmayıb.</p>:b.log.map(r=><div key={r.round}><b>Raund {r.round}</b>{r.lines.map((line,i)=><div key={i}><PvpStrikeLine line={line}/></div>)}</div>)}</div>}
    {view==="help" && <div className="game-inset">{!active?"Döyüş bitib.":data.candidates.length===0?"Uyğun köməkçi yoxdur.":data.candidates.map(p=><div key={p.id}><PlayerName player={p}/><Button variant="ghost" className="game-text-link" disabled={busy} onClick={()=>run(p.id)}>[Çağır]</Button></div>)}</div>}
    {view==="room" && <>
      <div className="pvp-room-links pvp-big"><Button variant="ghost" className="game-text-link" onClick={()=>cache.invalidateQueries({queryKey:["pvp-chat",id]})}>Yenilə</Button> | <Link to="/pvp/$id/history" params={{id}}>Oyunun gedişatı</Link> | <Link to="/pvp/$id/help" params={{id}}>Kömək çağır</Link></div>
      {active && <form className="game-chat-form pvp-room-form" onSubmit={async e=>{e.preventDefault();if(busy||!body.trim())return;setBusy(true);setMessage("");try{const result=await send({data:{battle:id,body}});setBody("");if(!result.ok)setMessage(result.message??"Mesaj göndərilmədi.");await cache.invalidateQueries({queryKey:["pvp-chat",id]});}catch(err){setMessage(err instanceof Error?err.message:"Göndərilmədi.");}finally{setBusy(false);}}}><input aria-label="Otaq mesajı" value={body} onChange={e=>setBody(e.target.value)} maxLength={500} required/><Button variant="wap" disabled={busy} type="submit">Göndər</Button></form>}
      <div className="game-chat-messages">{chat.map(m=><div className="game-inset" key={m.id}><PlayerName player={m.profiles}/>: <SmileyText text={m.body}/></div>)}</div>
    </>}
    {message&&<p role="status" className="wap-error">{message}</p>}
    {!active&&<div className="game-row"><Link to="/game">Ana səhifə</Link></div>}
  </GameShell>;
}