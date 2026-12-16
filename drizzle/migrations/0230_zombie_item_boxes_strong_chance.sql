CREATE FUNCTION public.zombie_strong_item_wins(_roll double precision) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path=public AS $$ SELECT _roll>=0 AND _roll<0.10 $$;
REVOKE ALL ON FUNCTION public.zombie_strong_item_wins(double precision) FROM PUBLIC,anon,authenticated;
DO $patch$
DECLARE def text; old_insert text := $old$INSERT INTO player_items(user_id,item_id,price_paid,rarity,stats,finder_id) VALUES(uid,it.id,it.price_gold,rarity,roll_item_stats(it,rarity),uid);$old$;
BEGIN
 SELECT pg_get_functiondef('public.zombie_action(text,uuid,text,integer,text,uuid,text,integer)'::regprocedure) INTO def;
 IF position('IF _box=1 THEN' IN def)=0 OR position(old_insert IN def)=0 THEN RAISE EXCEPTION 'Zombi qutu qaydası tapılmadı'; END IF;
 def:=replace(def,'IF _box=1 THEN','IF _box IN(1,2,3,4) THEN');
 def:=replace(def,'rarity:=CASE WHEN random()<0.2 THEN ''green'' ELSE ''blue'' END;','rarity:=CASE WHEN _box=4 OR random()<0.2 THEN ''green'' ELSE ''blue'' END;');
 def:=replace(def,old_insert,$new$INSERT INTO player_items(user_id,item_id,price_paid,rarity,stats,finder_id) VALUES(uid,it.id,it.price_gold,rarity,CASE WHEN _box=4 AND public.zombie_strong_item_wins(random()) THEN public.dragon_roll_50000_item_stats(to_jsonb(it)) ELSE roll_item_stats(it,rarity) END,uid);$new$);
 EXECUTE def;
END $patch$;