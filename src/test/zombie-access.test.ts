import { describe, expect, it } from "vitest";
import { rememberZombieBattle, zombieAllowsPath } from "@/lib/zombie-access";
const access = { room: "room-one", battles: ["own-battle"] };
describe("Zombie Castle departure boundaries", () => {
  it("allows a just-created zombie battle immediately without releasing outside navigation", () => {
    const current = rememberZombieBattle(access, "room-one", "new-battle");
    expect(zombieAllowsPath(access, "/battle/new-battle")).toBe(false);
    expect(zombieAllowsPath(current, "/battle/new-battle")).toBe(true);
    expect(zombieAllowsPath(current, "/battle/own-battle")).toBe(true);
    expect(zombieAllowsPath(current, "/game")).toBe(false);
    expect(zombieAllowsPath(current, "/battle/other-battle")).toBe(false);
  });
  it("records a confirmed battle when the guard cache has no membership yet", () => {
    const current = rememberZombieBattle(undefined, "room-one", "new-battle");
    expect(current).toEqual({ room: "room-one", battles: ["new-battle"] });
    expect(zombieAllowsPath(current, "/battle/new-battle")).toBe(true);
    expect(zombieAllowsPath(current, "/game")).toBe(false);
  });
  it("does not carry battle access across rooms or duplicate the same battle", () => {
    const current = rememberZombieBattle(access, "room-two", "new-battle");
    expect(zombieAllowsPath(current, "/battle/own-battle")).toBe(false);
    expect(rememberZombieBattle(current, "room-two", "new-battle").battles).toEqual(["new-battle"]);
  });
  it("requires departure for every outside link including the battle-result homepage", () => {
    for (const path of ["/", "/auth", "/game", "/chat", "/online", "/warrior", "/bag", "/castles", "/castles/zombie", "/castles/zombie/create", "/castles/zombie/history"]) expect(zombieAllowsPath(access, path)).toBe(false);
  });
  it("allows energy purchases without leaving the zombie group and keeps unrelated pages guarded", () => {
    expect(zombieAllowsPath(access, "/energy")).toBe(true);
    expect(zombieAllowsPath(access, "/energy/")).toBe(true);
    expect(zombieAllowsPath(access, "/energy/other")).toBe(false);
    expect(zombieAllowsPath(access, "/shop")).toBe(false);
    expect(zombieAllowsPath(access, "/castles/zombie/room/room-one")).toBe(true);
  });
  it("allows only the player's own room, information and invitations", () => {
    expect(zombieAllowsPath(access, "/castles/zombie/room/room-one")).toBe(true);
    expect(zombieAllowsPath(access, "/castles/zombie/room/room-one/info")).toBe(true);
    expect(zombieAllowsPath(access, "/castles/zombie/room/room-one/invite")).toBe(true);
    expect(zombieAllowsPath(access, "/castles/zombie/room/room-two")).toBe(false);
    expect(zombieAllowsPath(access, "/castles/zombie/room/room-one/other")).toBe(false);
  });
  it("allows only battles belonging to this player and room, including finished results", () => {
    expect(zombieAllowsPath(access, "/battle/own-battle")).toBe(true);
    expect(zombieAllowsPath(access, "/battle/other-battle")).toBe(false);
  });
  it("releases navigation only when there is no active membership", () => expect(zombieAllowsPath(null, "/game")).toBe(true));
});