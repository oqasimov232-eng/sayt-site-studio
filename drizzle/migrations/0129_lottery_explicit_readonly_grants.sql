REVOKE ALL ON TABLE public.lottery_rounds,public.lottery_tickets FROM anon;
REVOKE INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER ON TABLE public.lottery_rounds,public.lottery_tickets FROM authenticated;
GRANT SELECT ON TABLE public.lottery_rounds,public.lottery_tickets TO authenticated;
GRANT ALL ON TABLE public.lottery_rounds,public.lottery_tickets TO service_role;