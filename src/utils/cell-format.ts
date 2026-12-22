import { sheets_v4 } from 'googleapis';

const TEXT_FORMAT_KEYS = [
  'foregroundColor',
  'fontFamily',
  'fontSize',
  'bold',
  'italic',
  'strikethrough',
  'underline',
] as const;

export interface CellFormatUpdate {
  cellFormat: sheets_v4.Schema$CellFormat;
  /** Field mask for a `repeatCell` request, rooted at `cell`. */
  fields: string;
}

/**
 * Build a `userEnteredFormat` and the field mask that goes with it.
 *
 * The mask names only what the caller set. `repeatCell` resets every field
 * the mask covers, so a mask of plain `userEnteredFormat` turns "make the
 * header bold" into "bold, and drop the background, borders and number format".
 */
export function buildCellFormatUpdate(format: any): CellFormatUpdate {
  const cellFormat: sheets_v4.Schema$CellFormat = {};
  const fields: string[] = [];
  const input = format ?? {};

  if (input.backgroundColor) {
    cellFormat.backgroundColor = input.backgroundColor;
    fields.push('userEnteredFormat.backgroundColor');
  }

  if (input.textFormat) {
    const textFormat: Record<string, unknown> = {};
    for (const key of TEXT_FORMAT_KEYS) {
      if (input.textFormat[key] !== undefined) {
        textFormat[key] = input.textFormat[key];
        fields.push(`userEnteredFormat.textFormat.${key}`);
      }
    }
    if (Object.keys(textFormat).length > 0) {
      cellFormat.textFormat = textFormat;
    }
  }

  if (input.horizontalAlignment) {
    cellFormat.horizontalAlignment = input.horizontalAlignment;
    fields.push('userEnteredFormat.horizontalAlignment');
  }

  if (input.verticalAlignment) {
    cellFormat.verticalAlignment = input.verticalAlignment;
    fields.push('userEnteredFormat.verticalAlignment');
  }

  if (input.wrapStrategy) {
    cellFormat.wrapStrategy = input.wrapStrategy;
    fields.push('userEnteredFormat.wrapStrategy');
  }

  if (input.numberFormat) {
    cellFormat.numberFormat = {
      type: input.numberFormat.type,
      pattern: input.numberFormat.pattern ?? null,
    };
    fields.push('userEnteredFormat.numberFormat');
  }

  if (input.padding) {
    cellFormat.padding = input.padding;
    fields.push('userEnteredFormat.padding');
  }

  if (fields.length === 0) {
    throw new Error(
      'format must set at least one property (backgroundColor, textFormat, horizontalAlignment, verticalAlignment, wrapStrategy, numberFormat or padding)'
    );
  }

  return { cellFormat, fields: fields.join(',') };
}
