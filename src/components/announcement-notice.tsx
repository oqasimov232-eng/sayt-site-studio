import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import zombie from "@/assets/announce-zombie.webp.asset.json";
import { announcementQuery, markAnnouncementRead } from "@/lib/announcement-data";
import { visibleAnnouncement } from "@/lib/announcement-rules";

export const announcementZombie = zombie.url;

/** Admin news in the menu; loads without blocking the menu and disappears for good after "Oxudum". */
export function AnnouncementNotice({ userId }: { userId: string }) {
  const cache = useQueryClient();
  const { data } = useQuery(announcementQuery(userId));
  const [read, setRead] = useState<ReadonlySet<string>>(new Set());
  const shown = visibleAnnouncement(data, read);
  if (!shown) return null;
  return <section className="yolka-notice" aria-label="Yenilik">
    <img src={announcementZombie} alt="" width={74} height={80} />
    <p className="announcement-body">{shown.body}</p>
    <Button variant="ghost" className="game-text-link yolka-notice-read" onClick={() => {
      setRead(prev => new Set(prev).add(shown.id));
      cache.setQueryData(announcementQuery(userId).queryKey, null);
      void markAnnouncementRead(shown.id).catch(() => { void cache.invalidateQueries({ queryKey: ["announcement", userId] }); });
    }}>✔ Oxudum</Button>
  </section>;
}
