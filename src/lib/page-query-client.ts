import { QueryClient, type DefaultError, type EnsureQueryDataOptions, type QueryKey, type QueryObserverOptions, type DefaultedQueryObserverOptions } from "@tanstack/react-query";

/** Cached pages no older than this open instantly while refreshing in the background. */
export const INSTANT_MAX_AGE_MS = 60_000;

// Route reads reuse fresh data and await stale/invalidated data; access checks remain explicit.
export class PageQueryClient extends QueryClient {
  // Enforce manual refresh even when a page retains an older polling option.
  override defaultQueryOptions<
    TQueryFnData = unknown,
    TError = DefaultError,
    TData = TQueryFnData,
    TQueryData = TQueryFnData,
    TQueryKey extends QueryKey = QueryKey,
    TPageParam = never,
  >(options: QueryObserverOptions<TQueryFnData, TError, TData, TQueryData, TQueryKey, TPageParam> | DefaultedQueryObserverOptions<TQueryFnData, TError, TData, TQueryData, TQueryKey>): DefaultedQueryObserverOptions<TQueryFnData, TError, TData, TQueryData, TQueryKey> {
    return {
      ...super.defaultQueryOptions(options),
      refetchInterval: false,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      refetchOnMount: false,
    };
  }

  override ensureQueryData<
    TQueryFnData,
    TError = DefaultError,
    TData = TQueryFnData,
    TQueryKey extends QueryKey = QueryKey,
  >(options: EnsureQueryDataOptions<TQueryFnData, TError, TData, TQueryKey>): Promise<TData> {
    // A recent page opens at once from cache and refreshes behind it; taps never wait on the network.
    // Invalidated, missing, must-be-fresh (staleTime 0) or old data is still awaited, so a confirmed
    // balance or bag change never shows its previous value.
    const state = this.getQueryState<TQueryFnData, TError>(options.queryKey);
    const fallback = this.getDefaultOptions().queries?.staleTime;
    const stale = typeof options.staleTime === "number" ? options.staleTime : options.staleTime === undefined && typeof fallback === "number" ? fallback : 0;
    if (state && state.status === "success" && !state.isInvalidated && stale > 0) {
      const age = Date.now() - state.dataUpdatedAt;
      if (age > stale && age <= INSTANT_MAX_AGE_MS) {
        void this.prefetchQuery(options);
        return Promise.resolve(state.data as TData);
      }
    }
    // fetchQuery deduplicates parallel reads and reuses fresh cache entries.
    return this.fetchQuery(options);
  }
}