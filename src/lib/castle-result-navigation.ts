import type { CastleState } from "@/lib/castles.functions";

export async function advanceCastleFromResult(
  direction: "forward" | "back",
  action: (direction: "forward" | "back") => Promise<CastleState>,
  confirm: (state: CastleState) => void,
  open: (battle: string | null) => Promise<unknown>,
) {
  const state = await action(direction);
  confirm(state);
  await open(state.battle);
}