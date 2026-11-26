import { createFileRoute, Link, useCanGoBack, useRouter } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { z } from "zod";
import { readChatItems } from "@/lib/chat-items.functions";
import { chatItemInput } from "@/lib/chat-item-rules";
import { gameHead } from "@/lib/game-data";
import { rarityClass, rarityText } from "@/lib/items-data";
import { GameShell } from "@/components/game-shell";
import { RarityIcon } from "@/components/rarity-icon";
import { Button } from "@/components/ui/button";

const searchSchema = z.object({
  message: z.string().uuid(),
  from: z.string().regex(/^\/(?:chat(?:\?[^#]*)?|mail\/[0-9a-f-]{36})$/i).catch("/chat"),
});
const sharedItemQuery = (userId: string, message: string, id: string) => queryOptions({
  queryKey: ["shared-item", userId, message, id],
  staleTime: 0,
  queryFn: async () => {
    const data = chatItemInput.parse({ messages: [message], detail: Number(id) });
    const rows = await readChatItems({ data });
    return rows.find(item => item.no === String(data.detail)) ?? null;
  },
});

export const Route = createFileRoute("/_authenticated/shared-item/$id")({
  staticData: { sitemap: false },
  validateSearch: searchSchema,
  loaderDeps: ({ search }) => ({ message: search.message }),
  loader: ({ context, params, deps }) => context.queryClient.ensureQueryData(sharedItemQuery(context.user.id, deps.message, params.id)),
  head: () => gameHead("Paylaşılan əşyaya bax", "CLAN.AZ yazışmasında paylaşılan əşyanın sahibi, mənşəyi və aktual göstəriciləri."),
  component: SharedItemPage,
});

function SharedItemPage() {
  const { user } = Route.useRouteContext();
  const { id } = Route.useParams();
  const { message, from } = Route.useSearch();
  const { data: item } = useSuspenseQuery(sharedItemQuery(user.id, message, id));
  const router = useRouter();
  const canGoBack = useCanGoBack();
  const lines = item?.detail?.lines ?? [];
  const level = lines.find(line => line.label === "Mərhələ");
  const finder = lines.find(line => line.label === "Tapıb");
  const owner = lines.find(line => line.label === "Məxsusdur");
  const statLabels = new Set(["Zərbə (min)", "Zərbə (max)", "Can", "Müdafiə", "Krit", "Anti Krit", "Uvorot", "Anti Uvorot"]);
  const renderLine = (line: (typeof lines)[number]) => <div key={line.label}><b>{line.label}:</b> {line.player_id ? <Link to="/warrior" search={{ id: line.player_id }}>{line.value}</Link> : line.value}</div>;
  return <GameShell userId={user.id}>
    {item?.detail ? <>
      <div className="game-item-head">
        {item.detail.icon_url ? <span className={`rarity-frame ${rarityClass(item.rarity)}`}><RarityIcon src={item.detail.icon_url} rarity={item.rarity} alt={item.name} /></span> : <span className="game-item-noicon" />}
        <div><div><b>Ad:</b> <span className={rarityText(item.rarity)}>{item.name}</span></div><div><b>İd nömresi:</b> [{item.no}]</div>{level && renderLine(level)}</div>
      </div>
      <div className="game-item-block">{finder && renderLine(finder)}{owner && renderLine(owner)}{lines.filter(line => !["Mərhələ", "Qiymət", "Tapıb", "Məxsusdur"].includes(line.label) && !statLabels.has(line.label)).map(renderLine)}</div>
      {item.kind === "item" && <><div className="wap-divider" /><div className="wap-title">Eşyanın göstericileri</div><div className="game-item-block">{lines.filter(line => statLabels.has(line.label)).map(renderLine)}</div></>}
      <div className="wap-divider" /><div className="game-item-block">{lines.filter(line => line.label === "Qiymət").map(renderLine)}</div>
    </> : <p className="game-inset">Əşya artıq mövcud deyil və ya paylaşım əlçatan deyil.</p>}
    <div className="game-item-back"><Button className="wap-btn" onClick={() => { if (canGoBack) router.history.back(); else void router.navigate({ href: from }); }}>Geri</Button></div>
  </GameShell>;
}