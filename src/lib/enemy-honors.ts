export type EnemyPlace = 1 | 2 | 3;
export function visibleEnemyHonorAvatar(avatar: string | undefined, place: EnemyPlace | undefined) {
  return place ? undefined : avatar;
}
export function enemyHonors(rows: readonly { id: string; value: number }[]) {
  const result = new Map<string, EnemyPlace>();
  for (const row of rows) {
    if (row.value <= 0 || result.has(row.id)) continue;
    const place = result.size + 1;
    if (place > 3) break;
    result.set(row.id, place as EnemyPlace);
  }
  return result;
}
export function enemyHonorDay(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Baku", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}