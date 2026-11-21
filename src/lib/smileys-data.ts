import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const smileysQuery = queryOptions({
  queryKey: ["smileys"], staleTime: 600_000,
  queryFn: async () => {
    const { data, error } = await supabase.from("game_smileys").select("id,code,category,image_url").order("created_at");
    if (error) throw error;
    return data ?? [];
  },
});