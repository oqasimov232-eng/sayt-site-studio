CREATE OR REPLACE FUNCTION public.set_item_bagged_at() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $f$
BEGIN
 IF TG_OP='INSERT' THEN NEW.bagged_at := now();
 ELSIF (OLD.equipped AND NOT NEW.equipped)
    OR (OLD.on_auction AND NOT NEW.on_auction)
    OR OLD.user_id IS DISTINCT FROM NEW.user_id THEN NEW.bagged_at := now();
 END IF;
 RETURN NEW;
END $f$;