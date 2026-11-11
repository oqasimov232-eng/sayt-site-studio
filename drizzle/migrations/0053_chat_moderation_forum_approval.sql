CREATE TABLE public.chat_bans(user_id uuid PRIMARY KEY REFERENCES public.profiles(id),until_at timestamptz NOT NULL,reason text NOT NULL,created_by uuid REFERENCES public.profiles(id),created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.chat_bans TO authenticated; GRANT ALL ON public.chat_bans TO service_role;
ALTER TABLE public.chat_bans ENABLE ROW LEVEL SECURITY;
CREATE POLICY chat_bans_read ON public.chat_bans FOR SELECT TO authenticated USING(user_id=auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE TABLE public.moderation_events(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL REFERENCES public.profiles(id),body text NOT NULL,reason text NOT NULL,channel text NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.moderation_events TO authenticated; GRANT ALL ON public.moderation_events TO service_role;
ALTER TABLE public.moderation_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY moderation_events_admin ON public.moderation_events FOR SELECT TO authenticated USING(public.has_role(auth.uid(),'admin'));
CREATE TABLE public.mail_audit_log(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),admin_id uuid NOT NULL REFERENCES public.profiles(id),target_id uuid NOT NULL REFERENCES public.profiles(id),created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.mail_audit_log TO authenticated; GRANT ALL ON public.mail_audit_log TO service_role;
ALTER TABLE public.mail_audit_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY mail_audit_admin ON public.mail_audit_log FOR SELECT TO authenticated USING(public.has_role(auth.uid(),'admin'));
REVOKE INSERT,UPDATE,DELETE ON public.chat_bans,public.moderation_events,public.mail_audit_log FROM authenticated;
REVOKE ALL ON public.chat_bans,public.moderation_events,public.mail_audit_log FROM anon;
ALTER TABLE public.forum_topics ADD COLUMN approval_status text NOT NULL DEFAULT 'approved' CHECK(approval_status IN('pending','approved','rejected'));
ALTER TABLE public.forum_topics ALTER COLUMN approval_status SET DEFAULT 'pending';
ALTER POLICY topics_read ON public.forum_topics USING(approval_status='approved');
CREATE POLICY topics_owner_read ON public.forum_topics FOR SELECT TO authenticated USING(user_id=auth.uid());
CREATE POLICY topics_admin_read ON public.forum_topics FOR SELECT TO authenticated USING(public.has_role(auth.uid(),'admin'));
ALTER POLICY topics_write ON public.forum_topics WITH CHECK(user_id=auth.uid() AND approval_status='pending');
ALTER POLICY replies_read ON public.forum_replies USING(EXISTS(SELECT 1 FROM public.forum_topics t WHERE t.id=topic_id AND (t.approval_status='approved' OR t.user_id=auth.uid() OR public.has_role(auth.uid(),'admin'))));
ALTER POLICY replies_write ON public.forum_replies WITH CHECK(user_id=auth.uid() AND EXISTS(SELECT 1 FROM public.forum_topics t WHERE t.id=topic_id AND t.approval_status='approved'));
CREATE OR REPLACE FUNCTION public.chat_violation_reason(_body text) RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $fn$
DECLARE text_body text; compact text; words text;
BEGIN
 text_body:=lower(translate(normalize(coalesce(_body,''),NFKC),'əıöüçşğƏIÖÜÇŞĞ','eioucsgeioucs g'));
 text_body:=translate(text_body,'013457@$','oieast as');
 text_body:=regexp_replace(text_body,'[\u200B-\u200D\uFEFF]','','g');
 compact:=regexp_replace(text_body,'[^a-z]','','g');
 words:=regexp_replace(text_body,'[^a-z]+',' ','g');
 IF compact ~ '(sik(dir|tir|im|sin|mek|mis|er|en)|siktir|orospu|orosp|qehbe|qahbe|amc[iu]q|amk|anan[iu]sik|anav[iu]sik|fuck|shit|bitch|blyat|bl[yia]+d|pizd|nahuy|xuy|gandon)' OR words ~ '(^| )(sik|got|peys[ae]r|petux|pidor|yob)( |$)' THEN RETURN 'Söyüş'; END IF;
 IF lower(_body) ~ '(https?\s*:\s*/|www\s*\.|t\s*\.\s*me/|telegram\s*\.|whatsapp\s*\.|wa\s*\.\s*me)' OR lower(_body) ~ '[a-z0-9][a-z0-9-]*\s*[.。]\s*(com|net|org|az|ru|xyz|site|online|gg|io|me)([^a-z]|$)' OR words ~ '(saytima gel|saytimiza gel|reklam|nik satiram|hesab satiram)' THEN RETURN 'Reklam'; END IF;
 RETURN NULL;
END $fn$;
REVOKE ALL ON FUNCTION public.chat_violation_reason(text) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.moderate_chat_insert() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
DECLARE why text; nick text; banned timestamptz; admin_uid uuid;
BEGIN
 IF auth.uid() IS DISTINCT FROM NEW.user_id THEN RAISE EXCEPTION 'İcazə yoxdur'; END IF;
 SELECT login INTO nick FROM public.profiles WHERE id=NEW.user_id FOR UPDATE;
 SELECT until_at INTO banned FROM public.chat_bans WHERE user_id=NEW.user_id;
 IF banned>now() THEN RETURN NULL; END IF;
 why:=public.chat_violation_reason(NEW.body);
 IF why IS NULL THEN RETURN NEW; END IF;
 INSERT INTO public.chat_bans(user_id,until_at,reason) VALUES(NEW.user_id,now()+interval '1 hour',why) ON CONFLICT(user_id) DO UPDATE SET until_at=excluded.until_at,reason=excluded.reason,created_by=NULL,created_at=now();
 INSERT INTO public.moderation_events(user_id,body,reason,channel) VALUES(NEW.user_id,NEW.body,why,TG_TABLE_NAME);
 FOR admin_uid IN SELECT user_id FROM public.user_roles WHERE role='admin' LOOP
  INSERT INTO public.system_messages(user_id,body) VALUES(admin_uid,nick||' — '||why||' səbəbi ilə 1 saat çat banı aldı. Yazdığı: '||NEW.body);
 END LOOP;
 RETURN NULL;
END $fn$;
REVOKE ALL ON FUNCTION public.moderate_chat_insert() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER chat_moderation BEFORE INSERT ON public.chat_messages FOR EACH ROW EXECUTE FUNCTION public.moderate_chat_insert();
CREATE TRIGGER clan_chat_moderation BEFORE INSERT ON public.clan_chat_messages FOR EACH ROW EXECUTE FUNCTION public.moderate_chat_insert();
CREATE TRIGGER zombie_chat_moderation BEFORE INSERT ON public.zombie_chat FOR EACH ROW EXECUTE FUNCTION public.moderate_chat_insert();
CREATE OR REPLACE FUNCTION public.send_moderated_chat(_body text,_color text DEFAULT 'normal',_clan uuid DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
DECLARE uid uuid:=auth.uid(); sent uuid; ban public.chat_bans;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
 IF char_length(btrim(coalesce(_body,''))) NOT BETWEEN 1 AND 500 OR _color NOT IN('normal','red','green','blue','orange') THEN RAISE EXCEPTION 'Mesaj düzgün deyil'; END IF;
 PERFORM 1 FROM public.profiles WHERE id=uid FOR UPDATE;
 IF _color<>'normal' AND NOT public.is_vip(uid) THEN RAISE EXCEPTION 'Rəngli yazı yalnız aktiv VIP istifadəçilər üçündür'; END IF;
 IF _clan IS NULL THEN INSERT INTO public.chat_messages(user_id,body,message_color) VALUES(uid,btrim(_body),_color) RETURNING id INTO sent;
 ELSE
  IF NOT EXISTS(SELECT 1 FROM public.clan_members WHERE user_id=uid AND clan_id=_clan) THEN RAISE EXCEPTION 'Klana üzv deyilsiniz'; END IF;
  INSERT INTO public.clan_chat_messages(user_id,clan_id,body,message_color) VALUES(uid,_clan,btrim(_body),_color) RETURNING id INTO sent;
 END IF;
 IF sent IS NULL THEN SELECT * INTO ban FROM public.chat_bans WHERE user_id=uid; RETURN jsonb_build_object('ok',false,'message','Çatda yazmağınız ban olunub. Səbəb: '||ban.reason,'until',ban.until_at); END IF;
 RETURN jsonb_build_object('ok',true);
END $fn$;
REVOKE ALL ON FUNCTION public.send_moderated_chat(text,text,uuid) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.send_moderated_chat(text,text,uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.admin_moderation_action(_action text,_id uuid DEFAULT NULL,_channel text DEFAULT 'chat_messages') RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Yalnız administrator'; END IF;
 IF _action='delete' THEN
  IF _channel='chat_messages' THEN DELETE FROM public.chat_messages WHERE id=_id;
  ELSIF _channel='clan_chat_messages' THEN DELETE FROM public.clan_chat_messages WHERE id=_id;
  ELSIF _channel='zombie_chat' THEN DELETE FROM public.zombie_chat WHERE id=_id;
  ELSE RAISE EXCEPTION 'Yanlış kanal'; END IF;
 ELSIF _action IN('ban','unban') THEN
  PERFORM 1 FROM public.profiles WHERE id=_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Oyunçu tapılmadı'; END IF;
  IF _action='ban' THEN INSERT INTO public.chat_bans(user_id,until_at,reason,created_by) VALUES(_id,now()+interval '1 hour','Administrator qərarı',auth.uid()) ON CONFLICT(user_id) DO UPDATE SET until_at=excluded.until_at,reason=excluded.reason,created_by=auth.uid(),created_at=now();
  ELSE UPDATE public.chat_bans SET until_at=now() WHERE user_id=_id; END IF;
 ELSIF _action IN('approve','reject') THEN
  UPDATE public.forum_topics SET approval_status=CASE WHEN _action='approve' THEN 'approved' ELSE 'rejected' END WHERE id=_id AND approval_status='pending';
 ELSE RAISE EXCEPTION 'Yanlış seçim'; END IF;
END $fn$;
REVOKE ALL ON FUNCTION public.admin_moderation_action(text,uuid,text) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.admin_moderation_action(text,uuid,text) TO authenticated;
CREATE OR REPLACE FUNCTION public.admin_review_mail(_player uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
DECLARE result jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Yalnız administrator'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=_player) THEN RAISE EXCEPTION 'Oyunçu tapılmadı'; END IF;
 INSERT INTO public.mail_audit_log(admin_id,target_id) VALUES(auth.uid(),_player);
 SELECT coalesce(jsonb_agg(to_jsonb(m)),'[]'::jsonb) INTO result FROM (SELECT pm.id,pm.body,pm.created_at,pm.sender_id,pm.recipient_id,s.login AS sender,r.login AS recipient FROM public.player_mail pm JOIN public.profiles s ON s.id=pm.sender_id JOIN public.profiles r ON r.id=pm.recipient_id WHERE pm.sender_id=_player OR pm.recipient_id=_player ORDER BY pm.created_at DESC LIMIT 100) m;
 RETURN result;
END $fn$;
REVOKE ALL ON FUNCTION public.admin_review_mail(uuid) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.admin_review_mail(uuid) TO authenticated;