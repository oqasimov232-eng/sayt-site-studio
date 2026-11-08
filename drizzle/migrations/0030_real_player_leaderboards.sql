ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS rank_points integer NOT NULL DEFAULT 0 CHECK (rank_points >= 0);
COMMENT ON COLUMN public.profiles.rank_points IS 'Numeric PvP Rank shared by warrior and leaderboards; separate from the textual rank title. No current rank awarding mechanic.';
ALTER TABLE public.mob_battles ADD COLUMN IF NOT EXISTS completed_at timestamptz;
UPDATE public.mob_battles SET completed_at=created_at WHERE status<>'active' AND completed_at IS NULL;
CREATE OR REPLACE FUNCTION public.record_battle_completed_at() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN IF NEW.status <> 'active' AND OLD.status='active' THEN NEW.completed_at=now(); END IF; RETURN NEW; END $$;
CREATE TRIGGER record_battle_completed BEFORE UPDATE OF status ON public.mob_battles FOR EACH ROW EXECUTE FUNCTION public.record_battle_completed_at();
CREATE INDEX IF NOT EXISTS mob_daily_wins_idx ON public.mob_battles(completed_at,user_id) WHERE status='won';
CREATE OR REPLACE FUNCTION public.player_leaderboard(_kind text) RETURNS TABLE(id uuid,login text,level integer,side text,value bigint) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE day_start timestamptz := date_trunc('day',now() AT TIME ZONE 'Asia/Baku') AT TIME ZONE 'Asia/Baku';
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
 IF _kind NOT IN ('wins','rank','gold','brilliant','mobs','active') THEN RAISE EXCEPTION 'Yanlış reytinq'; END IF;
 RETURN QUERY WITH scores AS (
 SELECT p.id,p.login,p.level,p.side,p.player_number, CASE _kind
 WHEN 'wins' THEN p.wins::bigint WHEN 'rank' THEN p.rank_points::bigint WHEN 'gold' THEN p.gold::bigint WHEN 'brilliant' THEN p.brilliant::bigint
 WHEN 'mobs' THEN (SELECT count(*) FROM public.mob_battles b WHERE b.user_id=p.id AND b.status='won' AND b.completed_at>=day_start AND b.completed_at<day_start+interval '1 day')
 WHEN 'active' THEN COALESCE((SELECT pr.today_seconds::bigint FROM public.player_presence pr WHERE pr.user_id=p.id AND pr.today_date=(now() AT TIME ZONE 'Asia/Baku')::date),0::bigint) END AS score
 FROM public.profiles p)
 SELECT s.id,s.login,s.level,s.side,s.score FROM scores s WHERE _kind NOT IN ('mobs','active') OR s.score>0 ORDER BY s.score DESC,s.player_number ASC,s.id ASC LIMIT CASE WHEN _kind='wins' THEN 30 ELSE 20 END;
END $$;
REVOKE ALL ON FUNCTION public.player_leaderboard(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.player_leaderboard(text) TO authenticated,service_role;