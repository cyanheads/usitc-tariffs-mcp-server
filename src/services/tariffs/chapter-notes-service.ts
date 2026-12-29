/**
 * @fileoverview Edition-checked retrieval and whole-passage pagination for published HTS notes.
 * @module services/tariffs/chapter-notes-service
 */
import type { Context } from '@cyanheads/mcp-ts-core';
import { conflict } from '@cyanheads/mcp-ts-core/errors';
import { listChapterReferences } from '../reference/reference-service.js';
import type { Source } from '../usitc/types.js';
import type { UsitcService } from '../usitc/usitc-service.js';
import {
  type ChapterNotePassage,
  noteNotices,
  parseChapterNoteDocument,
} from './chapter-note-document.js';
import { digestValue, type PageCursor, packPage, shortDigest } from './pagination.js';

const TTL_MS = 15 * 60_000;
const chapters = new Map(
  listChapterReferences().items.map((chapter) => [chapter.chapter, chapter]),
);
const documents = ['section', 'chapter'] as const;
type DocumentKind = (typeof documents)[number];
type Document = {
  document: DocumentKind;
  title: string;
  sourceUrl: string;
  retrievedAt: string;
};
type NoteCollection = {
  documents: Document[];
  notes: Array<ChapterNotePassage & { document: DocumentKind }>;
  digest: string;
};
type Snapshot = {
  data: NoteCollection;
  edition: string;
  expiresAt: number;
  source: Source;
};
const snapshots = new WeakMap<UsitcService, Map<string, Snapshot>>();

/** Get or continue the verified section and chapter passages for an ordinary chapter. */
export async function browseChapterNotes(
  source: UsitcService,
  chapter: string,
  limit: number,
  cursor: PageCursor | undefined,
  ctx: Context,
) {
  const reference = chapters.get(chapter);
  if (!reference) throw new Error(`Missing chapter navigation for ${chapter}.`);
  const cache = snapshots.get(source) ?? new Map<string, Snapshot>();
  snapshots.set(source, cache);
  const {
    data: result,
    release,
    source: observedSource,
    notices,
  } = await source.assemble(ctx, async (session) => {
    const saved = cache.get(chapter);
    if (saved && saved.expiresAt > Date.now() && saved.edition === session.release.name)
      return { collection: saved.data, saved };
    if (cursor)
      throw conflict('The original USITC notes snapshot is unavailable.', {
        reason: 'cursor_expired',
      });
    const sources: Document[] = [];
    const notes: NoteCollection['notes'] = [];
    const identifiers: Array<{ sourceUrl: string; digest: string }> = [];
    if (!reference.reserved) {
      for (const document of documents) {
        const input = await session.getNotesDocument(document, chapter);
        const { title, passages } = parseChapterNoteDocument(
          input.html,
          document === 'section' ? reference.section.toUpperCase() : `CHAPTER ${Number(chapter)}`,
          input.source.scheduleUrl,
          ctx.signal,
        );
        sources.push({
          document,
          title,
          sourceUrl: input.source.scheduleUrl,
          retrievedAt: input.source.retrievedAt,
        });
        for (const passage of passages) notes.push({ document, ...passage });
        identifiers.push({ sourceUrl: input.source.scheduleUrl, digest: input.digest });
      }
    }
    return { collection: { documents: sources, notes, digest: digestValue(identifiers) } };
  });
  const now = Date.now();
  const concurrent = cache.get(chapter);
  // Concurrent reads of the same documents must publish one provenance for the shared cursor.
  const saved =
    result.saved ??
    (concurrent &&
    concurrent.expiresAt > now &&
    concurrent.edition === release.name &&
    concurrent.data.digest === result.collection.digest
      ? concurrent
      : undefined);
  const collection = saved?.data ?? result.collection;
  const publishedSource = saved?.source ?? observedSource;
  const expiresAt = saved?.expiresAt ?? now + TTL_MS;
  if (!saved && !reference.reserved) {
    for (const [key, snapshot] of cache)
      if (snapshot.expiresAt <= now || snapshot.edition !== release.name) cache.delete(key);
    cache.set(chapter, {
      data: collection,
      edition: release.name,
      expiresAt,
      source: publishedSource,
    });
  }
  return {
    notice: reference.reserved
      ? `Chapter ${chapter} is reserved. No notes were requested from USITC.`
      : collection.notes.length === 0
        ? 'USITC published no notes in these documents.'
        : undefined,
    result: packPage({
      tool: 'usitc_browse_chapter',
      args: { chapter, limit, view: 'notes' },
      edition: release.name,
      digest: collection.digest,
      snapshotId: `chapter-notes:${chapter}:${shortDigest(collection.digest)}`,
      expiresAt,
      items: collection.notes,
      limit,
      cursor,
      build: (notes, page) => ({
        view: 'notes' as const,
        release,
        source: publishedSource,
        notices: noteNotices(notices, notes),
        chapter,
        documents: collection.documents,
        notes,
        page,
      }),
    }),
  };
}
