import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
export type DailyQuestState = { kills: number; distance: number; start: number; coordinate: number; completers: { user_id: string; login: string; quest: string; gold: number; exp: number }[] };
export const readDailyQuests = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { data, error } = await context.supabase.rpc("daily_quests_read");
  if (error) throw new Error("Tapşırıqlar açılmadı.");
  return data as unknown as DailyQuestState;
});
