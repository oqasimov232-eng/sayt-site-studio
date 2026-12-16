import { QueryClient, type DefaultError, type EnsureQueryDataOptions, type QueryKey, type QueryObserverOptions, type DefaultedQueryObserverOptions } from "@tanstack/react-query";

/** Heavy catalogs and data-URL images keep their explicit long-lived cache. */
const CATALOG_CACHE_MIN_STALE_MS = 60_000;

// Dynamic route reads always await the latest server value; only stable catalogs reuse fresh entries.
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
    const fallback = this.getDefaultOptions().queries?.staleTime;
    const stale = typeof options.staleTime === "number" ? options.staleTime : options.staleTime === undefined && typeof fallback === "number" ? fallback : 0;
    const navigationStaleTime = stale >= CATALOG_CACHE_MIN_STALE_MS ? stale : 0;
    // One click causes one awaited read; concurrent loaders still share the same request.
    return this.fetchQuery({ ...options, staleTime: navigationStaleTime });
  }
}