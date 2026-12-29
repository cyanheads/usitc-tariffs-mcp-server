/**
 * @fileoverview Page the published Change Record, binding continuations to the original PDF.
 * @module services/reference/list-changes
 */
import type { Context } from '@cyanheads/mcp-ts-core';
import { packPage, readCursor, shortDigest } from '../tariffs/pagination.js';
import type { UsitcService } from '../usitc/usitc-service.js';
import { parseChangeRecord } from './change-record.js';

/** An omitted edition follows the current release, so a rollover invalidates its cursor. */
export async function listChanges(
  source: UsitcService,
  edition: string | undefined,
  limit: number,
  token: string | undefined,
  ctx: Context,
) {
  const tool = 'usitc_list_reference';
  const topic = 'changes' as const;
  const args = { topic, limit, edition };
  const cursor = readCursor(token, tool, args);
  const record = await source.getPdf('Change Record', edition, ctx, parseChangeRecord);
  const result = packPage({
    tool,
    args,
    cursor,
    limit,
    edition: record.release.name,
    digest: record.digest,
    snapshotId: `changes:${shortDigest(record.digest)}`,
    items: record.data.items,
    build: (items, page) => ({
      topic,
      items,
      page,
      release: record.release,
      source: record.source,
      notices: [...record.notices, ...record.data.notices],
    }),
  });
  return { result, notice: undefined };
}
