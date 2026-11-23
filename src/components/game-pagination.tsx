import { Button } from "./ui/button";
import { paginationNumbers } from "@/lib/pagination";
export function GamePagination({ page, pages, onChange, compact = false, classic = false }: { page: number; pages: number; onChange: (page: number) => void; compact?: boolean; classic?: boolean }) {
  if (pages <= 1) return null;
  const current = Math.max(1, Math.min(page, pages));
  const numbers = compact || classic ? paginationNumbers(current, pages) : Array.from({ length: pages }, (_, i) => i + 1).filter(n => pages <= 9 || n === 1 || n === pages || Math.abs(n - current) <= 2);
  if (classic) {
    return <nav className="game-pagination game-pagination-classic" aria-label="Səhifələr">
      {current < pages && <div><Button variant="ghost" className="game-text-link" onClick={() => onChange(current + 1)}>Növbəti</Button></div>}
      <div>{numbers.map((n, i) => <span key={n}>{i > 0 && (n - (numbers[i - 1] ?? n) > 1 ? <span>,...,</span> : <span>,</span>)}<Button variant="ghost" className="game-text-link" aria-current={n === current ? "page" : undefined} disabled={n === current} onClick={() => onChange(n)}>{n}</Button></span>)}</div>
    </nav>;
  }
  return <nav className="game-pagination" aria-label="Səhifələr">
    {numbers.map((n, i) => <span key={n}>{i > 0 && n - (numbers[i - 1] ?? n) > 1 && <span> … </span>}<Button variant="ghost" className="game-text-link" aria-current={n === current ? "page" : undefined} disabled={n === current} onClick={() => onChange(n)}>[{n}]</Button></span>)}
  </nav>;
}