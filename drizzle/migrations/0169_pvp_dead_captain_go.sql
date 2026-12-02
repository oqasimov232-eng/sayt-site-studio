DO $patch$
DECLARE d text; old text;
BEGIN
 d:=pg_get_functiondef('public.pvp_action(text,uuid,uuid,uuid,integer,integer,integer)'::regprocedure);
 old:='WHERE battle_id=b.id AND user_id=auth.uid() AND hp>0;';
 IF position(old in d)=0 THEN RAISE EXCEPTION 'Dead captain anchor missing'; END IF;
 EXECUTE replace(d,old,'WHERE battle_id=b.id AND user_id=auth.uid() AND (hp>0 OR (_action=''go'' AND user_id=(CASE WHEN team=0 THEN b.attacker_id ELSE b.defender_id END)));');
END $patch$;