import type { FetchQueryOptions, QueryClient, QueryKey } from "@tanstack/react-query";

// Navigation never waits on a known state: cached access answers instantly and refreshes in the background
// (guards poll and redirect if it changes). Invalidated or missing state is always fetched first.
export function navigationQuery<T, K extends QueryKey>(cache: QueryClient, options: FetchQueryOptions<T, Error, T, K>) {
  const state = cache.getQueryState<T>(options.queryKey);
  if (state && state.status === "success" && !state.isInvalidated) {
    if (Date.now() - state.dataUpdatedAt > 5_000) void cache.fetchQuery({ ...options, staleTime: 5_000 }).catch(() => {});
    return Promise.resolve(state.data as T);
  }
  return cache.fetchQuery({ ...options, staleTime: 5_000 });
}
