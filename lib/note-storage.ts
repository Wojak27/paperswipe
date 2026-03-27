import { getAdminClient } from '@/lib/supabase/server';

const BUCKET = 'user-notes';

export function projectNotePath(userId: string, noteId: string): string {
  return `project-notes/${userId}/${noteId}.md`;
}

export function paperNotePath(userId: string, projectId: string, workId: string): string {
  const safeWorkId = workId.replace(/\//g, '_');
  return `paper-notes/${userId}/${projectId}/${safeWorkId}.md`;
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
