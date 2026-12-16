-- Keep the correct Dragon position server-side; return only a visual instruction.
CREATE OR REPLACE FUNCTION public.dragon_direction_svg(_d integer) RETURNS text
LANGUAGE plpgsql VOLATILE SET search_path = public AS $$
DECLARE word text := (ARRAY['YAXINLAŞ','GERİ','SAĞA','SOLA'])[_d+1];
 ox numeric; oy numeric := (8 + random()*3)::numeric; sk numeric := (random()*0.3-0.15)::numeric; body text;
BEGIN
 IF word IS NULL THEN RETURN NULL; END IF;
 ox := (6 + random()*(148 - length(word)*16))::numeric;
 SELECT string_agg(format('M%s %sL%s %s',
   round(l.x1+(random()*1.6-0.8)::numeric,1), round(l.y1+(random()*1.6-0.8)::numeric,1),
   round(l.x2+(random()*1.6-0.8)::numeric,1), round(l.y2+(random()*1.6-0.8)::numeric,1)), '' ORDER BY random()) INTO body
 FROM (
  SELECT ox+(i-1)*16+g.x1*3+sk*g.y1*3 AS x1, oy+g.y1*3 AS y1, ox+(i-1)*16+g.x2*3+sk*g.y2*3 AS x2, oy+g.y2*3 AS y2
   FROM generate_series(1,length(word)) i
   JOIN (VALUES
    ('Y',0.0,0.0,2.0,3.0),('Y',4,0,2,3),('Y',2,3,2,6),
    ('A',0,6,2,0),('A',2,0,4,6),('A',1,4,3,4),
    ('X',0,0,4,6),('X',4,0,0,6),
    ('I',2,0,2,6),
    ('N',0,6,0,0),('N',0,0,4,6),('N',4,6,4,0),
    ('L',0,0,0,6),('L',0,6,4,6),
    ('S',4,0,0,0),('S',0,0,0,3),('S',0,3,4,3),('S',4,3,4,6),('S',4,6,0,6),
    ('Ş',4,0,0,0),('Ş',0,0,0,3),('Ş',0,3,4,3),('Ş',4,3,4,6),('Ş',4,6,0,6),('Ş',2,6,2,7.2),
    ('G',4,0,0,0),('G',0,0,0,6),('G',0,6,4,6),('G',4,6,4,3),('G',4,3,2,3),
    ('Ğ',4,0,0,0),('Ğ',0,0,0,6),('Ğ',0,6,4,6),('Ğ',4,6,4,3),('Ğ',4,3,2,3),('Ğ',1,-1.6,2,-1),('Ğ',2,-1,3,-1.6),
    ('E',4,0,0,0),('E',0,0,0,6),('E',0,6,4,6),('E',0,3,3,3),
    ('R',0,6,0,0),('R',0,0,4,0),('R',4,0,4,3),('R',4,3,0,3),('R',0,3,4,6),
    ('İ',2,0,2,6),('İ',2,-1.6,2,-1.2),
    ('O',0,0,4,0),('O',4,0,4,6),('O',4,6,0,6),('O',0,6,0,0)
   ) g(ch,x1,y1,x2,y2) ON g.ch=substr(word,i,1)
  UNION ALL
  SELECT p.px, p.py, p.px+(random()*8-4)::numeric, p.py+(random()*8-4)::numeric
   FROM (SELECT (4+random()*152)::numeric AS px, (5+random()*28)::numeric AS py FROM generate_series(1,8)) p
 ) l;
 RETURN '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 38" width="160" height="38" stroke="#2b2118" stroke-width="2.2" stroke-linecap="round" fill="none"><path d="' || body || '"/></svg>';
END $$;
REVOKE ALL ON FUNCTION public.dragon_direction_svg(integer) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.dragon_own_json(m public.dragon_members) RETURNS jsonb
LANGUAGE sql VOLATILE SET search_path = public AS $$
 SELECT (to_jsonb(m) - 'direction') || jsonb_build_object('hint', CASE WHEN m.active THEN public.dragon_direction_svg(m.direction) END)
$$;
REVOKE ALL ON FUNCTION public.dragon_own_json(public.dragon_members) FROM PUBLIC, anon, authenticated;

REVOKE SELECT ON public.dragon_members FROM anon, authenticated;
GRANT SELECT (group_id, user_id, hp, damage, spent, active, version, last_shot, joined_at) ON public.dragon_members TO authenticated;

CREATE OR REPLACE FUNCTION public.dragon_read(_group uuid DEFAULT NULL::uuid)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE uid uuid:=auth.uid(); rid uuid; result jsonb;
BEGIN PERFORM public.assert_game_access();
 IF uid IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
 IF EXISTS(SELECT 1 FROM dragon_members m JOIN dragon_groups d ON d.id=m.group_id WHERE m.user_id=uid AND m.active AND d.status='active' AND NOT dragon_fight_open(d.created_at,d.hp,clock_timestamp())) THEN
  PERFORM dragon_expire_caller();
 END IF;
 rid:=_group; IF rid IS NULL THEN SELECT group_id INTO rid FROM dragon_members WHERE user_id=uid ORDER BY active DESC,joined_at DESC LIMIT 1; END IF;
 SELECT jsonb_build_object('groups',coalesce((SELECT jsonb_agg(to_jsonb(g)) FROM (SELECT d.*, (SELECT count(*) FROM dragon_members WHERE group_id=d.id AND active) AS count FROM dragon_groups d WHERE (status='active' AND dragon_fight_open(d.created_at,d.hp,clock_timestamp())) OR id=rid ORDER BY created_at DESC LIMIT 100) g),'[]'::jsonb),'own', (SELECT public.dragon_own_json(m) FROM dragon_members m WHERE group_id=rid AND user_id=uid),'group',(SELECT to_jsonb(g) FROM dragon_groups g WHERE id=rid),'members',coalesce((SELECT jsonb_agg(jsonb_build_object('id',p.id,'login',p.login,'level',p.level,'side',p.side,'hp',m.hp,'damage',m.damage,'active',m.active) ORDER BY (m.user_id=(SELECT leader_id FROM dragon_groups WHERE id=rid)),m.joined_at,m.user_id) FROM dragon_members m JOIN profiles p ON p.id=m.user_id WHERE m.group_id=rid),'[]'::jsonb),'chat',CASE WHEN EXISTS(SELECT 1 FROM dragon_members WHERE group_id=rid AND user_id=uid AND active) THEN coalesce((SELECT jsonb_agg(to_jsonb(c)) FROM (SELECT c.id,c.body,c.created_at,p.id AS user_id,p.login,p.level,p.side FROM dragon_chat c JOIN profiles p ON p.id=c.user_id WHERE c.group_id=rid ORDER BY c.created_at DESC LIMIT 5) c),'[]'::jsonb) ELSE '[]'::jsonb END,'rewards',coalesce((SELECT jsonb_agg(to_jsonb(r)) FROM (SELECT box,reward_name,created_at FROM dragon_rewards WHERE user_id=uid AND group_id=rid ORDER BY created_at DESC LIMIT 30) r),'[]'::jsonb)) INTO result;
 RETURN result || jsonb_build_object('is_open',dragon_entry_open(clock_timestamp()));
END $function$;

CREATE OR REPLACE FUNCTION public.dragon_shot_snapshot(_group uuid)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE uid uuid:=auth.uid(); result jsonb;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Giriş tələb olunur'; END IF;
 IF NOT EXISTS(SELECT 1 FROM dragon_members WHERE group_id=_group AND user_id=uid) THEN RAISE EXCEPTION 'Qrup üzvü deyilsiniz'; END IF;
 SELECT jsonb_build_object('group',to_jsonb(g),'own',(SELECT public.dragon_own_json(m) FROM dragon_members m WHERE m.group_id=g.id AND m.user_id=uid),'members',coalesce((SELECT jsonb_agg(jsonb_build_object('id',p.id,'login',p.login,'level',p.level,'side',p.side,'hp',m.hp,'damage',m.damage,'active',m.active) ORDER BY (m.user_id=g.leader_id),m.joined_at,m.user_id) FROM dragon_members m JOIN profiles p ON p.id=m.user_id WHERE m.group_id=g.id),'[]'::jsonb)) INTO result FROM dragon_groups g WHERE g.id=_group;
 RETURN result;
END $function$;

COMMENT ON FUNCTION public.dragon_direction_svg(integer) IS 'Dragon instruction is visual only; the correct numeric direction is never returned.';
COMMENT ON FUNCTION public.dragon_own_json(public.dragon_members) IS 'Removes direction and adds a visual hint for the caller only.';