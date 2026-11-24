import { PageQueryClient } from "@/lib/page-query-client";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { installBatchedFetch } from "@/lib/batched-fetch";

export const getRouter = () => {
  installBatchedFetch();
  const queryClient = new PageQueryClient({
    defaultOptions: { queries: { staleTime: 20_000, gcTime: 10 * 60_000, refetchOnWindowFocus: false, retry: 1 } },
  });

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
    defaultPreload: false,
    defaultPendingComponent: () => null,
    defaultPendingMs: 60_000,
    defaultPendingMinMs: 0,
  });

  return router;
};
