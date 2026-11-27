DO $migration$
DECLARE definition text;
BEGIN
 SELECT pg_get_functiondef('public.chat_item_references(uuid[],bigint)'::regprocedure) INTO definition;
 IF position('CASE WHEN g.kind=''stone'' THEN ''Uğur şansı'' ELSE ''Müddət'' END' IN definition)=0 THEN
  RAISE EXCEPTION 'Expected consumable detail expression not found';
 END IF;
 definition:=replace(definition,
 'CASE WHEN g.kind=''stone'' THEN ''Uğur şansı'' ELSE ''Müddət'' END',
 'CASE WHEN g.kind=''stone'' THEN ''Uğur şansı'' WHEN g.potion_stat=''heal'' THEN ''İstifadə'' ELSE ''Müddət'' END');
 definition:=replace(definition,
 'CASE WHEN g.kind=''stone'' THEN g.success_pct::text||''%'' ELSE ''3 saat'' END',
 'CASE WHEN g.kind=''stone'' THEN g.success_pct::text||''%'' WHEN g.potion_stat=''heal'' THEN ''Döyüşdə ani'' ELSE ''3 saat'' END');
 EXECUTE definition;
END $migration$;
REVOKE ALL ON FUNCTION public.chat_item_references(uuid[],bigint) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.chat_item_references(uuid[],bigint) TO authenticated;