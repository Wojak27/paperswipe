-- Exploration queue for iterative reference/related paper discovery
-- Papers are added to this queue and expanded when users swipe "hot"

CREATE TABLE public.deck_exploration_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  deck_id UUID NOT NULL REFERENCES public.decks(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  work_id TEXT NOT NULL,
  source_work_id TEXT,  -- Which paper led to this one being added (null for seed)
  depth INTEGER DEFAULT 0,  -- How many levels from seed paper
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'shown', 'explored')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(deck_id, work_id)
);

-- Add RLS policies
ALTER TABLE public.deck_exploration_queue ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own exploration queue"
  ON public.deck_exploration_queue FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert to their own exploration queue"
  ON public.deck_exploration_queue FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own exploration queue"
  ON public.deck_exploration_queue FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete from their own exploration queue"
  ON public.deck_exploration_queue FOR DELETE
  USING (auth.uid() = user_id);

-- Add indexes for performance
CREATE INDEX idx_exploration_queue_deck_status ON public.deck_exploration_queue(deck_id, status);
CREATE INDEX idx_exploration_queue_user ON public.deck_exploration_queue(user_id);
CREATE INDEX idx_exploration_queue_depth ON public.deck_exploration_queue(deck_id, depth, created_at);
