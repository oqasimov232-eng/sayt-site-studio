ALTER TABLE public.dragon_rewards ADD COLUMN strong_item boolean NOT NULL DEFAULT false;
UPDATE public.dragon_rewards SET strong_item=true WHERE box=4;
CREATE INDEX dragon_rewards_user_strong_time ON public.dragon_rewards(user_id,created_at) WHERE box=4 AND strong_item;
CREATE FUNCTION public.dragon_strong_item_wins(_roll double precision) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path=public AS $$ SELECT _roll>=0 AND _roll<0.30 $$;
CREATE FUNCTION public.dragon_strong_item_claimed(_uid uuid,_at timestamptz) RETURNS boolean LANGUAGE sql STABLE SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM public.dragon_rewards WHERE user_id=_uid AND box=4 AND strong_item
 AND created_at >= (date_trunc('day',_at AT TIME ZONE 'Asia/Baku') AT TIME ZONE 'Asia/Baku')
 AND created_at < ((date_trunc('day',_at AT TIME ZONE 'Asia/Baku')+interval '1 day') AT TIME ZONE 'Asia/Baku'))
$$;
REVOKE ALL ON FUNCTION public.dragon_strong_item_wins(double precision),public.dragon_strong_item_claimed(uuid,timestamptz) FROM PUBLIC,anon,authenticated;
DO $patch$
DECLARE def text;
 old_roll text := $old$stats:=CASE WHEN _box=4 THEN public.dragon_roll_50000_item_stats(to_jsonb(it)) ELSE public.roll_item_stats(it,'green') END;$old$;
 old_insert text := $old$INSERT INTO dragon_rewards(group_id,user_id,box,reward_name) VALUES(g.id,uid,_box,reward);$old$;
BEGIN
 SELECT pg_get_functiondef('public.dragon_action(text,uuid,text,integer,integer,text,uuid,integer)'::regprocedure) INTO def;
 IF position('DECLARE uid uuid:=auth.uid();' IN def)=0 OR position(old_roll IN def)=0 OR position(old_insert IN def)=0 THEN RAISE EXCEPTION 'Dragon strong-item limit anchor missing'; END IF;
 def:=replace(def,'DECLARE uid uuid:=auth.uid();','DECLARE strong_drop boolean:=false; uid uuid:=auth.uid();');
 def:=replace(def,old_roll,$new$IF _box=4 THEN
     PERFORM 1 FROM public.profiles WHERE id=uid FOR UPDATE;
     IF NOT public.dragon_strong_item_claimed(uid,clock_timestamp()) THEN
      strong_drop:=public.dragon_strong_item_wins(random());
     END IF;
    END IF;
    stats:=CASE WHEN strong_drop THEN public.dragon_roll_50000_item_stats(to_jsonb(it)) ELSE public.roll_item_stats(it,'green') END;$new$);
 def:=replace(def,old_insert,'INSERT INTO dragon_rewards(group_id,user_id,box,reward_name,strong_item) VALUES(g.id,uid,_box,reward,strong_drop);');
 EXECUTE def;
END $patch$;