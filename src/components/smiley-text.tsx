import { Fragment, memo, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { smileysQuery } from "@/lib/smileys-data";
import { splitSmileys } from "@/lib/smiley-rules";

export const SmileyText = memo(function SmileyText({ text }: { text: string }) {
  const { data } = useQuery(smileysQuery);
  const parts = useMemo(() => splitSmileys(text, data ?? []), [text, data]);
  return <>{parts.map((part, index) => <Fragment key={index}>{part.smiley ? <img className="smiley-inline" decoding="async" loading="lazy" src={part.smiley.image_url} alt={part.text} title={part.text} /> : part.text}</Fragment>)}</>;
});