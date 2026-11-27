ALTER TABLE public.game_consumables DROP CONSTRAINT game_consumables_potion_stat_check;
ALTER TABLE public.game_consumables ADD CONSTRAINT game_consumables_potion_stat_check CHECK (potion_stat = ANY (ARRAY['damage','defense','hp','heal']));
ALTER TABLE public.mob_battles ADD COLUMN IF NOT EXISTS drop_potion uuid;
DO $m$ DECLARE src text; BEGIN
SELECT pg_get_functiondef('public.drink_potion'::regproc) INTO src;
EXECUTE replace(src, 'AND cata.kind=''potion'';', 'AND cata.kind=''potion'' AND cata.potion_stat<>''heal'';');
SELECT pg_get_functiondef('public.mob_battle_hit'::regproc) INTO src;
EXECUTE replace(src, 'ELSIF st=''lost'' THEN UPDATE profiles SET losses=losses+1 WHERE id=auth.uid();',
 'DECLARE hp20 public.game_consumables; BEGIN IF random() < 0.02 THEN SELECT * INTO hp20 FROM public.game_consumables WHERE kind=''potion'' AND potion_stat=''heal'' AND boost_pct=20 ORDER BY created_at LIMIT 1; IF hp20.id IS NOT NULL THEN INSERT INTO public.player_consumables(user_id,consumable_id,kind,price_paid) VALUES(auth.uid(),hp20.id,''potion'',0); UPDATE public.mob_battles SET drop_potion=hp20.id WHERE id=_id; END IF; END IF; END;
  ELSIF st=''lost'' THEN UPDATE profiles SET losses=losses+1 WHERE id=auth.uid();');
END $m$;
CREATE OR REPLACE FUNCTION public.use_battle_potion(_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $f$
DECLARE c public.game_consumables; mb public.mob_battles; pm public.pvp_members; BEGIN
PERFORM public.assert_game_access();
PERFORM 1 FROM public.profiles WHERE id=auth.uid() FOR UPDATE;
SELECT cata.* INTO c FROM public.player_consumables own JOIN public.game_consumables cata ON cata.id=own.consumable_id WHERE own.id=_id AND own.user_id=auth.uid() AND own.on_auction=false AND cata.potion_stat='heal' FOR UPDATE OF own;
IF c.id IS NULL THEN RAISE EXCEPTION 'Məcun tapılmadı'; END IF;
SELECT * INTO mb FROM public.mob_battles WHERE user_id=auth.uid() AND status='active' AND player_hp>0 ORDER BY created_at DESC LIMIT 1 FOR UPDATE;
IF mb.id IS NOT NULL THEN
  UPDATE public.mob_battles SET player_hp=least(player_max, player_hp+ceil(player_max*c.boost_pct/100.0)::int) WHERE id=mb.id;
ELSE
  SELECT m.* INTO pm FROM public.pvp_members m JOIN public.pvp_battles b ON b.id=m.battle_id WHERE m.user_id=auth.uid() AND b.status<>'finished' AND m.hp>0 ORDER BY b.created_at DESC LIMIT 1 FOR UPDATE OF m;
  IF pm.battle_id IS NULL THEN RAISE EXCEPTION 'Məcun yalnız döyüşdə istifadə olunur'; END IF;
  UPDATE public.pvp_members SET hp=least(max_hp, hp+ceil(max_hp*c.boost_pct/100.0)::int) WHERE battle_id=pm.battle_id AND user_id=pm.user_id;
END IF;
DELETE FROM public.player_consumables WHERE id=_id AND user_id=auth.uid();
END $f$;
REVOKE ALL ON FUNCTION public.use_battle_potion(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.use_battle_potion(uuid) TO authenticated;