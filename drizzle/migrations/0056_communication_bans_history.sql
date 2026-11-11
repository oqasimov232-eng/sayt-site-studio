CREATE TABLE public.communication_bans(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL REFERENCES public.profiles(id),scope text NOT NULL CHECK(scope IN('chat','mail','both')),duration_seconds integer NOT NULL CHECK(duration_seconds IN(3600,10800,86400,259200,604800)),reason text NOT NULL CHECK(char_length(btrim(reason)) BETWEEN 1 AND 500),created_by uuid REFERENCES public.profiles(id),created_at timestamptz NOT NULL DEFAULT now(),until_at timestamptz NOT NULL,revoked_at timestamptz);
GRANT SELECT ON public.communication_bans TO authenticated; GRANT ALL ON public.communication_bans TO service_role;
ALTER TABLE public.communication_bans ENABLE ROW LEVEL SECURITY;
CREATE POLICY communication_bans_read ON public.communication_bans FOR SELECT TO authenticated USING(true);
CREATE INDEX communication_bans_user ON public.communication_bans(user_id,until_at);
CREATE OR REPLACE FUNCTION public.communication_ban_message(_user uuid,_scope text) RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $fn$
DECLARE b record; duration_label text; remaining integer;
BEGIN
 SELECT reason,duration_seconds,until_at INTO b FROM public.communication_bans WHERE user_id=_user AND scope IN(_scope,'both') AND revoked_at IS NULL AND until_at>now() ORDER BY until_at DESC LIMIT 1;
 IF NOT FOUND AND _scope='chat' THEN SELECT reason,3600 AS duration_seconds,until_at INTO b FROM public.chat_bans WHERE user_id=_user AND until_at>now(); END IF;
 IF NOT FOUND THEN RETURN NULL; END IF;
 duration_label:=CASE b.duration_seconds WHEN 3600 THEN '1 saat' WHEN 10800 THEN '3 saat' WHEN 86400 THEN '1 gün' WHEN 259200 THEN '3 gün' WHEN 604800 THEN '1 həftə' END;
 remaining:=greatest(1,ceil(extract(epoch FROM (b.until_at-now()))/60)::integer);
 RETURN 'Siz '||duration_label||' müddətinə '||CASE _scope WHEN 'mail' THEN 'şəxsi mesaj yazmaqdan' ELSE 'çatda yazmaqdan' END||' ban olunmusunuz. Səbəb: '||b.reason||'. Qalan vaxt: '||remaining||' dəqiqə.';
END $fn$;
REVOKE ALL ON FUNCTION public.communication_ban_message(uuid,text) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.record_chat_ban_history() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
BEGIN
 IF NEW.until_at>now() AND (TG_OP='INSERT' OR NEW.until_at IS DISTINCT FROM OLD.until_at OR NEW.reason IS DISTINCT FROM OLD.reason) THEN INSERT INTO public.communication_bans(user_id,scope,duration_seconds,reason,created_by,created_at,until_at) VALUES(NEW.user_id,'chat',3600,NEW.reason,NEW.created_by,NEW.created_at,NEW.until_at); END IF; RETURN NEW;
END $fn$;
REVOKE ALL ON FUNCTION public.record_chat_ban_history() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER record_chat_ban AFTER INSERT OR UPDATE ON public.chat_bans FOR EACH ROW EXECUTE FUNCTION public.record_chat_ban_history();
CREATE OR REPLACE FUNCTION public.guard_communication_ban() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
DECLARE uid uuid; message text;
BEGIN
 IF TG_TABLE_NAME='player_mail' THEN uid:=NEW.sender_id; ELSE uid:=NEW.user_id; END IF;
 PERFORM 1 FROM public.profiles WHERE id=uid FOR UPDATE;
 message:=public.communication_ban_message(uid,CASE WHEN TG_TABLE_NAME='player_mail' THEN 'mail' ELSE 'chat' END);
 IF message IS NOT NULL THEN IF TG_TABLE_NAME='player_mail' AND pg_trigger_depth()>1 THEN RETURN NULL; END IF; RAISE EXCEPTION '%',message; END IF;
 RETURN NEW;
END $fn$;
REVOKE ALL ON FUNCTION public.guard_communication_ban() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER a_communication_ban BEFORE INSERT ON public.chat_messages FOR EACH ROW EXECUTE FUNCTION public.guard_communication_ban();
CREATE TRIGGER a_communication_ban BEFORE INSERT ON public.clan_chat_messages FOR EACH ROW EXECUTE FUNCTION public.guard_communication_ban();
CREATE TRIGGER a_communication_ban BEFORE INSERT ON public.zombie_chat FOR EACH ROW EXECUTE FUNCTION public.guard_communication_ban();
CREATE TRIGGER a_communication_ban BEFORE INSERT ON public.player_mail FOR EACH ROW EXECUTE FUNCTION public.guard_communication_ban();
CREATE OR REPLACE FUNCTION public.admin_communication_ban(_player uuid,_scope text,_seconds integer,_reason text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
DECLARE result uuid; duration_label text;
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Yalnız administrator'; END IF;
 IF _scope NOT IN('chat','mail','both') OR _seconds NOT IN(3600,10800,86400,259200,604800) OR coalesce(char_length(btrim(_reason)),0) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'Müddət, bölmə və səbəb düzgün seçilməlidir'; END IF;
 PERFORM 1 FROM public.profiles WHERE id=_player FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'Oyunçu tapılmadı'; END IF;
 INSERT INTO public.communication_bans(user_id,scope,duration_seconds,reason,created_by,until_at) VALUES(_player,_scope,_seconds,btrim(_reason),auth.uid(),now()+make_interval(secs=>_seconds)) RETURNING id INTO result;
 duration_label:=CASE _seconds WHEN 3600 THEN '1 saat' WHEN 10800 THEN '3 saat' WHEN 86400 THEN '1 gün' WHEN 259200 THEN '3 gün' WHEN 604800 THEN '1 həftə' END;
 INSERT INTO public.system_messages(user_id,body) VALUES(_player,'Administrator sizə '||duration_label||' müddətinə '||CASE _scope WHEN 'both' THEN 'çat və şəxsi mesaj' WHEN 'mail' THEN 'şəxsi mesaj' ELSE 'çat' END||' banı verdi. Səbəb: '||btrim(_reason));
 RETURN result;
END $fn$;
REVOKE ALL ON FUNCTION public.admin_communication_ban(uuid,text,integer,text) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.admin_communication_ban(uuid,text,integer,text) TO authenticated;
CREATE OR REPLACE FUNCTION public.admin_revoke_communication_ban(_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
DECLARE b public.communication_bans;
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Yalnız administrator'; END IF;
 SELECT * INTO b FROM public.communication_bans WHERE id=_id; IF NOT FOUND THEN RAISE EXCEPTION 'Ban tapılmadı'; END IF;
 PERFORM 1 FROM public.profiles WHERE id=b.user_id FOR UPDATE;
 UPDATE public.communication_bans SET revoked_at=now() WHERE id=_id;
 IF b.scope='chat' THEN UPDATE public.chat_bans SET until_at=now() WHERE user_id=b.user_id AND until_at=b.until_at; END IF;
END $fn$;
REVOKE ALL ON FUNCTION public.admin_revoke_communication_ban(uuid) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.admin_revoke_communication_ban(uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.admin_clear_general_chat() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Yalnız administrator'; END IF;
 DELETE FROM public.chat_messages WHERE created_at<=now();
END $fn$;
REVOKE ALL ON FUNCTION public.admin_clear_general_chat() FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.admin_clear_general_chat() TO authenticated;
CREATE OR REPLACE FUNCTION public.send_moderated_chat(_body text,_color text DEFAULT 'normal',_clan uuid DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
DECLARE uid uuid:=auth.uid(); sent uuid;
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
 IF sent IS NULL THEN RETURN jsonb_build_object('ok',false,'message',public.communication_ban_message(uid,'chat')); END IF;
 RETURN jsonb_build_object('ok',true);
END $fn$;
REVOKE ALL ON FUNCTION public.send_moderated_chat(text,text,uuid) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.send_moderated_chat(text,text,uuid) TO authenticated;