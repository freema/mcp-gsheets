/**
 * Hardcoded document access policy for this fork.
 *
 * The OAuth scope this server requests (`spreadsheets`) is all-or-nothing at
 * the Google level: which documents the service account can touch is decided by
 * Drive sharing, not by the scope. This module is the second layer of that
 * lockdown — it rejects any call naming a spreadsheet that is not on one of
 * these lists, and rejects writes to the read-only documents, before a Google
 * API call is made.
 *
 * Changing access requires a code change here plus a matching change to the
 * document sharing upstream. That is deliberate: the boundary should only move
 * through a reviewed commit.
 */

import { READ_ONLY_TOOLS } from './toolsets.js';

/** Spreadsheets this server may modify. */
export const WRITEABLE_SPREADSHEET_IDS: ReadonlySet<string> = new Set([
  '1QU46m3yZkd_6U6L6ivhoFhcZ2EdjRjsB1ntQnrTUqz8',
]);

/** Spreadsheets this server may read but never modify. */
export const READONLY_SPREADSHEET_IDS: ReadonlySet<string> = new Set([
  '1icgOk0HyMiqZSuwi-4YaPw2PZfj-kRrc-fZN23fkIrI',
  '1_r8FOkSOegIvdmcZL1JiTR9_UIKdMjZ5gi3ehUY0eUA',
]);

/** Every document this server may touch at all. */
export const ALLOWED_SPREADSHEET_IDS: ReadonlySet<string> = new Set([
  ...WRITEABLE_SPREADSHEET_IDS,
  ...READONLY_SPREADSHEET_IDS,
]);

/** Thrown when a call targets a spreadsheet outside the policy. */
export class AccessControlError extends Error {}

/** Matches the spreadsheet ID inside a docs.google.com/spreadsheets/d/<id>/ URL. */
const SPREADSHEET_ID_IN_URL = /\/d\/([\w-]+)/;

/**
 * Accepts either a bare spreadsheet ID or a full docs.google.com URL and
 * returns the bare ID, so both forms are checked against the same allowlist
 * entries. Returns null when the input cannot name a document.
 */
export function normalizeSpreadsheetId(input: unknown): string | null {
  if (typeof input !== 'string') {
    return null;
  }
  const trimmed = input.trim();
  if (!trimmed) {
    return null;
  }
  const match = trimmed.match(SPREADSHEET_ID_IN_URL);
  return match?.[1] ?? trimmed;
}

/**
 * Reject anything not on the allowlist; returns the normalised ID so callers
 * can log or pass it on.
 */
export function assertDocumentAllowed(spreadsheetId: unknown): string {
  const id = normalizeSpreadsheetId(spreadsheetId);
  if (id === null || !ALLOWED_SPREADSHEET_IDS.has(id)) {
    throw new AccessControlError(
      `Spreadsheet ${id ?? String(spreadsheetId)} is not in this server's access allowlist ` +
        `(${WRITEABLE_SPREADSHEET_IDS.size} write-enabled, ${READONLY_SPREADSHEET_IDS.size} read-only). ` +
        'See src/config/access-control.ts.'
    );
  }
  return id;
}

/**
 * Gate one tool call against the document policy.
 *
 * Read tools only need the document to be allowlisted at all; write tools need
 * it to be on the write list. The read/write split reuses READ_ONLY_TOOLS from
 * the toolset config, which the test suite already keeps honest against the
 * registered tool list.
 *
 * A missing or malformed spreadsheetId is left to the tool's own schema
 * validation to report; this gate only polices documents that are named.
 */
export function assertToolCallAllowed(toolName: string, args: any): void {
  const id = normalizeSpreadsheetId(args?.spreadsheetId);
  if (id === null) {
    return;
  }

  assertDocumentAllowed(id);

  if (!READ_ONLY_TOOLS.has(toolName) && READONLY_SPREADSHEET_IDS.has(id)) {
    throw new AccessControlError(
      `Tool ${toolName} would modify spreadsheet ${id}, which is read-only for this server.`
    );
  }
}
