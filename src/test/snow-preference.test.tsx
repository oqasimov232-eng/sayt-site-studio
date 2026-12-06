import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Snowfall, SnowToggle } from "@/components/snowfall";

beforeEach(() => localStorage.removeItem("clan-snow-enabled"));
afterEach(cleanup);

describe("qar yağışı seçimi", () => {
  it("söndürülür, yenidən açılanda seçim saxlanır və aktiv edilir", () => {
    const first = render(<><Snowfall /><SnowToggle /></>);
    expect(screen.getByRole("button").getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button"));
    expect(localStorage.getItem("clan-snow-enabled")).toBe("off");
    first.unmount();
    render(<><Snowfall /><SnowToggle /></>);
    expect(screen.getByRole("button").getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(screen.getByRole("button"));
    expect(localStorage.getItem("clan-snow-enabled")).toBe("on");
    expect(screen.getByRole("button").getAttribute("aria-pressed")).toBe("true");
  });
});