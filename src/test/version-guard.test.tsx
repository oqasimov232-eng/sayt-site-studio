import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, waitFor } from "@testing-library/react";
import { VersionGuard } from "@/components/version-guard";

vi.mock("@tanstack/react-router", () => ({ useLocation: () => ({ pathname: "/" }) }));

afterEach(() => {
  cleanup();
  document.querySelector('script[data-version-test]')?.remove();
  vi.unstubAllGlobals();
});

describe("mobile version return", () => {
  it("checks on entry and each mobile return, but not every tap", async () => {
    const script = document.createElement("script");
    script.type = "module";
    script.src = "/assets/index-current.js";
    script.dataset['versionTest'] = "true";
    document.head.append(script);
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
    const fetcher = vi.fn().mockImplementation(async () => new Response('<script type="module" src="/assets/index-current.js"></script>'));
    vi.stubGlobal("fetch", fetcher);
    render(<VersionGuard />);
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1));
    document.dispatchEvent(new Event("pointerdown"));
    expect(fetcher).toHaveBeenCalledTimes(1);
    window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
    document.dispatchEvent(new Event("visibilitychange"));
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(3));
    expect(fetcher).toHaveBeenLastCalledWith(expect.stringContaining("_clan_build="), { cache: "no-store", credentials: "omit" });
  });
});