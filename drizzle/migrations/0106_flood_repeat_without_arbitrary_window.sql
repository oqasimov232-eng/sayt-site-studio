CREATE OR REPLACE FUNCTION public.report_flood() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid uuid:=auth.uid(); r public.player_flood_blocks; lvl integer; until_at timestamptz; ipv inet;
BEGIN
 IF uid IS NULL OR public.has_role(uid,'admin') THEN RETURN jsonb_build_object('level',0); END IF;
 INSERT INTO public.player_flood_blocks(user_id,strikes,last_strike_at) VALUES(uid,0,now()-interval '1 day') ON CONFLICT(user_id) DO NOTHING;
 SELECT * INTO r FROM public.player_flood_blocks WHERE user_id=uid FOR UPDATE;
 IF r.blocked_until>now() THEN RETURN jsonb_build_object('level',2,'until',r.blocked_until); END IF;
 IF r.last_strike_at>now()-interval '5 seconds' AND r.strikes=1 THEN RETURN jsonb_build_object('level',1); END IF;
 SELECT ip INTO ipv FROM public.player_access_records WHERE user_id=uid AND ip IS NOT NULL ORDER BY last_seen DESC LIMIT 1;
 IF r.strikes=1 THEN
  lvl:=2; until_at:=now()+interval '30 minutes';
  UPDATE public.player_flood_blocks SET strikes=0,last_strike_at=now(),blocked_until=until_at WHERE user_id=uid;
 ELSE
  lvl:=1; until_at:=NULL;
  UPDATE public.player_flood_blocks SET strikes=1,last_strike_at=now() WHERE user_id=uid;
 END IF;
 INSERT INTO public.flood_violations(user_id,ip,level,blocked_until) VALUES(uid,ipv,lvl,until_at);
 RETURN jsonb_build_object('level',lvl,'until',until_at);
END $$;