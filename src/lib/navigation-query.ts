import type { FetchQueryOptions, QueryClient, QueryKey } from "@tanstack/react-query";

// Invalidation always wins over the short navigation reuse window.
export function navigationQuery<T, K extends QueryKey>(cache: QueryClient, options: FetchQueryOptions<T, Error, T, K>) {
  return cache.fetchQuery({ ...options, staleTime: 5_000 });
}