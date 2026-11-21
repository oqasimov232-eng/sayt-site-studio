DO $migration$
DECLARE original text; updated text;
BEGIN
 SELECT pg_get_functiondef('public.dragon_action(text,uuid,text,integer,integer,text,uuid,integer)'::regprocedure) INTO original;
 updated := replace(original,
  'IF m.last_shot>clock_timestamp()-interval ''800 milliseconds'' THEN RAISE EXCEPTION ''Bir az gözləyin''; END IF;',
  '-- No fixed cooldown: caller-scoped single-flight lock and instruction version prevent replays.');
 IF updated = original THEN RAISE EXCEPTION 'Expected Dragon cooldown not found'; END IF;
 updated := replace(updated,
  'IF _action=''shoot'' THEN' || chr(10),
  'IF _action=''shoot'' THEN' || chr(10) || '  IF NOT pg_try_advisory_xact_lock(hashtextextended(''dragon-shot:'' || uid::text, 0)) THEN RAISE EXCEPTION ''Oxunuz artıq göndərilir''; END IF;' || chr(10));
 updated := replace(updated,
  'RETURN ''{}''::jsonb;',
  'RETURN jsonb_build_object(''snapshot'', public.dragon_read(g.id));');
 updated := replace(updated,
  'RETURN jsonb_build_object(''message'',''Qələbə! Əjdaha məğlub edildi.'');',
  'RETURN jsonb_build_object(''message'',''Qələbə! Əjdaha məğlub edildi.'',''snapshot'',public.dragon_read(g.id));');
 updated := replace(updated,
  'RETURN jsonb_build_object(''message'',CASE WHEN m.hp<=200 THEN ''Canınız bitdi. Döyüşünüz sona çatdı.'' ELSE ''Səhv mövqe: 200 can itirdiniz.'' END);',
  'RETURN jsonb_build_object(''message'',CASE WHEN m.hp<=200 THEN ''Canınız bitdi. Döyüşünüz sona çatdı.'' ELSE ''Səhv mövqe: 200 can itirdiniz.'' END,''snapshot'',public.dragon_read(g.id));');
 IF position('pg_try_advisory_xact_lock' in updated)=0 OR position('''snapshot'', public.dragon_read(g.id)' in updated)=0 THEN RAISE EXCEPTION 'Dragon optimization validation failed'; END IF;
 EXECUTE updated;
END $migration$;