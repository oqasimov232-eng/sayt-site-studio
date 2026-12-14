CREATE INDEX IF NOT EXISTS dragon_rewards_user_box5_time ON public.dragon_rewards(user_id,created_at) WHERE box=5;
CREATE FUNCTION public.dragon_stone_claimed(_uid uuid,_at timestamptz) RETURNS boolean LANGUAGE sql STABLE SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM public.dragon_rewards WHERE user_id=_uid AND box=5
 AND created_at >= (date_trunc('day',_at AT TIME ZONE 'Asia/Baku') AT TIME ZONE 'Asia/Baku')
 AND created_at < ((date_trunc('day',_at AT TIME ZONE 'Asia/Baku')+interval '1 day') AT TIME ZONE 'Asia/Baku')
 AND (reward_name ILIKE '%qara%almaz%' OR reward_name ILIKE '%yaşıl%almaz%'))
$$;
REVOKE ALL ON FUNCTION public.dragon_stone_claimed(uuid,timestamptz) FROM PUBLIC,anon,authenticated;
DO $patch$
DECLARE def text; old_sql text:=$old$IF _box=5 THEN
   IF public.dragon_green_stone_wins(random()) THEN$old$;
new_sql text:=$new$IF _box=5 THEN
   PERFORM 1 FROM public.profiles WHERE id=uid FOR UPDATE;
   IF public.dragon_stone_claimed(uid,clock_timestamp()) THEN
    SELECT id,kind INTO choice FROM game_consumables WHERE kind='potion' AND boost_pct=40 AND potion_stat NOT IN ('heal','exp') ORDER BY random() LIMIT 1;
   ELSIF public.dragon_green_stone_wins(random()) THEN$new$;
BEGIN
 SELECT pg_get_functiondef('public.dragon_action(text,uuid,text,integer,integer,text,uuid,integer)'::regprocedure) INTO def;
 IF position(old_sql IN def)=0 THEN RAISE EXCEPTION 'Dragon stone limit anchor missing'; END IF;
 EXECUTE replace(def,old_sql,new_sql);
END $patch$;