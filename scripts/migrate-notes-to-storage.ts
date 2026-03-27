/**
 * One-time migration: move note content from DB to Supabase Storage.
 * Idempotent — only processes rows where storage_path IS NULL.
 *
 * Run with: npx tsx scripts/migrate-notes-to-storage.ts
 * Requires: NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in env
 */

import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false },
});

const BUCKET = 'user-notes';
const BATCH_SIZE = 100;

function projectNotePath(userId: string, noteId: string): string {
  return `project-notes/${userId}/${noteId}.md`;
}

function paperNotePath(userId: string, projectId: string, workId: string): string {
  const safeWorkId = workId.replace(/\//g, '_');
  return `paper-notes/${userId}/${projectId}/${safeWorkId}.md`;
}

async function uploadAndUpdate(
  table: string,
  id: string,
  storagePath: string,
  content: string
): Promise<boolean> {
  const buffer = Buffer.from(content, 'utf-8');
  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(storagePath, buffer, {
      contentType: 'text/markdown',
      upsert: true,
    });

  if (uploadError) {
    console.error(`  [UPLOAD ERROR] ${table} ${id}:`, uploadError.message);
    return false;
  }

  const { error: updateError } = await supabase
    .from(table)
    .update({ storage_path: storagePath })
    .eq('id', id);

  if (updateError) {
    console.error(`  [DB ERROR] ${table} ${id}:`, updateError.message);
    return false;
  }

  return true;
}

async function migrateProjectNotes(): Promise<{ migrated: number; skipped: number; errors: number }> {
  console.log('\n--- Migrating project_notes ---');
  let migrated = 0, skipped = 0, errors = 0;
  let offset = 0;

  while (true) {
    const { data: notes, error } = await supabase
      .from('project_notes')
      .select('id, user_id, content')
      .is('storage_path', null)
      .range(offset, offset + BATCH_SIZE - 1);

    if (error) {
      console.error('Failed to fetch project_notes:', error.message);
      break;
    }

    if (!notes || notes.length === 0) break;

    for (const note of notes) {
      if (!note.content || note.content === '') {
        skipped++;
        continue;
      }

      const path = projectNotePath(note.user_id, note.id);
      const ok = await uploadAndUpdate('project_notes', note.id, path, note.content);
      if (ok) {
        migrated++;
        if (migrated % 10 === 0) console.log(`  Migrated ${migrated} project notes...`);
      } else {
        errors++;
      }
    }

    if (notes.length < BATCH_SIZE) break;
    offset += BATCH_SIZE;
  }

  console.log(`  Project notes: ${migrated} migrated, ${skipped} skipped (empty), ${errors} errors`);
  return { migrated, skipped, errors };
}

async function migratePaperNotes(): Promise<{ migrated: number; skipped: number; errors: number }> {
  console.log('\n--- Migrating paper_notes ---');
  let migrated = 0, skipped = 0, errors = 0;
  let offset = 0;

  while (true) {
    const { data: notes, error } = await supabase
      .from('paper_notes')
      .select('id, user_id, project_id, work_id, content')
      .is('storage_path', null)
      .range(offset, offset + BATCH_SIZE - 1);

    if (error) {
      console.error('Failed to fetch paper_notes:', error.message);
      break;
    }

    if (!notes || notes.length === 0) break;

    for (const note of notes) {
      if (!note.content || note.content === '') {
        skipped++;
        continue;
      }

      const path = paperNotePath(note.user_id, note.project_id, note.work_id);
      const ok = await uploadAndUpdate('paper_notes', note.id, path, note.content);
      if (ok) {
        migrated++;
        if (migrated % 10 === 0) console.log(`  Migrated ${migrated} paper notes...`);
      } else {
        errors++;
      }
    }

    if (notes.length < BATCH_SIZE) break;
    offset += BATCH_SIZE;
  }

  console.log(`  Paper notes: ${migrated} migrated, ${skipped} skipped (empty), ${errors} errors`);
  return { migrated, skipped, errors };
}

async function main() {
  console.log('=== Notes to Storage Migration ===');
  console.log(`Bucket: ${BUCKET}`);

  const project = await migrateProjectNotes();
  const paper = await migratePaperNotes();

  const totalMigrated = project.migrated + paper.migrated;
  const totalErrors = project.errors + paper.errors;

  console.log('\n=== Summary ===');
  console.log(`Total migrated: ${totalMigrated}`);
  console.log(`Total errors: ${totalErrors}`);

  if (totalErrors > 0) {
    console.error('\nSome notes failed to migrate. Re-run the script to retry.');
    process.exit(1);
  }

  console.log('\nMigration complete. You can now deploy migration 099 to drop content columns.');
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
