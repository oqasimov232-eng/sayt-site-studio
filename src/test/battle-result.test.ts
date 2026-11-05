import { describe, expect, it } from "vitest";
import { battleHealth, finalStrike, battleDropNotice } from "@/lib/battle-result";

describe("battle result rules", () => {
  it("150 of 300 health leaves exactly 50 percent green", () => {
    expect(battleHealth(150, 300)).toEqual({ remaining: 150, maximum: 300, percent: 50 });
  });
  it("zero health leaves no green", () => expect(battleHealth(0, 680).percent).toBe(0));
  it("full health leaves no red", () => expect(battleHealth(300, 300).percent).toBe(100));
  it("clamps health to valid bounds", () => {
    expect(battleHealth(-12, 300).remaining).toBe(0);
    expect(battleHealth(350, 300).remaining).toBe(300);
    expect(battleHealth(0, 0).percent).toBe(0);
  });
  it("reads actual final hit damage rather than remaining HP", () => {
    expect(finalStrike("Nicat vurdu Başa 338(krit), Mob (0/680)", true)).toContain("338");
    expect(finalStrike("Mob vurdu Ayağa 1, Nicat (385/389)", false)).toContain("Rəqib 1");
  });
  it("retains blocked and dodged outcomes", () => {
    expect(finalStrike("Nicat vurdu Başa, Mob yayındı", true)).toContain("yayınıldı");
    expect(finalStrike("Mob vurdu Sinəyə, Nicat zərbəni dəf etdi", false)).toContain("dəf edildi");
  });
  it("detects the persisted full-bag drop failure", () => {
    expect(battleDropNotice("Çanta dolu olduğu üçün əşya qazana bilmədiniz.")).not.toBeNull();
    expect(battleDropNotice(null)).toBeNull();
  });
});