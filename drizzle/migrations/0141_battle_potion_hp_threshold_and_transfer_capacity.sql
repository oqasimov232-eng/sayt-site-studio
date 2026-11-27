DO $m$ DECLARE d text; BEGIN
d:=pg_get_functiondef('public.use_battle_potion(uuid)'::regprocedure);
d:=replace(d,'UPDATE public.mob_battles SET player_hp=','IF mb.player_max-mb.player_hp<ceil(mb.player_max*c.boost_pct/100.0) THEN RAISE EXCEPTION ''Canınız hələ bu qədər azalmayıb''; END IF;
  UPDATE public.mob_battles SET player_hp=');
d:=replace(d,'UPDATE public.pvp_members SET hp=','IF pm.max_hp-pm.hp<ceil(pm.max_hp*c.boost_pct/100.0) THEN RAISE EXCEPTION ''Canınız hələ bu qədər azalmayıb''; END IF;
  UPDATE public.pvp_members SET hp=');
EXECUTE d;
d:=pg_get_functiondef('public.item_transfer_action(text,uuid,uuid,uuid,integer,boolean)'::regprocedure);
d:=replace(d,'RAISE EXCEPTION ''Almaz təklifi qüvvədə deyil''; END IF;','RAISE EXCEPTION ''Təklif qüvvədə deyil''; END IF;
 IF public.bag_item_count(me)+t.quantity>public.player_bag_capacity(me) THEN RAISE EXCEPTION ''Çanta doludur''; END IF;');
EXECUTE d;
END $m$;