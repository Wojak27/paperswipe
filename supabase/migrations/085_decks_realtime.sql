-- Enable realtime for decks table (cross-device feed_mode sync)
ALTER PUBLICATION supabase_realtime ADD TABLE public.decks;
