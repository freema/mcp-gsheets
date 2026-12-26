import { Tool } from '@modelcontextprotocol/sdk/types.js';
import { getAuthenticatedClient } from '../utils/google-auth.js';
import { handleError } from '../utils/error-handler.js';
import { z } from 'zod';
import { createJsonResponse } from '../utils/response-helpers.js';
import { ToolResponse } from '../types/tools.js';
import { accessLevelForSpreadsheetId } from '../config/access-control.js';

const CheckAccessSchema = z.object({
  spreadsheetId: z.string().describe('The ID of the spreadsheet to check access for'),
});

export const checkAccessTool: Tool = {
  name: 'sheets_check_access',
  description:
    'Check access permissions for a spreadsheet. Returns information about what operations are allowed.',
  inputSchema: {
    type: 'object',
    properties: {
      spreadsheetId: {
        type: 'string',
        description: 'The ID of the spreadsheet to check access for',
      },
    },
    required: ['spreadsheetId'],
  },
};

/**
 * Find out whether the caller may write, without changing anything.
 *
 * The probe is a `values.batchUpdate` with no data: there is nothing in it to
 * apply, so no cell can change whatever the outcome. The previous probe sent
 * `[['']]` to A1 with a `validateOnly` parameter the API does not have, which
 * either failed (reporting read-only for everyone) or cleared A1.
 *
 * Returns null when the answer is not clear from the response.
 */
async function probeWriteAccess(sheets: any, spreadsheetId: string): Promise<boolean | null> {
  try {
    await sheets.spreadsheets.values.batchUpdate({
      spreadsheetId,
      requestBody: { valueInputOption: 'RAW', data: [] },
    });
    return true;
  } catch (error: any) {
    return error?.code === 403 ? false : null;
  }
}

function writeRecommendation(canWrite: boolean | null): string {
  if (canWrite === true) {
    return 'You have full read/write access to this spreadsheet.';
  }
  if (canWrite === false) {
    return 'You have read-only access to this spreadsheet. To write data, the spreadsheet owner needs to grant you Editor permissions.';
  }
  return 'You can read this spreadsheet. Write access could not be determined without changing data.';
}

export async function handleCheckAccess(input: any): Promise<ToolResponse> {
  try {
    const { spreadsheetId } = CheckAccessSchema.parse(input);
    const sheets = await getAuthenticatedClient();

    const permissions = {
      canRead: false,
      canWrite: false as boolean | null,
      canShare: false,
      isOwner: false,
      error: null as string | null,
    };

    try {
      // Try to read spreadsheet metadata
      const response = await sheets.spreadsheets.get({
        spreadsheetId,
        fields: 'properties.title,sheets.properties.sheetId,sheets.properties.title',
      });

      permissions.canRead = true;
      // In the locked build, read-only allowlisted documents report
      // canWrite: false from policy, without probing — a probe would only
      // report the Drive ACL, which may be broader than the MCP policy.
      const isReadOnlyByPolicy = accessLevelForSpreadsheetId(spreadsheetId) === 'read-only';
      permissions.canWrite = isReadOnlyByPolicy
        ? false
        : await probeWriteAccess(sheets, spreadsheetId);

      return createJsonResponse({
        spreadsheetId,
        title: response.data.properties?.title || 'Unknown',
        permissions,
        sheets:
          response.data.sheets?.map((sheet: any) => ({
            sheetId: sheet.properties?.sheetId,
            title: sheet.properties?.title,
          })) || [],
        recommendation: isReadOnlyByPolicy
          ? 'This spreadsheet is read-only in the locked MCP configuration. Value writes are only permitted on the designated write spreadsheet.'
          : writeRecommendation(permissions.canWrite),
      });
    } catch (error: any) {
      if (error.code === 404) {
        permissions.error = 'Spreadsheet not found. Check if the ID is correct.';
      } else if (error.code === 403) {
        permissions.error =
          'Access denied. The spreadsheet needs to be shared with your service account.';
      } else {
        permissions.error = error.message || 'Unknown error occurred';
      }

      return {
        ...createJsonResponse({
          spreadsheetId,
          permissions,
          error: permissions.error,
          recommendation:
            'Share the spreadsheet with your service account email and grant appropriate permissions.',
        }),
        isError: true,
      };
    }
  } catch (error) {
    return handleError(error);
  }
}
