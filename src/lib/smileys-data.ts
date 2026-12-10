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
/** Collects ids asked for in the same tick and loads them with one request. */
export function createBatcher<T>(load: (ids: string[]) => Promise<Map<string, T>>, empty: T) {
  let waiting = new Map<string, { resolve: (v: T) => void; reject: (e: unknown) => void }[]>();
  let scheduled = false;
  return (id: string) => new Promise<T>((resolve, reject) => {
    const list = waiting.get(id) ?? [];
    list.push({ resolve, reject });
    waiting.set(id, list);
    if (scheduled) return;
    scheduled = true;
    setTimeout(() => {
      const batch = waiting; waiting = new Map(); scheduled = false;
      load([...batch.keys()]).then(
        found => batch.forEach((subs, key) => subs.forEach(sub => sub.resolve(found.get(key) ?? empty))),
        error => batch.forEach(subs => subs.forEach(sub => sub.reject(error))),
      );
    }, 0);
  });
}
const loadSmileyImage = createBatcher(async ids => {
  const { data, error } = await supabase.from("game_smileys").select("id,image_url").in("id", ids);
  if (error) throw error;
  return new Map((data ?? []).map(row => [row.id, row.image_url ?? ""]));
}, "");
/** One image, shown only when that smiley is rendered and kept for the whole session; a page's smileys share one request. */
export const smileyImageQuery = (id: string) => queryOptions({
  queryKey: ["smileys", "image", id], staleTime: Infinity, gcTime: Infinity,
  queryFn: () => loadSmileyImage(id),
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
