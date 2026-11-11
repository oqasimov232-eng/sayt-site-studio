-- Read-only PostgreSQL regression cases for the normalization used by chat_violation_reason.
WITH inputs(body, expected) AS (
 VALUES ('Salam dostlar', NULL::text), ('s.i.k.t.i.r', 'Söyüş'), ('s1kt1r', 'Söyüş'),
 ('s i k t i r', 'Söyüş'), ('https://example.com', 'Reklam'), ('söyüşsüz adi söhbət', NULL::text)
), norm AS (
 SELECT *, translate(lower(translate(normalize(body,NFKC),'əıöüçşğ','eioucsg')),'013457@$','oieasta s') AS txt FROM inputs
), result AS (
 SELECT *, CASE
 WHEN regexp_replace(txt,'[^a-z]','','g') ~ '(sik(dir|tir|im|sin|mek|mis|er|en)|siktir|orospu|orosp|qehbe|qahbe|amc[iu]q|amk|anan[iu]sik|anav[iu]sik|fuck|shit|bitch|blyat|bl[yia]+d|pizd|nahuy|xuy|gandon|peys[ae]r)' THEN 'Söyüş'
 WHEN lower(body) ~ '(https?\s*:\s*/|www\s*\.)' THEN 'Reklam' ELSE NULL END AS actual FROM norm
)
SELECT 1 / CASE WHEN bool_and(actual IS NOT DISTINCT FROM expected) THEN 1 ELSE 0 END AS passed FROM result;