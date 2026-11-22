import { QueryClient, type DefaultError, type EnsureQueryDataOptions, type QueryKey } from "@tanstack/react-query";

// Route loaders share stale-while-revalidate reads; access checks still use fetchQuery.
export class PageQueryClient extends QueryClient {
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