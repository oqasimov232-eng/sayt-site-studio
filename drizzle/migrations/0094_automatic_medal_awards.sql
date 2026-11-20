ALTER TABLE public.game_medals ADD COLUMN rule_key text UNIQUE CHECK (rule_key IN ('exp_100k','exp_1m','exp_2m','rank_10k','clean_30d','clean_60d'));
ALTER TABLE public.game_medals DROP CONSTRAINT game_medals_image_url_check;
ALTER TABLE public.game_medals ADD CONSTRAINT game_medals_image_url_check CHECK (char_length(image_url)<=550000 AND (image_url ~ '^data:image/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$' OR image_url ~ '^/__l5e/assets-v1/[0-9a-f-]{36}/medal-[0-9]+\.gif$'));
CREATE OR REPLACE FUNCTION public.eligible_medal_rules(_exp integer,_rank integer,_created timestamptz,_clean boolean,_at timestamptz) RETURNS text[] LANGUAGE sql IMMUTABLE SET search_path=public AS $$
 SELECT array_remove(ARRAY[
 CASE WHEN _exp>=100000 THEN 'exp_100k' END,
 CASE WHEN _exp>=1000000 THEN 'exp_1m' END,
 CASE WHEN _exp>=2000000 THEN 'exp_2m' END,
 CASE WHEN _rank>=10000 THEN 'rank_10k' END,
 CASE WHEN _clean AND _at>=_created+interval '30 days' THEN 'clean_30d' END,
 CASE WHEN _clean AND _at>=_created+interval '60 days' THEN 'clean_60d' END],NULL);
$$;
REVOKE ALL ON FUNCTION public.eligible_medal_rules(integer,integer,timestamptz,boolean,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.eligible_medal_rules(integer,integer,timestamptz,boolean,timestamptz) TO service_role;
CREATE INDEX IF NOT EXISTS moderation_events_medal_user_idx ON public.moderation_events(user_id);
CREATE OR REPLACE FUNCTION public.award_eligible_medals(_user uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p public.profiles%ROWTYPE; clean boolean:=false;
BEGIN
 SELECT * INTO p FROM public.profiles WHERE id=_user;
 IF NOT FOUND THEN RETURN; END IF;
 IF now()>=p.created_at+interval '30 days' THEN
 clean:=NOT EXISTS(SELECT 1 FROM public.communication_bans WHERE user_id=_user AND revoked_at IS NULL)
 AND NOT EXISTS(SELECT 1 FROM public.moderation_events WHERE user_id=_user)
 AND NOT EXISTS(SELECT 1 FROM public.chat_bans WHERE user_id=_user AND created_by IS NULL);
 END IF;
 INSERT INTO public.player_medals(user_id,medal_id)
 SELECT _user,m.id FROM public.game_medals m
 WHERE m.rule_key=ANY(public.eligible_medal_rules(p.exp,p.rank_points,p.created_at,clean,now()))
 AND NOT EXISTS(SELECT 1 FROM public.player_medals a WHERE a.user_id=_user AND a.medal_id=m.id)
 ON CONFLICT(user_id,medal_id) DO NOTHING;
END $$;
REVOKE ALL ON FUNCTION public.award_eligible_medals(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.award_eligible_medals(uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.medals_on_progress() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 PERFORM public.award_eligible_medals(NEW.id);
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.medals_on_progress() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER medals_progress AFTER UPDATE OF exp,rank_points ON public.profiles FOR EACH ROW
 WHEN ((OLD.exp<100000 AND NEW.exp>=100000) OR (OLD.exp<1000000 AND NEW.exp>=1000000) OR (OLD.exp<2000000 AND NEW.exp>=2000000) OR (OLD.rank_points<10000 AND NEW.rank_points>=10000)) EXECUTE FUNCTION public.medals_on_progress();
CREATE OR REPLACE FUNCTION public.medals_on_daily_presence() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF TG_OP='INSERT' THEN PERFORM public.award_eligible_medals(NEW.user_id);
 ELSIF (OLD.last_seen AT TIME ZONE 'Asia/Baku')::date IS DISTINCT FROM (NEW.last_seen AT TIME ZONE 'Asia/Baku')::date THEN PERFORM public.award_eligible_medals(NEW.user_id);
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.medals_on_daily_presence() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER medals_daily_presence AFTER INSERT OR UPDATE OF last_seen ON public.player_presence FOR EACH ROW EXECUTE FUNCTION public.medals_on_daily_presence();