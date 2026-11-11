import { messageColors, isVip, type MessageColor } from "@/lib/vip-rules";
export function MessageColorSelect({ until, value, onChange }: { until?: string | null; value: MessageColor; onChange: (color: MessageColor) => void }) {
  if (!isVip(until)) return null;
  return <label className="message-color-picker">Rəng<select className="wap-select" value={value} onChange={e => {
    const chosen = messageColors.find(c => c.value === e.target.value);
    if (chosen) onChange(chosen.value);
  }}>{messageColors.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}</select></label>;
}