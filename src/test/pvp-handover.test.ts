import { describe, expect, it } from "vitest";
import { pvpCanHandover, pvpCanSwitch, pvpRoomOrder } from "@/lib/pvp-rules";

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
  it("ölən rəhbər Go ilə idarə edir, ölən köməkçi yox", () => {
    expect(pvpCanSwitch(true, 0, false, true)).toBe(true);
    expect(pvpCanSwitch(true, 0, false, false)).toBe(false);
    expect(pvpCanSwitch(true, 40, true, false)).toBe(true);
    expect(pvpCanSwitch(false, 0, false, true)).toBe(false);
  });
  it("hücum edən/olunan siyahıda ən aşağıda, köməkçilər üstündə", () => {
    const list = [{ user_id: "lider" }, { user_id: "k1" }, { user_id: "k2" }];
    expect(pvpRoomOrder(list, "lider").map(m => m.user_id)).toEqual(["k1", "k2", "lider"]);
  });
});