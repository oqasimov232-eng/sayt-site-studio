DO $migration$
DECLARE def text; a integer; b integer; shoot text; fixed text;
BEGIN
 SELECT pg_get_functiondef('public.dragon_action(text,uuid,text,integer,integer,text,uuid,integer)'::regprocedure) INTO def;
 a := position('IF _action=''shoot'' THEN' || chr(10) IN def);
 b := position('SELECT * INTO m FROM dragon_members WHERE group_id=g.id AND user_id=uid FOR UPDATE;' IN def);
 IF a=0 OR b<=a THEN RAISE EXCEPTION 'Dragon shoot block not found'; END IF;
 shoot := substr(def, a, b-a);
 -- Release the Dragon row lock immediately: the room snapshot is read after commit.
 fixed := replace(shoot, 'jsonb_build_object(''snapshot'', public.dragon_read(g.id))', '''{}''::jsonb');
 fixed := replace(fixed, ',''snapshot'',public.dragon_read(g.id)', '');
 IF position('dragon_read' IN fixed)>0 THEN RAISE EXCEPTION 'Dragon shoot still reads snapshot'; END IF;
 EXECUTE substr(def,1,a-1) || fixed || substr(def,b);
END $migration$;