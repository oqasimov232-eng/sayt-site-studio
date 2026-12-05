import { describe, expect, it } from "vitest";
import { canShowOwnBag, gameHome } from "@/lib/game-home";
import { pvpAllowsPath } from "@/lib/pvp-rules";

describe("profilin döyüş otağına qayıdışı", () => {
  it("hücum döyüşündə loqo və menyu aktiv otağı seçir", () => {
    expect(gameHome("attack-10", null)).toEqual({ to: "/pvp/$id", params: { id: "attack-10" } });
    expect(pvpAllowsPath("attack-10", "/pvp/attack-10")).toBe(true);
    expect(pvpAllowsPath("attack-10", "/game")).toBe(false);
  });
  it("başlamış qrup döyüşü gözləmə otağından üstün tutulur", () => {
    expect(gameHome("group-battle-7", "waiting-7")).toEqual({ to: "/pvp/$id", params: { id: "group-battle-7" } });
  });
  it("gözləmə qrupunda öz otağına qaytarır", () => {
    expect(gameHome(null, "waiting-7")).toEqual({ to: "/groups/$id", params: { id: "waiting-7" } });
  });
  it("döyüş bitəndə əsas menyuya qaytarır", () => {
    expect(gameHome(null, null)).toEqual({ to: "/game", params: {} });
  });
});

describe("şəxsi çanta keçidi", () => {
  it("yalnız öz profilində görünür", () => {
    expect(canShowOwnBag("player-1", "player-1")).toBe(true);
  });
  it("onlayn, hücum və qrup siyahısından açılan başqa profildə gizlidir", () => {
    expect(canShowOwnBag("player-1", "rival-2")).toBe(false);
  });
});