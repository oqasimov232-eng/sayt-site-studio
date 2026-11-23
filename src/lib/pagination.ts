export function paginationNumbers(page: number, pages: number): number[] {
  const current = Math.max(1, Math.min(page, pages));
  const numbers = new Set<number>();
  for (let n = 1; n <= Math.min(3, pages); n++) numbers.add(n);
  for (let n = Math.max(1, pages - 2); n <= pages; n++) numbers.add(n);
  for (let n = Math.max(1, current - 1); n <= Math.min(pages, current + 1); n++) numbers.add(n);
  return [...numbers].sort((a, b) => a - b);
}