// Script to apply database migrations via Supabase Management API
// Run with: node --loader ts-node/esm scripts/apply-migrations.ts

import { readFileSync } from 'fs';
import { join } from 'path';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
  console.error('Missing Supabase environment variables');
  process.exit(1);
}

async function executeSql(sql: string): Promise<void> {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/exec_sql`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'apikey': SUPABASE_SERVICE_KEY!,
      'Authorization': `Bearer ${SUPABASE_SERVICE_KEY}`,
    },
    body: JSON.stringify({ query: sql }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`SQL execution failed: ${error}`);
  }

  console.log('✓ SQL executed successfully');
}

async function applyMigration(filename: string): Promise<void> {
  console.log(`\nApplying migration: ${filename}`);

  const migrationPath = join(process.cwd(), 'supabase', 'migrations', filename);
  const sql = readFileSync(migrationPath, 'utf-8');

  try {
    await executeSql(sql);
    console.log(`✓ Migration ${filename} applied successfully`);
  } catch (error) {
    console.error(`✗ Failed to apply migration ${filename}:`, error);
    throw error;
  }
}

async function main() {
  console.log('Starting database migration...\n');

  try {
    await applyMigration('016_email_system.sql');
    await applyMigration('017_user_interest_profiles.sql');

    console.log('\n✓ All migrations applied successfully!');
    console.log('\nNext steps:');
    console.log('1. Verify Resend domain');
    console.log('2. Test login/signup');
    console.log('3. Configure email campaigns');
  } catch (error) {
    console.error('\n✗ Migration failed:', error);
    process.exit(1);
  }
}

main();
