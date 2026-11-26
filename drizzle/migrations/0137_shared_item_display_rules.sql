CREATE OR REPLACE FUNCTION public.chat_item_references(_messages uuid[], _detail bigint DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Oyuna daxil olun'; END IF;
 PERFORM public.assert_game_access();
 IF coalesce(cardinality(_messages),0)>15 THEN RAISE EXCEPTION 'Sorğu həddi aşıldı'; END IF;
 WITH visible AS (
 SELECT id,user_id,body FROM public.chat_messages WHERE id=ANY(_messages)
 UNION ALL
 SELECT c.id,c.user_id,c.body FROM public.clan_chat_messages c WHERE c.id=ANY(_messages) AND EXISTS(SELECT 1 FROM public.clan_members m WHERE m.user_id=auth.uid() AND m.clan_id=c.clan_id)
 UNION ALL
 SELECT id,sender_id,body FROM public.player_mail WHERE id=ANY(_messages) AND auth.uid() IN(sender_id,recipient_id)
 ), tokens AS (
 SELECT DISTINCT v.id message_id,v.user_id,(r.parts[1])::bigint no FROM visible v CROSS JOIN LATERAL regexp_matches(v.body,'\[([0-9]{1,15})\]','g') AS r(parts)
 ), entries AS (
 SELECT t.message_id,t.no,'item'::text kind,g.name,p.rarity,
 CASE WHEN _detail=t.no THEN jsonb_build_object('icon_url',g.icon_url,'lines',
 jsonb_build_array(jsonb_build_object('label','Mərhələ','value',g.level::text),jsonb_build_object('label','Məxsusdur','value',coalesce(owner.login,''),'player_id',owner.id),jsonb_build_object('label','Tapıb','value',CASE WHEN p.finder_id IS NOT NULL THEN coalesce(nullif(finder.login,''),'—') ELSE 'Force' END,'player_id',finder.id),jsonb_build_object('label','Qiymət','value',p.price_paid::text||' Qızıl')) ||
 CASE WHEN coalesce(p.enhancement_pct,0)>0 THEN jsonb_build_array(jsonb_build_object('label','Gücləndirilib','value','+'||p.enhancement_count::text||' ('||p.enhancement_pct::text||'%)')) ELSE '[]'::jsonb END ||
 (SELECT jsonb_agg(jsonb_build_object('label',s.label,'value',CASE WHEN s.k IN('damage_min','damage_max','hp','defense') THEN '+'||public.enhanced_stat(coalesce((p.stats->>s.k)::integer,(to_jsonb(g)->>s.k)::integer),p.enhancement_pct)::text ELSE '+'||coalesce((p.stats->>s.k)::integer,(to_jsonb(g)->>s.k)::integer)::text||CASE WHEN coalesce((p.stats->'pct'->>s.k)::integer,0)>0 THEN ' | ('||(p.stats->'pct'->>s.k)||'%)' ELSE '' END END) ORDER BY s.ord)
 FROM (VALUES ('damage_min','Zərbə (min)',1),('damage_max','Zərbə (max)',2),('hp','Can',3),('defense','Müdafiə',4),('crit','Krit',5),('anti_crit','Anti Krit',6),('dodge','Uvorot',7),('anti_dodge','Anti Uvorot',8)) s(k,label,ord)
 WHERE s.k NOT IN ('damage_min','damage_max') OR g.slot IN ('sword','ring'))) ELSE NULL END detail
 FROM tokens t JOIN public.player_items p ON p.item_no=t.no AND p.user_id=t.user_id JOIN public.game_items g ON g.id=p.item_id JOIN public.profiles owner ON owner.id=p.user_id LEFT JOIN public.profiles finder ON finder.id=p.finder_id
 UNION ALL
 SELECT t.message_id,t.no,g.kind,g.name,'normal',CASE WHEN _detail=t.no THEN jsonb_build_object('icon_url',g.icon_url,'lines',jsonb_build_array(jsonb_build_object('label','Tip','value',CASE WHEN g.kind='stone' THEN 'Almaz' ELSE 'Məcun' END),jsonb_build_object('label','Haqqında','value',g.description),jsonb_build_object('label','Artırma','value',g.boost_pct::text||'%'),jsonb_build_object('label',CASE WHEN g.kind='stone' THEN 'Uğur şansı' ELSE 'Müddət' END,'value',CASE WHEN g.kind='stone' THEN g.success_pct::text||'%' ELSE '3 saat' END),jsonb_build_object('label','Qiymət','value',g.price_brilliant::text||' Brilliant'),jsonb_build_object('label','Məxsusdur','value',coalesce(owner.login,''),'player_id',owner.id))) ELSE NULL END
 FROM tokens t JOIN public.player_consumables p ON p.item_no=t.no AND p.user_id=t.user_id JOIN public.game_consumables g ON g.id=p.consumable_id JOIN public.profiles owner ON owner.id=p.user_id
 ) SELECT coalesce(jsonb_agg(jsonb_build_object('message_id',message_id,'no',no::text,'kind',kind,'name',name,'rarity',rarity,'detail',detail)),'[]'::jsonb) INTO result FROM entries WHERE _detail IS NULL OR no=_detail;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.chat_item_references(uuid[],bigint) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.chat_item_references(uuid[],bigint) TO authenticated;