CREATE OR REPLACE FUNCTION public.admin_android_app_players(_page integer DEFAULT 0)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE result jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Yalnız administrator'; END IF;
 IF _page IS NULL OR _page < 0 OR _page > 100000 THEN RAISE EXCEPTION 'Səhifə düzgün deyil'; END IF;
 WITH players AS (
 SELECT r.user_id AS id, p.login, max(r.last_seen) AS last_seen
 FROM public.player_access_records r JOIN public.profiles p ON p.id=r.user_id
 WHERE r.last_seen >= now()-interval '30 days' AND r.device LIKE '% · CLAN.AZ Tətbiqi'
 GROUP BY r.user_id,p.login
 ), page_rows AS (SELECT * FROM players ORDER BY last_seen DESC,id LIMIT 10 OFFSET _page*10)
 SELECT jsonb_build_object('total',(SELECT count(*) FROM players),'players',coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.last_seen DESC,x.id) FROM page_rows x),'[]'::jsonb)) INTO result;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.admin_android_app_players(integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_android_app_players(integer) TO authenticated,service_role;