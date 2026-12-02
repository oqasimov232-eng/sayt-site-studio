ALTER TABLE public.mob_battles ADD COLUMN drop_gold integer;
ALTER TABLE public.mob_battles ADD CONSTRAINT mob_drop_gold_range CHECK (drop_gold IS NULL OR drop_gold BETWEEN 10 AND 15);
DO $mig$
DECLARE s text; old_reward text := 'gold=gold+10 WHERE id=auth.uid();';
BEGIN
 s:=pg_get_functiondef('public.mob_battle_hit(uuid,integer,integer)'::regprocedure);
 IF position(old_reward in s)=0 OR position('IF st=''won'' THEN' in s)=0 THEN RAISE EXCEPTION 'Expected mob reward code not found'; END IF;
 s:=replace(s,'IF st=''won'' THEN','IF st=''won'' THEN
    bt.drop_gold := 10 + floor(random()*6)::integer;
    UPDATE public.mob_battles SET drop_gold=bt.drop_gold WHERE id=_id;');
 s:=replace(s,old_reward,'gold=gold+bt.drop_gold WHERE id=auth.uid();');
 EXECUTE s;
END $mig$;