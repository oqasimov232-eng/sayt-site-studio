import { createContext, Fragment, useContext, type ReactNode } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { readChatItems } from "@/lib/chat-items.functions";
import { splitItemCodes, type ChatItem } from "@/lib/chat-item-rules";
import { rarityText } from "@/lib/items-data";
import { SmileyText } from "./smiley-text";

const ItemContext = createContext<ChatItem[]>([]);

export function ChatItemProvider({ messages, userId, children }: { messages: { id: string; body: string }[]; userId: string; children: ReactNode }) {
  const read = useServerFn(readChatItems);
  const ids = messages.filter(m => splitItemCodes(m.body).some(p => p.no)).map(m => m.id);
  const { data: entries = [] } = useQuery({ queryKey: ["chat-item-references", userId, ids], queryFn: async () => {
    const result: ChatItem[] = [];
    for (let i = 0; i < ids.length; i += 15) result.push(...await read({ data: { messages: ids.slice(i, i + 15) } }));
    return result;
  }, enabled: ids.length > 0, staleTime: 60000 });
  return <ItemContext.Provider value={entries}>{children}</ItemContext.Provider>;
}

export function ChatItemText({ text, messageId }: { text: string; messageId: string }) {
  const entries = useContext(ItemContext);
  const location = useLocation();
  return <>{splitItemCodes(text).map((part, index) => {
    const item = part.no ? entries.find(r => r.message_id === messageId && r.no === part.no) : undefined;
    return <Fragment key={index}>{item ? <Link to="/shared-item/$id" params={{ id: item.no }} search={{ message: item.message_id, from: location.href }} className={`game-text-link ${rarityText(item.rarity)}`}>[{item.name}]</Link> : <SmileyText text={part.text} />}</Fragment>;
  })}</>;
}