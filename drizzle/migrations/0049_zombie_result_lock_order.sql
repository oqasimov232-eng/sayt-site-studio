CREATE OR REPLACE FUNCTION public.zombie_battle_result() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF NEW.zombie_room_id IS NULL OR OLD.status<>'active' THEN RETURN NEW; END IF;
 PERFORM 1 FROM zombie_rooms WHERE id=NEW.zombie_room_id FOR UPDATE;
 IF NEW.status='won' THEN
  UPDATE zombie_rooms SET remaining=CASE WHEN remaining<=1 THEN 5 ELSE remaining-1 END,stage=CASE WHEN remaining<=1 THEN CASE WHEN stage=10 THEN 1 ELSE stage+1 END ELSE stage END WHERE id=NEW.zombie_room_id;
  UPDATE zombie_members SET points=points+100,deadline=now()+interval '180 seconds' WHERE room_id=NEW.zombie_room_id AND user_id=NEW.user_id;
 ELSIF NEW.status IN('lost','draw') THEN
  UPDATE zombie_members SET active=false WHERE room_id=NEW.zombie_room_id AND user_id=NEW.user_id;
 ELSE UPDATE zombie_members SET deadline=NEW.zombie_hit_deadline WHERE room_id=NEW.zombie_room_id AND user_id=NEW.user_id; END IF;
 RETURN NEW;
END $$;