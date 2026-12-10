import { Fragment, memo, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { smileyImageQuery, smileysQuery } from "@/lib/smileys-data";
import { splitSmileys } from "@/lib/smiley-rules";

/** Loads only this smiley's picture; the code text stands in until it arrives. */
export const SmileyImage = memo(function SmileyImage({ id, code, className }: { id: string; code: string; className?: string }) {
  const { data } = useQuery(smileyImageQuery(id));
  return data ? <img className={className} decoding="async" loading="lazy" src={data} alt={code} title={code} /> : <>{code}</>;
});
export const SmileyText = memo(function SmileyText({ text }: { text: string }) {
  const { data } = useQuery(smileysQuery);
  const parts = useMemo(() => splitSmileys(text, data ?? []), [text, data]);
  return <>{parts.map((part, index) => <Fragment key={index}>{part.smiley ? <SmileyImage className="smiley-inline" id={part.smiley.id} code={part.text} /> : part.text}</Fragment>)}</>;
});
