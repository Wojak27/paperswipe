-- Agent sessions: multiple conversations per user+project for the Agent tab
CREATE TABLE IF NOT EXISTS agent_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT 'New conversation',
  messages JSONB NOT NULL DEFAULT '[]'::jsonb,
  summary TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agent_sessions_user_project
  ON agent_sessions(user_id, project_id);

-- Row Level Security
ALTER TABLE agent_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own agent sessions" ON agent_sessions;
CREATE POLICY "Users can view own agent sessions" ON agent_sessions
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own agent sessions" ON agent_sessions;
CREATE POLICY "Users can insert own agent sessions" ON agent_sessions
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own agent sessions" ON agent_sessions;
CREATE POLICY "Users can update own agent sessions" ON agent_sessions
  FOR UPDATE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own agent sessions" ON agent_sessions;
CREATE POLICY "Users can delete own agent sessions" ON agent_sessions
  FOR DELETE USING (auth.uid() = user_id);

-- Auto-update updated_at on row change (reuse existing function)
DROP TRIGGER IF EXISTS agent_sessions_updated_at ON agent_sessions;
CREATE TRIGGER agent_sessions_updated_at
  BEFORE UPDATE ON agent_sessions
  FOR EACH ROW
  EXECUTE FUNCTION update_chat_sessions_updated_at();
