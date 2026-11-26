export function itemFinder(
  finderId: string | null | undefined,
  nickname: string | null | undefined,
  _pricePaid?: number | null,
) {
  if (finderId) return nickname || "—";
  return "Force";
}
