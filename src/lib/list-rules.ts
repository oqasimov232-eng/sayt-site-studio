export const CHAT_PAGE_SIZE = 15;
export const BAG_PAGE_SIZE = 8;
export const CHAT_MIN_LEVEL = 2;
export function paginate<T>(rows: readonly T[], page: number, size: number) {
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const current = Math.min(pages, Math.max(1, Math.floor(page)));
  return { rows: rows.slice((current - 1) * size, current * size), page: current, pages };
}
export function newestFirst<T extends { id: string; created_at?: string; bagged_at?: string | null }>(rows: T[]) {
  return [...rows].sort((a, b) => Date.parse(b.bagged_at ?? b.created_at ?? "1970-01-01") - Date.parse(a.bagged_at ?? a.created_at ?? "1970-01-01") || a.id.localeCompare(b.id));
}
export function invitationLocked(status?: string) { return status === "pending" || status === "accepted"; }