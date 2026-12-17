import { getAdminClient } from '@/lib/supabase/server';

const BUCKET = 'user-notes';

// Notes are read and written with the service-role client, so RLS does not
// apply: the object key is the only thing keeping one user's notes apart from
// another's. Ids come from request paths, so each one must be a single, plain
// path segment (ours are UUIDs) and can never contain a separator or "..".
const SAFE_SEGMENT = /^[A-Za-z0-9_-]+$/;

function segment(value: string, name: string): string {
  if (typeof value !== 'string' || !SAFE_SEGMENT.test(value)) {
    throw new Error(`Invalid ${name} for note path`);
  }
  return value;
}

export function projectNotePath(userId: string, noteId: string): string {
  return `project-notes/${segment(userId, 'user id')}/${segment(noteId, 'note id')}.md`;
}

export function paperNotePath(userId: string, projectId: string, workId: string): string {
  // Work ids may be full OpenAlex URLs; flatten separators into one segment.
  const safeWorkId = (workId || '').replace(/[\\/]/g, '_');
  if (!safeWorkId || safeWorkId === '.' || safeWorkId === '..') {
    throw new Error('Invalid work id for note path');
  }
  return `paper-notes/${segment(userId, 'user id')}/${segment(projectId, 'project id')}/${safeWorkId}.md`;
}

export async function readNoteContent(storagePath: string): Promise<string> {
  const admin = getAdminClient();
  const { data, error } = await admin.storage.from(BUCKET).download(storagePath);
  if (error) throw error;
  return await data.text();
}

export async function writeNoteContent(storagePath: string, content: string): Promise<void> {
  const admin = getAdminClient();
  const buffer = Buffer.from(content, 'utf-8');
  const { error } = await admin.storage.from(BUCKET).upload(storagePath, buffer, {
    contentType: 'text/markdown',
    upsert: true,
  });
  if (error) throw error;
}

export async function deleteNoteFile(storagePath: string): Promise<void> {
  const admin = getAdminClient();
  const { error } = await admin.storage.from(BUCKET).remove([storagePath]);
  if (error) {
    console.error('[NoteStorage] Failed to delete file:', storagePath, error);
  }
}
