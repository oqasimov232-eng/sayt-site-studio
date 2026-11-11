GRANT EXECUTE ON FUNCTION public.chat_violation_reason(text) TO service_role;
CREATE POLICY clan_chat_admin_read ON public.clan_chat_messages FOR SELECT TO authenticated USING(public.has_role(auth.uid(),'admin'));
CREATE POLICY zombie_chat_admin_read ON public.zombie_chat FOR SELECT TO authenticated USING(public.has_role(auth.uid(),'admin'));
CREATE OR REPLACE FUNCTION public.chat_violation_reason(_body text) RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $fn$
DECLARE text_body text; compact text; words text;
BEGIN
 text_body:=lower(translate(normalize(coalesce(_body,''),NFKC),'əıöüçşğ','eioucsg'));
 text_body:=translate(text_body,'013457@$','oieasta s');
 compact:=regexp_replace(text_body,'[^a-z]','','g');
 words:=regexp_replace(text_body,'[^a-z]+',' ','g');
 IF compact ~ '(sik(dir|tir|im|sin|mek|mis|er|en)|siktir|orospu|orosp|qehbe|qahbe|amc[iu]q|amk|anan[iu]sik|anav[iu]sik|fuck|shit|bitch|blyat|bl[yia]+d|pizd|nahuy|xuy|gandon|peys[ae]r)' OR words ~ '(^| )(sik|got|petux|pidor|yob)( |$)' OR lower(_body) ~ '(бля|пизд|хуй|ебат|сука)' THEN RETURN 'Söyüş'; END IF;
 IF lower(_body) ~ '(https?\s*:\s*/|www\s*\.|t\s*\.\s*me/|telegram\s*\.|whatsapp\s*\.|wa\s*\.\s*me)' OR lower(_body) ~ '[a-z0-9][a-z0-9-]*\s*[.。]\s*(com|net|org|az|ru|xyz|site|online|gg|io|me)([^a-z]|$)' OR words ~ '(saytima gel|saytimiza gel|reklam|nik satiram|hesab satiram)' THEN RETURN 'Reklam'; END IF;
 RETURN NULL;
END $fn$;