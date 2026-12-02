CREATE OR REPLACE FUNCTION public.browser_entry_touch(_user uuid, _key uuid, _ip inet, _device text, _confirm boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  mine public.player_browser_entries;
  other public.player_browser_entries;
  live boolean;
  newer boolean;
BEGIN
  DELETE FROM public.player_browser_entries WHERE user_id = _user AND last_seen < now() - interval '30 days';
  INSERT INTO public.player_browser_entries(user_id, browser_key, device, ip, last_seen, left_at)
  VALUES (_user, _key, left(coalesce(_device, ''), 160), _ip, now(), NULL)
  ON CONFLICT (user_id, browser_key) DO UPDATE SET last_seen = now(), device = EXCLUDED.device, ip = EXCLUDED.ip, left_at = NULL
  RETURNING * INTO mine;

  -- "Live" means the other browser clicked within the last 15 seconds; an idle browser never blocks.
  SELECT * INTO other FROM public.player_browser_entries
  WHERE user_id = _user AND browser_key <> _key
  ORDER BY (left_at IS NULL AND last_seen > now() - interval '15 seconds') DESC, last_seen DESC LIMIT 1;

  IF NOT FOUND THEN
    IF mine.confirmed_at IS NULL THEN
      UPDATE public.player_browser_entries SET confirmed_at = now() WHERE user_id = _user AND browser_key = _key;
    END IF;
    RETURN jsonb_build_object('warn', false, 'concurrent', false);
  END IF;

  IF _confirm THEN
    UPDATE public.player_browser_entries SET confirmed_at = clock_timestamp() WHERE user_id = _user AND browser_key = _key
    RETURNING confirmed_at INTO mine.confirmed_at;
  END IF;

  live := other.left_at IS NULL AND other.last_seen > now() - interval '15 seconds';
  newer := mine.confirmed_at IS NULL OR EXISTS (
    SELECT 1 FROM public.player_browser_entries
    WHERE user_id = _user AND browser_key <> _key AND confirmed_at > mine.confirmed_at);

  RETURN jsonb_build_object('warn', live OR newer, 'concurrent', live,
    'device', other.device, 'ip', host(other.ip), 'at', other.last_seen);
END $$;
REVOKE ALL ON FUNCTION public.browser_entry_touch(uuid, uuid, inet, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.browser_entry_touch(uuid, uuid, inet, text, boolean) TO service_role;