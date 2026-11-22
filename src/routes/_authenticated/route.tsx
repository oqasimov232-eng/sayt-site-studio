import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { navigationQuery } from "@/lib/navigation-query";
import { consumeBattleEntry } from "@/lib/battle-entry";

export const Route = createFileRoute("/_authenticated")({
  staticData: { sitemap: "exclude-subtree" },
  ssr: false,
  beforeLoad: async ({ location, context }) => {
    const { data: s } = await supabase.auth.getSession();
    let user = s.session?.user ?? null;
    // Mobile browsers freeze background token refresh; retry silently before treating the player as signed out.
    if (!user) user = (await supabase.auth.refreshSession()).data.session?.user ?? null;
    if (!user) user = (await supabase.auth.getUser()).data.user;
    if (!user) { await new Promise(r => setTimeout(r, 800)); user = (await supabase.auth.refreshSession()).data.session?.user ?? (await supabase.auth.getSession()).data.session?.user ?? null; }
    if (!user) throw redirect({ to: "/" });
    const data = { user };
    const options = { queryKey: ["mob-access", user.id], queryFn: async () => {
      const result = await supabase.from("mob_battles").select("id").eq("user_id", data.user.id).eq("status", "active").order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (result.error) throw result.error;
      return result.data;
    } };
    // A battle screen must always check completion before leaving it.
    const cached = context.queryClient.getQueryData<{ id: string } | null>(options.queryKey);
    const confirmed = consumeBattleEntry(context.queryClient, user.id, location.pathname);
    const active = confirmed ?? (location.pathname.startsWith("/battle/") || (cached && location.pathname !== `/battle/${cached.id}`)
      ? await context.queryClient.fetchQuery({ ...options, staleTime: 0 })
      : await navigationQuery(context.queryClient, options));
    if (active && location.pathname !== `/battle/${active.id}`) throw redirect({ to: "/battle/$id", params: { id: active.id } });
    return { user: data.user };
  },
  component: () => <Outlet />,
});
