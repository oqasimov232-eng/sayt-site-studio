import { describe, expect, it } from "vitest";
import { pvpCanHandover, pvpCanSwitch, pvpRivalChanged, pvpRoomOrder, pvpAttackBattles } from "@/lib/pvp-rules";

describe("Döyüşçü dəyişmə", () => {
  it("öz zərbəsi seçilib rəqib gözləniləndə dəyişə bilir", () => {
    expect(pvpCanHandover(false, 0, true, false)).toBe(true);
  });
  it("dueldə dəyişmək olmaz", () => {
    expect(pvpCanHandover(true, 0, true, false)).toBe(false);
  });
  it("60 saniyəlik dəyişmə həddini saxlayır", () => {
    expect(pvpCanHandover(false, 1, true, false)).toBe(false);
    expect(pvpCanHandover(false, 60, false, false)).toBe(false);
  });
  it("hər iki zərbə hazırdırsa raundun həllini gözləyir", () => {
    expect(pvpCanHandover(false, 0, true, true)).toBe(false);
  });
  it("Go yalnız rəhbərdədir: sağ və ya ölü, köməkçidə heç vaxt", () => {
    expect(pvpCanSwitch(true, true)).toBe(true);
    expect(pvpCanSwitch(true, false)).toBe(false);
    expect(pvpCanSwitch(false, true)).toBe(false);
  });
  it("rəqib dəyişəndə xəbərdarlıq açılır, ilk girişdə və eyni rəqibdə yox", () => {
    expect(pvpRivalChanged("k1", "k2")).toBe(true);
    expect(pvpRivalChanged(null, "k2")).toBe(false);
    expect(pvpRivalChanged("k1", "k1")).toBe(false);
    expect(pvpRivalChanged("k1", undefined)).toBe(false);
  });
  it("hücum edən/olunan siyahıda ən aşağıda, köməkçilər üstündə", () => {
    const list = [{ user_id: "lider" }, { user_id: "k1" }, { user_id: "k2" }];
    expect(pvpRoomOrder(list, "lider").map(m => m.user_id)).toEqual(["k1", "k2", "lider"]);
  });
  it("qrup səhifəsində yalnız hücum döyüşləri göstərilir, duel və qrup yox", () => {
    const a = { id: "a", login: "A", side: "insan", level: 5 }, d = { id: "d", login: "D", side: "vampir", level: 5 };
    const list = [{ id: "1", members: [], attacker: a, defender: d, size: 3 }, { id: "2", members: [], is_duel: true, attacker: a, defender: d }, { id: "3", members: [], is_group: true, attacker: a, defender: d }];
    expect(pvpAttackBattles(list)).toEqual([{ id: "1", size: 3, attacker: a, defender: d }]);
  });
});