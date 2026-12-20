import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CharacterFigure } from "./character-figure";
import { equippedItemsQuery } from "@/lib/items-data";
import { playerAvatarQuery } from "@/lib/visual-products-data";

// Visible fighters reuse the warrior cache; off-screen rows do not fetch body images.
export function FactionFighter({ playerId }: { playerId: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!box.current) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { setVisible(true); observer.disconnect(); }
    });
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);
  const items = useQuery({ ...equippedItemsQuery(playerId), enabled: visible, staleTime: 300000 });
  const avatar = useQuery({ ...playerAvatarQuery(playerId), enabled: visible });
  return <div ref={box} className="faction-fighter" aria-label="İştirakçının döyüşçüsü">
    {visible && !items.isPending && !avatar.isPending && !items.isError && !avatar.isError &&
      <CharacterFigure playerId={playerId} avatar={avatar.data?.image_url} layers={(items.data ?? []).map(item => ({ key: item.id, ...item.item }))} />}
  </div>;
}