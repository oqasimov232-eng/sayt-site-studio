import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/** Light catalog: codes only. Images are data URLs (~0.5 MB in total), so they never ride along with page reads. */
export const smileysQuery = queryOptions({
  queryKey: ["smileys", "codes"], staleTime: 600_000,
  queryFn: async () => {
    const { data, error } = await supabase.from("game_smileys").select("id,code,category").order("created_at");
    if (error) throw error;
    return data ?? [];
  },
});
/** One image, fetched only when that smiley is actually shown, then kept for the whole session. */
export const smileyImageQuery = (id: string) => queryOptions({
  queryKey: ["smileys", "image", id], staleTime: Infinity, gcTime: Infinity,
  queryFn: async () => {
    const { data, error } = await supabase.from("game_smileys").select("image_url").eq("id", id).maybeSingle();
    if (error) throw error;
    return data?.image_url ?? "";
  },
});
/** Full catalog with images, for the admin editor only. */
export const smileyCatalogQuery = queryOptions({
  queryKey: ["smileys", "full"], staleTime: 600_000,
  queryFn: async () => {
    const { data, error } = await supabase.from("game_smileys").select("id,code,category,image_url").order("created_at");
    if (error) throw error;
    return data ?? [];
  },
});
