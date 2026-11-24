CREATE OR REPLACE FUNCTION public.group_round_deadline() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF NEW.is_group AND NEW.status='active' AND (TG_OP='INSERT' OR NEW.deadline IS DISTINCT FROM OLD.deadline) THEN NEW.deadline:=now()+interval '60 seconds'; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS group_round_deadline ON public.pvp_battles;
CREATE TRIGGER group_round_deadline BEFORE INSERT OR UPDATE ON public.pvp_battles FOR EACH ROW EXECUTE FUNCTION public.group_round_deadline();