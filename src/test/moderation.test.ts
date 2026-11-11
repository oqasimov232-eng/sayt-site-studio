import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
const sql = readFileSync("drizzle/migrations/0053_chat_moderation_forum_approval.sql", "utf8");
describe("moderation database rules", () => {
  it("gives automatic violations one hour rather than permanent bans", () => expect(sql).toContain("VALUES(NEW.user_id,now()+interval '1 hour',why)"));
  it("requires pending approval on new forum topics", () => expect(sql).toContain("WITH CHECK(user_id=auth.uid() AND approval_status='pending')"));
  it("keeps owner access to pending topics", () => expect(sql).toContain("topics_owner_read ON public.forum_topics FOR SELECT TO authenticated USING(user_id=auth.uid())"));
  it("checks admin role before exposing private mail", () => expect(sql).toContain("IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Yalnız administrator'; END IF;\n IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=_player)"));
  it("stores rejected text in admin notifications", () => expect(sql).toContain("Yazdığı: '||NEW.body"));
});