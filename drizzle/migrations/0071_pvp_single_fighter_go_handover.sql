ALTER TABLE public.pvp_members ADD COLUMN fighting boolean NOT NULL DEFAULT false, ADD COLUMN switched_at timestamptz;
WITH chosen AS (SELECT DISTINCT ON (m.battle_id,m.team) m.battle_id,m.user_id FROM public.pvp_members m JOIN public.pvp_battles b ON b.id=m.battle_id WHERE m.hp>0 ORDER BY m.battle_id,m.team,CASE WHEN m.user_id IN(b.attacker_id,b.defender_id) THEN 0 ELSE 1 END,m.user_id) UPDATE public.pvp_members m SET fighting=true FROM chosen c WHERE m.battle_id=c.battle_id AND m.user_id=c.user_id;
CREATE UNIQUE INDEX pvp_one_fighter_per_team ON public.pvp_members(battle_id,team) WHERE fighting;
DO $migration$
DECLARE definition text;
BEGIN
 definition:=pg_get_functiondef('public.pvp_action(text,uuid,uuid,uuid,integer,integer,integer)'::regprocedure);
 definition:=replace(definition,'user_id,team,hp,max_hp,stats) VALUES(bid,p.id,0,','user_id,team,hp,max_hp,stats,fighting) VALUES(bid,p.id,0,');
 definition:=replace(definition,'user_id,team,hp,max_hp,stats) VALUES(bid,q.id,1,','user_id,team,hp,max_hp,stats,fighting) VALUES(bid,q.id,1,');
 definition:=replace(definition,'greatest(s.hp,1),to_jsonb(s));','greatest(s.hp,1),to_jsonb(s),true);');
 definition:=replace(definition,'VALUES(b.id,q.id,inv.team,greatest(s.hp,1),greatest(s.hp,1),to_jsonb(s),true);','VALUES(b.id,q.id,inv.team,greatest(s.hp,1),greatest(s.hp,1),to_jsonb(s));');
 definition:=replace(definition,'IF _action=''hit'' THEN','IF _action=''hit'' THEN
  IF NOT m.fighting THEN RAISE EXCEPTION ''Otaqda gözləyirsiniz. Döyüş növbəsi sizdə deyil''; END IF;');
 definition:=replace(definition,'ELSIF _action=''invite'' THEN','ELSIF _action=''go'' THEN
  IF NOT m.fighting AND m.user_id<>(CASE WHEN m.team=0 THEN b.attacker_id ELSE b.defender_id END) THEN RAISE EXCEPTION ''Növbəni dəyişmək icazəniz yoxdur''; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.pvp_members WHERE battle_id=b.id AND user_id=_target AND team=m.team AND active AND hp>0 AND NOT fighting) THEN RAISE EXCEPTION ''Uyğun gözləyən döyüşçü deyil''; END IF;
  IF EXISTS(SELECT 1 FROM public.pvp_members WHERE battle_id=b.id AND team=m.team AND fighting AND switched_at>now()-interval ''60 seconds'') THEN RAISE EXCEPTION ''Döyüşçünü dəyişmək üçün 1 dəqiqə tamam olmalıdır''; END IF;
  IF EXISTS(SELECT 1 FROM public.pvp_members WHERE battle_id=b.id AND team=m.team AND fighting AND attack IS NOT NULL) THEN RAISE EXCEPTION ''Zərbə seçilib. Raundun bitməsini gözləyin''; END IF;
  UPDATE public.pvp_members SET fighting=false,attack=NULL,defend=NULL WHERE battle_id=b.id AND team=m.team AND fighting;
  UPDATE public.pvp_members SET fighting=true,switched_at=now(),attack=NULL,defend=NULL WHERE battle_id=b.id AND user_id=_target;
 ELSIF _action=''invite'' THEN');
 EXECUTE definition;
 definition:=pg_get_functiondef('public.pvp_read(uuid)'::regprocedure);
 definition:=replace(definition,'''max_hp'',x.max_hp,','''max_hp'',x.max_hp,''fighting'',x.fighting,''switched_at'',x.switched_at,');
 EXECUTE definition;
 definition:=pg_get_functiondef('public.pvp_resolve(uuid)'::regprocedure);
 definition:=replace(definition,'AND hp>0 AND attack IS NULL','AND fighting AND hp>0 AND attack IS NULL');
 definition:=replace(definition,'AND hp>0 AND attack IS NOT NULL','AND fighting AND hp>0 AND attack IS NOT NULL');
 definition:=replace(definition,' SELECT coalesce(sum(hp)', ' UPDATE public.pvp_members SET fighting=false WHERE battle_id=_battle AND fighting AND hp=0;
 FOR a IN SELECT DISTINCT ON (team) * FROM public.pvp_members pm WHERE battle_id=_battle AND hp>0 AND NOT EXISTS(SELECT 1 FROM public.pvp_members current WHERE current.battle_id=_battle AND current.team=pm.team AND current.fighting) ORDER BY team,user_id LOOP
  UPDATE public.pvp_members SET fighting=true,switched_at=now() WHERE battle_id=_battle AND user_id=a.user_id;
 END LOOP;
 SELECT coalesce(sum(hp)');
 EXECUTE definition;
 definition:=pg_get_functiondef('public.pvp_finish(uuid,integer)'::regprocedure);
 definition:=replace(definition,'SET active=false WHERE battle_id=_battle','SET active=false,fighting=false WHERE battle_id=_battle');
 EXECUTE definition;
 definition:=pg_get_functiondef('public.pvp_arena_read()'::regprocedure);
 definition:=replace(definition,'WHERE pm.battle_id=b.id','WHERE pm.battle_id=b.id AND pm.fighting');
 EXECUTE definition;
 definition:=pg_get_functiondef('public.shield_status(uuid)'::regprocedure);
 definition:=replace(definition,'WHERE other.battle_id=bid AND other.team<>','WHERE other.battle_id=bid AND other.fighting AND other.team<>');
 EXECUTE definition;
END $migration$;