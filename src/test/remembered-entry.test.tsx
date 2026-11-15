import { render, screen, waitFor, cleanup } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ navigate: vi.fn(), getSession: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => ({ options }),
  useNavigate: () => mocks.navigate,
  ClientOnly: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { getSession: mocks.getSession } } }));
vi.mock("@/components/wap", () => ({
  WapShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  WapTitle: ({ children }: { children: React.ReactNode }) => <h1>{children}</h1>,
  WapMenu: () => null,
}));
vi.mock("@/lib/i18n", () => ({ useT: () => (text: string) => text, LanguageSwitch: () => null }));
import { Route } from "../routes/index";

beforeEach(() => { mocks.navigate.mockReset(); mocks.getSession.mockReset(); });
afterEach(cleanup);

it("opens the protected menu without showing password fields for a remembered account", async () => {
  mocks.getSession.mockResolvedValue({ data: { session: { user: { id: "player" } } } });
  const Component = Route.options.component;
  if (!Component) throw new Error("Ana səhifə yoxdur");
  render(<Component />);
  await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith({ to: "/game", replace: true }));
  expect(screen.queryByLabelText("Parol:")).toBeNull();
});

it("keeps login available when no account is remembered", async () => {
  mocks.getSession.mockResolvedValue({ data: { session: null } });
  const Component = Route.options.component;
  if (!Component) throw new Error("Ana səhifə yoxdur");
  render(<Component />);
  await screen.findByLabelText("Parol:");
  expect(mocks.navigate).not.toHaveBeenCalled();
});