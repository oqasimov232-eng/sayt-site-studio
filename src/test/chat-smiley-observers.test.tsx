import { render, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { SmileyCodesProvider, SmileyText } from "@/components/smiley-text";

vi.mock("@/lib/smileys-data", () => ({
  smileysQuery: { queryKey: ["smileys", "codes"], queryFn: async () => [], staleTime: Infinity },
  smileyImageQuery: (id: string) => ({ queryKey: ["smileys", "image", id], queryFn: async () => "" }),
}));

describe("chat smiley subscriptions", () => {
  it("shares one catalog observer across ten messages and their fragments", async () => {
    const client = new QueryClient();
    const view = render(<QueryClientProvider client={client}><SmileyCodesProvider>
      {Array.from({ length: 30 }, (_, i) => <SmileyText key={i} text={`Mesaj ${i}`} />)}
    </SmileyCodesProvider></QueryClientProvider>);
    await waitFor(() => expect(client.getQueryCache().find({ queryKey: ["smileys", "codes"] })?.state.status).toBe("success"));
    expect(client.getQueryCache().find({ queryKey: ["smileys", "codes"] })?.getObserversCount()).toBe(1);
    expect(client.getQueryCache().getAll()).toHaveLength(1);
    view.unmount();
    client.clear();
  });
  it("retains standalone catalog loading outside chat", async () => {
    const client = new QueryClient();
    const view = render(<QueryClientProvider client={client}><SmileyText text="Salam" /></QueryClientProvider>);
    await waitFor(() => expect(client.getQueryCache().find({ queryKey: ["smileys", "codes"] })?.state.status).toBe("success"));
    expect(client.getQueryCache().find({ queryKey: ["smileys", "codes"] })?.getObserversCount()).toBe(1);
    view.unmount();
    client.clear();
  });
});