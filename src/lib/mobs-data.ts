import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

export type GameMob = Database["public"]["Tables"]["game_mobs"]["Row"];

/** Wild mobs a player can meet: own level, one below and one above. */
export function mobLevels(level: number) {
  return [level - 1, level, level + 1].filter((l) => l >= 1);
}

export const allMobsQuery = queryOptions({
  queryKey: ["mobs-all"],
  queryFn: async () => {
    const { data, error } = await supabase.from("game_mobs").select("*").order("level").order("name");
    if (error) throw error;
    return data;
  },
});
export const wildMobsQuery = (level: number) => queryOptions({
  queryKey: ["mobs-wild", level],
  queryFn: async () => {
    const { data, error } = await supabase.from("game_mobs").select("*").in("level", mobLevels(level));
    if (error) throw error;
    return [...data].sort(() => Math.random() - 0.5);
  },
});
export const mobQuery = (id: string) => queryOptions({
  queryKey: ["mob", id],
  queryFn: async () => {
    const { data, error } = await supabase.from("game_mobs").select("*").eq("id", id).maybeSingle();
    if (error) throw error;
    return data;
  },
});
