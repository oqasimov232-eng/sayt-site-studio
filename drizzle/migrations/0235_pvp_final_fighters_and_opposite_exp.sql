DO $patch$
DECLARE definition text; start_at integer; end_at integer; promotion text;
BEGIN
 definition:=pg_get_functiondef('public.pvp_resolve(uuid)'::regprocedure);
 start_at:=strpos(definition,' UPDATE public.pvp_members SET fighting=false WHERE battle_id=_battle AND fighting AND hp=0;');
 end_at:=strpos(definition,' SELECT coalesce(sum(hp)');
 IF start_at=0 OR end_at<=start_at THEN RAISE EXCEPTION 'Unexpected pvp_resolve promotion structure'; END IF;
 promotion:=substring(definition from start_at for end_at-start_at);
 definition:=overlay(definition placing '' from start_at for end_at-start_at);
 IF strpos(definition,E' ELSE\n  UPDATE public.pvp_battles SET round=round+1')=0 THEN RAISE EXCEPTION 'Unexpected pvp_resolve continuation'; END IF;
 definition:=replace(definition,E' ELSE\n  UPDATE public.pvp_battles SET round=round+1',E' ELSE\n'||promotion||'  UPDATE public.pvp_battles SET round=round+1');
 EXECUTE definition;
END $patch$;
CREATE OR REPLACE FUNCTION public.pvp_finish(_battle uuid,_winner integer) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $function$
DECLARE b pvp_battles; rewarded record;
BEGIN
 SELECT * INTO b FROM public.pvp_battles WHERE id=_battle AND status='active' FOR UPDATE;
 IF b.id IS NULL THEN RETURN; END IF;
 UPDATE public.pvp_battles SET status='finished',winner=_winner,completed_at=now() WHERE id=_battle;
 UPDATE public.profiles p SET rank_points=p.rank_points+CASE WHEN m.team=_winner THEN b.rank_reward ELSE 0 END,
 wins=p.wins+CASE WHEN m.team=_winner THEN 1 ELSE 0 END,
 losses=p.losses+CASE WHEN _winner IS NOT NULL AND m.team<>_winner THEN 1 ELSE 0 END,
 draws=p.draws+CASE WHEN _winner IS NULL THEN 1 ELSE 0 END
 FROM public.pvp_members m WHERE m.battle_id=_battle AND m.user_id=p.id;
 IF _winner IS NOT NULL AND NOT coalesce(b.is_duel,false) THEN
  FOR rewarded IN
   UPDATE public.profiles p SET exp=p.exp+CASE WHEN p.vip_until>now() THEN 60 ELSE 30 END
   FROM public.pvp_members m
   WHERE m.battle_id=_battle AND m.team=_winner AND m.user_id=p.id
    AND EXISTS(SELECT 1 FROM public.pvp_members rival JOIN public.profiles q ON q.id=rival.user_id
      WHERE rival.battle_id=_battle AND rival.team<>m.team
       AND ((p.side='insan' AND q.side='vampir') OR (p.side='vampir' AND q.side='insan')))
   RETURNING p.id
  LOOP PERFORM public.apply_level_up(rewarded.id); END LOOP;
 END IF;
 UPDATE public.pvp_members SET active=false WHERE battle_id=_battle;
 UPDATE public.pvp_invitations SET status='expired' WHERE battle_id=_battle AND status='pending';
END $function$;
REVOKE ALL ON FUNCTION public.pvp_finish(uuid,integer) FROM PUBLIC,anon,authenticated;