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

describe("Android release", () => {
  const nativeManifest = readFileSync("android-app/AndroidManifest.xml", "utf8");
  const activity = readFileSync("android-app/src/az/clan/game/MainActivity.java", "utf8");
  const apk = JSON.parse(readFileSync("src/assets/clan-android.apk.asset.json", "utf8")) as { url: string; size: number; content_type: string };

  it("starts only the real HTTPS game without requesting device permissions", () => {
    expect(activity).toContain('web.loadUrl("https://clan.az/")');
    expect(nativeManifest.match(/<uses-permission /g)).toHaveLength(1);
    expect(nativeManifest).toContain('android.permission.INTERNET');
    expect(nativeManifest).toContain('android:usesCleartextTraffic="false"');
    expect(nativeManifest).toContain('android:allowBackup="false"');
  });

  it("disables local file access, mixed content and native JavaScript bridges", () => {
    expect(activity).toContain("settings.setAllowFileAccess(false)");
    expect(activity).toContain("settings.setAllowContentAccess(false)");
    expect(activity).toContain("WebSettings.MIXED_CONTENT_NEVER_ALLOW");
    expect(activity).not.toContain("addJavascriptInterface");
    expect(activity).not.toContain(".proceed()");
  });

  it("serves a real Android package rather than a home-screen shortcut", () => {
    expect(apk.url).toMatch(/^\/__l5e\/assets-v1\/.+\/clan\.az\.apk$/);
    expect(apk.content_type).toBe("application/vnd.android.package-archive");
    expect(apk.size).toBeGreaterThan(20000);
  });
});