import { READ_ONLY_TOOLS } from './toolsets.js';

/**
 * Hardcoded access lockdown for this fork.
 *
 * This server may only ever touch three spreadsheets, identified by ID
 * (the `gid` in a share URL is a tab, not an access boundary — every tab in
 * an allowlisted document is in scope, and every other document is out).
 * Access is deliberately not configurable via the environment: widening it
 * requires a code change and a rebuild, not an env edit.
 *
 *   - WRITE_SPREADSHEET_ID: reads plus value writes only
 *     (update / batch-update / append / clear / insert-link / insert-date)
 *   - READ_ONLY_SPREADSHEET_IDS: reads only
 *   - everything else: denied before any API call
 *
 * Formatting, charts, tables, row/column/sheet structure changes,
 * `sheets_create_spreadsheet` and `sheets_copy_to` are denied on every
 * document, including the write spreadsheet.
 *
 * Enforcement is central: `src/index.ts` calls `authorizeToolCall` before
 * dispatching a tool, and the resource/prompt handlers use
 * `authorizeSpreadsheetAccessForRead`. Individual tool handlers do not
 * re-check, so there is exactly one place to audit.
 */

export const WRITE_SPREADSHEET_ID = '1QU46m3yZkd_6U6L6ivhoFhcZ2EdjRjsB1ntQnrTUqz8';

export const READ_ONLY_SPREADSHEET_IDS: readonly string[] = [
  '1icgOk0HyMiqZSuwi-4YaPw2PZfj-kRrc-fZN23fkIrI',
  '1_r8FOkSOegIvdmcZL1JiTR9_UIKdMjZ5gi3ehUY0eUA',
];

/** Value-level writes. Everything else that writes is denied outright. */
export const VALUE_WRITE_TOOLS: ReadonlySet<string> = new Set([
  'sheets_update_values',
  'sheets_batch_update_values',
  'sheets_append_values',
  'sheets_clear_values',
  'sheets_insert_link',
  'sheets_insert_date',
]);

export type SpreadsheetAccessLevel = 'write' | 'read-only' | 'denied';

export function accessLevelForSpreadsheetId(id: unknown): SpreadsheetAccessLevel {
  if (typeof id !== 'string' || id.length === 0) {
    return 'denied';
  }
  if (id === WRITE_SPREADSHEET_ID) {
    return 'write';
  }
  if (READ_ONLY_SPREADSHEET_IDS.includes(id)) {
    return 'read-only';
  }
  return 'denied';
}

export function isAllowlistedSpreadsheetId(id: unknown): boolean {
  return accessLevelForSpreadsheetId(id) !== 'denied';
}

export interface AccessDecision {
  allowed: boolean;
  /** Human-readable reason when denied; empty when allowed. */
  reason: string;
}

function allow(): AccessDecision {
  return { allowed: true, reason: '' };
}

function deny(reason: string): AccessDecision {
  return { allowed: false, reason };
}

function spreadsheetIdFromArgs(args: unknown): unknown {
  if (typeof args === 'object' && args !== null) {
    return (args as Record<string, unknown>).spreadsheetId;
  }
  return undefined;
}

/**
 * Decide whether a tool call may proceed, before any handler or API call.
 * Fail-closed: unknown tools, missing IDs and non-allowlisted IDs are denied.
 */
export function authorizeToolCall(toolName: string, args: unknown): AccessDecision {
  // These two take no (usable) single-document target: creating a new
  // spreadsheet escapes the allowlist, and copy_to can write to any
  // destination. Deny regardless of any ID supplied.
  if (toolName === 'sheets_create_spreadsheet') {
    return deny(
      'sheets_create_spreadsheet is disabled: creating new spreadsheets is not permitted.'
    );
  }
  if (toolName === 'sheets_copy_to') {
    return deny(
      'sheets_copy_to is disabled: copying sheets between spreadsheets is not permitted.'
    );
  }

  const level = accessLevelForSpreadsheetId(spreadsheetIdFromArgs(args));
  if (level === 'denied') {
    return deny('Spreadsheet is not in the allowlist.');
  }

  if (READ_ONLY_TOOLS.has(toolName)) {
    return allow();
  }

  if (VALUE_WRITE_TOOLS.has(toolName)) {
    if (level === 'write') {
      return allow();
    }
    return deny(
      'This spreadsheet is read-only: value writes are only permitted on the designated write spreadsheet.'
    );
  }

  // Formatting, charts, tables, row/column/sheet structure, deletes, and
  // any tool not classified above (including unknown tool names).
  return deny(
    `Tool ${toolName} is not permitted: only reads, plus value writes on the designated write spreadsheet, are allowed.`
  );
}

/** Gate for the read-only resource templates and prompt arguments. */
export function authorizeSpreadsheetAccessForRead(id: unknown): AccessDecision {
  if (isAllowlistedSpreadsheetId(id)) {
    return allow();
  }
  return deny('Spreadsheet is not in the allowlist.');
}
