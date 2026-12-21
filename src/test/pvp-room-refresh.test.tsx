import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PvpData } from "@/lib/pvp-rules";
import { PvpRoom } from "@/components/pvp-room";

const mocks = vi.hoisted(() => ({
  data: null as PvpData | null,
  fresh: null as PvpData | null,
  navigate: vi.fn(), read: vi.fn(), invalidate: vi.fn(), cancel: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => mocks.navigate, Link: ({ children }: { children: ReactNode }) => <span>{children}</span> }));
vi.mock("@tanstack/react-query", () => ({
  useSuspenseQuery: (options: { queryKey: string[] }) => ({ data: options.queryKey[0] === "pvp" ? mocks.data : [] }),
  useQuery: () => ({ data: [] }),
  useQueryClient: () => ({ cancelQueries: mocks.cancel, invalidateQueries: mocks.invalidate, setQueryData: (_key: unknown, data: PvpData) => { mocks.data = data; } }),
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/pvp.functions", () => ({ pvpAction: vi.fn(), sendPvpChat: vi.fn(), readPvp: mocks.read }));
vi.mock("@/lib/pvp-data", () => ({ pvpQuery: () => ({ queryKey: ["pvp"] }), pvpChatQuery: () => ({ queryKey: ["pvp-chat"] }) }));
vi.mock("@/lib/combat-invites", () => ({ combatInvitesQuery: () => ({}) }));
vi.mock("@/components/game-shell", () => ({ GameShell: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock("@/components/player-name", () => ({ PlayerName: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock("@/components/smiley-text", () => ({ SmileyText: () => null }));
vi.mock("@/components/battle-potions", () => ({ BattlePotions: () => null }));
vi.mock("@/components/combat-invite-button", () => ({ CombatInviteButton: () => null }));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.invalidate.mockResolvedValue(undefined); mocks.cancel.mockResolvedValue(undefined);
  mocks.read.mockImplementation(async () => mocks.fresh);
});
afterEach(cleanup);

describe("döyüş otağının yenilənməsi", () => {
  it.each(["room", "strike"] as const)("bitmiş döyüşdə son iki qılınc qalır: %s", view => {
    const member = { user_id: "captain", login: "Rəhbər", team: 0, hp: 50, max_hp: 50, fighting: true, switched_at: null, attack: null, defend: null, side: "insan", level: 5 };
    mocks.data = {
      server_now: "2026-12-21T17:00:00Z", active: null, candidates: [], invitations: [],
      battle: { id: "battle", attacker_id: "captain", defender_id: "rival", status: "finished", winner: 0, round: 1, deadline: "2026-12-21T17:00:00Z", rank_reward: 4, log: [] },
      members: [member, { ...member, user_id: "rival", login: "Rəqib", team: 1, hp: 0, side: "vampir" }, { ...member, user_id: "helper", login: "Köməkçi", fighting: false }],
    };
    render(<PvpRoom id="battle" userId="captain" view={view} />);
    expect(screen.getAllByRole("img", { name: "Son döyüşçü" })).toHaveLength(2);
  });
  it.each([false, true])("köməkçi döyüşə keçəndə Yenilə otaqdan çıxarmır (qrup: %s)", async isGroup => {
    const own = { user_id: "helper", login: "Köməkçi", team: 0, hp: 50, max_hp: 50, fighting: false, switched_at: null, attack: null, defend: null, side: "insan", level: 5 };
    mocks.data = {
      server_now: "2026-12-02T20:00:00Z", active: "battle", candidates: [], invitations: [],
      battle: { id: "battle", attacker_id: "captain", defender_id: "rival", status: "active", winner: null, round: 1, deadline: "2026-12-02T20:01:00Z", rank_reward: 4, log: [], is_duel: false, is_group: isGroup },
      members: [own],
    };
    mocks.fresh = { ...mocks.data, members: [{ ...own, fighting: true }] };
    render(<PvpRoom id="battle" userId="helper" view="room" />);
    fireEvent.click(screen.getByRole("button", { name: "Yenilə" }));
    await waitFor(() => expect(mocks.invalidate).toHaveBeenCalledWith({ queryKey: ["pvp-chat", "battle"] }));
    expect(mocks.read).toHaveBeenCalledTimes(1);
    expect(mocks.data.members[0]?.fighting).toBe(true);
    expect(mocks.navigate).not.toHaveBeenCalled();
  });
});