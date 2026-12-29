/**
 * @fileoverview Chapter 99 heading passage selection and lossless note pagination.
 * @module services/chapter99/chapter99-passages
 */
import { noteNotices } from '../tariffs/chapter-note-document.js';
import { packPage } from '../tariffs/pagination.js';
import { type Chapter99Index, getChapter99Fragments } from './chapter99-index.js';

/** Direct mentions and links precede broader context, with source order within each group. */
export function selectHeadingPassages(index: Chapter99Index, heading: string) {
  const mentions = new Set(index.mentions.get(heading)?.map((passage) => passage.noteId));
  const governing = new Set<string>();
  const lists = new Set<string>();
  for (const link of index.links) {
    if (link.heading !== heading) continue;
    governing.add(link.governingNoteId);
    lists.add(link.listNoteId);
  }
  const { headings, subchapters, notices } = index.context;
  const published = headings.has(heading);
  const subchapter = subchapters.get(heading);
  const direct = [];
  const context = [];
  for (const passage of index.passages) {
    const { noteId, noteLocator, locatorStatus } = passage;
    const roles: Array<'governing' | 'product_list' | 'chapter_context' | 'subchapter_context'> =
      [];
    const isList = lists.has(noteId);
    if (governing.has(noteId)) roles.push('governing');
    if (isList) roles.push('product_list');
    const linked = roles.length > 0 || mentions.has(noteId);
    const chapterContext = published && !passage.subchapter;
    const subchapterContext = passage.subchapter === subchapter && notices.has(noteId);
    if (chapterContext) roles.push('chapter_context');
    if (subchapterContext) roles.push('subchapter_context');
    if (!linked && !roles.length) continue;
    const item = {
      noteId,
      noteLocator,
      locatorStatus,
      ...((chapterContext || subchapterContext) && { statusMention: passage.statusMention }),
      ...(roles.length > 0 && { roles }),
      ...(isList && { listCodeCount: passage.listCodes.length }),
    };
    if (linked) direct.push(item);
    else context.push(item);
  }
  return [...direct, ...context];
}

type PageIdentity = Omit<Parameters<typeof packPage>[0], 'items' | 'build'>;

/** Page an authorized note; the caller decides which note IDs belong to its query. */
export function pageChapter99Note<FollowUp>(
  index: Chapter99Index,
  noteId: string,
  identity: PageIdentity,
  follow: (args: { noteId: string; noteCursor: string; limit: number }) => FollowUp,
  notices: string[],
) {
  return packPage({
    ...identity,
    items: getChapter99Fragments(index, noteId),
    build: (fragments, page) => ({
      notices: noteNotices(notices, fragments),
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
