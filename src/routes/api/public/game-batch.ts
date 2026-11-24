import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/game-batch")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { dispatchBatch } = await import("@/lib/batch-dispatch.server");
        return dispatchBatch(request);
      },
    },
  },
});