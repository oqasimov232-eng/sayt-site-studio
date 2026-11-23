import { GamePagination } from "./game-pagination";
export const PAGE_SIZE = 10;
export function pageSlice<T>(list: T[], page: number) { return list.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE); }
export function ListPager({ total, page, onPage }: { total: number; page: number; onPage: (p: number) => void }) {
  const pages = Math.ceil(total / PAGE_SIZE);
  return <GamePagination classic page={page + 1} pages={pages} onChange={next => onPage(next - 1)} />;
}
