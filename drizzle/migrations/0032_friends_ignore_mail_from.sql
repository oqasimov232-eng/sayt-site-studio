ALTER TABLE public.system_messages ADD COLUMN IF NOT EXISTS friend_from uuid REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.player_preferences ADD COLUMN IF NOT EXISTS mail_from text NOT NULL DEFAULT 'all' CHECK (mail_from IN ('all','friends'));

CREATE OR REPLACE FUNCTION public.are_friends(_a uuid, _b uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM player_links WHERE user_id=_a AND target_id=_b AND kind='friend') AND EXISTS(SELECT 1 FROM player_links WHERE user_id=_b AND target_id=_a AND kind='friend') $$;

CREATE OR REPLACE FUNCTION public.mail_block_reason(_recipient uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT CASE WHEN EXISTS(SELECT 1 FROM player_links WHERE user_id=_recipient AND target_id=auth.uid() AND kind='ignore') THEN 'ignore'
  WHEN EXISTS(SELECT 1 FROM player_preferences WHERE user_id=_recipient AND mail_from='friends') AND NOT public.are_friends(_recipient, auth.uid()) THEN 'friends' END $$;

CREATE OR REPLACE FUNCTION public.can_receive_mail(_recipient uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT auth.uid() IS NOT NULL AND public.mail_block_reason(_recipient) IS NULL $$;

CREATE OR REPLACE FUNCTION public.send_friend_request(_target uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE me uuid := auth.uid(); nick text; BEGIN
 IF me IS NULL OR _target IS NULL OR _target=me THEN RAISE EXCEPTION 'Yanlış döyüşçü'; END IF;
 IF public.are_friends(me,_target) THEN RAISE EXCEPTION 'Artıq dostsunuz'; END IF;
 IF EXISTS(SELECT 1 FROM player_links WHERE user_id=_target AND target_id=me AND kind='ignore') THEN RAISE EXCEPTION 'Bu döyüşçü sizi iqnor edib'; END IF;
 IF EXISTS(SELECT 1 FROM system_messages WHERE user_id=_target AND friend_from=me) THEN RAISE EXCEPTION 'Təklif artıq göndərilib'; END IF;
 SELECT login INTO nick FROM profiles WHERE id=me;
 INSERT INTO system_messages(user_id,body,friend_from) VALUES(_target, nick||' sizə dostluq təklif edir. Qəbul edirsiniz?', me);
END $$;

CREATE OR REPLACE FUNCTION public.answer_friend_request(_msg uuid, _accept boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE me uuid := auth.uid(); src uuid; nick text; BEGIN
 SELECT friend_from INTO src FROM system_messages WHERE id=_msg AND user_id=me AND friend_from IS NOT NULL FOR UPDATE;
 IF src IS NULL THEN RAISE EXCEPTION 'Təklif tapılmadı'; END IF;
 SELECT login INTO nick FROM profiles WHERE id=me;
 DELETE FROM system_messages WHERE id=_msg;
 IF _accept THEN
  INSERT INTO player_links(user_id,target_id,kind) VALUES(me,src,'friend'),(src,me,'friend') ON CONFLICT DO NOTHING;
  DELETE FROM player_links WHERE kind='ignore' AND ((user_id=me AND target_id=src) OR (user_id=src AND target_id=me));
  INSERT INTO system_messages(user_id,body) VALUES(src, nick||' dostluğu qəbul etdi');
 ELSE
  INSERT INTO system_messages(user_id,body) VALUES(src, 'Təəssüf ki, '||nick||' dostluğu qəbul etmədi');
 END IF;
END $$;

CREATE OR REPLACE FUNCTION public.remove_friend(_target uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE me uuid := auth.uid(); nick text; BEGIN
 IF me IS NULL THEN RAISE EXCEPTION 'Giriş edin'; END IF;
 DELETE FROM player_links WHERE kind='friend' AND ((user_id=me AND target_id=_target) OR (user_id=_target AND target_id=me));
 IF FOUND THEN SELECT login INTO nick FROM profiles WHERE id=me; INSERT INTO system_messages(user_id,body) VALUES(_target, nick||' sizi dostluqdan sildi'); END IF;
END $$;

CREATE OR REPLACE FUNCTION public.ignore_player(_target uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE me uuid := auth.uid(); BEGIN
 IF me IS NULL OR _target IS NULL OR _target=me THEN RAISE EXCEPTION 'Yanlış döyüşçü'; END IF;
 IF EXISTS(SELECT 1 FROM player_links WHERE user_id=me AND target_id=_target AND kind='ignore') THEN RAISE EXCEPTION 'Artıq iqnor olunub'; END IF;
 IF public.are_friends(me,_target) THEN PERFORM public.remove_friend(_target); END IF;
 DELETE FROM system_messages WHERE user_id=me AND friend_from=_target;
 INSERT INTO player_links(user_id,target_id,kind) VALUES(me,_target,'ignore');
END $$;

REVOKE EXECUTE ON FUNCTION public.send_friend_request(uuid), public.answer_friend_request(uuid,boolean), public.remove_friend(uuid), public.ignore_player(uuid), public.mail_block_reason(uuid), public.are_friends(uuid,uuid) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.send_friend_request(uuid), public.answer_friend_request(uuid,boolean), public.remove_friend(uuid), public.ignore_player(uuid), public.mail_block_reason(uuid), public.are_friends(uuid,uuid) TO authenticated;