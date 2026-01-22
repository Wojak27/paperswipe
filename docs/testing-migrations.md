# Testing Supabase Migrations

## Testing Options

### 1. Dry Run (Preview migrations)
```bash
# Preview what migrations would be applied to remote
pnpm supabase db push --dry-run

# Preview against local database
pnpm supabase db push --local --dry-run
```

This prints the migrations that would be applied without executing them.

### 2. Schema Diff (Compare current state)
```bash
# Diff local migrations against local database
pnpm supabase db diff --local

# Diff against linked remote project
pnpm supabase db diff --linked

# Save diff as a new migration file
pnpm supabase db diff --local -f my_changes
```

This compares your migration files against the actual database state using the `migra` tool.

### 3. Recommended Workflow for New Migrations

```bash
# 1. Reset local DB to apply all migrations (including new ones)
pnpm supabase db reset

# 2. Check if migrations applied correctly
pnpm supabase db diff --local
# Should show no diff if migrations match actual state

# 3. Preview remote deployment
pnpm supabase db push --dry-run

# 4. If everything looks good, push to remote
pnpm supabase db push
```

### 4. Validate SQL Syntax Only

If you just want to check SQL syntax without applying:
```bash
# Parse migration files (catches syntax errors)
psql -h localhost -p 54322 -U postgres -d postgres -f supabase/migrations/057_normalize_openalex_entities.sql --set ON_ERROR_STOP=1 -c "BEGIN; ROLLBACK;"
```

This starts a transaction, parses the SQL, then rolls back without committing.

## Available `db diff` Flags

| Flag | Type | Description |
|------|------|-------------|
| `--db-url` | string | Compare against a self-hosted database via connection string |
| `-f, --file` | string | Save schema diff output as a new migration file |
| `--linked` | boolean | Diff local migrations against the linked remote project |
| `--local` | boolean | Diff local migrations against the local database |
| `-s, --schema` | strings | Comma-separated list of schemas to include |

## Available `db push` Flags

| Flag | Type | Description |
|------|------|-------------|
| `--db-url` | string | Push to database specified by connection string |
| `--dry-run` | boolean | Print migrations that would be applied without applying |
| `--include-all` | boolean | Include all migrations not found on remote |
| `--include-roles` | boolean | Include custom roles from supabase/roles.sql |
| `--include-seed` | boolean | Include seed data from config |
| `--linked` | boolean | Push to the linked project |
| `--local` | boolean | Push to the local database |

## References

- [Supabase Database Migrations](https://supabase.com/docs/guides/deployment/database-migrations)
- [supabase db diff CLI Reference](https://supabase.com/docs/reference/cli/supabase-db-diff)
- [supabase db push CLI Reference](https://supabase.com/docs/reference/cli/supabase-db-push)
