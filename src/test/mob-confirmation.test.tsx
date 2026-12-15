import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MobConfirmation } from "@/components/mob-confirmation";

const calls = vi.hoisted(() => ({ read: vi.fn(), answer: vi.fn(), navigate: vi.fn(), signOut: vi.fn().mockResolvedValue({}) }));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => calls.navigate }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { signOut: calls.signOut } } }));
vi.mock("@/lib/mob-confirmation.functions", () => ({
  readMobConfirmation: calls.read, answerMobConfirmation: calls.answer,
}));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("mob confirmation interaction", () => {
  it("does not request confirmation during ordinary rounds", () => {
    const cache = new QueryClient();
    cache.setQueryData(["mob-confirmation", "player"], { required: false });
    render(<QueryClientProvider client={cache}><MobConfirmation userId="player" required={false} /></QueryClientProvider>);
    expect(calls.read).not.toHaveBeenCalled();
  });

  it("reads confirmation on first entry even when the profile snapshot is stale", async () => {
    calls.read.mockResolvedValue({ required: true, id: "10000000-0000-4000-8000-000000000003", target: 3, choices: [3,5,8,1], retry_seconds: 0 });
    const cache = new QueryClient();
    render(<QueryClientProvider client={cache}><MobConfirmation userId="player" required={false} /></QueryClientProvider>);
    expect(await screen.findByRole("button", { name: "[ 3 ]" })).toBeTruthy();
  });

  it("sends a wrong answer silently to the menu", async () => {
    const id = "10000000-0000-4000-8000-000000000004";
    calls.read.mockResolvedValue({ required: true, id, target: 3, choices: [3,5,8,1], retry_seconds: 0 });
    calls.answer.mockResolvedValue({ required: true, wrong: true, id: "10000000-0000-4000-8000-000000000005", target: 1, choices: [1,2,3,4], retry_seconds: 2 });
    const cache = new QueryClient();
    render(<QueryClientProvider client={cache}><MobConfirmation userId="player" required /></QueryClientProvider>);
    fireEvent.click(await screen.findByRole("button", { name: "[ 5 ]" }));
    await waitFor(() => expect(calls.navigate).toHaveBeenCalledWith({ to: "/game" }));
    expect(calls.signOut).not.toHaveBeenCalled();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("signs out and sends the player to the login page on the third wrong answer", async () => {
    const id = "10000000-0000-4000-8000-000000000006";
    calls.read.mockResolvedValue({ required: true, id, target: 3, choices: [3,5,8,1], retry_seconds: 0 });
    calls.answer.mockResolvedValue({ required: true, wrong: true, id: "10000000-0000-4000-8000-000000000007", target: 1, choices: [1,2,3,4], retry_seconds: 600 });
    const cache = new QueryClient();
    render(<QueryClientProvider client={cache}><MobConfirmation userId="player" required /></QueryClientProvider>);
    fireEvent.click(await screen.findByRole("button", { name: "[ 5 ]" }));
    await waitFor(() => expect(calls.signOut).toHaveBeenCalledWith({ scope: "local" }));
    await waitFor(() => expect(calls.navigate).toHaveBeenCalledWith({ to: "/", replace: true }));
  });

  it("submits the selected number with its challenge and clears on success", async () => {
    const id = "10000000-0000-4000-8000-000000000001";
    calls.read.mockResolvedValue({ required: true, id, target: 7, choices: [2,7,9,4], retry_seconds: 0 });
    calls.answer.mockResolvedValue({ required: false });
    const cache = new QueryClient({ defaultOptions: { queries: { refetchOnMount: false } } });
    render(<QueryClientProvider client={cache}><MobConfirmation userId="player" required /></QueryClientProvider>);
    fireEvent.click(await screen.findByRole("button", { name: "[ 7 ]" }));
    await waitFor(() => expect(calls.answer).toHaveBeenCalledWith({ data: { id, choice: 7 } }));
    await waitFor(() => expect(cache.getQueryData(["mob-confirmation", "player"])).toEqual({ required: false }));
    expect(screen.queryByRole("button", { name: "[ 7 ]" })).toBeNull();
  });

  it("reads a fresh challenge again for the next 50-win cycle despite cached success", async () => {
    calls.read.mockResolvedValue({ required: true, id: "second", target: 4, choices: [1,4,5,6], retry_seconds: 0 });
    const cache = new QueryClient({ defaultOptions: { queries: { refetchOnMount: false } } });
    cache.setQueryData(["mob-confirmation", "player"], { required: false });
    const view = render(<QueryClientProvider client={cache}><MobConfirmation userId="player" required={false} /></QueryClientProvider>);
    view.rerender(<QueryClientProvider client={cache}><MobConfirmation userId="player" required /></QueryClientProvider>);
    expect(await screen.findByRole("button", { name: "[ 4 ]" })).toBeEnabled();
    expect(calls.read).toHaveBeenCalledTimes(1);
  });

  it("shows the confirmed 50th-win challenge immediately even while the profile is stale", async () => {
    const id = "10000000-0000-4000-8000-000000000050";
    calls.read.mockResolvedValue({ required: true, id, target: 8, choices: [3,8,1,6], retry_seconds: 0 });
    calls.answer.mockResolvedValue({ required: false });
    const cache = new QueryClient({ defaultOptions: { queries: { refetchOnMount: false } } });
    render(<QueryClientProvider client={cache}><MobConfirmation userId="player" required={false} /></QueryClientProvider>);
    await cache.fetchQuery({ queryKey: ["mob-confirmation", "player"], queryFn: calls.read });
    fireEvent.click(await screen.findByRole("button", { name: "[ 8 ]" }));
    await waitFor(() => expect(calls.answer).toHaveBeenCalledWith({ data: { id, choice: 8 } }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "[ 8 ]" })).toBeNull());
    cache.clear();
  });
});