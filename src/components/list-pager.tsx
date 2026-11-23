export const PAGE_SIZE = 10;
export function pageSlice<T>(list: T[], page: number) { return list.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE); }
export function ListPager({ total, page, onPage }: { total: number; page: number; onPage: (p: number) => void }) {
  const pages = Math.ceil(total / PAGE_SIZE);
  if (pages <= 1) return null;
  return <div className="wap-title">{Array.from({ length: pages }, (_, i) => i === page ? <b key={i}> [{i + 1}] </b> : <button key={i} type="button" className="game-link" onClick={() => onPage(i)}> {i + 1} </button>)}</div>;
}
