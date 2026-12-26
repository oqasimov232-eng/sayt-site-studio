import { describe, expect, it } from "vitest";
import { playerRank } from "@/lib/player-rank";

describe("Profil rütbələri", () => {
  it.each([
    [0, 99, "Əsgər"], [100, 299, "Baş Əsgər"],
    [300, 599, "Kiçik Çavuş"], [600, 999, "Çavuş"],
    [1000, 1999, "Baş Çavuş"], [2000, 3499, "Kiçik Leytenant"],
    [3500, 5499, "Leytenant"], [5500, 7999, "Baş Leytenant"],
    [8000, 11999, "Kapitan"], [12000, 17999, "Mayor"],
    [18000, 25999, "Polkovnik-Leytenant"], [26000, 39999, "Polkovnik"],
    [40000, 1000000, "General"],
  ])("%i–%i Rank üçün %s", (min, max, name) => {
    expect(playerRank(Number(min)).name).toBe(name);
    expect(playerRank(Number(max)).name).toBe(name);
  });
  it("mənfi və etibarsız xal ilkin rütbədir", () => {
    for (const value of [-1, NaN, Infinity]) expect(playerRank(value).name).toBe("Əsgər");
  });
});