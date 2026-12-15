DO $patch$
DECLARE
  body text;
  needle text := 'SELECT public.enhanced_stat(b.dmin,e.damage),public.enhanced_stat(b.dmax,e.damage),';
  replacement text := 'SELECT b.dmin,public.enhanced_stat(b.dmax,e.damage),';
  hits integer;
BEGIN
  IF to_regprocedure('public.player_battle_stats(uuid)') IS NULL THEN
    RAISE EXCEPTION 'player_battle_stats function is missing';
  END IF;
  body := pg_get_functiondef('public.player_battle_stats(uuid)'::regprocedure);
  hits := (length(body)-length(replace(body,needle,'')))/length(needle);
  IF hits <> 1 THEN
    RAISE EXCEPTION 'Expected one damage potion calculation, found %',hits;
  END IF;
  EXECUTE replace(body,needle,replacement);
END $patch$;

COMMENT ON FUNCTION public.player_battle_stats(uuid) IS 'Damage potions raise only dmax; dmin remains the equipped and enhanced minimum damage.';