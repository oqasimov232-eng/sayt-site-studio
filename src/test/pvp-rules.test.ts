import { describe, expect, it } from "vitest";
import { pvpRank, pvpCanHelp, pvpAllowsPath, duelAllowsPath, pvpLevelAllowed, shieldPlans, shieldOpening, shieldSeconds, pvpSwitchSeconds, pvpFighters, pvpTurnNotice, type PvpMember } from "@/lib/pvp-rules";
describe("PvP user rules", () => {
  it("includes only the two active fighters, not a waiting helper",()=>{
    const member=(user_id:string,team:number,fighting:boolean):PvpMember=>({user_id,team,fighting,hp:50,max_hp:50,switched_at:null,attack:null,defend:null,login:user_id,side:"insan",level:5});
    expect(pvpFighters([member("attacker",0,true),member("defender",1,true),member("helper",0,false)]).map(p=>p.user_id)).toEqual(["attacker","defender"]);
  });
  it("counts the Go lock down from sixty seconds to zero",()=>{
    const at="2026-11-12T18:30:00Z"; const now=Date.parse(at);
    expect(pvpSwitchSeconds(at,now)).toBe(60);
    expect(pvpSwitchSeconds(at,now+59_000)).toBe(1);
    expect(pvpSwitchSeconds(at,now+60_000)).toBe(0);
  });
  it("allows a two-level difference in either direction but rejects three", () => {
    expect(pvpLevelAllowed(5,6)).toBe(true); expect(pvpLevelAllowed(5,4)).toBe(true);
    expect(pvpLevelAllowed(5,7)).toBe(false); expect(pvpLevelAllowed(5,3)).toBe(false);
  });
  it("awards four Rank for opposite positions", () => expect(pvpRank("insan","vampir")).toBe(4));
  it("awards one Rank for matching positions", () => expect(pvpRank("vampir","vampir")).toBe(1));
  it("permits only same-position helpers within one level", () => {
    expect(pvpCanHelp("insan",5,"insan",4)).toBe(true);
    expect(pvpCanHelp("insan",5,"insan",5)).toBe(true);
    expect(pvpCanHelp("insan",5,"insan",6)).toBe(true);
    expect(pvpCanHelp("insan",5,"insan",7)).toBe(false);
    expect(pvpCanHelp("insan",5,"vampir",5)).toBe(false);
  });
  it.each([[9,10],[10,9]])("gives both principals %i vs %i the same 8–11 helper range", (level, opponentLevel) => {
    for (const helper of [8,9,10,11]) expect(pvpCanHelp("insan",level,"insan",helper,opponentLevel)).toBe(true);
    for (const helper of [7,12]) expect(pvpCanHelp("insan",level,"insan",helper,opponentLevel)).toBe(false);
    expect(pvpCanHelp("insan",level,"vampir",11,opponentLevel)).toBe(false);
  });
  it("confines every participant to their exact battle room", () => {
    expect(pvpAllowsPath("one","/pvp/one")).toBe(true);
    for(const path of ["/pvp/one/strike","/pvp/one/history","/pvp/one/help"]) expect(pvpAllowsPath("one",path)).toBe(true);
    for(const path of ["/online","/pvp/two","/pvp/one/other","/"]) expect(pvpAllowsPath("one",path)).toBe(false);
    for(const path of ["/warrior","/mail"]) expect(pvpAllowsPath("one",path)).toBe(true);
  });
  it("keeps duelists on strike and history without room/chat access", () => {
    for(const path of ["/pvp/one/strike","/pvp/one/history"]) expect(duelAllowsPath("one",path)).toBe(true);
    for(const path of ["/pvp/one","/pvp/one/","/pvp/one/help","/pvp/two","/warrior","/mail","/online"]) expect(duelAllowsPath("one",path)).toBe(false);
  });
  it("prices one-hour shields at 5000 gold", () => expect(shieldPlans.find(p=>p.hours===1)?.gold).toBe(5000));
  it("prices three-hour shields at 50000 gold", () => expect(shieldPlans.find(p=>p.hours===3)?.gold).toBe(50000));
  it("prices one-day shields at 50000 gold", () => expect(shieldPlans.find(p=>p.hours===24)?.gold).toBe(50000));
  it.each([[30,10000],[10,50000],[0,100000]])("sets %i remaining minutes for %i gold", (minutes,gold) => expect(shieldOpening.find(o=>o.minutes===minutes)?.gold).toBe(gold));
  it("makes expired shields attackable", () => expect(shieldSeconds("2026-11-12T18:00:00Z",Date.parse("2026-11-12T18:00:00Z"))).toBe(0));
});

describe("otaq yoldaşları üçün raund vaxtı",()=>{
  it("kimin zərbəsinin gözlənildiyini göstərir",()=>{
    expect(pvpTurnNotice(true,false,40)).toBe("Rəqibin zərbə atmaq üçün 40 saniyə vaxtı qalıb.");
    expect(pvpTurnNotice(false,true,12)).toBe("Sizin qrup üzvünün zərbə atmaq üçün 12 saniyə vaxtı qalıb.");
    expect(pvpTurnNotice(false,false,60)).toBe("Hər iki tərəfin zərbə atmaq üçün 60 saniyə vaxtı qalıb.");
  });
});
