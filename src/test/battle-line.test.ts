import { describe, expect, it } from "vitest";
import { battleLineParts, battleNameParts } from "@/lib/battle-line";

const kinds = (line: string) => battleLineParts(line).filter(p => p.kind).map(p => `${p.kind}:${p.text}`);

describe("battle line styling", () => {
  it("marks zone italic and damage bold", () => expect(kinds("Ali99 vurdu Başa 45")).toEqual(["zone:Başa", "damage:45"]));
  it("keeps crit as crit", () => expect(kinds("Ali vurdu Sinəyə 120(krit)")).toEqual(["zone:Sinəyə", "crit:120(krit)"]));
  it("styles hits that end with the target's health", () => {
    expect(kinds("***IMPERATOR*** vurdu Ayağa 3596(krit), Admin (0/50)")).toEqual(["zone:Ayağa", "crit:3596(krit)"]);
    expect(kinds("Mob vurdu Ayağa 1, Nicat (385/389)")).toEqual(["zone:Ayağa", "damage:1"]);
    expect(battleLineParts("A vurdu Başa 7, B (3/9)").map(p => p.text).join("")).toBe("A vurdu Başa 7, B (3/9)");
  });
  it("marks block and dodge green", () => {
    expect(kinds("A vurdu Gövdəyə, B zərbəni dəf etdi")).toEqual(["zone:Gövdəyə", "evade:zərbəni dəf etdi"]);
    expect(kinds("A vurdu Ayağa, B yayındı")).toEqual(["zone:Ayağa", "evade:yayındı"]);
  });
  it("styles result sentences", () => {
    expect(kinds("Siz 45 zərbə vurdunuz başa.")).toEqual(["damage:45", "zone:başa"]);
    expect(kinds("Rəqib gövdəyə vurdu, zərbədən yayınıldı.")).toEqual(["zone:gövdəyə", "evade:zərbədən yayınıldı"]);
  });
  it("leaves other text plain", () => expect(kinds("Raund 2 başladı")).toEqual([]));
  it("finds fighter nicknames only where a name can stand", () => {
    expect(battleNameParts(", Admin (0/50)", ["Admin", "A"])).toEqual([{ text: ", " }, { text: "Admin", login: "Admin" }, { text: " (0/50)" }]);
    expect(battleNameParts("A vurdu ", ["A", "vurdu"])).toEqual([{ text: "A", login: "A" }, { text: " vurdu " }]);
    expect(battleNameParts("Ali99 vurdu ", ["Ali"])).toEqual([{ text: "Ali99 vurdu " }]);
  });
});
