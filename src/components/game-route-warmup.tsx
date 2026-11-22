import { useEffect, useMemo } from "react";
import { useRouter } from "@tanstack/react-router";
import { corePagePaths, createCodeWarmer, internalPage } from "@/lib/route-warmup";

export function GameRouteWarmup({ enabled }: { enabled: boolean }) {
  const router = useRouter();
  const warm = useMemo(() => createCodeWarmer(async (pathname) => {
    const matches = router.matchRoutes(pathname);
    for (const match of matches) {
      const route = router.routesById[match.routeId];
      if (route) await router.loadRouteChunk(route);
    }
  }), [router]);

  useEffect(() => {
    if (!enabled) return;
    const prepare = (event: Event) => {
      if (!(event.target instanceof Element)) return;
      const link = event.target.closest<HTMLAnchorElement>("a[href]");
      if (!link || link.hasAttribute("download") || (link.target && link.target !== "_self")) return;
      const pathname = internalPage(link.href, window.location.origin);
      if (pathname) void warm(pathname);
    };
    // Pointer-down works for touch and mouse; focus also supports keyboards.
    document.addEventListener("pointerdown", prepare, { passive: true });
    document.addEventListener("focusin", prepare);
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let index = 0;
    const next = async () => {
      if (cancelled || document.visibilityState !== "visible") return;
      const path = corePagePaths[index++];
      if (!path) return;
      await warm(path);
      if (!cancelled) timer = setTimeout(() => { void next(); }, 300);
    };
    // Do not compete with navigation or spend scarce mobile bandwidth in bulk.
    if (!connection?.saveData && !["slow-2g", "2g"].includes(connection?.effectiveType ?? "")) {
      timer = setTimeout(() => { void next(); }, 1500);
    }
    return () => {
      cancelled = true;
      if (timer !== undefined) clearTimeout(timer);
      document.removeEventListener("pointerdown", prepare);
      document.removeEventListener("focusin", prepare);
    };
  }, [enabled, warm]);
  return null;
}