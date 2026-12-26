import { describe, it, expect, vi, beforeEach } from 'vitest';
import { handleResourceRead } from '../../../src/resources/index';
import * as googleAuth from '../../../src/utils/google-auth';
import { createFakeSheets } from '../../helpers/fake-sheets';
import {
  WRITE_SPREADSHEET_ID,
  READ_ONLY_SPREADSHEET_IDS,
} from '../../../src/config/access-control.js';

vi.mock('../../../src/utils/google-auth');

describe('resource allowlist gate', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(googleAuth.getAuthenticatedClient).mockResolvedValue(createFakeSheets() as any);
  });

  it('allows the allowlisted spreadsheets', async () => {
    for (const id of [WRITE_SPREADSHEET_ID, ...READ_ONLY_SPREADSHEET_IDS]) {
      const result: any = await handleResourceRead(`spreadsheet://${id}/info`);
      expect(result.contents[0].uri).toBe(`spreadsheet://${id}/info`);
    }
  });

  it('denies spreadsheets outside the allowlist without calling Google', async () => {
    const fake = createFakeSheets();
    vi.mocked(googleAuth.getAuthenticatedClient).mockResolvedValue(fake as any);

    await expect(handleResourceRead('spreadsheet://sid/info')).rejects.toThrow(
      /not in the allowlist/
    );
    expect(fake.spreadsheets.get).not.toHaveBeenCalled();
  });
});
