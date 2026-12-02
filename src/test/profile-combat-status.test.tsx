import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ProfileCombatStatus } from "@/components/profile-combat-status";

const mocks = vi.hoisted(() => ({
  data: { online: true, until: null as string | null, server_now: "2026-12-02T11:53:00Z" },
  attack: vi.fn(), duel: vi.fn(), invalidate: vi.fn(), navigate: vi.fn(),
}));
vi.mock("@tanstack/react-query", () => ({ useQuery: () => ({ data: mocks.data }), useQueryClient: () => ({ invalidateQueries: mocks.invalidate }) }));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => mocks.navigate, Link: () => null }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/pvp.functions", () => ({ pvpAction: mocks.attack, duelAction: mocks.duel }));
vi.mock("@/lib/pvp-data", () => ({ shieldQuery: () => ({}) }));
vi.mock("@/components/player-name", () => ({ PlayerName: () => null }));
vi.mock("@/lib/game-assets", () => ({ gameAssets: { arena: "" } }));

beforeEach(() => {
  vi.clearAllMocks(); mocks.data.online = true; mocks.data.until = null;
  mocks.attack.mockResolvedValue({}); mocks.duel.mockResolvedValue({}); mocks.invalidate.mockResolvedValue(undefined);
});
afterEach(cleanup);

describe("profil döyüş əməliyyatları", () => {
  it.each(["Hücum et", "Duel et"])("oflayn oyunçuda %s heç bir döyüş əməliyyatı göndərmir", (name) => {
    mocks.data.online = false;
    render(<ProfileCombatStatus target="target" own={false} attackOnly level={5} opponentLevel={5} />);
    fireEvent.click(screen.getByRole("button", { name }));
    expect(mocks.attack).not.toHaveBeenCalled();
    expect(mocks.duel).not.toHaveBeenCalled();
  });
  it.each(["Hücum et", "Duel et"])("%s gözlənərkən ikinci əməliyyat göndərilmir", async (first) => {
    let finish: (value: object) => void = () => {};
    const action = first === "Hücum et" ? mocks.attack : mocks.duel;
    action.mockImplementationOnce(() => new Promise<object>(resolve => { finish = resolve; }));
    render(<ProfileCombatStatus target="target" own={false} attackOnly level={5} opponentLevel={5} />);
    fireEvent.click(screen.getByRole("button", { name: first }));
    fireEvent.click(screen.getByRole("button", { name: first === "Hücum et" ? "Duel et" : "Hücum et" }));
    expect(action).toHaveBeenCalledTimes(1);
    expect(first === "Hücum et" ? mocks.duel : mocks.attack).not.toHaveBeenCalled();
    finish({});
    await waitFor(() => expect(mocks.invalidate).toHaveBeenCalled());
  });
  it("mövcud səviyyə məhdudiyyətini saxlayır", () => {
    render(<ProfileCombatStatus target="target" own={false} attackOnly level={5} opponentLevel={7} />);
    fireEvent.click(screen.getByRole("button", { name: "Hücum et" }));
    fireEvent.click(screen.getByRole("button", { name: "Duel et" }));
    expect(mocks.attack).not.toHaveBeenCalled(); expect(mocks.duel).not.toHaveBeenCalled();
  });
  it("qalxan qüvvədə olanda əməliyyat göndərmir", () => {
    mocks.data.until = "2026-12-02T12:53:00Z";
    render(<ProfileCombatStatus target="target" own={false} attackOnly level={5} opponentLevel={5} />);
    fireEvent.click(screen.getByRole("button", { name: "Hücum et" }));
    fireEvent.click(screen.getByRole("button", { name: "Duel et" }));
    expect(mocks.attack).not.toHaveBeenCalled(); expect(mocks.duel).not.toHaveBeenCalled();
  });
});