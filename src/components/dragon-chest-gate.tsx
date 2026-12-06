import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { dragonAction } from "@/lib/dragon.functions";
import { dragonUnopenedBoxes, type DragonPendingGroup } from "@/lib/dragon-rules";
import { chestReward } from "@/lib/chest-rules";
import { ChestOpener } from "./chest-opener";
import box1 from "@/assets/zombie/box-1.png.asset.json";
import box2 from "@/assets/zombie/box-2.png.asset.json";
import box3 from "@/assets/zombie/box-3.png.asset.json";
import box4 from "@/assets/zombie/box-4.png.asset.json";
import box5 from "@/assets/zombie/box-5.png.asset.json";
const images = [box1.url, box2.url, box3.url, box4.url, box5.url];

// Read once per visit and again only when a dragon dies: no timers, so Dragon rooms stay fast.
export const dragonPendingQuery = (userId: string) => queryOptions({
  queryKey: ["dragon-pending", userId], staleTime: Infinity, retry: false,
  queryFn: async () => { const { data, error } = await supabase.rpc("dragon_pending_rewards"); if (error) throw error; return (data as unknown as DragonPendingGroup[] | null) ?? []; },
});

/** A dead dragon's earned boxes must be opened first, on any page and after any re-login. */
export function DragonChestGate({ userId }: { userId: string }) {
  const options = dragonPendingQuery(userId);
  const { data = [] } = useQuery(options);
  const action = useServerFn(dragonAction), cache = useQueryClient();
  const group = data[0];
  const boxes = group ? dragonUnopenedBoxes(group.damage, group.hp, group.rewards).map(box => ({ box, image: images[box - 1] ?? "" })) : [];
  return <ChestOpener title={group ? `Dragon Castle — ${group.name}` : "Dragon Castle"} boxes={boxes}
    open={async box => {
      if (!group) throw new Error("Qrup tapılmadı");
      const result = await action({ data: { action: "box", group: group.id, box } });
      for (const key of ["dragon", "profile", "owned", "consumables-owned"]) void cache.invalidateQueries({ queryKey: [key, userId] });
      return chestReward(result.message);
    }}
    onDone={() => cache.setQueryData(options.queryKey, [])} />;
}
