/**
 * @fileoverview Chapter 99 heading passage selection and lossless note pagination.
 * @module services/chapter99/chapter99-passages
 */
import { packPage } from '../tariffs/pagination.js';
import { type Chapter99Index, getChapter99Fragments } from './chapter99-index.js';

/** Find direct mentions and both endpoints of parsed links, in source order. */
export function selectHeadingPassages(index: Chapter99Index, heading: string) {
  const mentions = new Set(index.mentions.get(heading)?.map((passage) => passage.noteId));
  const governing = new Set<string>();
  const lists = new Set<string>();
  for (const link of index.links) {
    if (link.heading !== heading) continue;
    governing.add(link.governingNoteId);
    lists.add(link.listNoteId);
  }
  return index.passages.flatMap((passage) => {
    const { noteId, noteLocator, locatorStatus } = passage;
    const roles: Array<'governing' | 'product_list'> = [];
    const isList = lists.has(noteId);
    if (governing.has(noteId)) roles.push('governing');
    if (isList) roles.push('product_list');
    if (!roles.length && !mentions.has(noteId)) return [];
    return [
      {
        noteId,
        noteLocator,
        locatorStatus,
        ...(roles.length > 0 && { roles }),
        ...(isList && { listCodeCount: passage.listCodes.length }),
      },
    ];
  });
}

type PageIdentity = Omit<Parameters<typeof packPage>[0], 'items' | 'build'>;

/** Page an authorized note; the caller decides which note IDs belong to its query. */
export function pageChapter99Note<FollowUp>(
  index: Chapter99Index,
  noteId: string,
  identity: PageIdentity,
  follow: (args: { noteId: string; noteCursor: string; limit: number }) => FollowUp,
) {
  return packPage({
    ...identity,
    items: getChapter99Fragments(index, noteId),
    build: (fragments, page) => ({
      view: 'notes' as const,
      page,
      notesPage: {
        noteId,
        fragments,
        totalFragments: page.total,
        returnedFragments: page.returned,
        context:
          'Retrieve all fragments and linked governing/qualification passages before interpreting this source.',
        ...(page.nextCursor && {
          nextCall: follow({ noteId, noteCursor: page.nextCursor, limit: identity.limit }),
        }),
      },
    }),
  });
}
