export function itemFinder(
  finderId: string | null | undefined,
  nickname: string | null | undefined,
  pricePaid?: number | null,
) {
  if (finderId) return nickname || "—";
  return (pricePaid ?? 0) > 0 ? "Mərkəz dükan" : "Force";
}
