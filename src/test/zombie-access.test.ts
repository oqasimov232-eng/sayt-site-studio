import { describe, expect, it } from "vitest";
import { zombieAllowsPath } from "@/lib/zombie-access";
const access = { room: "room-one", battles: ["own-battle"] };
describe("Zombie Castle departure boundaries", () => {
  it("requires departure for every outside link including the battle-result homepage", () => {
    for (const path of ["/", "/auth", "/game", "/chat", "/online", "/warrior", "/bag", "/energy", "/castles", "/castles/zombie", "/castles/zombie/create", "/castles/zombie/history"]) expect(zombieAllowsPath(access, path)).toBe(false);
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