import { createContext, Fragment, memo, useContext, useMemo, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { smileyImageQuery, smileysQuery } from "@/lib/smileys-data";
import { splitSmileys, type SmileyCode } from "@/lib/smiley-rules";

const emptyCodes: readonly SmileyCode[] = [];
const SmileyCodesContext = createContext<readonly SmileyCode[] | null>(null);
/** Chat shares one catalog subscription across all message fragments. */
export function SmileyCodesProvider({ children }: { children: ReactNode }) {
  const { data } = useQuery(smileysQuery);
  return <SmileyCodesContext.Provider value={data ?? emptyCodes}>{children}</SmileyCodesContext.Provider>;
}

/** Loads only this smiley's picture; the code text stands in until it arrives. */
export const SmileyImage = memo(function SmileyImage({ id, code, className }: { id: string; code: string; className?: string }) {
  const { data } = useQuery(smileyImageQuery(id));
  return data ? <img className={className} decoding="async" loading="lazy" src={data} alt={code} title={code} /> : <>{code}</>;
});
export const SmileyText = memo(function SmileyText({ text }: { text: string }) {
  const codes = useContext(SmileyCodesContext);
  return codes ? <SmileyParts text={text} codes={codes} /> : <StandaloneSmileyText text={text} />;
});
function StandaloneSmileyText({ text }: { text: string }) {
  const { data } = useQuery(smileysQuery);
  return <SmileyParts text={text} codes={data ?? emptyCodes} />;
}
const SmileyParts = memo(function SmileyParts({ text, codes }: { text: string; codes: readonly SmileyCode[] }) {
  const parts = useMemo(() => splitSmileys(text, codes), [text, codes]);
  return <>{parts.map((part, index) => <Fragment key={index}>{part.smiley ? <SmileyImage className="smiley-inline" id={part.smiley.id} code={part.text} /> : part.text}</Fragment>)}</>;
});
