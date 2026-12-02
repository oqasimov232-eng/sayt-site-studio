import { describe, expect, it } from "vitest";
import { pvpWaitingForOpponent, pvpRefreshOpensStrike, type PvpBattle, type PvpMember } from "@/lib/pvp-rules";

const own:PvpMember={user_id:"player",team:0,hp:50,max_hp:50,fighting:true,switched_at:null,attack:0,defend:0,login:"player",side:"insan",level:5};
const battle:PvpBattle={id:"battle",attacker_id:"player",defender_id:"rival",status:"active",winner:null,round:1,deadline:"2026-12-01T16:00:00Z",rank_reward:4,log:[]};
describe("post-hit waiting",()=>{
  it.each([{is_duel:false,is_group:false}, {is_duel:false,is_group:true}])("room refresh stays in the room when a helper becomes the fighter: %j",flags=>{
    const ready={...own,attack:null,defend:null};
    expect(pvpRefreshOpensStrike({...battle,...flags,round:2},ready,"room")).toBe(false);
    expect(pvpRefreshOpensStrike({...battle,...flags,round:2},ready,"strike")).toBe(true);
  });
  it.each([{}, {is_duel:true}, {is_group:true}])("waits after own strike in each battle type",flags=>{
    expect(pvpWaitingForOpponent({...battle,...flags},own)).toBe(true);
    expect(pvpRefreshOpensStrike({...battle,...flags},own)).toBe(false);
  });
  it("opens the next round when the opponent's hit resolves both choices",()=>{
    const ready={...own,attack:null,defend:null};
    expect(pvpWaitingForOpponent({...battle,round:2},ready)).toBe(false);
    expect(pvpRefreshOpensStrike({...battle,round:2},ready)).toBe(true);
  });
  it("never reopens combat for a finished battle or waiting helper",()=>{
    expect(pvpWaitingForOpponent({...battle,status:"finished"},own)).toBe(false);
    expect(pvpRefreshOpensStrike({...battle,status:"finished"},{...own,attack:null})).toBe(false);
    expect(pvpWaitingForOpponent(battle,{...own,fighting:false})).toBe(false);
    expect(pvpRefreshOpensStrike(battle,{...own,fighting:false,attack:null})).toBe(false);
  });
});