CREATE TABLE public.player_castles (
 user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
 coordinate integer NOT NULL DEFAULT 1 CHECK (coordinate BETWEEN 1 AND 900),
 previous_coordinate integer,
 encounter_mob uuid REFERENCES public.game_mobs(id) ON DELETE SET NULL
);
GRANT SELECT ON public.player_castles TO authenticated;
GRANT ALL ON public.player_castles TO service_role;
ALTER TABLE public.player_castles ENABLE ROW LEVEL SECURITY;
CREATE POLICY castle_read_own ON public.player_castles FOR SELECT TO authenticated USING(user_id=auth.uid());
ALTER TABLE public.mob_battles ADD COLUMN castle_origin text;
ALTER TABLE public.mob_battles ADD COLUMN castle_coordinate integer;
CREATE FUNCTION public.castle_light_action(_action text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE c public.player_castles; lvl integer; next_mob uuid; b uuid; active_b uuid;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş edin'; END IF;
 IF _action IS NULL OR _action NOT IN ('enter','forward','back','change','attack') THEN RAISE EXCEPTION 'Yanlış seçim'; END IF;
 SELECT level INTO lvl FROM public.profiles WHERE id=auth.uid() FOR UPDATE;
 INSERT INTO public.player_castles(user_id) VALUES(auth.uid()) ON CONFLICT DO NOTHING;
 SELECT * INTO c FROM public.player_castles WHERE user_id=auth.uid() FOR UPDATE;
 SELECT id INTO active_b FROM public.mob_battles WHERE user_id=auth.uid() AND status='active' LIMIT 1;
 IF active_b IS NOT NULL THEN
  RETURN jsonb_build_object('coordinate',c.coordinate,'previous',c.previous_coordinate,'mob',c.encounter_mob,'battle',active_b);
 END IF;
 IF _action IN ('forward','back') THEN
  IF (_action='forward' AND c.coordinate=900) OR (_action='back' AND c.coordinate=1) THEN RAISE EXCEPTION 'Bu istiqamətə hərəkət mümkün deyil'; END IF;
  c.previous_coordinate:=c.coordinate;
  c.coordinate:=c.coordinate+CASE WHEN _action='forward' THEN 1 ELSE -1 END;
 END IF;
 IF _action IN ('forward','back','change') THEN
  SELECT id INTO next_mob FROM public.game_mobs WHERE level=lvl AND (_action<>'change' OR id IS DISTINCT FROM c.encounter_mob) ORDER BY random() LIMIT 1;
  IF next_mob IS NULL THEN RAISE EXCEPTION 'Bu səviyyədə başqa mob yoxdur'; END IF;
  c.encounter_mob:=next_mob;
 END IF;
 IF _action='attack' THEN
  IF c.encounter_mob IS NULL THEN RAISE EXCEPTION 'Mob tapılmadı'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.game_mobs WHERE id=c.encounter_mob AND level=lvl) THEN RAISE EXCEPTION 'Semtini Dəyiş'; END IF;
  b:=public.start_mob_battle(c.encounter_mob);
  UPDATE public.mob_battles SET castle_origin='light',castle_coordinate=c.coordinate WHERE id=b AND user_id=auth.uid();
  c.encounter_mob:=NULL; c.previous_coordinate:=NULL;
 END IF;
 UPDATE public.player_castles SET coordinate=c.coordinate,previous_coordinate=c.previous_coordinate,encounter_mob=c.encounter_mob WHERE user_id=auth.uid();
 RETURN jsonb_build_object('coordinate',c.coordinate,'previous',c.previous_coordinate,'mob',c.encounter_mob,'battle',b);
END $$;
REVOKE ALL ON FUNCTION public.castle_light_action(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.castle_light_action(text) TO authenticated;
