import { describe, it, expect } from 'vitest';

import { TOOLSETS, READ_ONLY_TOOLS } from '../../../src/config/toolsets.js';
import {
  WRITE_SPREADSHEET_ID,
  READ_ONLY_SPREADSHEET_IDS,
  VALUE_WRITE_TOOLS,
  accessLevelForSpreadsheetId,
  isAllowlistedSpreadsheetId,
  authorizeToolCall,
  authorizeSpreadsheetAccessForRead,
} from '../../../src/config/access-control.js';

const ALL_TOOLS = Object.values(TOOLSETS).flat();
const DENIED_TOOLS = ALL_TOOLS.filter(
  (name) => !READ_ONLY_TOOLS.has(name) && !VALUE_WRITE_TOOLS.has(name)
);

describe('access-control partition', () => {
  it('partitions every registered tool into read, value-write, or denied exactly once', () => {
    expect(ALL_TOOLS).toHaveLength(44);
    expect(READ_ONLY_TOOLS.size).toBe(16);
    expect(VALUE_WRITE_TOOLS.size).toBe(6);
    expect(DENIED_TOOLS).toHaveLength(22);

    const overlap = [...VALUE_WRITE_TOOLS].filter((n) => READ_ONLY_TOOLS.has(n));
    expect(overlap).toEqual([]);
    for (const name of [...READ_ONLY_TOOLS, ...VALUE_WRITE_TOOLS, ...DENIED_TOOLS]) {
      expect(ALL_TOOLS).toContain(name);
    }
  });

  it('denies document creation and cross-document copies outright', () => {
    expect(DENIED_TOOLS).toContain('sheets_create_spreadsheet');
    expect(DENIED_TOOLS).toContain('sheets_copy_to');
    expect(DENIED_TOOLS).toContain('sheets_format_cells');
    expect(DENIED_TOOLS).toContain('sheets_delete_rows');
  });

  it('classifies the three hardcoded IDs and rejects everything else', () => {
    expect(accessLevelForSpreadsheetId(WRITE_SPREADSHEET_ID)).toBe('write');
    for (const id of READ_ONLY_SPREADSHEET_IDS) {
      expect(accessLevelForSpreadsheetId(id)).toBe('read-only');
    }
    for (const id of [
      'sid',
      '',
      '1QU46m3yZkd_6U6L6ivhoFhcZ2EdjRjsB1ntQnrTUqz9',
      undefined,
      null,
      123,
    ]) {
      expect(accessLevelForSpreadsheetId(id)).toBe('denied');
      expect(isAllowlistedSpreadsheetId(id)).toBe(false);
    }
  });
});

describe('authorizeToolCall', () => {
  it('allows every read tool on all three allowlisted spreadsheets', () => {
    for (const id of [WRITE_SPREADSHEET_ID, ...READ_ONLY_SPREADSHEET_IDS]) {
      for (const tool of READ_ONLY_TOOLS) {
        expect(authorizeToolCall(tool, { spreadsheetId: id }).allowed, `${tool} on ${id}`).toBe(
          true
        );
      }
    }
  });

  it('allows value writes only on the write spreadsheet', () => {
    for (const tool of VALUE_WRITE_TOOLS) {
      expect(authorizeToolCall(tool, { spreadsheetId: WRITE_SPREADSHEET_ID }).allowed).toBe(true);
      for (const id of READ_ONLY_SPREADSHEET_IDS) {
        const decision = authorizeToolCall(tool, { spreadsheetId: id });
        expect(decision.allowed, `${tool} on read-only ${id}`).toBe(false);
        expect(decision.reason).toContain('read-only');
      }
    }
  });

  it('denies every non-value write on every allowlisted spreadsheet', () => {
    for (const id of [WRITE_SPREADSHEET_ID, ...READ_ONLY_SPREADSHEET_IDS]) {
      for (const tool of DENIED_TOOLS) {
        expect(
          authorizeToolCall(tool, { spreadsheetId: id, destinationSpreadsheetId: id }).allowed,
          `${tool} on ${id}`
        ).toBe(false);
      }
    }
  });

  it('denies create_spreadsheet and copy_to even with allowlisted IDs', () => {
    expect(authorizeToolCall('sheets_create_spreadsheet', { title: 'x' }).allowed).toBe(false);
    expect(
      authorizeToolCall('sheets_copy_to', {
        spreadsheetId: WRITE_SPREADSHEET_ID,
        sheetId: 0,
        destinationSpreadsheetId: WRITE_SPREADSHEET_ID,
      }).allowed
    ).toBe(false);
  });

  it('denies unknown spreadsheets, missing IDs, and unknown tools', () => {
    for (const tool of ALL_TOOLS) {
      expect(authorizeToolCall(tool, { spreadsheetId: 'not-in-the-allowlist' }).allowed, tool).toBe(
        false
      );
      expect(authorizeToolCall(tool, {}).allowed, `${tool} without ID`).toBe(false);
      expect(authorizeToolCall(tool, undefined).allowed, `${tool} without args`).toBe(false);
    }
    expect(
      authorizeToolCall('sheets_nonexistent', { spreadsheetId: WRITE_SPREADSHEET_ID }).allowed
    ).toBe(false);
    expect(authorizeToolCall('sheets_get_values', { spreadsheetId: 42 }).allowed).toBe(false);
  });
});

describe('authorizeSpreadsheetAccessForRead', () => {
  it('allows the three allowlisted IDs and denies the rest', () => {
    expect(authorizeSpreadsheetAccessForRead(WRITE_SPREADSHEET_ID).allowed).toBe(true);
    for (const id of READ_ONLY_SPREADSHEET_IDS) {
      expect(authorizeSpreadsheetAccessForRead(id).allowed).toBe(true);
    }
    expect(authorizeSpreadsheetAccessForRead('sid').allowed).toBe(false);
    expect(authorizeSpreadsheetAccessForRead(undefined).allowed).toBe(false);
  });
});
