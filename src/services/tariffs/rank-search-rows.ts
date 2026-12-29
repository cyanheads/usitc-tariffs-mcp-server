/**
 * @fileoverview Whole-word ranking of tariff search results.
 * @module services/tariffs/rank-search-rows
 */
import { defaultTreeAdapter, parseFragment } from 'parse5';
import type { TariffRow } from '../usitc/types.js';

/** Decode visible inline text without introducing matches from source markup. */
export function visibleDescription(description: string): string {
  if (!/[<&]/.test(description)) return description;

  const nodes = parseFragment(description).childNodes.reverse();
  const text: string[] = [];
  for (let node = nodes.pop(); node; node = nodes.pop()) {
    if (defaultTreeAdapter.isTextNode(node)) {
      text.push(node.value);
    } else if (defaultTreeAdapter.isElementNode(node)) {
      if (node.tagName === 'br') text.push(' ');
      if (node.tagName === 'script' || node.tagName === 'style') continue;
      for (const child of node.childNodes.reverse()) nodes.push(child);
    }
  }
  return text.join('');
}

function words(value: string): Set<string> {
  return new Set(value.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu));
}

/** Rank a filtered set by distinct visible word matches, retaining source order for equal scores. */
export function rankSearchRows(rows: TariffRow[], query: string): TariffRow[] {
  const queryWords = words(query);
  if (!queryWords.size) return rows;

  return rows
    .map((row) => {
      let score = 0;
      for (const word of words(visibleDescription(row.description))) {
        if (queryWords.has(word)) score++;
      }
      return { row, score };
    })
    .sort((left, right) => right.score - left.score)
    .map(({ row }) => row);
}
