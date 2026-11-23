import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { chatItemInput, chatItemSchema } from "./chat-item-rules";

export const readChatItems = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(chatItemInput).handler(async ({ data, context }) => {
  const { data: rows, error } = await context.supabase.rpc("chat_item_references", { _messages: data.messages, ... (data.detail === undefined ? {} : { _detail: data.detail }) });
  if (error) throw new Error(error.message);
  return z.array(chatItemSchema).parse(rows);
});