CREATE OR REPLACE FUNCTION public.dragon_own_json(m public.dragon_members) RETURNS jsonb LANGUAGE sql SET search_path TO 'public' AS $function$
 SELECT (to_jsonb(m) - 'direction') || jsonb_build_object('hint', CASE WHEN m.active THEN public.dragon_direction_svg(m.direction) END, 'instruction', CASE WHEN m.active THEN CASE m.direction WHEN 0 THEN 'Yaxınlaşıb ox-u atın' WHEN 1 THEN 'Geri çəkilib ox-u atın' WHEN 2 THEN 'Sağa çəkilib ox-u atın' WHEN 3 THEN 'Sola çəkilib ox-u atın' END END)
$function$;
REVOKE ALL ON FUNCTION public.dragon_own_json(public.dragon_members) FROM PUBLIC, anon, authenticated;
COMMENT ON FUNCTION public.dragon_own_json(public.dragon_members) IS 'Caller-only written instruction for both room and shot reads; SVG hint retained for older clients.';