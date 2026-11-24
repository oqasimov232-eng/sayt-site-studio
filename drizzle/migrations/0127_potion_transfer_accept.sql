DO $m$ DECLARE def text; BEGIN
SELECT pg_get_functiondef('public.item_transfer_action(text,uuid,uuid,uuid,integer,boolean)'::regprocedure) INTO def;
def:=replace(def,'AND on_auction AND kind=''stone'')','AND on_auction AND kind IN (''stone'',''potion''))');
EXECUTE def; END $m$;