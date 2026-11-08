ALTER TABLE public.player_mail ADD COLUMN IF NOT EXISTS is_read boolean NOT NULL DEFAULT false;
CREATE OR REPLACE FUNCTION public.mark_mail_read(_from uuid) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$
  UPDATE public.player_mail SET is_read=true WHERE recipient_id=auth.uid() AND sender_id=_from AND NOT is_read;
$$;
REVOKE ALL ON FUNCTION public.mark_mail_read(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_mail_read(uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.clear_my_mail() RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$
  DELETE FROM public.player_mail WHERE recipient_id=auth.uid();
$$;
REVOKE ALL ON FUNCTION public.clear_my_mail() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.clear_my_mail() TO authenticated;