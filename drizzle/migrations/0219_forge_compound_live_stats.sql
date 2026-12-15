ALTER TABLE public.player_items ADD COLUMN enhancement_steps jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(enhancement_steps)='array');
COMMENT ON COLUMN public.player_items.enhancement_steps IS 'Successful forge percentages in order; each step compounds the live primary stat.';
UPDATE public.player_items SET enhancement_steps=jsonb_build_array(enhancement_pct) WHERE enhancement_pct>0;

CREATE OR REPLACE FUNCTION public.enhanced_stat(_base integer,_pct integer,_steps jsonb) RETURNS integer LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $$
DECLARE current_value numeric:=_base; step text;
BEGIN
 IF _base=0 THEN RETURN 0; END IF;
 IF _steps IS NULL OR jsonb_typeof(_steps)<>'array' OR jsonb_array_length(_steps)=0 THEN RETURN public.enhanced_stat(_base,_pct); END IF;
 FOR step IN SELECT s FROM jsonb_array_elements_text(_steps) t(s) LOOP
  IF step !~ '^[0-9]{1,3}$' THEN RETURN public.enhanced_stat(_base,_pct); END IF;
  current_value:=round(current_value*(100+step::integer)/100);
 END LOOP;
 RETURN current_value::integer;
END $$;
REVOKE ALL ON FUNCTION public.enhanced_stat(integer,integer,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.enhanced_stat(integer,integer,jsonb) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.forge_item(_item uuid,_stone uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p public.profiles; owned public.player_items; template public.game_items; stone public.game_consumables; stone_owned public.player_consumables; success boolean; pct integer; steps jsonb;
BEGIN
 PERFORM public.assert_game_access();
 SELECT * INTO p FROM public.profiles WHERE id=auth.uid() FOR UPDATE;
 IF p.id IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
 IF EXISTS(SELECT 1 FROM public.mob_battles WHERE user_id=p.id AND status='active') THEN RAISE EXCEPTION 'Əvvəl döyüşü tamamlayın'; END IF;
 SELECT * INTO owned FROM public.player_items WHERE id=_item AND user_id=p.id AND NOT equipped FOR UPDATE;
 IF owned.id IS NULL THEN RAISE EXCEPTION 'Əşya çantada olmalıdır'; END IF;
 SELECT * INTO template FROM public.game_items WHERE id=owned.item_id FOR SHARE;
 SELECT * INTO stone_owned FROM public.player_consumables WHERE id=_stone AND user_id=p.id AND kind='stone' FOR UPDATE;
 IF stone_owned.id IS NULL THEN RAISE EXCEPTION 'Almaz daş tapılmadı'; END IF;
 SELECT * INTO stone FROM public.game_consumables WHERE id=stone_owned.consumable_id AND kind='stone' FOR SHARE;
 IF stone.id IS NULL THEN RAISE EXCEPTION 'Almaz daş tapılmadı'; END IF;
 IF owned.enhancement_pct+stone.boost_pct>120 THEN RAISE EXCEPTION 'Əşya maksimum 120%% gücləndirilə bilər'; END IF;
 IF template.damage_min=0 AND template.damage_max=0 AND template.hp=0 AND template.defense=0 THEN RAISE EXCEPTION 'Əşyanın gücləndiriləcək əsas parametri yoxdur'; END IF;
 IF p.gold<template.price_gold THEN RAISE EXCEPTION 'Qızıl kifayət etmir'; END IF;
 steps:=CASE WHEN coalesce(jsonb_array_length(owned.enhancement_steps),0)>0 THEN owned.enhancement_steps WHEN owned.enhancement_pct>0 THEN jsonb_build_array(owned.enhancement_pct) ELSE '[]'::jsonb END;
 success:=random()*100<public.forge_success_chance(stone.name,stone.success_pct,owned.enhancement_count);
 pct:=CASE WHEN success THEN owned.enhancement_pct+stone.boost_pct ELSE 0 END;
 steps:=CASE WHEN success THEN steps||jsonb_build_array(stone.boost_pct) ELSE '[]'::jsonb END;
 UPDATE public.profiles SET gold=gold-template.price_gold WHERE id=p.id;
 DELETE FROM public.player_consumables WHERE id=_stone AND user_id=p.id;
 UPDATE public.player_items SET enhancement_pct=pct,enhancement_steps=steps,enhancement_count=CASE WHEN success THEN enhancement_count+1 ELSE 0 END WHERE id=_item AND user_id=p.id;
 RETURN jsonb_build_object('success',success,'added_pct',CASE WHEN success THEN stone.boost_pct ELSE 0 END,'total_pct',pct,'gold_spent',template.price_gold);
END $$;
REVOKE ALL ON FUNCTION public.forge_item(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.forge_item(uuid,uuid) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.forge_with_item(_item uuid,_donor uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p public.profiles; target public.player_items; donor public.player_items; template public.game_items; added integer; total integer; steps jsonb;
BEGIN
 PERFORM public.assert_game_access();
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
 IF _item IS NULL OR _donor IS NULL OR _item=_donor THEN RAISE EXCEPTION 'İki fərqli əşya seçin'; END IF;
 SELECT * INTO p FROM public.profiles WHERE id=auth.uid() FOR UPDATE;
 IF p.id IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
 IF EXISTS(SELECT 1 FROM public.mob_battles WHERE user_id=p.id AND status='active') THEN RAISE EXCEPTION 'Əvvəl döyüşü tamamlayın'; END IF;
 PERFORM id FROM public.player_items WHERE id IN (_item,_donor) AND user_id=p.id ORDER BY id FOR UPDATE;
 SELECT * INTO target FROM public.player_items WHERE id=_item AND user_id=p.id AND NOT equipped AND NOT on_auction;
 SELECT * INTO donor FROM public.player_items WHERE id=_donor AND user_id=p.id AND NOT equipped AND NOT on_auction;
 IF target.id IS NULL OR donor.id IS NULL THEN RAISE EXCEPTION 'Hər iki əşya öz çantanızda olmalıdır; geyinilmiş və auksion/göndərişdə olan əşya seçilə bilməz'; END IF;
 added:=public.forge_transfer_pct(donor.enhancement_pct);
 IF added<=0 THEN RAISE EXCEPTION 'Donorun gücləndirməsi ən azı 3%% olmalıdır'; END IF;
 total:=coalesce(target.enhancement_pct,0)+added;
 IF total>120 THEN RAISE EXCEPTION 'Əşya maksimum 120%% gücləndirilə bilər'; END IF;
 SELECT * INTO template FROM public.game_items WHERE id=target.item_id FOR SHARE;
 IF template.id IS NULL OR template.price_gold IS NULL OR template.price_gold<0 THEN RAISE EXCEPTION 'Əşyanın dükan qiyməti tapılmadı'; END IF;
 IF coalesce((target.stats->>'damage_min')::integer,template.damage_min,0)=0 AND coalesce((target.stats->>'damage_max')::integer,template.damage_max,0)=0 AND coalesce((target.stats->>'hp')::integer,template.hp,0)=0 AND coalesce((target.stats->>'defense')::integer,template.defense,0)=0 THEN RAISE EXCEPTION 'Əşyanın gücləndiriləcək əsas parametri yoxdur'; END IF;
 IF p.gold<template.price_gold THEN RAISE EXCEPTION 'Qızıl kifayət etmir'; END IF;
 steps:=CASE WHEN coalesce(jsonb_array_length(target.enhancement_steps),0)>0 THEN target.enhancement_steps WHEN target.enhancement_pct>0 THEN jsonb_build_array(target.enhancement_pct) ELSE '[]'::jsonb END;
 steps:=steps||jsonb_build_array(added);
 UPDATE public.profiles SET gold=gold-template.price_gold WHERE id=p.id;
 DELETE FROM public.player_items WHERE id=_donor AND user_id=p.id;
 UPDATE public.player_items SET enhancement_pct=total,enhancement_steps=steps,enhancement_count=coalesce(enhancement_count,0)+1 WHERE id=_item AND user_id=p.id;
 RETURN jsonb_build_object('success',true,'added_pct',added,'total_pct',total,'gold_spent',template.price_gold);
END $$;
REVOKE ALL ON FUNCTION public.forge_with_item(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.forge_with_item(uuid,uuid) TO authenticated,service_role;

DO $patch$
DECLARE body text; needle text:=',pi.enhancement_pct)'; hits integer;
BEGIN
 IF to_regprocedure('public.player_battle_stats(uuid)') IS NOT NULL THEN
  body:=pg_get_functiondef('public.player_battle_stats(uuid)'::regprocedure);
  hits:=(length(body)-length(replace(body,needle,'')))/length(needle);
  IF hits<>4 THEN RAISE EXCEPTION 'Expected four player battle enhancement calls, found %',hits; END IF;
  body:=replace(body,needle,',pi.enhancement_pct,pi.enhancement_steps)');
  EXECUTE body;
 END IF;
 IF to_regprocedure('public.chat_item_references(uuid[],bigint)') IS NOT NULL THEN
  body:=pg_get_functiondef('public.chat_item_references(uuid[],bigint)'::regprocedure);
  needle:=',p.enhancement_pct)::text';
  IF position(needle in body)=0 THEN RAISE EXCEPTION 'Expected chat enhancement call missing'; END IF;
  body:=replace(body,needle,',p.enhancement_pct,p.enhancement_steps)::text');
  EXECUTE body;
 END IF;
 IF to_regprocedure('public.item_ref_view(uuid,bigint)') IS NOT NULL THEN
  body:=pg_get_functiondef('public.item_ref_view(uuid,bigint)'::regprocedure);
  needle:='''enhancement_count'',p.enhancement_count,';
  IF position(needle in body)=0 THEN RAISE EXCEPTION 'Expected item reference enhancement fields missing'; END IF;
  body:=replace(body,needle,'''enhancement_count'',p.enhancement_count,''enhancement_steps'',p.enhancement_steps,');
  EXECUTE body;
 END IF;
END $patch$;