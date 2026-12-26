import { describe, it, expect, vi, beforeEach } from 'vitest';
import { handleCheckAccess } from '../../../src/tools/check-access';
import * as googleAuth from '../../../src/utils/google-auth';
import { createFakeSheets } from '../../helpers/fake-sheets';
import {
  WRITE_SPREADSHEET_ID,
  READ_ONLY_SPREADSHEET_IDS,
} from '../../../src/config/access-control.js';

vi.mock('../../../src/utils/google-auth');

describe('sheets_check_access', () => {
  let fake: ReturnType<typeof createFakeSheets>;

  beforeEach(() => {
    vi.clearAllMocks();
    fake = createFakeSheets();
    vi.mocked(googleAuth.getAuthenticatedClient).mockResolvedValue(fake as any);
  });

  const parse = (result: any) => JSON.parse(result.content[0].text);

  it('returns MCP content, not a bare object', async () => {
    const result: any = await handleCheckAccess({ spreadsheetId: 'sid' });

    expect(Array.isArray(result.content)).toBe(true);
    expect(result.content[0].type).toBe('text');
    const body = parse(result);
    expect(body.title).toBe('Test spreadsheet');
    expect(body.permissions.canRead).toBe(true);
    expect(body.sheets).toEqual([
      { sheetId: 0, title: 'Sheet1' },
      { sheetId: 77, title: 'Data' },
    ]);
  });

  it('never sends a request that could change a cell', async () => {
    await handleCheckAccess({ spreadsheetId: 'sid' });

    // The old probe wrote [['']] to A1, which clears it if the write goes through.
    expect(fake.spreadsheets.values.update).not.toHaveBeenCalled();
    expect(fake.spreadsheets.batchUpdate).not.toHaveBeenCalled();
    for (const call of fake.spreadsheets.values.batchUpdate.mock.calls) {
      expect(call[0].requestBody.data).toEqual([]);
    }
  });

  it('reports write access when the empty write is accepted', async () => {
    const body = parse(await handleCheckAccess({ spreadsheetId: 'sid' }));
    expect(body.permissions.canWrite).toBe(true);
  });

  it('reports read-only when the empty write is refused with 403', async () => {
    fake.spreadsheets.values.batchUpdate.mockRejectedValue({ code: 403 });
    const body = parse(await handleCheckAccess({ spreadsheetId: 'sid' }));
    expect(body.permissions.canWrite).toBe(false);
    expect(body.recommendation).toContain('read-only');
  });

  it('says it does not know when the probe fails for another reason', async () => {
    fake.spreadsheets.values.batchUpdate.mockRejectedValue({ code: 400 });
    const body = parse(await handleCheckAccess({ spreadsheetId: 'sid' }));
    expect(body.permissions.canWrite).toBeNull();
  });

  it('reports read-only for a read-only allowlisted spreadsheet without probing', async () => {
    // Policy, not the Drive ACL, decides: no write probe is sent.
    fake.spreadsheets.values.batchUpdate.mockRejectedValue({ code: 403 });
    const body = parse(await handleCheckAccess({ spreadsheetId: READ_ONLY_SPREADSHEET_IDS[0] }));

    expect(body.permissions.canRead).toBe(true);
    expect(body.permissions.canWrite).toBe(false);
    expect(body.recommendation).toContain('read-only in the locked MCP configuration');
    expect(fake.spreadsheets.values.batchUpdate).not.toHaveBeenCalled();
  });

  it('probes write access on the designated write spreadsheet', async () => {
    const body = parse(await handleCheckAccess({ spreadsheetId: WRITE_SPREADSHEET_ID }));

    expect(body.permissions.canWrite).toBe(true);
    expect(fake.spreadsheets.values.batchUpdate).toHaveBeenCalled();
  });

  it('flags an unreadable spreadsheet as an error result', async () => {
    fake.spreadsheets.get.mockRejectedValue({ code: 403 });
    const result: any = await handleCheckAccess({ spreadsheetId: 'sid' });

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('Access denied');
    expect(fake.spreadsheets.values.batchUpdate).not.toHaveBeenCalled();
  });
});
