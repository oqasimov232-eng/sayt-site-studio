-- Daily 23:30 Baku; the battle starts five minutes later.
CREATE OR REPLACE FUNCTION public.faction_tour_event(_at timestamptz DEFAULT now()) RETURNS timestamptz
LANGUAGE sql STABLE SET search_path TO 'public' AS $$
 SELECT e FROM (SELECT (((_at AT TIME ZONE 'Asia/Baku')::date + k + time '23:30') AT TIME ZONE 'Asia/Baku') AS e FROM generate_series(-1,1) k) s
 WHERE e + interval '5 minutes' > _at ORDER BY e LIMIT 1
$$;

-- Tickets bought for the former weekly date move to the next daily event.
UPDATE public.faction_tickets SET event_at=public.faction_tour_event() WHERE event_at>public.faction_tour_event();

CREATE OR REPLACE FUNCTION public.faction_tour_start(_e timestamptz) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE m record; s record; bid uuid; a uuid; d uuid; ids uuid[];
BEGIN
 IF _e + interval '5 minutes' > now() THEN RETURN; END IF;
 INSERT INTO public.faction_tournaments(event_at,status) VALUES(_e,'cancelled') ON CONFLICT DO NOTHING;
 IF NOT FOUND THEN RETURN; END IF;
 PERFORM 1 FROM public.profiles WHERE id IN(SELECT user_id FROM public.faction_tickets WHERE event_at=_e) ORDER BY id FOR UPDATE;
 -- only a changed position or an open Dragon group keeps a ticket holder out
 FOR m IN SELECT t.user_id,t.paid FROM public.faction_tickets t WHERE t.event_at=_e AND t.paid>0 AND (
    NOT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=t.user_id AND p.side IN('insan','vampir'))
    OR EXISTS(SELECT 1 FROM public.dragon_members WHERE user_id=t.user_id AND active)) LOOP
  UPDATE public.profiles SET gold=gold+m.paid WHERE id=m.user_id;
  UPDATE public.faction_tickets SET entered_at=NULL,paid=0 WHERE event_at=_e AND user_id=m.user_id;
  INSERT INTO public.system_messages(user_id,body) VALUES(m.user_id,'İnsan vs Vampir turnirinə salınmadınız: mövqeyiniz uyğun deyil və ya Draqon qalasındasınız. Bilet haqqı ('||m.paid||' Qızıl) geri qaytarıldı.');
 END LOOP;
 -- every remaining ticket holder fights, present or not
 UPDATE public.faction_tickets SET entered_at=coalesce(entered_at,now()) WHERE event_at=_e AND paid>0;
 SELECT t.user_id INTO a FROM public.faction_tickets t JOIN public.profiles p ON p.id=t.user_id LEFT JOIN public.player_presence pr ON pr.user_id=t.user_id
  WHERE t.event_at=_e AND t.entered_at IS NOT NULL AND p.side='insan' ORDER BY pr.last_seen DESC NULLS LAST,t.user_id LIMIT 1;
 SELECT t.user_id INTO d FROM public.faction_tickets t JOIN public.profiles p ON p.id=t.user_id LEFT JOIN public.player_presence pr ON pr.user_id=t.user_id
  WHERE t.event_at=_e AND t.entered_at IS NOT NULL AND p.side='vampir' ORDER BY pr.last_seen DESC NULLS LAST,t.user_id LIMIT 1;
 IF a IS NULL OR d IS NULL THEN
  UPDATE public.profiles p SET gold=p.gold+t.paid FROM public.faction_tickets t WHERE t.event_at=_e AND t.user_id=p.id AND t.paid>0;
  INSERT INTO public.system_messages(user_id,body) SELECT user_id,'İnsan vs Vampir turniri baş tutmadı: tərəflərdən birində bilet alan olmadı. Bilet haqqı ('||paid||' Qızıl) geri qaytarıldı.' FROM public.faction_tickets WHERE event_at=_e AND paid>0;
  UPDATE public.faction_tickets SET paid=0 WHERE event_at=_e;
  RETURN;
 END IF;
 SELECT array_agg(user_id) INTO ids FROM public.faction_tickets WHERE event_at=_e AND entered_at IS NOT NULL;
 -- other fights of the entrants are cancelled without a result
 FOR m IN SELECT DISTINCT gr.id FROM public.group_members gm JOIN public.group_rooms gr ON gr.id=gm.room_id WHERE gm.user_id=ANY(ids) AND gm.active AND gr.status='waiting' LOOP
  PERFORM public.group_cancel(m.id);
 END LOOP;
 FOR m IN SELECT DISTINCT b.id FROM public.pvp_members pm JOIN public.pvp_battles b ON b.id=pm.battle_id WHERE pm.user_id=ANY(ids) AND pm.active AND b.status='active' LOOP
  UPDATE public.pvp_battles SET status='finished',winner=NULL,completed_at=now() WHERE id=m.id;
  UPDATE public.pvp_members SET active=false WHERE battle_id=m.id;
  UPDATE public.pvp_invitations SET status='expired' WHERE battle_id=m.id AND status='pending';
 END LOOP;
 UPDATE public.zombie_members SET active=false WHERE user_id=ANY(ids) AND active;
 DELETE FROM public.mob_battles WHERE user_id=ANY(ids) AND status='active';
 INSERT INTO public.pvp_battles(attacker_id,defender_id,rank_reward,is_group)
  VALUES(a,d,public.pvp_rank_reward('insan','vampir'),true) RETURNING id INTO bid;
 FOR m IN SELECT t.user_id,p.side FROM public.faction_tickets t JOIN public.profiles p ON p.id=t.user_id WHERE t.event_at=_e AND t.entered_at IS NOT NULL ORDER BY p.side,t.entered_at,t.user_id LOOP
  SELECT * INTO s FROM public.player_battle_stats(m.user_id);
  INSERT INTO public.pvp_members(battle_id,user_id,team,hp,max_hp,stats,fighting)
   VALUES(bid,m.user_id,CASE m.side WHEN 'insan' THEN 0 ELSE 1 END,greatest(s.hp,1),greatest(s.hp,1),to_jsonb(s),m.user_id IN(a,d));
  INSERT INTO public.system_messages(user_id,body) VALUES(m.user_id,'İnsan vs Vampir turniri başladı.');
 END LOOP;
 UPDATE public.faction_tournaments SET status='active',battle_id=bid WHERE event_at=_e;
END $$;

CREATE OR REPLACE FUNCTION public.faction_tour_reward() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE t public.faction_tournaments; w text; m record;
BEGIN
 IF NOT NEW.is_group OR NEW.status<>'finished' OR OLD.status='finished' THEN RETURN NEW; END IF;
 SELECT * INTO t FROM public.faction_tournaments WHERE battle_id=NEW.id AND status='active' FOR UPDATE;
 IF t.event_at IS NULL THEN RETURN NEW; END IF;
 w:=CASE NEW.winner WHEN 0 THEN 'insan' WHEN 1 THEN 'vampir' END;
 UPDATE public.faction_tournaments SET status='finished',winner_side=w,finished_at=now() WHERE event_at=t.event_at;
 IF w IS NULL THEN RETURN NEW; END IF;
 FOR m IN SELECT user_id FROM public.pvp_members WHERE battle_id=NEW.id AND team=NEW.winner ORDER BY user_id LOOP
  UPDATE public.profiles SET gold=gold+50000,brilliant=brilliant+7,exp=exp+1000 WHERE id=m.user_id;
  PERFORM public.apply_level_up(m.user_id);
  INSERT INTO public.system_messages(user_id,body) VALUES(m.user_id,'Təbriklər! İnsan vs Vampir turnirində tərəfiniz qalib gəldi: +7 Brilliant, +1000 təcrübə, +50000 Qızıl.');
 END LOOP;
 RETURN NEW;
END $$;

REVOKE EXECUTE ON FUNCTION public.faction_tour_start(timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.faction_tour_reward() FROM PUBLIC, anon, authenticated;

-- 23:35 Baku, once a day
SELECT cron.schedule('faction-tour-start','35 19 * * *',$$SELECT public.faction_tour_start(((now() AT TIME ZONE 'Asia/Baku')::date + time '23:30') AT TIME ZONE 'Asia/Baku')$$);