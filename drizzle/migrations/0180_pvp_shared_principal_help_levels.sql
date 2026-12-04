CREATE FUNCTION public.pvp_battle_help_allowed(_battle uuid, _side text, _helper_side text, _helper_level integer)
RETURNS boolean LANGUAGE sql STABLE SET search_path=public AS $$
 SELECT coalesce((SELECT _side=_helper_side AND _helper_level BETWEEN least(a.level,d.level)-1 AND greatest(a.level,d.level)+1
 FROM public.pvp_battles b JOIN public.profiles a ON a.id=b.attacker_id JOIN public.profiles d ON d.id=b.defender_id
 WHERE b.id=_battle AND b.status='active' AND NOT b.is_duel),false)
$$;
REVOKE ALL ON FUNCTION public.pvp_battle_help_allowed(uuid,text,text,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.pvp_battle_help_allowed(uuid,text,text,integer) TO service_role;
DO $$
DECLARE fn regprocedure; source text; original text; needle text; replacement text; expected integer; actual integer;
BEGIN
 FOR fn,needle,replacement,expected IN SELECT * FROM (VALUES
 ('public.pvp_action(text,uuid,uuid,uuid,integer,integer,integer)'::regprocedure,'public.pvp_help_allowed(p.side,p.level,q.side,q.level)','public.pvp_battle_help_allowed(b.id,p.side,q.side,q.level)',2),
 ('public.pvp_read(uuid)'::regprocedure,'public.pvp_help_allowed(caller.side,caller.level,q.side,q.level)','public.pvp_battle_help_allowed(bt.id,caller.side,q.side,q.level)',1),
 ('public.pvp_assist_join(uuid,uuid)'::regprocedure,'public.pvp_help_allowed(p.side,p.level,q.side,q.level)','public.pvp_battle_help_allowed(b.id,p.side,q.side,q.level)',1)
 ) v(fn,needle,replacement,expected) LOOP
  original:=pg_get_functiondef(fn);
  actual:=(length(original)-length(replace(original,needle,'')))/length(needle);
  IF actual<>expected THEN RAISE EXCEPTION 'Unexpected help check count for %: %',fn,actual; END IF;
  source:=replace(original,needle,replacement);
  source:=replace(source,'Köməkçi seçilən oyunçu ilə eyni mövqedə və ən çox 1 səviyyə fərqi ilə olmalıdır','Köməkçi eyni mövqedə və əsas döyüşçülərin səviyyə aralığından ən çox 1 səviyyə kənarda olmalıdır');
  EXECUTE source;
 END LOOP;
END $$;