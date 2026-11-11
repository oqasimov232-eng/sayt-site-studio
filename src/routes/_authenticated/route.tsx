import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data: s } = await supabase.auth.getSession();
    let user = s.session?.user ?? null;
    if (!user) user = (await supabase.auth.getUser()).data.user;
    if (!user) throw redirect({ to: "/" });
    const data = { user };
    const { data: active } = await supabase.from("mob_battles").select("id").eq("user_id", data.user.id).eq("status", "active").order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (active && location.pathname !== `/battle/${active.id}`) throw redirect({ to: "/battle/$id", params: { id: active.id } });
    return { user: data.user };
  },
  component: () => <Outlet />,
});
