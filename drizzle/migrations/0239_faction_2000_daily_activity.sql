CREATE OR REPLACE FUNCTION public.faction_tour_event(_at timestamptz DEFAULT now()) RETURNS timestamptz LANGUAGE sql STABLE SET search_path TO public AS $$
 SELECT e FROM (SELECT (((_at AT TIME ZONE 'Asia/Baku')::date + k + time '20:00') AT TIME ZONE 'Asia/Baku') e FROM generate_series(-1,1) k) s WHERE e+interval '5 minutes'>_at ORDER BY e LIMIT 1
$$;
DO $patch$
DECLARE d text; old text;
BEGIN
 SELECT pg_get_functiondef('public.faction_tour_buy()'::regprocedure) INTO d;
 old := ' IF p.gold<20000 THEN';
 IF position(old in d)=0 THEN RAISE EXCEPTION 'Bilet yoxlaması tapılmadı'; END IF;
 d:=replace(d,old,' IF NOT EXISTS(SELECT 1 FROM public.player_presence pr WHERE pr.user_id=p.id AND pr.today_date=(now() AT TIME ZONE ''Asia/Baku'')::date AND pr.today_seconds>=3600) THEN RAISE EXCEPTION ''Bilet almaq üçün bu gün saytda ən azı 1 saat aktiv olmalısınız''; END IF;'||chr(10)||old);
 EXECUTE d;
 SELECT pg_get_functiondef('public.faction_tour_read()'::regprocedure) INTO d;
 old := '''ticket'',EXISTS';
 IF position(old in d)=0 THEN RAISE EXCEPTION 'Turnir oxuması tapılmadı'; END IF;
 d:=replace(d,old,'''active_seconds'',coalesce((SELECT pr.today_seconds FROM public.player_presence pr WHERE pr.user_id=auth.uid() AND pr.today_date=(now() AT TIME ZONE ''Asia/Baku'')::date),0),'||chr(10)||'  '||old);
 EXECUTE d;
 SELECT pg_get_functiondef('public.faction_tour_enter()'::regprocedure) INTO d;
 EXECUTE replace(d,'bazar günü saat 23:30','hər gün saat 20:00');
END $patch$;