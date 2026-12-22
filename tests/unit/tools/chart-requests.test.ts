import { describe, it, expect, vi, beforeEach } from 'vitest';
import { handleCreateChart } from '../../../src/tools/create-chart';
import { handleUpdateChart } from '../../../src/tools/update-chart';
import * as googleAuth from '../../../src/utils/google-auth';
import { createFakeSheets, batchRequests } from '../../helpers/fake-sheets';

vi.mock('../../../src/utils/google-auth');

const position = {
  overlayPosition: { anchorCell: { sheetId: 77, rowIndex: 0, columnIndex: 5 } },
};

describe('chart requests', () => {
  let fake: ReturnType<typeof createFakeSheets>;

  beforeEach(() => {
    vi.clearAllMocks();
    fake = createFakeSheets();
    vi.mocked(googleAuth.getAuthenticatedClient).mockResolvedValue(fake as any);
  });

  describe('sheets_create_chart', () => {
    it.each(['HISTOGRAM', 'CANDLESTICK', 'WATERFALL'])(
      'rejects %s instead of sending it as a basicChart',
      async (chartType) => {
        const result = await handleCreateChart({
          spreadsheetId: 'sid',
          position,
          chartType,
          series: [{ sourceRange: 'Data!B2:B5' }],
        });

        expect(fake.spreadsheets.batchUpdate).not.toHaveBeenCalled();
        expect(result.isError).toBe(true);
        expect(result.content[0]!.text).toContain(chartType);
        expect(result.content[0]!.text).toContain('not supported');
      }
    );

    it('uses domainRange for a pie chart', async () => {
      await handleCreateChart({
        spreadsheetId: 'sid',
        position,
        chartType: 'PIE',
        series: [{ sourceRange: 'Data!C2:C5' }],
        domainRange: 'Data!B2:B5',
      });

      const pie = batchRequests(fake)[0].addChart.chart.spec.pieChart;
      expect(pie.domain.sourceRange.sources[0]).toMatchObject({
        sheetId: 77,
        startColumnIndex: 1,
        endColumnIndex: 2,
        startRowIndex: 1,
        endRowIndex: 5,
      });
      expect(pie.series.sourceRange.sources[0]).toMatchObject({ startColumnIndex: 2 });
    });

    it('still defaults the pie domain to column A', async () => {
      await handleCreateChart({
        spreadsheetId: 'sid',
        position,
        chartType: 'PIE',
        series: [{ sourceRange: 'Data!C2:C5' }],
      });

      const pie = batchRequests(fake)[0].addChart.chart.spec.pieChart;
      expect(pie.domain.sourceRange.sources[0]).toMatchObject({
        startColumnIndex: 0,
        endColumnIndex: 1,
      });
    });

    it('does not send COMBO as a series type', async () => {
      await handleCreateChart({
        spreadsheetId: 'sid',
        position,
        chartType: 'COMBO',
        series: [{ sourceRange: 'Data!B2:B5', type: 'LINE' }, { sourceRange: 'Data!C2:C5' }],
      });

      const series = batchRequests(fake)[0].addChart.chart.spec.basicChart.series;
      expect(series[0].type).toBe('LINE');
      expect(series[1].type).toBeUndefined();
    });
  });

  describe('sheets_update_chart', () => {
    const existingChart = {
      chartId: 9,
      position: {
        overlayPosition: { anchorCell: { sheetId: 77, rowIndex: 0, columnIndex: 5 } },
      },
      spec: {
        title: 'Old',
        basicChart: {
          chartType: 'COLUMN',
          legendPosition: 'BOTTOM_LEGEND',
          axis: [],
          domains: [],
          series: [],
        },
      },
    };

    beforeEach(() => {
      fake.spreadsheets.get.mockResolvedValue({
        data: {
          sheets: [
            { properties: { sheetId: 0, title: 'Sheet1' } },
            { properties: { sheetId: 77, title: 'Data' }, charts: [existingChart] },
          ],
        },
      });
    });

    it('charts the sourceRange it was given', async () => {
      await handleUpdateChart({
        spreadsheetId: 'sid',
        chartId: 9,
        series: [{ sourceRange: 'Sheet1!C2:C40' }, { sourceRange: 'D2:D40' }],
      });

      const spec = batchRequests(fake).find((r) => r.updateChartSpec).updateChartSpec.spec;
      expect(spec.basicChart.series[0].series.sourceRange.sources[0]).toEqual({
        sheetId: 0,
        startRowIndex: 1,
        endRowIndex: 40,
        startColumnIndex: 2,
        endColumnIndex: 3,
      });
      // No sheet name: the sheet the chart lives on.
      expect(spec.basicChart.series[1].series.sourceRange.sources[0]).toEqual({
        sheetId: 77,
        startRowIndex: 1,
        endRowIndex: 40,
        startColumnIndex: 3,
        endColumnIndex: 4,
      });
    });

    it('leaves the position alone when none is given', async () => {
      await handleUpdateChart({ spreadsheetId: 'sid', chartId: 9, title: 'New' });

      const requests = batchRequests(fake);
      expect(requests).toHaveLength(1);
      expect(requests[0].updateChartSpec.spec.title).toBe('New');
    });

    it('masks the overlay fields it moves, without the invalid "position" path', async () => {
      await handleUpdateChart({
        spreadsheetId: 'sid',
        chartId: 9,
        position: {
          overlayPosition: {
            anchorCell: { sheetId: 77, rowIndex: 10, columnIndex: 1 },
            widthPixels: 600,
          },
        },
      });

      const move = batchRequests(fake).find((r) => r.updateEmbeddedObjectPosition)
        .updateEmbeddedObjectPosition;
      expect(move.objectId).toBe(9);
      expect(move.fields.split(',').sort()).toEqual(['anchorCell', 'widthPixels']);
    });

    it.each(['HISTOGRAM', 'CANDLESTICK', 'WATERFALL'])(
      'rejects a change to %s',
      async (chartType) => {
        const result = await handleUpdateChart({ spreadsheetId: 'sid', chartId: 9, chartType });

        expect(fake.spreadsheets.batchUpdate).not.toHaveBeenCalled();
        expect(result.isError).toBe(true);
      }
    );
  });
});
