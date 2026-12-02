DO $migration$
DECLARE definition text;
BEGIN
 SELECT pg_get_functiondef('public.castle_big_action(text)'::regprocedure) INTO definition;
 IF position('IF r < 0.15 THEN' IN definition)=0
  OR position('c.message := ''Sandıq açıldı! Siz qazandınız: ''||coalesce(msg,''heç nə'');' IN definition)=0
  OR position('owned uuid; pid uuid; msg text;' IN definition)=0
  OR position('chest_exp' IN definition)>0 THEN RAISE EXCEPTION 'Big Castle chest patch markers missing'; END IF;
 definition := replace(definition, 'owned uuid; pid uuid; msg text;', 'owned uuid; pid uuid; msg text; chest_exp int;');
 definition := replace(definition, 'IF r < 0.15 THEN',
  'IF r < 0.10 THEN c.message := ''Sandıq açıldı, lakin içi boş çıxdı.'';
    ELSIF r < 0.30 THEN
     chest_exp := (ARRAY[30,40,50,100])[1+floor(random()*4)::int];
     UPDATE profiles SET exp=exp+chest_exp WHERE id=auth.uid();
     PERFORM apply_level_up(auth.uid());
     c.message := ''Sandıq açıldı! Siz qazandınız: ''||chest_exp||'' təcrübə'';
    ELSE
    r := random();
    IF r < 0.15 THEN');
 definition := replace(definition, 'c.message := ''Sandıq açıldı! Siz qazandınız: ''||coalesce(msg,''heç nə'');',
  'c.message := ''Sandıq açıldı! Siz qazandınız: ''||coalesce(msg,''heç nə'');
    END IF;');
 EXECUTE definition;
END $migration$;