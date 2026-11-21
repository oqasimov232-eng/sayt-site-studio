import { Button } from "./ui/button";
export function GamePagination({ page, pages, onChange }: { page: number; pages: number; onChange: (page: number) => void }) {
  if (pages <= 1) return null;
  const numbers = Array.from({ length: pages }, (_, i) => i + 1).filter(n => pages <= 9 || n === 1 || n === pages || Math.abs(n - page) <= 2);
  return <nav className="game-pagination" aria-label="Səhifələr">{numbers.map((n, i) => <span key={n}>{i > 0 && n - (numbers[i - 1] ?? n) > 1 && <span> … </span>}<Button variant="ghost" className="game-text-link" aria-current={n === page ? "page" : undefined} disabled={n === page} onClick={() => onChange(n)}>[{n}]</Button></span>)}</nav>;
}