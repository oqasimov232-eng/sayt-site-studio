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
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { supabase } from "@/integrations/supabase/client";
import { Toaster } from "@/components/ui/sonner";
import { Button } from "@/components/ui/button";
import logo from "@/assets/klan-logo.png.asset.json";
import { ZombieAccessGuard } from "@/components/zombie-access-guard";
import { DragonAccessGuard } from "@/components/dragon-access-guard";
import { PvpAccessGuard } from "@/components/pvp-access-guard";
import { GroupAccessGuard } from "@/components/group-access-guard";
import { PlayerActivityGuard } from "@/components/player-activity-guard";
import { WapFooter, WapSeoText } from "@/components/wap";
import { sessionTransitions } from "@/lib/session-transitions";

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

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold">Səhifə yüklənmədi</h1>
        <Button
          onClick={() => {
            router.invalidate();
            reset();
          }}
          className="mt-6 rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground"
        >
          Yenidən cəhd et
        </Button>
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
      { title: "Qanlı Əfsanə — Onlayn RPG" },
      { name: "description", content: "İnsanlar və Vampirlərin mətn əsaslı onlayn döyüş oyunu." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: logo.url, type: "image/png" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="az">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();
  const { pathname } = useLocation();
  const navigating = useRouterState({ select: s => s.status === "pending" || s.isLoading });
  // Show the blue bar instantly on any in-app link tap, even before the router marks navigation pending.
  const [linkTapped, setLinkTapped] = useState(false);
  useEffect(() => {
    const onDown = (e: Event) => {
      const a = (e.target as HTMLElement | null)?.closest?.("a[href]");
      if (!a) return;
      const href = a.getAttribute("href") || "";
      if (href.startsWith("http") || href.startsWith("#") || href.startsWith("mailto:")) return;
      setLinkTapped(true);
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
  }, []);
  useEffect(() => {
    if (!linkTapped) return;
    if (navigating) { setLinkTapped(false); return; }
    const t = setTimeout(() => setLinkTapped(false), 1500);
    return () => clearTimeout(t);
  }, [linkTapped, navigating]);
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
      {(navigating || linkTapped) && <div className="nav-progress" role="progressbar" aria-label="Səhifə açılır" />}
      <PlayerActivityGuard><ZombieAccessGuard><DragonAccessGuard><PvpAccessGuard><GroupAccessGuard><Outlet /></GroupAccessGuard></PvpAccessGuard></DragonAccessGuard></ZombieAccessGuard></PlayerActivityGuard>
      {(pathname === "/" || pathname === "/index") && <div className="wap-shell"><WapSeoText /><WapFooter /></div>}
      <Toaster />
    </QueryClientProvider>
  );
}
