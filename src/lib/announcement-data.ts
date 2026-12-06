import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Announcement } from "@/lib/announcement-rules";

/** The newest admin announcement this player has not marked read; one tiny read per menu visit, never polled. */
export const announcementQuery = (userId: string) => queryOptions({
  queryKey: ["announcement", userId],
  staleTime: 60_000,
  queryFn: async (): Promise<Announcement | null> => {
    const { data, error } = await supabase.rpc("announcement_current");
    if (error) throw new Error(error.message);
    return (data as Announcement | null) ?? null;
  },
});
export async function markAnnouncementRead(id: string) {
  const { error } = await supabase.rpc("announcement_mark_read", { _id: id });
  if (error) throw new Error(error.message);
}
export async function adminSetAnnouncement(body: string) {
  const { error } = await supabase.rpc("admin_announcement_set", { _body: body });
  if (error) throw new Error(error.message);
}
