import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { handleInsertDate } from '../../../src/tools/insert-date';
import * as googleAuth from '../../../src/utils/google-auth';
import { createFakeSheets, batchRequests } from '../../helpers/fake-sheets';

vi.mock('../../../src/utils/google-auth');

describe('sheets_insert_date', () => {
  let fake: ReturnType<typeof createFakeSheets>;
  const originalTz = process.env.TZ;

  beforeEach(() => {
    vi.clearAllMocks();
    // East of UTC, local midnight is still the previous day in UTC — the case
    // where toISOString() wrote yesterday's date.
    process.env.TZ = 'Europe/Prague';
    fake = createFakeSheets();
    vi.mocked(googleAuth.getAuthenticatedClient).mockResolvedValue(fake as any);
  });

  afterEach(() => {
    process.env.TZ = originalTz;
  });

  it.each(['locale', 'iso'])('writes the calendar day that was asked for (%s)', async (format) => {
    await handleInsertDate({
      spreadsheetId: 'sid',
      range: 'Data!C7',
      date: '2026-12-22',
      format,
    });

    expect(fake.spreadsheets.values.update.mock.calls[0]![0].requestBody.values).toEqual([
      ['2026-12-22'],
    ]);
  });

  it('keeps the day for DD.MM.YYYY input too', async () => {
    await handleInsertDate({
      spreadsheetId: 'sid',
      range: 'Sheet1!A1',
      date: '1.3.2026',
      format: 'iso',
    });

    expect(fake.spreadsheets.values.update.mock.calls[0]![0].requestBody.values).toEqual([
      ['2026-03-01'],
    ]);
  });

  it('applies the date format to the target cell on the target sheet', async () => {
    await handleInsertDate({
      spreadsheetId: 'sid',
      range: 'Data!C7',
      date: '2026-12-22',
    });

    const [request] = batchRequests(fake);
    expect(request.repeatCell.range).toEqual({
      sheetId: 77,
      startRowIndex: 6,
      endRowIndex: 7,
      startColumnIndex: 2,
      endColumnIndex: 3,
    });
    expect(request.repeatCell.fields).toBe('userEnteredFormat.numberFormat');
  });

  it('does not touch any formatting for a non-locale format', async () => {
    await handleInsertDate({
      spreadsheetId: 'sid',
      range: 'Data!C7',
      date: '2026-12-22',
      format: 'eu',
    });

    expect(fake.spreadsheets.batchUpdate).not.toHaveBeenCalled();
    expect(fake.spreadsheets.values.update.mock.calls[0]![0].requestBody.values).toEqual([
      ['22.12.2026'],
    ]);
  });
});
