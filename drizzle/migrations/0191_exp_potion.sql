ALTER TABLE public.game_consumables DROP CONSTRAINT game_consumables_potion_stat_check;
ALTER TABLE public.game_consumables ADD CONSTRAINT game_consumables_potion_stat_check CHECK (potion_stat = ANY (ARRAY['damage','defense','hp','heal','exp']));
ALTER TABLE public.player_potion_effects DROP CONSTRAINT player_potion_effects_stat_check;
ALTER TABLE public.player_potion_effects ADD CONSTRAINT player_potion_effects_stat_check CHECK (stat = ANY (ARRAY['damage','defense','hp','exp']));
ALTER TABLE public.mob_battles ADD COLUMN IF NOT EXISTS drop_exp integer;

DO $patch$
DECLARE d text; r record;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('public.mob_battle_hit(uuid,integer,integer)',
     $a$UPDATE public.mob_battles SET drop_gold=bt.drop_gold WHERE id=_id;
    UPDATE profiles SET wins=wins+1, exp=exp+CASE WHEN vip_until > now() THEN 32 ELSE 16 END, gold=gold+bt.drop_gold WHERE id=auth.uid();$a$,
     $b$SELECT round((CASE WHEN pr.vip_until > now() THEN 32 ELSE 16 END) * (100 + COALESCE((SELECT e.boost_pct FROM public.player_potion_effects e WHERE e.user_id=pr.id AND e.stat='exp' AND e.expires_at>now()),0)) / 100.0)::integer INTO bt.drop_exp FROM public.profiles pr WHERE pr.id=auth.uid();
    UPDATE public.mob_battles SET drop_gold=bt.drop_gold, drop_exp=bt.drop_exp WHERE id=_id;
    UPDATE profiles SET wins=wins+1, exp=exp+bt.drop_exp, gold=gold+bt.drop_gold WHERE id=auth.uid();$b$),
    ('public.castle_big_action(text)',
     $a$WHERE kind='potion' AND boost_pct IN (5,10) ORDER BY$a$,
     $b$WHERE kind='potion' AND potion_stat<>'exp' AND boost_pct IN (5,10) ORDER BY$b$),
    ('public.zombie_action(text,uuid,text,integer,text,uuid,text,integer)',
     $a$kind='potion' AND boost_pct=pct)$a$,
     $b$kind='potion' AND potion_stat<>'exp' AND boost_pct=pct)$b$),
    ('public.dragon_action(text,uuid,text,integer,integer,text,uuid,integer)',
     $a$boost_pct=40 AND potion_stat<>'heal')$a$,
     $b$boost_pct=40 AND potion_stat NOT IN ('heal','exp'))$b$)
  ) AS t(fn, old, new)
  LOOP
    d := pg_get_functiondef(r.fn::regprocedure);
    IF position(r.old IN d) = 0 THEN RAISE EXCEPTION 'patch target missing in %', r.fn; END IF;
    EXECUTE replace(d, r.old, r.new);
  END LOOP;
END $patch$;