/**
 * @fileoverview Parse published section and chapter note fragments without making classification inferences.
 * @module services/tariffs/chapter-note-document
 */
import { serviceUnavailable } from '@cyanheads/mcp-ts-core/errors';
import { type DefaultTreeAdapterTypes, defaultTreeAdapter, parseFragment } from 'parse5';

type Node = DefaultTreeAdapterTypes.ChildNode;
type Element = DefaultTreeAdapterTypes.Element;

/** Only returned note text is affected, never a URL, locator or unseen passage. */
export function noteNotices(notices: string[], parts: readonly { text: string }[]) {
  return parts.some((part) => part.text.includes('?'))
    ? [
        ...notices,
        'USITC note text can show ? in place of punctuation, including quotation marks, apostrophes and dashes. A ? between tariff numbers may indicate a range. Check the published PDF for this edition.',
      ]
    : notices;
}

/** An ordered unit of published notes, including its nested text and source context. */
export interface ChapterNotePassage {
  group?: string;
  noteNumber?: string;
  subchapter?: string;
  text: string;
}

const BLOCKS = new Set(['div', 'p', 'li', 'ul', 'ol', 'table', 'tr', 'br', 'nl', 'hr', 'footnote']);
const NOTE_TITLE = /^(?:[\w.]+\s+)*Notes?$/i;

function attribute(node: Element, name: string): string | undefined {
  return node.attrs.find((entry) => entry.name === name)?.value;
}

function renderText(node: Node): string {
  if (defaultTreeAdapter.isTextNode(node)) return node.value.replace(/[\t\r\n\f ]+/g, ' ');
  if (!defaultTreeAdapter.isElementNode(node)) return '';
  if (node.tagName === 'tr') {
    return `\n${node.childNodes
      .filter(defaultTreeAdapter.isElementNode)
      .map((cell) => renderText(cell).trim())
      .join('\t')}\n`;
  }
  const content = node.childNodes.map(renderText).join('');
  if (node.tagName === 'marker') return `${content} `;
  return BLOCKS.has(node.tagName) ? `\n${content}\n` : content;
}

function normalizeText(node: Node): string {
  return renderText(node)
    .split('\n')
    .map((line) => line.replace(/^ +| +$/g, ''))
    .filter((line) => line.length > 0)
    .join('\n');
}

function invalidNotes(title: string, sourceUrl: string): never {
  throw serviceUnavailable(`USITC returned an unexpected notes document for ${title}.`, {
    reason: 'notes_structure_changed',
    retryable: false,
    sourceUrl,
  });
}

/** Validate the published document title before interpreting its groups, lists and continuations. */
export function parseChapterNoteDocument(
  html: string,
  expectedTitle: string,
  sourceUrl: string,
  signal?: AbortSignal,
): { title: string; passages: ChapterNotePassage[] } {
  const root = parseFragment(html);
  const passages: ChapterNotePassage[] = [];
  let title: string | undefined;
  let group: string | undefined;
  let subchapter: string | undefined;
  let pageNumber = false;
  let groupStart = 0;

  function requireGroupContents(): void {
    if (group !== undefined && groupStart === passages.length)
      invalidNotes(expectedTitle, sourceUrl);
  }

  function addPassage(node: Element, paragraph?: string): void {
    const text = paragraph ?? normalizeText(node);
    if (!text) invalidNotes(expectedTitle, sourceUrl);
    // An undotted token of four or more digits could be an HTS heading or rate line.
    const noteNumber =
      node.tagName === 'li' || paragraph !== undefined
        ? (/^(\d+)\.(?:\s|$)/.exec(text)?.[1] ?? /^(\d{1,3})(?:\s|$)/.exec(text)?.[1])
        : undefined;
    passages.push({
      ...(group !== undefined && { group }),
      ...(subchapter !== undefined && { subchapter }),
      ...(noteNumber !== undefined && { noteNumber }),
      text,
    });
  }

  for (const node of root.childNodes) {
    signal?.throwIfAborted();
    if (!defaultTreeAdapter.isElementNode(node)) {
      if (normalizeText(node)) invalidNotes(expectedTitle, sourceUrl);
      continue;
    }
    if (node.tagName === 'hr') continue;
    const className = attribute(node, 'class');
    if (className === 'misc_title') {
      const heading = normalizeText(node).replace(/ +/g, ' ');
      if (
        heading.replace(/^CHAPTER 0(\d)$/, 'CHAPTER $1') === expectedTitle &&
        title === undefined
      ) {
        title = heading;
        continue;
      }
      if (!title?.startsWith('CHAPTER ') || /^(CHAPTER|SECTION)\b/.test(heading))
        invalidNotes(expectedTitle, sourceUrl);
      const subchapterTitle = /^SUBCHAPTER ([IVXLCDM]+)$/.exec(heading);
      if (subchapterTitle) {
        requireGroupContents();
        group = undefined;
        subchapter = subchapterTitle[1];
      } else if (/^\[SUBCHAPTER [IVXLCDM]+ is deleted\]$/i.test(heading)) {
        requireGroupContents();
        group = undefined;
        subchapter = undefined;
        addPassage(node);
      } else if (subchapter) {
        addPassage(node);
      } else {
        invalidNotes(expectedTitle, sourceUrl);
      }
      continue;
    }
    if (!title) invalidNotes(expectedTitle, sourceUrl);
    if (className === 'misc_title_desc') continue;
    if (className === 'misc_numbering') {
      pageNumber ||= Boolean(normalizeText(node));
      continue;
    }
    const paragraph = className === 'misc_paragraph' ? normalizeText(node) : undefined;
    if (paragraph === '') continue;
    if (className === 'misc_note_title' || (paragraph && NOTE_TITLE.test(paragraph))) {
      requireGroupContents();
      group = paragraph ?? normalizeText(node);
      if (!group) invalidNotes(expectedTitle, sourceUrl);
      groupStart = passages.length;
    } else if (node.tagName === 'ul' || node.tagName === 'ol') {
      if (!group) invalidNotes(expectedTitle, sourceUrl);
      for (const item of node.childNodes) {
        if (defaultTreeAdapter.isElementNode(item)) {
          if (item.tagName !== 'li' && attribute(item, 'class') !== 'misc_table')
            invalidNotes(expectedTitle, sourceUrl);
          addPassage(item);
        } else if (normalizeText(item)) invalidNotes(expectedTitle, sourceUrl);
      }
    } else if (paragraph !== undefined || className === 'misc_table') {
      addPassage(node, paragraph);
    } else {
      invalidNotes(expectedTitle, sourceUrl);
    }
  }

  requireGroupContents();
  if (!title || (!passages.length && !pageNumber)) invalidNotes(expectedTitle, sourceUrl);
  return { title, passages };
}
