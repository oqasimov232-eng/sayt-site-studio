import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { GameShell } from "./game-shell";
import { BattleLine, type BattleFighter } from "./battle-line";
import { PlayerName } from "./player-name";
import { SmileyText } from "./smiley-text";
import { Button } from "./ui/button";
import { GamePagination } from "./game-pagination";
import { BattlePotions } from "./battle-potions";
import { CombatInviteButton } from "./combat-invite-button";
import { combatInvitesQuery } from "@/lib/combat-invites";
import { pvpChatQuery, pvpQuery } from "@/lib/pvp-data";
import { pvpAction, readPvp, sendPvpChat } from "@/lib/pvp.functions";
import type { PvpMember } from "@/lib/pvp-rules";
import { pvpFighters, pvpSwitchSeconds, pvpWaitingForOpponent, pvpRefreshOpensStrike, pvpTurnNotice, pvpCanHandover, pvpCanSwitch, pvpRoomOrder, pvpRivalChanged } from "@/lib/pvp-rules";
import swordIcon from "@/assets/group-fighting-sword.png.asset.json";

export function PvpStrikeLine({ line, players }: { line:string; players?: readonly BattleFighter[] | undefined }) { return <BattleLine line={line} players={players}/>; }
function Member({ player:p, go, disabled, captain, reference, finished=false }: { player:PvpMember; go?:(()=>void)|undefined; disabled?:boolean; captain?:boolean|undefined; reference?:boolean; finished?:boolean }) {
  if (!reference) return <div className="game-inset pvp-room-member"><PlayerName id={p.user_id} player={{login:p.login,side:p.side}}>{p.login} [{p.level}]</PlayerName>{p.fighting&&<span className="pvp-fighting-mark" title="Hazırda döyüşür">⚔</span>}({p.hp}/{p.max_hp}){go&&<Button variant="ghost" className="game-text-link" disabled={disabled} onClick={go}>[Go]</Button>}</div>;
  const dead=p.hp<=0; const name=<PlayerName id={p.user_id} player={{login:p.login,side:p.side}}>{p.login} [{p.level}]</PlayerName>;
  return <div className="pvp-room-member">{go&&<Button variant="ghost" className="game-text-link" disabled={disabled} onClick={go}>(Go)</Button>}{captain&&<span className="pvp-captain-mark" title="Qrup rəhbəri">⭐</span>}{p.fighting&&(!dead||finished)&&<img className="pvp-fighting-icon" src={swordIcon.url} alt={finished?"Son döyüşçü":"Döyüşür"} width={16} height={16}/>}{dead?<s className="pvp-dead"><Link to="/warrior" search={{id:p.user_id}}>{name}</Link>({p.dead_hp??p.hp}/{p.max_hp})</s>:<><Link to="/warrior" search={{id:p.user_id}}>{name}</Link><span>({p.hp}/{p.max_hp})</span></>}</div>;
}
export function PvpRoom({ id,userId,view="room" }: { id:string;userId:string;view?:"room"|"strike"|"history"|"help" }) {
  const {data}=useSuspenseQuery(pvpQuery(userId,id)); const b=data.battle; const own=data.members.find(m=>m.user_id===userId); const cache=useQueryClient();
  const navigate=useNavigate();
  const action=useServerFn(pvpAction); const send=useServerFn(sendPvpChat); const read=useServerFn(readPvp);
  const [attack,setAttack]=useState(0); const [logPage,setLogPage]=useState(1); const [defend,setDefend]=useState(0); const [busy,setBusy]=useState(false); const [refreshing,setRefreshing]=useState(false); const [sending,setSending]=useState(false); const refreshGate=useRef(false), sendGate=useRef(false); const [message,setMessage]=useState(""); const [body,setBody]=useState(""); const [elapsed,setElapsed]=useState(0); const [chatPage,setChatPage]=useState(1);
  const {data:chat}=useSuspenseQuery(pvpChatQuery(id));
  const { data: sentInvites = [] } = useQuery({ ...combatInvitesQuery(userId, "pvp", id), enabled: view === "help" });
  const rivalId=b?.status==="active"&&own?.fighting&&own.hp>0?data.members.find(m=>m.fighting&&m.team!==own.team)?.user_id:undefined;
  const [rivalChanged,setRivalChanged]=useState(false);
  useEffect(()=>{const key=`pvp-rival:${id}`; // remembered per browser tab so the notice survives room/strike navigation
    if(!rivalId){sessionStorage.removeItem(key);setRivalChanged(false);return;}
    if(pvpRivalChanged(sessionStorage.getItem(key),rivalId))setRivalChanged(true);else{sessionStorage.setItem(key,rivalId);setRivalChanged(false);}
  },[id,rivalId]);
  const enterFight=()=>{if(rivalId)sessionStorage.setItem(`pvp-rival:${id}`,rivalId);setRivalChanged(false);setAttack(0);setDefend(0);};
  useEffect(()=>{setAttack(0);setDefend(0);},[b?.round]); // each round starts from default choices
  useEffect(()=>{setElapsed(0);const timer=setInterval(()=>setElapsed(v=>v+1000),1000);return()=>clearInterval(timer);},[data.server_now]);
  useEffect(()=>{if(b?.status==="finished"){void cache.invalidateQueries({queryKey:["profile",userId]});void cache.invalidateQueries({queryKey:["pvp",userId,"access"]});}},[b?.status,cache,userId]);
  useEffect(()=>{if(b?.status!=="active"||!own)return;
    if(view==="strike"&&!own.fighting)void navigate({to:"/pvp/$id",params:{id},replace:true});
    else if((view==="help"||view==="room")&&b.is_duel)void navigate({to:"/pvp/$id/strike",params:{id},replace:true,ignoreBlocker:true});
  },[b?.status,b?.is_duel,own?.fighting,id,view,navigate]);
  async function handover(target:string){setBusy(true);setMessage("");try{await action({data:{battle:id,action:"go",target}});await cache.invalidateQueries({queryKey:["pvp"]});setMessage("Qeyd etdiyiniz şəxs döyüşə göndərildi.");}catch(e){setMessage(e instanceof Error?e.message:"Növbə dəyişmədi.");}finally{setBusy(false);}}
  async function refreshBattle(){if(refreshGate.current)return;refreshGate.current=true;setRefreshing(true);setMessage("");try{
    const options=pvpQuery(userId,id); await cache.cancelQueries({queryKey:options.queryKey});
    const fresh=await read({data:{battle:id}}); cache.setQueryData(options.queryKey,fresh);
    const member=fresh.members.find(p=>p.user_id===userId);
    if(fresh.battle&&member&&pvpRefreshOpensStrike(fresh.battle,member,view)&&view!=="strike")await navigate({to:"/pvp/$id/strike",params:{id}});
    if(view==="room")await cache.invalidateQueries({queryKey:["pvp-chat",id]});
  }catch(e){setMessage(e instanceof Error?e.message:"Döyüş yenilənmədi.");}finally{refreshGate.current=false;setRefreshing(false);}}
  async function run(target?:string){if(!b||busy)return false;setBusy(true);setMessage("");try{await action({data:{battle:id,action:target?"invite":"hit",...(target?{target}:{attack,defend,round:b.round})}});await cache.invalidateQueries({queryKey:["pvp"]});if(target){setMessage("Kömək çağırışı göndərildi.");void cache.invalidateQueries({queryKey:["combat-invites",userId]});}return true;}catch(e){setMessage(e instanceof Error?e.message:"Əməliyyat alınmadı.");return false;}finally{setBusy(false);}}
  if(!b||!own)return <GameShell userId={userId}><p className="game-inset">Döyüş tapılmadı.</p></GameShell>;
  const active=b.status==="active"; const remaining=Math.max(0,Math.ceil((Date.parse(b.deadline)-Date.parse(data.server_now)-elapsed)/1000));
  const waiting=view==="strike"&&pvpWaitingForOpponent(b,own);
  const waitingSeconds=Math.max(0,Math.ceil((Date.parse(b.deadline)-Date.parse(data.server_now))/1000));
  const lost=b.log[0]?.lines??[];
  const fighters=b.is_duel && !active ? data.members : pvpFighters(data.members); const current=fighters.find(p=>p.team===own.team);
  const switchSeconds=pvpSwitchSeconds(current?.switched_at??null,Date.parse(data.server_now)+elapsed);
  const rival=fighters.find(p=>p.team!==own.team); const turnMine=current?.struck??current?.attack!=null, turnTheirs=rival?.struck??false;
  const principal=(team:number)=>team===0?b.attacker_id:b.defender_id; const canSwitch=pvpCanSwitch(active,userId===principal(own.team));
  return <GameShell userId={userId} locked={active} battleRoom={active&&!b.is_duel?id:null} bare={Boolean(b.is_group && view==="strike")}><div className={b.is_group || !b.is_duel || view!=="strike" ? `group-reference group-combat group-combat-${view}` : undefined}>
    {b.is_group&&view==="room"&&message==="Qeyd etdiyiniz şəxs döyüşə göndərildi."&&<div role="status" className="group-feedback group-feedback-success">✓{message}</div>}
    {b.is_group&&view==="room"&&canSwitch&&switchSeconds>0&&<div className="group-feedback group-feedback-cooldown">{switchSeconds} san. sonra oyunçunu dəyişə bilərsiniz</div>}
    {view==="room"&&active&&rivalChanged&&<div role="status" className="game-inset pvp-rival-changed"><b>Rəqibiniz dəyişildi.</b> <Link to="/pvp/$id/strike" params={{id}} className="game-text-link" onClick={enterFight}>Döyüşə daxil ol</Link></div>}
    {view==="room" && active && <div className="pvp-timer">{own.fighting&&own.attack===null?<>Rəqibə zərbə atmaq üçün {remaining} saniyə vaxt qalıb.</>:pvpTurnNotice(turnMine,turnTheirs,remaining)}{own.fighting&&own.hp>0&&<> <Link to="/pvp/$id/strike" params={{id}} className="game-text-link">Döyüşə gir</Link></>}{!b.is_group&&canSwitch&&switchSeconds>0&&<div>Növbəni dəyişməyə {switchSeconds} saniyə qalıb.</div>}</div>}
    {view!=="room" && view!=="strike" && <div className="wap-title">{view==="history"?"Oyunun gedişatı":"Kömək çağır"}</div>}
    {!active && <div className={`game-inset ${b.winner===own.team?"game-result-victory":"game-result-defeat"}`}>{b.winner===null?"Heç-heçə!":b.winner===own.team?(b.is_group?"Qrupunuz qalib gəldi!":"Siz qalib gəldiniz!"):"Siz məğlub oldunuz!"} <div>Rank: +{b.winner===own.team?b.rank_reward:0}</div></div>}
    {view==="strike"&&active&&rivalChanged ? <div role="status" className="game-inset pvp-rival-changed"><b>Rəqibiniz dəyişildi.</b> <Button variant="ghost" className="game-text-link" onClick={enterFight}>Döyüşə daxil ol</Button></div> : waiting ? <div className="pvp-wait" aria-live="polite">
      <div className="pvp-wait-content"><b>Rəqibi gözləyin...</b><p>Rəqib {waitingSeconds} saniyə ərzində zərbə atmasa, məğlub olacaq.</p></div>
      <Button variant="ghost" className="pvp-wait-refresh game-text-link" disabled={refreshing} onClick={refreshBattle}>Yenilə</Button>
      {!b.is_duel&&<Link className="pvp-wait-room" to="/pvp/$id" params={{id}}>Döyüş otağı</Link>}
    </div>:view==="strike" ? <div className="game-battle pvp-strike">
      {(!b.is_duel||active)&&<div className="pvp-strike-title">{b.is_duel?"DUEL":<Link className="game-text-link" to="/pvp/$id" params={{id}}>Döyüş otağı</Link>}</div>}{b.is_group&&<Link className="group-strike-helpers" to="/pvp/$id" params={{id}}>{data.members.filter(p=>p.team===own.team&&p.user_id!==userId&&p.hp>0).length} Köməkçi</Link>}
      {lost.map((line,i)=><div className="pvp-strike-line" key={i}><PvpStrikeLine line={line} players={data.members}/></div>)}
      {active && <div className="game-battle-round">{remaining} saniyə ərzində zərbə atmasanız məğlub olacaqsınız.</div>}
      {[own.team,own.team===0?1:0].map((team,i)=><div className="w-full" key={team}>{i===1&&<div className="game-battle-vs">VS</div>}{fighters.filter(p=>p.team===team).map(p=><div className="game-inset pvp-strike-member" key={p.user_id}><PlayerName id={p.user_id} player={{login:p.login,side:p.side}}>{p.login}</PlayerName>[{p.level}]{!active&&p.fighting&&<img className="pvp-fighting-icon" src={swordIcon.url} alt="Son döyüşçü" width={16} height={16}/>}<div className="pvp-hp"><progress aria-label={`${p.login} can`} value={p.hp} max={p.max_hp}/><span>{p.hp}/{p.max_hp}</span></div></div>)}</div>)}
      {active && <><div className="pvp-round">Raund: {b.round}</div>{own.fighting&&own.hp>0&&own.attack===null?<><label htmlFor="pvp-attack"><b>Hücum:</b></label><select id="pvp-attack" className="game-battle-select" value={attack} onChange={e=>setAttack(Number(e.target.value))}>{["Başdan","Sinədən","Gövdədən","Ayaqdan"].map((s,i)=><option key={s} value={i}>{s}</option>)}</select><label htmlFor="pvp-defend"><b>Müdafiə:</b></label><select id="pvp-defend" className="game-battle-select" value={defend} onChange={e=>setDefend(Number(e.target.value))}>{["Baş və Sinə","Sinə və Gövdə","Gövdə və Ayaq","Ayaq və Baş"].map((s,i)=><option key={s} value={i}>{s}</option>)}</select><Button variant="wap" disabled={busy} onClick={()=>run()}>Zərbə Vur</Button></>:<p>{!own.fighting?"Döyüş otağında növbənizi gözləyirsiniz.":"Rəqibin seçimi gözlənilir…"}</p>}{own.fighting&&own.hp>0&&<BattlePotions userId={userId} hp={own.hp} max={own.max_hp} onUsed={()=>cache.invalidateQueries({queryKey:pvpQuery(userId,id).queryKey})}/>}<i className="game-battle-hint pvp-hint">{b.is_duel ? `Qalib gəldiyiniz halda ${b.rank_reward} Rank qazanacaqsınız.` : "Qalib gəldiyiniz halda təcrübə və rank qazanacaqsınız."}</i></>}
    </div>:view==="room"?<>
      <div className="wap-title pvp-group-title">Sizin qrupun üzvləri</div><div className="group-combat-members">{pvpRoomOrder(data.members.filter(p=>p.team===own.team),principal(own.team)).map(p=><Member key={p.user_id} player={p} reference finished={!active} captain={b.is_group&&p.user_id===(own.team===0?b.attacker_id:b.defender_id)} go={canSwitch&&!p.fighting&&p.hp>0?()=>handover(p.user_id):undefined} disabled={busy||!pvpCanHandover(Boolean(b.is_duel),switchSeconds,turnMine,turnTheirs)}/>)}</div>
      <div className="wap-title pvp-group-title">Rəqib qrupun üzvləri</div><div className="group-combat-members">{pvpRoomOrder(data.members.filter(p=>p.team!==own.team),principal(own.team===0?1:0)).map(p=><Member key={p.user_id} player={p} reference finished={!active} captain={b.is_group&&p.user_id===(p.team===0?b.attacker_id:b.defender_id)}/>)}</div>
    </>:null}
    {view==="history"&&b.is_duel&&<div className="game-row"><Link to="/pvp/$id/strike" params={{id}}>Duelə qayıt</Link></div>}
    {!b.is_duel && view!=="room" && view!=="strike" && !waiting && <div className="game-row"><Link to="/pvp/$id" params={{id}}>Otağa qayıt</Link></div>}
    {view==="history" && <div className="game-inset">{b.log.length===0?<p>Hələ zərbə vurulmayıb.</p>:b.log.slice((logPage-1)*5,logPage*5).map(r=><div key={r.round}><b>Raund {r.round}</b>{r.lines.map((line,i)=><div key={i}><PvpStrikeLine line={line} players={data.members}/></div>)}</div>)}<GamePagination classic page={logPage} pages={Math.ceil(b.log.length/5)} onChange={setLogPage}/></div>}
    {view==="help" && <div className="game-inset">{b.is_group?"Qrup döyüşündə kömək çağırmaq olmaz.":!active?"Döyüş bitib.":data.candidates.length===0?"Uyğun köməkçi yoxdur.":data.candidates.map(p=><div key={p.id}><PlayerName player={p}/><CombatInviteButton status={sentInvites.find(i=>i.recipient_id===p.id)?.status} onInvite={()=>run(p.id)} /></div>)}</div>}
    {view==="room" && !b.is_duel && <>
      <div className="pvp-room-links"><Button variant="ghost" className="game-text-link" disabled={refreshing} onClick={refreshBattle}>Yenilə</Button> | <Link to="/pvp/$id/history" params={{id}}>Oyunun gedişatı</Link>{!b.is_group&&!b.is_duel&&<> | <Link to="/pvp/$id/help" params={{id}}>Kömək çağır</Link></>}</div>
      {active && <form className="game-chat-form pvp-room-form" onSubmit={async e=>{e.preventDefault();if(sendGate.current||!body.trim())return;sendGate.current=true;setSending(true);setMessage("");try{const result=await send({data:{battle:id,body}});setBody("");if(!result.ok)setMessage(result.message??"Mesaj göndərilmədi.");await cache.invalidateQueries({queryKey:["pvp-chat",id]});}catch(err){setMessage(err instanceof Error?err.message:"Göndərilmədi.");}finally{sendGate.current=false;setSending(false);}}}><input aria-label="Otaq mesajı" value={body} onChange={e=>setBody(e.target.value)} maxLength={500} required/><Button variant="wap" disabled={sending} type="submit">Göndər</Button></form>}
      <div className="game-chat-messages">{chat.slice((chatPage-1)*5,chatPage*5).map(m=><div className="pvp-chat-line" key={m.id}><PlayerName player={m.profiles}/> » <SmileyText text={m.body}/></div>)}</div><GamePagination classic page={chatPage} pages={Math.ceil(chat.length/5)} onChange={setChatPage}/>
    </>}
    {message&&!(b.is_group&&view==="room"&&message==="Qeyd etdiyiniz şəxs döyüşə göndərildi.")&&<p role="status" className="wap-error">{message}</p>}
    {!active&&<div className="game-row"><Link to="/game">Ana səhifə</Link></div>}
  </div></GameShell>;
}