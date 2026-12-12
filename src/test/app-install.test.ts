import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const manifest = JSON.parse(readFileSync("public/manifest.webmanifest", "utf8")) as {
  start_url: string;
  scope: string;
  display: string;
  icons: Array<{ src: string; sizes: string; purpose: string }>;
};

describe("home-screen app", () => {
  it("starts at the existing sign-in and keeps all game paths in scope", () => {
    expect(manifest.start_url).toBe("/");
    expect(manifest.scope).toBe("/");
    expect(manifest.display).toBe("standalone");
  });

  it("provides square install and maskable icons of their declared sizes", () => {
    expect(manifest.icons.map(icon => icon.sizes)).toEqual(["192x192", "512x512", "512x512"]);
    expect(manifest.icons.some(icon => icon.purpose === "maskable")).toBe(true);
    for (const icon of manifest.icons) {
      const png = readFileSync(`public${icon.src}`);
      const size = Number(icon.sizes.split("x")[0]);
      expect(png.readUInt32BE(16)).toBe(size);
      expect(png.readUInt32BE(20)).toBe(size);
    }
  });
});