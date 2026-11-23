DO $$
DECLARE def text; extra text := 'jsonb_build_object(''pending_rewards'', CASE WHEN _group IS NULL THEN public.dragon_pending_rewards() ELSE ''[]''::jsonb END) || ';
BEGIN
 SELECT pg_get_functiondef('public.dragon_read(uuid)'::regprocedure) INTO def;
 IF position(extra in def)=0 THEN RAISE EXCEPTION 'Dragon rollback anchor missing'; END IF;
 EXECUTE replace(def, extra, '');
END $$;
CREATE OR REPLACE FUNCTION public.stone_transfer_send(_target uuid,_catalog uuid,_quantity integer,_price integer DEFAULT 0) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 PERFORM public.assert_game_access();
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Daxil olun'; END IF;
 RAISE EXCEPTION 'Almaz göndərmə geri götürülüb';
END $$;