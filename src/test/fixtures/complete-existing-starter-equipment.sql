-- One-time data repair; run through the data tool, never as a schema migration.
WITH players AS MATERIALIZED (
  SELECT id FROM public.profiles WHERE level=1 FOR UPDATE
), starter AS (
  SELECT DISTINCT ON (slot) id,slot FROM public.game_items
  WHERE level=1 AND in_shop
    AND slot IN ('helmet','armor','sword','amulet','ring','belt','gloves','boots')
  ORDER BY slot,price_gold,id
)
INSERT INTO public.player_items(user_id,item_id,equipped,bound_to,price_paid,rarity)
SELECT p.id,s.id,true,p.id,0,'normal'
FROM players p CROSS JOIN starter s
WHERE NOT EXISTS (
  SELECT 1 FROM public.player_items owned JOIN public.game_items template ON template.id=owned.item_id
  WHERE owned.user_id=p.id AND owned.equipped AND template.slot=s.slot
);