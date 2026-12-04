CREATE OR REPLACE FUNCTION public.arena_level_allowed(_level integer) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path=public AS $$ SELECT COALESCE(_level >= 4, false) $$;
REVOKE ALL ON FUNCTION public.arena_level_allowed(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.arena_level_allowed(integer) TO authenticated, service_role;
CREATE OR REPLACE FUNCTION public.arena_assert_access() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur.'; END IF;
IF NOT public.arena_level_allowed((SELECT level FROM public.profiles WHERE id=auth.uid())) THEN RAISE EXCEPTION 'Royal Castle yalnız 4-cü səviyyə və yuxarı oyunçular üçündür.'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.arena_assert_access() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.arena_assert_access() TO authenticated, service_role;
DO $$ DECLARE f record; definition text; BEGIN
FOR f IN SELECT oid FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname IN ('arena_join','arena_state','arena_deploy','arena_tour_join','arena_tour_read') LOOP
 definition := pg_get_functiondef(f.oid);
 IF position('PERFORM public.arena_assert_access();' IN definition)=0 THEN
 definition := regexp_replace(definition, E'\\mBEGIN\\M', 'BEGIN PERFORM public.arena_assert_access();', 'i');
 EXECUTE definition;
 END IF;
END LOOP;
END $$;