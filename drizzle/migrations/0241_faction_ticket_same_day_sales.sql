CREATE FUNCTION public.faction_ticket_sales_open(_now timestamptz, _event timestamptz) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$ SELECT (_now AT TIME ZONE 'Asia/Baku')::date = (_event AT TIME ZONE 'Asia/Baku')::date AND _now < _event $$;
DO $patch$
DECLARE d text;
BEGIN
 SELECT pg_get_functiondef('public.faction_tour_buy()'::regprocedure) INTO d;
 IF position(' SELECT * INTO p FROM public.profiles' in d)=0 THEN RAISE EXCEPTION 'Bilet yoxlaması tapılmadı'; END IF;
 d:=replace(d,' SELECT * INTO p FROM public.profiles',' IF NOT public.faction_ticket_sales_open(now(),e) THEN RAISE EXCEPTION ''Bilet satışı yalnız turnir günü 00:00–20:00 arası açıqdır. Sabahkı turnir üçün gecə 00:00-dan sonra bilet ala bilərsiniz''; END IF;'||chr(10)||' SELECT * INTO p FROM public.profiles');
 EXECUTE d;
 SELECT pg_get_functiondef('public.faction_tour_read()'::regprocedure) INTO d;
 IF position('''active_seconds'',coalesce' in d)=0 THEN RAISE EXCEPTION 'Turnir oxuması tapılmadı'; END IF;
 d:=replace(d,'''active_seconds'',coalesce','''sales_open'',public.faction_ticket_sales_open(now(),e),'||chr(10)||'  ''active_seconds'',coalesce');
 EXECUTE d;
END $patch$;