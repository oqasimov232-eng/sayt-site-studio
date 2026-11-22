CREATE TABLE public.player_flood_blocks(user_id uuid PRIMARY KEY REFERENCES public.profiles(id), strikes integer NOT NULL DEFAULT 0, last_strike_at timestamptz NOT NULL DEFAULT now(), blocked_until timestamptz);
CREATE TABLE public.flood_violations(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES public.profiles(id), ip inet, level integer NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), blocked_until timestamptz);
CREATE INDEX flood_violations_created_idx ON public.flood_violations(created_at DESC);
GRANT SELECT ON public.flood_violations TO authenticated;
GRANT ALL ON public.flood_violations, public.player_flood_blocks TO service_role;
ALTER TABLE public.player_flood_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.flood_violations ENABLE ROW LEVEL SECURITY;
CREATE POLICY flood_violations_admin ON public.flood_violations FOR SELECT TO authenticated USING(public.has_role(auth.uid(),'admin'));
CREATE OR REPLACE FUNCTION public.report_flood() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid uuid:=auth.uid(); r public.player_flood_blocks; lvl integer; until_at timestamptz; ipv inet;
BEGIN
 IF uid IS NULL OR public.has_role(uid,'admin') THEN RETURN jsonb_build_object('level',0); END IF;
 INSERT INTO public.player_flood_blocks(user_id,strikes,last_strike_at) VALUES(uid,0,now()-interval '1 day') ON CONFLICT(user_id) DO NOTHING;
 SELECT * INTO r FROM public.player_flood_blocks WHERE user_id=uid FOR UPDATE;
 IF r.blocked_until>now() THEN RETURN jsonb_build_object('level',2,'until',r.blocked_until); END IF;
 IF r.last_strike_at>now()-interval '4 seconds' AND r.strikes>0 THEN RETURN jsonb_build_object('level',1); END IF;
 SELECT ip INTO ipv FROM public.player_access_records WHERE user_id=uid AND ip IS NOT NULL ORDER BY last_seen DESC LIMIT 1;
 IF r.strikes>0 AND r.last_strike_at>now()-interval '10 minutes' THEN
  lvl:=2; until_at:=now()+interval '30 minutes';
  UPDATE public.player_flood_blocks SET strikes=0,last_strike_at=now(),blocked_until=until_at WHERE user_id=uid;
 ELSE
  lvl:=1; until_at:=NULL;
  UPDATE public.player_flood_blocks SET strikes=1,last_strike_at=now() WHERE user_id=uid;
 END IF;
 INSERT INTO public.flood_violations(user_id,ip,level,blocked_until) VALUES(uid,ipv,lvl,until_at);
 RETURN jsonb_build_object('level',lvl,'until',until_at);
END $$;
REVOKE ALL ON FUNCTION public.report_flood() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.report_flood() TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.game_account_blocked(_user uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT _user IS NOT NULL AND NOT public.has_role(_user,'admin') AND (EXISTS(SELECT 1 FROM public.player_flood_blocks f WHERE f.user_id=_user AND f.blocked_until>now()) OR EXISTS(SELECT 1 FROM public.game_access_bans b WHERE b.revoked_at IS NULL AND (b.user_id=_user OR EXISTS(SELECT 1 FROM public.player_access_records a WHERE a.user_id=_user AND a.last_seen>=now()-interval '30 days' AND ((a.ip IS NOT NULL AND b.ips @> ARRAY[a.ip]) OR (a.device_id IS NOT NULL AND b.device_ids @> ARRAY[a.device_id])))))) $$;
