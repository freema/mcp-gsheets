import { describe, it, expect, vi, beforeEach } from 'vitest';
import { handleInsertRows } from '../../../src/tools/insert-rows';
import * as googleAuth from '../../../src/utils/google-auth';
import { createFakeSheets, batchRequests } from '../../helpers/fake-sheets';

vi.mock('../../../src/utils/google-auth');

describe('sheets_insert_rows with values', () => {
  let fake: ReturnType<typeof createFakeSheets>;

  beforeEach(() => {
    vi.clearAllMocks();
    fake = createFakeSheets();
    vi.mocked(googleAuth.getAuthenticatedClient).mockResolvedValue(fake as any);
  });

  it('inserts as many rows as there are value rows when rows is omitted', async () => {
    await handleInsertRows({
      spreadsheetId: 'sid',
      range: 'Sheet1!A5',
      values: [['a'], ['b'], ['c']],
    });

    // Inserting one row and then writing A5:A7 would overwrite two rows that
    // were already there.
    const range = batchRequests(fake)[0].insertDimension.range;
    expect(range.endIndex - range.startIndex).toBe(3);
    expect(fake.spreadsheets.values.update.mock.calls[0]![0].range).toBe("'Sheet1'!A5:A7");
  });

  it('refuses values that do not fit into an explicit rows count', async () => {
    const result = await handleInsertRows({
      spreadsheetId: 'sid',
      range: 'Sheet1!A5',
      rows: 1,
      values: [['a'], ['b']],
    });

    expect(result.isError).toBe(true);
    expect(fake.spreadsheets.batchUpdate).not.toHaveBeenCalled();
    expect(fake.spreadsheets.values.update).not.toHaveBeenCalled();
  });

  it('still allows more rows than values', async () => {
    await handleInsertRows({
      spreadsheetId: 'sid',
      range: 'Sheet1!A5',
      rows: 4,
      values: [['a']],
    });

    const range = batchRequests(fake)[0].insertDimension.range;
    expect(range.endIndex - range.startIndex).toBe(4);
    expect(fake.spreadsheets.values.update.mock.calls[0]![0].range).toBe("'Sheet1'!A5:A5");
  });
});
