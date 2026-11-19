CREATE OR REPLACE FUNCTION public.guard_group_waiting_combat() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE participants uuid[]; group_battle boolean;
BEGIN
 IF TG_ARGV[0]='pvp_battle' THEN
  IF NEW.is_group THEN RETURN NEW; END IF;
  participants:=ARRAY[NEW.attacker_id,NEW.defender_id];
 ELSIF TG_ARGV[0]='pvp_member' THEN
  SELECT is_group INTO group_battle FROM public.pvp_battles WHERE id=NEW.battle_id;
  IF coalesce(group_battle,false) THEN RETURN NEW; END IF;
  participants:=ARRAY[NEW.user_id];
 ELSIF TG_ARGV[0]='duel' THEN
  participants:=ARRAY[NEW.sender_id,NEW.recipient_id];
 ELSE
  participants:=ARRAY[NEW.user_id];
 END IF;
 -- Group create/join also holds the caller profile lock, closing simultaneous entry races.
 PERFORM 1 FROM public.profiles WHERE id=ANY(participants) ORDER BY id FOR UPDATE;
 IF EXISTS(SELECT 1 FROM public.group_members gm JOIN public.group_rooms gr ON gr.id=gm.room_id WHERE gm.user_id=ANY(participants) AND gm.active AND gr.status='waiting') THEN
  RAISE EXCEPTION 'Oyunçu qrup döyüşü otağındadır. Əvvəl qrupu tərk edin və ya otağı ləğv edin';
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_group_waiting_combat() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER group_waiting_guard_pvp_battle BEFORE INSERT ON public.pvp_battles FOR EACH ROW EXECUTE FUNCTION public.guard_group_waiting_combat('pvp_battle');
CREATE TRIGGER group_waiting_guard_pvp_member BEFORE INSERT ON public.pvp_members FOR EACH ROW EXECUTE FUNCTION public.guard_group_waiting_combat('pvp_member');
CREATE TRIGGER group_waiting_guard_duel BEFORE INSERT ON public.duel_requests FOR EACH ROW EXECUTE FUNCTION public.guard_group_waiting_combat('duel');
CREATE TRIGGER group_waiting_guard_mob BEFORE INSERT ON public.mob_battles FOR EACH ROW EXECUTE FUNCTION public.guard_group_waiting_combat('mob');