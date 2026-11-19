import { Fragment } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { smileysQuery } from "@/lib/smileys-data";
import { splitSmileys } from "@/lib/smiley-rules";

export function SmileyText({ text }: { text: string }) {
  const { data } = useSuspenseQuery(smileysQuery);
  return <>{splitSmileys(text, data).map((part, index) => <Fragment key={index}>{part.smiley ? <img className="smiley-inline" decoding="async" loading="lazy" src={part.smiley.image_url} alt={part.text} title={part.text} /> : part.text}</Fragment>)}</>;
}