DO $m$
DECLARE f text;
BEGIN
 SELECT pg_get_functiondef('public.bank_deposit(text,integer)'::regprocedure) INTO f;
 f := replace(f, 'WHERE user_id=auth.uid() AND withdrawn_at IS NULL) THEN', 'WHERE user_id=auth.uid() AND plan=_plan AND withdrawn_at IS NULL) THEN');
 f := replace(f, 'Sizin bankda artıq qızılınız var', 'Bu bölmədə artıq qızılınız var');
 IF position('plan=_plan' in f)=0 THEN RAISE EXCEPTION 'bank replace failed'; END IF;
 EXECUTE f;
 SELECT pg_get_functiondef('public.chat_item_references(uuid[],bigint)'::regprocedure) INTO f;
 f := replace(f, 's(k,label,ord))) ELSE NULL END detail', 's(k,label,ord) WHERE s.k NOT IN(''damage_min'',''damage_max'') OR g.slot IN(''sword'',''ring''))) ELSE NULL END detail');
 IF position('g.slot IN' in f)=0 THEN RAISE EXCEPTION 'chat replace failed'; END IF;
 EXECUTE f;
END $m$;