import { QueryClient, type DefaultError, type EnsureQueryDataOptions, type QueryKey, type QueryObserverOptions, type DefaultedQueryObserverOptions } from "@tanstack/react-query";

// Route loaders share stale-while-revalidate reads; access checks still use fetchQuery.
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
    // Explicit invalidation represents a confirmed game action. Never show the
    // pre-action inventory/balance while its replacement is still being read.
    if (this.getQueryState(options.queryKey)?.isInvalidated) {
      return this.fetchQuery(options);
    }
    return super.ensureQueryData({ revalidateIfStale: true, ...options });
  }
}