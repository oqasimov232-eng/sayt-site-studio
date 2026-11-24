import { QueryClient, type DefaultError, type EnsureQueryDataOptions, type QueryKey, type QueryObserverOptions, type DefaultedQueryObserverOptions } from "@tanstack/react-query";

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
    // fetchQuery deduplicates parallel reads and reuses fresh cache entries.
    // Never render an expired balance/inventory first and replace it later.
    return this.fetchQuery(options);
  }
}