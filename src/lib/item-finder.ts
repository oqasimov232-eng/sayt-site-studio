export function itemFinder(finderId: string | null | undefined, nickname: string | null | undefined) {
  return finderId ? nickname || "—" : "Force";
}