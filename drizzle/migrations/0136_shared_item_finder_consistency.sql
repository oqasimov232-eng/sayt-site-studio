DO $migration$
DECLARE definition text;
BEGIN
 SELECT pg_get_functiondef('public.chat_item_references(uuid[],bigint)'::regprocedure) INTO definition;
 IF position('coalesce(finder.login,''Merkez dükan'')' IN definition) = 0 THEN
  RAISE EXCEPTION 'Expected finder expression not found';
 END IF;
 definition := replace(definition, 'coalesce(finder.login,''Merkez dükan'')', 'CASE WHEN p.finder_id IS NOT NULL THEN coalesce(nullif(finder.login,''''),''—'') WHEN coalesce(p.price_paid,0)>0 THEN ''Mərkəz dükan'' ELSE ''Force'' END');
 EXECUTE definition;
END $migration$;