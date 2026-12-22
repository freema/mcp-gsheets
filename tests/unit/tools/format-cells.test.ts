import { describe, it, expect, vi, beforeEach } from 'vitest';
import { formatCellsHandler } from '../../../src/tools/format-cells';
import { handleBatchFormatCells } from '../../../src/tools/batch-format-cells';
import * as googleAuth from '../../../src/utils/google-auth';
import { createFakeSheets, batchRequests } from '../../helpers/fake-sheets';

vi.mock('../../../src/utils/google-auth');

describe('cell formatting field mask', () => {
  let fake: ReturnType<typeof createFakeSheets>;

  beforeEach(() => {
    vi.clearAllMocks();
    fake = createFakeSheets();
    vi.mocked(googleAuth.getAuthenticatedClient).mockResolvedValue(fake as any);
  });

  describe('sheets_format_cells', () => {
    it('masks only the bold flag when only bold is set', async () => {
      await formatCellsHandler({
        spreadsheetId: 'sid',
        range: 'Sheet1!A1:C1',
        format: { textFormat: { bold: true } },
      });

      const [request] = batchRequests(fake);
      // A mask of 'userEnteredFormat' would reset background, borders and
      // number format on every cell in the range.
      expect(request.repeatCell.fields).toBe('userEnteredFormat.textFormat.bold');
      expect(request.repeatCell.cell.userEnteredFormat).toEqual({ textFormat: { bold: true } });
    });

    it('lists every field the caller set, and nothing else', async () => {
      await formatCellsHandler({
        spreadsheetId: 'sid',
        range: 'Data!B2:B10',
        format: {
          backgroundColor: { red: 1 },
          textFormat: { italic: false, fontSize: 12 },
          horizontalAlignment: 'CENTER',
          numberFormat: { type: 'NUMBER', pattern: '0.00' },
        },
      });

      const [request] = batchRequests(fake);
      expect(request.repeatCell.range.sheetId).toBe(77);
      expect(request.repeatCell.fields.split(',').sort()).toEqual(
        [
          'userEnteredFormat.backgroundColor',
          'userEnteredFormat.horizontalAlignment',
          'userEnteredFormat.numberFormat',
          'userEnteredFormat.textFormat.fontSize',
          'userEnteredFormat.textFormat.italic',
        ].sort()
      );
    });

    it('rejects a format that sets nothing instead of sending an empty mask', async () => {
      const result = await formatCellsHandler({
        spreadsheetId: 'sid',
        range: 'Sheet1!A1',
        format: {},
      });

      expect(fake.spreadsheets.batchUpdate).not.toHaveBeenCalled();
      expect(result.isError).toBe(true);
      expect(result.content[0]!.text).toContain('at least one');
    });
  });

  describe('sheets_batch_format_cells', () => {
    it('gives each request its own narrow mask', async () => {
      await handleBatchFormatCells({
        spreadsheetId: 'sid',
        formatRequests: [
          { range: 'Sheet1!A1:C1', format: { textFormat: { bold: true } } },
          { range: 'Sheet1!A2:C9', format: { wrapStrategy: 'WRAP', verticalAlignment: 'TOP' } },
        ],
      });

      const requests = batchRequests(fake);
      expect(requests).toHaveLength(2);
      expect(requests[0].repeatCell.fields).toBe('userEnteredFormat.textFormat.bold');
      expect(requests[1].repeatCell.fields.split(',').sort()).toEqual([
        'userEnteredFormat.verticalAlignment',
        'userEnteredFormat.wrapStrategy',
      ]);
    });

    it('accepts format passed as a JSON string', async () => {
      await handleBatchFormatCells({
        spreadsheetId: 'sid',
        formatRequests: [{ range: 'Sheet1!A1', format: '{"backgroundColor":{"green":1}}' }],
      });

      expect(batchRequests(fake)[0].repeatCell.fields).toBe('userEnteredFormat.backgroundColor');
    });
  });
});
