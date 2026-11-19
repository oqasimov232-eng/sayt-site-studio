ALTER TABLE public.player_items ADD COLUMN IF NOT EXISTS bagged_at timestamptz;
CREATE OR REPLACE FUNCTION public.set_item_bagged_at() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $f$
BEGIN
 IF TG_OP='INSERT' THEN NEW.bagged_at := now();
 ELSIF (OLD.on_auction AND NOT NEW.on_auction) OR OLD.user_id IS DISTINCT FROM NEW.user_id THEN NEW.bagged_at := now();
 END IF;
 RETURN NEW;
END $f$;
CREATE TRIGGER player_items_bagged_at BEFORE INSERT OR UPDATE ON public.player_items FOR EACH ROW EXECUTE FUNCTION public.set_item_bagged_at();
CREATE INDEX IF NOT EXISTS player_items_user_bagged_idx ON public.player_items(user_id, bagged_at DESC NULLS LAST, created_at DESC);
DO $m$
DECLARE d text;
BEGIN
 d := pg_get_functiondef('public.start_mob_battle(uuid,boolean)'::regprocedure);
 d := replace(d, '  IF b IS NOT NULL THEN RETURN b; END IF;
  SELECT * INTO m FROM game_mobs WHERE id=_mob;', '  IF b IS NOT NULL THEN RETURN b; END IF;
  IF EXISTS(SELECT 1 FROM duel_requests WHERE auth.uid() IN (sender_id, recipient_id) AND status=''pending'' AND expires_at>now()) THEN RAISE EXCEPTION ''Duel təklifinə cavab verin və ya ləğv edin, sonra moba hücum edin''; END IF;
  SELECT * INTO m FROM game_mobs WHERE id=_mob;');
 IF position('Duel təklifinə' in d)=0 THEN RAISE EXCEPTION 'patch failed'; END IF;
 EXECUTE d;
END $m$;