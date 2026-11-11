import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { renameBalanceError } from "./account-rules";
import { canUseMessageColor } from "./vip-rules";

export const communityData = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const db = context.supabase;
  const results = await Promise.all([
    db.from("profiles").select("id,login,player_number,level,side,name"),
    db.from("forum_topics").select("*").order("created_at", { ascending: false }).limit(200),
    db.from("forum_replies").select("*").order("created_at", { ascending: true }).limit(1000),
    db.from("player_preferences").select("*").eq("user_id", context.userId).maybeSingle(),
    db.from("player_links").select("*"),
    db.from("player_mail").select("*").order("created_at", { ascending: false }).limit(100),
    db.from("side_swap_requests").select("*"),
  ]);
  for (const r of results) if (r.error) throw new Error("Məlumatlar yüklənmədi. Yenidən cəhd edin.");
  return { players: results[0].data ?? [], topics: results[1].data ?? [], replies: results[2].data ?? [], preferences: results[3].data, links: results[4].data ?? [], mail: results[5].data ?? [], swaps: results[6].data ?? [] };
});

export const communityAction = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ action: z.enum(["topic", "reply", "deleteTopic", "deleteReply", "profile", "preferences", "email", "rename", "link", "unlink", "mail", "deleteMail", "swap", "acceptSwap", "cancelSwap"]), id: z.string().uuid().optional(), title: z.string().trim().max(100).optional(), body: z.string().trim().max(4000).optional(), category: z.number().int().min(0).max(5).optional(), name: z.string().trim().min(1).max(15).optional(), gender: z.enum(["kisi", "xanim"]).optional(), about: z.string().max(200).optional(), birth: z.string().optional(), email: z.string().email().max(40).optional(), autoReply: z.string().max(500).optional(), online: z.boolean().optional(), mailEnabled: z.boolean().optional(), mailFrom: z.enum(["all", "friends"]).optional(), color: z.enum(["normal", "red", "green", "blue", "orange"]).optional(), kind: z.enum(["friend", "ignore"]).optional() }))
  .handler(async ({ data: d, context: c }) => {
    const db = c.supabase; let result;
    switch (d.action) {
      case "topic": if (!d.title || !d.body || d.category === undefined) throw new Error("Mövzu və mətn yazın"); result = await db.from("forum_topics").insert({ user_id: c.userId, title: d.title, body: d.body, category: d.category }).select("id").single(); break;
      case "reply": if (!d.id || !d.body) throw new Error("Fikir yazın"); result = await db.from("forum_replies").insert({ user_id: c.userId, topic_id: d.id, body: d.body }); break;
      case "deleteTopic": result = await db.from("forum_topics").delete().eq("id", d.id ?? "").eq("user_id", c.userId); break;
      case "deleteReply": result = await db.from("forum_replies").delete().eq("id", d.id ?? "").eq("user_id", c.userId); break;
      case "profile": result = await db.rpc("update_player_profile", { _name: d.name ?? "", _gender: d.gender ?? "kisi", _about: d.about ?? "", _birth: d.birth || null as unknown as string }); break;
      case "preferences": result = await db.from("player_preferences").upsert({ user_id: c.userId, auto_reply: d.autoReply ?? "", show_online: true, mail_enabled: true, ...(d.mailFrom ? { mail_from: d.mailFrom } : {}) }); break;
      case "email": if (!d.email) throw new Error("E-mail yazın"); result = await db.from("player_preferences").upsert({ user_id: c.userId, contact_email: d.email }); break;
      case "rename": { const profile = await db.from("profiles").select("brilliant").eq("id", c.userId).single(); if (profile.error) throw new Error("Hesab tapılmadı"); const balanceError = renameBalanceError(profile.data.brilliant); if (balanceError) throw new Error(balanceError); result = await db.rpc("rename_player", { _login: d.name ?? "" }); break; }
      case "link": if (!d.id || d.kind !== "ignore") throw new Error("Döyüşçü seçin"); result = await db.rpc("ignore_player", { _target: d.id }); break;
      case "unlink": if (d.kind === "friend") { result = await db.rpc("remove_friend", { _target: d.id ?? "" }); break; } result = await db.from("player_links").delete().eq("user_id", c.userId).eq("target_id", d.id ?? "").eq("kind", d.kind ?? "friend"); break;
      case "mail": {
        if (!d.id || !d.body || d.body.length > 2000) throw new Error("Məktub 1–2000 simvol olmalıdır");
        const color = d.color ?? "normal";
        const profile = await db.from("profiles").select("vip_until").eq("id", c.userId).single();
        if (profile.error || !canUseMessageColor(color, profile.data?.vip_until)) throw new Error("Rəngli yazı yalnız aktiv VIP istifadəçilər üçündür");
        result = await db.from("player_mail").insert({ sender_id: c.userId, recipient_id: d.id, body: d.body, message_color: color }); break;
      }
      case "deleteMail": result = await db.from("player_mail").delete().eq("id", d.id ?? "").eq("recipient_id", c.userId); break;
      case "swap": if (!d.id) throw new Error("Döyüşçü seçin"); result = await db.from("side_swap_requests").insert({ user_id: c.userId, target_id: d.id }); break;
      case "acceptSwap": result = await db.rpc("accept_side_swap", { _id: d.id ?? "" }); break;
      case "cancelSwap": result = await db.from("side_swap_requests").delete().eq("id", d.id ?? ""); break;
    }
    if (result?.error) throw new Error(["rename", "profile", "acceptSwap", "mail"].includes(d.action) ? result.error.message : "Əməliyyat alınmadı. Məlumatları və icazələri yoxlayın.");
    return { ok: true, id: result && "data" in result && result.data && typeof result.data === "object" && "id" in result.data ? String(result.data.id) : undefined };
  });