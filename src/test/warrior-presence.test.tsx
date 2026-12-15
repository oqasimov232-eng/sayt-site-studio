import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { WarriorPresence, formatPresenceTime } from "@/components/warrior-presence";

describe("Warrior presence", () => {
  it("shows offline last activity with Baku date and hour even after today's visit", () => {
    const html = renderToStaticMarkup(<WarriorPresence online={false} lastSeen="2026-12-15T05:27:00Z" />);
    expect(html).toContain("Son giriş: 15.12.2026, 09:27");
    expect(html).not.toContain("Hal hazırda oyunda deyil");
  });
  it("keeps the online status for an active player", () => {
    const html = renderToStaticMarkup(<WarriorPresence online lastSeen="2026-12-15T05:27:00Z" />);
    expect(html).toContain("Hal hazırda oyundadır");
    expect(html).not.toContain("Son giriş:");
  });
  it("formats a previous UTC day as the actual Baku day", () => {
    expect(formatPresenceTime("2026-12-14T20:10:00Z")).toBe("15.12.2026, 00:10");
  });
});