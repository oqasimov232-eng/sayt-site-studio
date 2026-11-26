import { Link } from "@tanstack/react-router";
import { createContext, Fragment, useContext, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { readChatItems } from "@/lib/chat-items.functions";
import { splitItemCodes, type ChatItem } from "@/lib/chat-item-rules";
import { rarityText, rarityClass } from "@/lib/items-data";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "./ui/dialog";
import { RarityIcon } from "./rarity-icon";
import { SmileyText } from "./smiley-text";

const ItemContext = createContext<{ entries: ChatItem[]; open: (item: ChatItem) => void }>({ entries: [], open: () => {} });

export function ChatItemProvider({ messages, userId, children }: { messages: { id: string; body: string }[]; userId: string; children: ReactNode }) {
  const read = useServerFn(readChatItems);
  const ids = messages.filter(m => splitItemCodes(m.body).some(p => p.no)).map(m => m.id);
  const { data: entries = [] } = useQuery({ queryKey: ["chat-item-references", userId, ids], queryFn: () => read({ data: { messages: ids } }), enabled: ids.length > 0, staleTime: 60000 });
  const [selected, setSelected] = useState<ChatItem | null>(null);
  const [error, setError] = useState("");
  async function open(item: ChatItem) {
    setSelected(item); setError("");
    try {
      const fresh = await read({ data: { messages: [item.message_id], detail: Number(item.no) } });
      const next = fresh.find(r => r.no === item.no && r.kind === item.kind);
      setSelected(current => current?.message_id === item.message_id && current.no === item.no ? next ?? current : current);
      if (!next) setError("Məhsul artıq mövcud deyil və ya paylaşım əlçatan deyil.");
    } catch { setError("Göstəricilər açıla bilmədi. Yenidən cəhd edin."); }
  }
  return <ItemContext.Provider value={{ entries, open: item => void open(item) }}>
    {children}
    <Dialog open={selected !== null} onOpenChange={value => { if (!value) { setSelected(null); setError(""); } }}>
      <DialogContent className="max-h-[85dvh] w-[calc(100%_-_2rem)] max-w-lg overflow-y-auto">
        <DialogTitle className={rarityText(selected?.rarity)}>{selected?.name}</DialogTitle>
        <DialogDescription>İd: [{selected?.no}]</DialogDescription>
        {selected?.detail && <>
          {selected.detail.icon_url && <span className={`rarity-frame ${rarityClass(selected.rarity)}`}><RarityIcon src={selected.detail.icon_url} rarity={selected.rarity} alt={selected.name} /></span>}
          <div className="game-item-block">{selected.detail.lines.map(line => <div key={line.label}><b>{line.label}:</b> {line.value}</div>)}</div>
        </>}
        {error && <p role="alert" className="wap-error">{error}</p>}
      </DialogContent>
    </Dialog>
  </ItemContext.Provider>;
}

export function ChatItemText({ text, messageId }: { text: string; messageId: string }) {
  const { entries, open } = useContext(ItemContext);
  return <>{splitItemCodes(text).map((part, index) => {
    const item = part.no ? entries.find(r => r.message_id === messageId && r.no === part.no) : undefined;
    return <Fragment key={index}>{item?.kind === "item" ? <Link to="/item/$id" params={{ id: "ref" }} search={{ msg: messageId, no: Number(item.no) }} className={`game-text-link ${rarityText(item.rarity)}`}>[{item.name}]</Link> : item ? <Button variant="ghost" className={`game-text-link ${rarityText(item.rarity)}`} onClick={() => open(item)}>[{item.name}]</Button> : <SmileyText text={part.text} />}</Fragment>;
  })}</>;
}