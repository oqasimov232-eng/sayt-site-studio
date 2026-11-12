CREATE INDEX IF NOT EXISTS player_items_bag_order_idx ON public.player_items (user_id, created_at) WHERE on_auction = false;
CREATE INDEX IF NOT EXISTS player_mail_recipient_unread_idx ON public.player_mail (recipient_id) WHERE is_read = false;
CREATE INDEX IF NOT EXISTS player_mail_recipient_date_idx ON public.player_mail (recipient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS player_mail_sender_date_idx ON public.player_mail (sender_id, created_at DESC);
CREATE INDEX IF NOT EXISTS system_messages_unread_user_idx ON public.system_messages (user_id) WHERE is_read = false;
CREATE INDEX IF NOT EXISTS game_items_shop_order_idx ON public.game_items (level, slot, price_gold) WHERE in_shop = true;