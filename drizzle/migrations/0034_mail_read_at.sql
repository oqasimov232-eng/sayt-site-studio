ALTER TABLE public.player_mail ADD COLUMN IF NOT EXISTS read_at timestamptz;

CREATE OR REPLACE FUNCTION public.mark_mail_read(_from uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.player_mail
  SET is_read = true, read_at = COALESCE(read_at, now())
  WHERE recipient_id = auth.uid() AND sender_id = _from AND NOT is_read;
END;
$$;

REVOKE ALL ON FUNCTION public.mark_mail_read(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_mail_read(uuid) TO authenticated;