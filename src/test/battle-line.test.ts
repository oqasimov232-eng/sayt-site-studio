import { describe, expect, it } from "vitest";
import { battleLineParts } from "@/lib/battle-line";

const kinds = (line: string) => battleLineParts(line).filter(p => p.kind).map(p => `${p.kind}:${p.text}`);

describe("battle line styling", () => {
  it("marks zone italic and damage bold", () => expect(kinds("Ali99 vurdu Başa 45")).toEqual(["zone:Başa", "damage:45"]));
  it("keeps crit as crit", () => expect(kinds("Ali vurdu Sinəyə 120(krit)")).toEqual(["zone:Sinəyə", "crit:120(krit)"]));
  it("marks block and dodge green", () => {
    expect(kinds("A vurdu Gövdəyə, B zərbəni dəf etdi")).toEqual(["zone:Gövdəyə", "evade:zərbəni dəf etdi"]);
    expect(kinds("A vurdu Ayağa, B yayındı")).toEqual(["zone:Ayağa", "evade:yayındı"]);
  });
  it("styles result sentences", () => {
    expect(kinds("Siz 45 zərbə vurdunuz başa.")).toEqual(["damage:45", "zone:başa"]);
    expect(kinds("Rəqib gövdəyə vurdu, zərbədən yayınıldı.")).toEqual(["zone:gövdəyə", "evade:zərbədən yayınıldı"]);
  });
  it("leaves other text plain", () => expect(kinds("Raund 2 başladı")).toEqual([]));
});
