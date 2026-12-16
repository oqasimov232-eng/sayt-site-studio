import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useLocation,
  useRouterState,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { supabase } from "@/integrations/supabase/client";
import { Toaster } from "@/components/ui/sonner";
import { NavigationError } from "@/components/navigation-error";
import { ZombieAccessGuard } from "@/components/zombie-access-guard";
import { DragonAccessGuard } from "@/components/dragon-access-guard";
import { PvpAccessGuard } from "@/components/pvp-access-guard";
import { GroupAccessGuard } from "@/components/group-access-guard";
import { BrowserEntryGuard } from "@/components/browser-entry-guard";
import { FloodGuard } from "@/components/flood-guard";
import { PlayerActivityGuard } from "@/components/player-activity-guard";
import { VersionGuard } from "@/components/version-guard";
import { WapFooter, WapSeoText } from "@/components/wap";
import { sessionTransitions } from "@/lib/session-transitions";
import { protectImageTouch } from "@/lib/image-touch";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold">404</h1>
        <p className="mt-2 text-sm text-muted-foreground">Səhifə tapılmadı.</p>
        <Link to="/" className="mt-6 inline-block rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground">
          Ana səhifə
        </Link>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "theme-color", content: "#3b3333" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-title", content: "CLAN.AZ" },
      { title: "Qanlı Əfsanə — Onlayn RPG" },
      { name: "description", content: "İnsanlar və Vampirlərin mətn əsaslı onlayn döyüş oyunu." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/favicon.png", type: "image/png" },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/app-icons/clan-180.png" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: NavigationError,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="az">
      <head>
        <HeadContent />
      </head>
      <body onTouchStart={() => {}}>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

// Own state: a tap re-renders only this bar, never the page tree under the root.
function NavProgress() {
  const pending = useRouterState({ select: s => s.status === "pending" || s.isLoading });
  const [flash, setFlash] = useState(0);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (!a || a.getAttribute("target") === "_blank") return;
      setFlash(n => n + 1);
      clearTimeout(t);
      t = setTimeout(() => setFlash(0), 450);
    };
    document.addEventListener("click", onClick, true);
    return () => { document.removeEventListener("click", onClick, true); clearTimeout(t); };
  }, []);
  if (!pending && flash === 0) return null;
  return <div key={flash} className={pending ? "nav-progress" : "nav-progress nav-progress-quick"} role="progressbar" aria-label="Səhifə açılır" />;
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();
  const { pathname } = useLocation();
  useEffect(() => protectImageTouch(document), []);
  useEffect(() => {
    const transition = sessionTransitions();
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      const change = transition(event, session?.user.id ?? null);
      if (change === "none") return;
      if (change === "profile") {
        void queryClient.invalidateQueries({ queryKey: ["profile", session?.user.id] });
        return;
      }
      // Run outside the auth callback, never clear cached pages on same-account focus.
      setTimeout(() => {
        if (change === "signed-out") queryClient.clear();
        void router.invalidate();
        if (change === "signed-in") void queryClient.invalidateQueries();
      }, 0);
    });
    // Wake token refresh as soon as a frozen mobile tab returns, before the next page guard runs.
    const wake = () => { if (document.visibilityState === "visible") { void supabase.auth.startAutoRefresh(); void supabase.auth.getSession().then(({ data: s }) => { if (s.session && (s.session.expires_at ?? 0) * 1000 - Date.now() < 120000) void supabase.auth.refreshSession(); }); } };
    document.addEventListener("visibilitychange", wake); window.addEventListener("focus", wake); window.addEventListener("online", wake);
    return () => { data.subscription.unsubscribe(); document.removeEventListener("visibilitychange", wake); window.removeEventListener("focus", wake); window.removeEventListener("online", wake); };
  }, [router, queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      <NavProgress />
      <PlayerActivityGuard><ZombieAccessGuard><DragonAccessGuard><PvpAccessGuard><GroupAccessGuard><BrowserEntryGuard><Outlet /></BrowserEntryGuard></GroupAccessGuard></PvpAccessGuard></DragonAccessGuard></ZombieAccessGuard></PlayerActivityGuard>
      {(pathname === "/" || pathname === "/index") && <div className="wap-shell"><WapSeoText /><WapFooter /></div>}
      <VersionGuard />
      <FloodGuard />
      <Toaster />
    </QueryClientProvider>
  );
}
