import { describe, it, expect } from 'vitest';

import {
  normalizeSpreadsheetId,
  assertDocumentAllowed,
  assertToolCallAllowed,
  AccessControlError,
  WRITEABLE_SPREADSHEET_IDS,
  READONLY_SPREADSHEET_IDS,
  ALLOWED_SPREADSHEET_IDS,
} from '../../../src/config/access-control.js';

const WRITE_ID = [...WRITEABLE_SPREADSHEET_IDS][0];
const READ_IDS = [...READONLY_SPREADSHEET_IDS];

describe('normalizeSpreadsheetId', () => {
  it('passes a bare ID through', () => {
    expect(normalizeSpreadsheetId(WRITE_ID)).toBe(WRITE_ID);
  });

  it('extracts the ID from a full docs.google.com URL', () => {
    const url = `https://docs.google.com/spreadsheets/d/${WRITE_ID}/edit?gid=834291859#gid=834291859`;
    expect(normalizeSpreadsheetId(url)).toBe(WRITE_ID);
  });

  it('trims surrounding whitespace', () => {
    expect(normalizeSpreadsheetId(`  ${WRITE_ID}  `)).toBe(WRITE_ID);
  });

  it('returns null for missing or non-string input', () => {
    expect(normalizeSpreadsheetId(undefined)).toBeNull();
    expect(normalizeSpreadsheetId(null)).toBeNull();
    expect(normalizeSpreadsheetId(123)).toBeNull();
    expect(normalizeSpreadsheetId('')).toBeNull();
    expect(normalizeSpreadsheetId('   ')).toBeNull();
  });
});

describe('assertDocumentAllowed', () => {
  it('accepts every allowlisted document, by ID or URL', () => {
    for (const id of ALLOWED_SPREADSHEET_IDS) {
      expect(assertDocumentAllowed(id)).toBe(id);
      expect(assertDocumentAllowed(`https://docs.google.com/spreadsheets/d/${id}/edit`)).toBe(id);
    }
  });

  it('rejects a document outside the allowlist', () => {
    expect(() => assertDocumentAllowed('some-other-spreadsheet-id')).toThrow(AccessControlError);
    expect(() => assertDocumentAllowed('some-other-spreadsheet-id')).toThrow(
      /not in this server's access allowlist/
    );
  });
});

describe('assertToolCallAllowed', () => {
  it('allows read tools on read-only documents', () => {
    for (const id of READ_IDS) {
      expect(() => assertToolCallAllowed('sheets_get_values', { spreadsheetId: id })).not.toThrow();
    }
  });

  it('allows write tools only on the write-enabled document', () => {
    expect(() =>
      assertToolCallAllowed('sheets_append_values', { spreadsheetId: WRITE_ID })
    ).not.toThrow();

    for (const id of READ_IDS) {
      expect(() => assertToolCallAllowed('sheets_append_values', { spreadsheetId: id })).toThrow(
        AccessControlError
      );
      expect(() => assertToolCallAllowed('sheets_append_values', { spreadsheetId: id })).toThrow(
        /read-only for this server/
      );
    }
  });

  it('rejects every tool on an unlisted document', () => {
    expect(() => assertToolCallAllowed('sheets_get_values', { spreadsheetId: 'unlisted-id' })).toThrow(
      AccessControlError
    );
    expect(() =>
      assertToolCallAllowed('sheets_append_values', { spreadsheetId: 'unlisted-id' })
    ).toThrow(AccessControlError);
  });

  it('leaves a missing or empty spreadsheetId to the tool schema validation', () => {
    expect(() => assertToolCallAllowed('sheets_get_values', {})).not.toThrow();
    expect(() => assertToolCallAllowed('sheets_append_values', { spreadsheetId: '' })).not.toThrow();
  });
});