# Database Migration: Fix Citation Format

## Problem
The `cited_papers` column in the `papers` table was originally created as `text[]`, but we're now storing structured citation metadata as `{id: string, title?: string}` objects. This caused citations to be stored as stringified JSON (e.g., `'{"id":"1706.03762","title":"Attention is All you Need"}'`), which displays incorrectly in graph tooltips as raw JSON.

## Solution
We need to change the column type from `text[]` to `jsonb` and convert existing data.

## How to Apply the Migration

### Option 1: Using Supabase Dashboard (Recommended)
1. Go to your Supabase project dashboard at https://app.supabase.com
2. Select your project
3. Click on **SQL Editor** in the left sidebar
4. Click **New Query**
5. Copy the entire contents of `supabase/migrations/012_change_cited_papers_to_jsonb.sql`
6. Paste into the SQL editor
7. Click **Run** (or press Cmd/Ctrl + Enter)
8. You should see "Success. No rows returned" - this is expected
9. Verify the migration succeeded (see Verification section below)

### Option 2: Using Supabase CLI
```bash
# Install Supabase CLI if not already installed
npm install -g supabase

# Link to your project (you'll need your project reference ID)
supabase link --project-ref YOUR_PROJECT_REF

# Apply all pending migrations
supabase db push
```

### Option 3: Direct psql Connection
If you have direct PostgreSQL access:
```bash
# Get your database URL from Supabase dashboard > Settings > Database
psql YOUR_DATABASE_URL -f supabase/migrations/012_change_cited_papers_to_jsonb.sql
```

## What the Migration Does
1. Drops the old GIN index on the text[] column
2. Creates a temporary `cited_papers_jsonb` column
3. Migrates data from text[] to jsonb:
   - Parses stringified JSON like `'{"id":"...","title":"..."}'` into proper objects
   - Wraps simple strings as `{id: string}` objects
4. Drops the old text[] column
5. Renames the temporary column to `cited_papers`
6. Sets default value to empty JSON array `[]`
7. Creates a new GIN index for efficient JSONB queries
8. Adds documentation comment

## After Migration
1. The `cited_papers` column will be JSONB instead of text[]
2. Existing stringified JSON will be parsed into proper objects
3. Simple string citations will be wrapped as `{id: string}`
4. **The graph tooltips should now show paper titles correctly instead of JSON!**

### Optional: Force Refresh Citations
If you want to ensure all papers have the latest citation metadata with titles:
1. Go to your project in the app
2. Click the **Graph** button to switch to graph view
3. Click the menu icon (⋮) in the top right
4. Select **Force Refresh Citations**
5. Wait for the extraction to complete (this uses Semantic Scholar API to get titles)

## Verification
Run this query in the SQL Editor to verify the migration worked:

```sql
-- Check the column type
SELECT
  column_name,
  data_type,
  column_default
FROM information_schema.columns
WHERE table_name = 'papers'
  AND column_name = 'cited_papers';
-- Should show: data_type = 'jsonb'

-- Check sample data
SELECT
  id,
  title,
  cited_papers,
  jsonb_typeof(cited_papers) as type,
  jsonb_array_length(cited_papers) as citation_count
FROM papers
WHERE cited_papers IS NOT NULL
  AND cited_papers != '[]'::jsonb
LIMIT 5;
-- Should show: type = 'array', and cited_papers should contain JSON objects, not strings
```

You should see proper JSON arrays with objects like:
```json
[
  {"id": "1706.03762", "title": "Attention is All you Need"},
  {"id": "1234.56789", "title": "Some Paper Title"}
]
```

**NOT** stringified JSON like:
```json
[
  "{\"id\":\"1706.03762\",\"title\":\"Attention is All you Need\"}"
]
```

## Troubleshooting

### If the migration fails
- Check that you have the correct database permissions
- Ensure no other processes are currently writing to the `papers` table
- Try running each step of the migration individually to identify which step fails

### If tooltips still show JSON after migration
1. Clear your browser cache
2. Force refresh citations as described above
3. Check the browser console for errors
4. Verify the migration actually ran by checking the column type (see Verification section)
