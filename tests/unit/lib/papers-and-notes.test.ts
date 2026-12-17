import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createSupabaseFake } from '../../helpers/supabase-fake';

let admin = createSupabaseFake();
vi.mock('@/lib/supabase/server', () => ({ getAdminClient: () => admin.client }));
vi.mock('@/lib/openalex', () => ({}));

import { convertOpenAlexToPaper, transformWorkToDBPaper } from '@/lib/papers';
import { projectNotePath, paperNotePath, writeNoteContent, deleteNoteFile } from '@/lib/note-storage';
import { generateBadges, getBadgeClasses } from '@/lib/badges';

describe('convertOpenAlexToPaper', () => {
  it('rebuilds the abstract from the inverted index in word order', () => {
    const paper = convertOpenAlexToPaper({
      id: 'W1',
      abstract_inverted_index: { learning: [1, 4], Deep: [0], is: [2], about: [3] },
    } as any);
    expect(paper.abstract).toBe('Deep learning is about learning');
    expect(paper.id).toBe('W1');
  });

  it('gives an empty abstract for a missing or malformed index', () => {
    expect(convertOpenAlexToPaper({ id: 'W1' } as any).abstract).toBe('');
    expect(convertOpenAlexToPaper({ id: 'W1', abstract_inverted_index: 'nope' } as any).abstract).toBe('');
    expect(convertOpenAlexToPaper({ id: 'W1', abstract_inverted_index: { ok: [0], bad: 'x' } } as any).abstract).toBe('ok');
  });
});

describe('transformWorkToDBPaper', () => {
  it('passes through a missing row', () => {
    expect(transformWorkToDBPaper(null)).toBeNull();
    expect(transformWorkToDBPaper(undefined)).toBeUndefined();
  });

  it('flattens openalex_data and lets table columns win', () => {
    const paper = transformWorkToDBPaper({
      id: 'W1',
      doi: '10.1/x',
      title: 'Table title',
      abstract: 'Table abstract',
      publication_date: '2024-01-02',
      publication_year: 2024,
      cited_by_count: 7,
      is_oa: true,
      pdf_url: 'https://table.example/x.pdf',
      openalex_data: {
        title: 'Stale title',
        authorships: [{ author: { display_name: 'Ada' } }],
        topics: [{ id: 'T1' }],
        best_oa_location: { pdf_url: 'https://oa.example/x.pdf' },
        open_access: { is_oa: true, oa_status: 'gold' },
        custom_field: 'kept',
      },
    }) as any;
    expect(paper).toMatchObject({
      id: 'W1',
      title: 'Table title',
      display_name: 'Table title',
      abstract: 'Table abstract',
      cited_by_count: 7,
      pdf_url: 'https://table.example/x.pdf',
      authorships: [{ author: { display_name: 'Ada' } }],
      topics: [{ id: 'T1' }],
      open_access: { is_oa: true, oa_status: 'gold' },
      custom_field: 'kept',
    });
  });

  it('fills safe defaults for a bare row so components can render it', () => {
    const paper = transformWorkToDBPaper({ id: 'W2', title: 'Bare' }) as any;
    expect(paper).toMatchObject({
      abstract: '',
      cited_by_count: 0,
      is_retracted: false,
      is_oa: false,
      type: null,
      authorships: [],
      topics: [],
      concepts: [],
      locations: [],
      referenced_works: [],
      related_works: [],
      primary_location: null,
      ids: {},
      biblio: {},
      open_access: { is_oa: false, oa_status: 'closed', oa_url: null },
    });
    expect(paper.pdf_url).toBeUndefined();
  });

  it('falls back to the open-access PDF when the row has none', () => {
    const paper = transformWorkToDBPaper({ id: 'W3', openalex_data: { best_oa_location: { pdf_url: 'https://oa.example/y.pdf' } } }) as any;
    expect(paper.pdf_url).toBe('https://oa.example/y.pdf');
  });
});

describe('note storage paths', () => {
  const USER = '3f2c1a9e-8f5b-4c1d-9a7e-0b1c2d3e4f5a';

  it('builds per-user paths', () => {
    expect(projectNotePath(USER, 'note-1')).toBe(`project-notes/${USER}/note-1.md`);
    expect(paperNotePath(USER, 'proj-1', 'W123')).toBe(`paper-notes/${USER}/proj-1/W123.md`);
    expect(paperNotePath(USER, 'proj-1', 'https://openalex.org/W123')).toBe(`paper-notes/${USER}/proj-1/https:__openalex.org_W123.md`);
  });

  it("cannot be steered into another user's folder", () => {
    // These ids arrive from request paths. The storage client runs as the
    // service role, so the key itself is the only isolation between users.
    for (const evil of ['../victim/proj', '..', 'a/../../b', 'a\\..\\b', '%2e%2e/x', 'a/b']) {
      expect(() => paperNotePath(USER, evil, 'W1')).toThrow(/Invalid/);
      expect(() => projectNotePath(USER, evil)).toThrow(/Invalid/);
      expect(() => projectNotePath(evil, 'note-1')).toThrow(/Invalid/);
    }
    // A hostile work id is flattened into a single segment under the caller's own folder.
    expect(paperNotePath(USER, 'proj-1', '../../x')).toBe(`paper-notes/${USER}/proj-1/.._.._x.md`);
    expect(() => paperNotePath(USER, 'proj-1', '..')).toThrow(/Invalid/);
    expect(() => paperNotePath(USER, 'proj-1', '')).toThrow(/Invalid/);
  });
});

describe('note storage I/O', () => {
  beforeEach(() => {
    admin = createSupabaseFake();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('uploads markdown with upsert to the private notes bucket', async () => {
    await writeNoteContent('project-notes/u/n.md', '# Hello');
    const [call] = admin.storageCalls;
    expect(call.bucket).toBe('user-notes');
    expect(call.method).toBe('upload');
    expect(call.args[0]).toBe('project-notes/u/n.md');
    expect(call.args[1].toString('utf-8')).toBe('# Hello');
    expect(call.args[2]).toEqual({ contentType: 'text/markdown', upsert: true });
  });

  it('removes a note file', async () => {
    await deleteNoteFile('project-notes/u/n.md');
    expect(admin.storageCalls[0]).toMatchObject({ method: 'remove', args: [['project-notes/u/n.md']] });
  });
});

describe('badges', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-15T12:00:00Z'));
  });

  it('marks papers from the last seven days as new', () => {
    expect(generateBadges({ id: '1', title: 't', published_at: '2026-06-10' })).toEqual([{ text: 'New', variant: 'new' }]);
    expect(generateBadges({ id: '1', title: 't', published_at: '2026-06-01' })).toEqual([]);
    expect(generateBadges({ id: '1', title: 't', published_at: 'garbage' })).toEqual([]);
    expect(generateBadges({ id: '1', title: 't' })).toEqual([]);
  });

  it('adds a code badge when there is a repository', () => {
    expect(generateBadges({ id: '1', title: 't', published_at: '2026-06-14', code_url: 'https://github.com/a/b' })).toEqual([
      { text: 'New', variant: 'new' },
      { text: 'Has Code', variant: 'code' },
    ]);
  });

  it('has distinct classes per variant', () => {
    const classes = (['new', 'code', 'long', 'default'] as const).map(getBadgeClasses);
    expect(new Set(classes).size).toBe(4);
    for (const c of classes) expect(c).toContain('rounded-md');
  });
});
