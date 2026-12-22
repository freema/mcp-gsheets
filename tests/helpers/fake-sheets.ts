import { vi } from 'vitest';

/**
 * A fake Sheets client for handler-level tests. Only `getAuthenticatedClient`
 * is mocked, so validators and range helpers run for real and the assertions
 * look at the request that would have gone to Google.
 */
export function createFakeSheets(extraSheets: any[] = []) {
  const sheetList = [
    { properties: { sheetId: 0, title: 'Sheet1' } },
    { properties: { sheetId: 77, title: 'Data' } },
    ...extraSheets,
  ];

  return {
    spreadsheets: {
      get: vi.fn().mockResolvedValue({
        data: { properties: { title: 'Test spreadsheet' }, sheets: sheetList },
      }),
      batchUpdate: vi.fn().mockResolvedValue({ data: { spreadsheetId: 'sid', replies: [] } }),
      values: {
        update: vi.fn().mockResolvedValue({ data: { updatedRange: 'x', updatedCells: 1 } }),
        batchUpdate: vi.fn().mockResolvedValue({ data: {} }),
      },
    },
  };
}

/** The `requests` array of the n-th `spreadsheets.batchUpdate` call. */
export function batchRequests(fake: ReturnType<typeof createFakeSheets>, call = 0): any[] {
  return fake.spreadsheets.batchUpdate.mock.calls[call]![0].requestBody.requests;
}
