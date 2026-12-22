import { describe, it, expect } from 'vitest';

import {
  TOOLSETS,
  TOOLSET_NAMES,
  READ_ONLY_TOOLS,
  ADDITIVE_TOOLS,
  NON_IDEMPOTENT_TOOLS,
  resolveToolsets,
  annotationsFor,
  ToolsetConfigError,
} from '../../../src/config/toolsets.js';
import * as tools from '../../../src/tools/index.js';

/** Every tool the server actually registers, read straight from the barrel. */
const REGISTERED_TOOL_NAMES: string[] = Object.values(tools)
  .filter(
    (v): v is { name: string } =>
      typeof v === 'object' && v !== null && typeof (v as { name?: unknown }).name === 'string'
  )
  .map((t) => t.name)
  .filter((n) => n.startsWith('sheets_'));

const ALL_GROUPED = Object.values(TOOLSETS).flat();

describe('toolset definitions', () => {
  it('covers every registered tool exactly once', () => {
    // The guard that matters: add a tool and forget to file it, and this fails
    // rather than the tool silently vanishing from every non-default config.
    const grouped = new Set(ALL_GROUPED);
    const registered = new Set(REGISTERED_TOOL_NAMES);

    expect([...registered].filter((n) => !grouped.has(n))).toEqual([]);
    expect([...grouped].filter((n) => !registered.has(n))).toEqual([]);
    expect(ALL_GROUPED.length).toBe(new Set(ALL_GROUPED).size);
  });

  it('classifies only registered tools as read-only', () => {
    const registered = new Set(REGISTERED_TOOL_NAMES);
    expect([...READ_ONLY_TOOLS].filter((n) => !registered.has(n))).toEqual([]);
  });

  it('keeps core self-sufficient for reading and writing values', () => {
    for (const tool of [
      'sheets_get_values',
      'sheets_update_values',
      'sheets_get_metadata',
      'sheets_check_access',
    ]) {
      expect(TOOLSETS.core).toContain(tool);
    }
  });
});

describe('resolveToolsets', () => {
  it('enables everything when unset', () => {
    const { enabled, readOnly, allowed } = resolveToolsets({});
    expect(enabled).toEqual([...TOOLSET_NAMES]);
    expect(readOnly).toBe(false);
    expect(allowed.size).toBe(REGISTERED_TOOL_NAMES.length);
  });

  it('enables everything for "all"', () => {
    expect(resolveToolsets({ GSHEETS_TOOLSETS: 'all' }).enabled).toEqual([...TOOLSET_NAMES]);
  });

  it('enables everything for an empty or whitespace value', () => {
    expect(resolveToolsets({ GSHEETS_TOOLSETS: '' }).enabled).toEqual([...TOOLSET_NAMES]);
    expect(resolveToolsets({ GSHEETS_TOOLSETS: '   ' }).enabled).toEqual([...TOOLSET_NAMES]);
  });

  it('restricts to the named toolsets', () => {
    const { enabled, allowed } = resolveToolsets({ GSHEETS_TOOLSETS: 'core,charts' });
    expect(enabled).toEqual(['core', 'charts']);
    expect(allowed.has('sheets_create_chart')).toBe(true);
    expect(allowed.has('sheets_get_values')).toBe(true);
    expect(allowed.has('sheets_format_cells')).toBe(false);
  });

  it('always adds core, even when not requested', () => {
    const { enabled, allowed } = resolveToolsets({ GSHEETS_TOOLSETS: 'charts' });
    expect(enabled).toEqual(['core', 'charts']);
    expect(allowed.has('sheets_get_values')).toBe(true);
  });

  it('is tolerant of spacing and case', () => {
    expect(resolveToolsets({ GSHEETS_TOOLSETS: ' Charts , TABLES ' }).enabled).toEqual([
      'core',
      'charts',
      'tables',
    ]);
  });

  it('returns toolsets in declaration order regardless of input order', () => {
    expect(resolveToolsets({ GSHEETS_TOOLSETS: 'analysis,charts,core' }).enabled).toEqual([
      'core',
      'charts',
      'analysis',
    ]);
  });

  it('ignores duplicates', () => {
    expect(resolveToolsets({ GSHEETS_TOOLSETS: 'charts,charts' }).enabled).toEqual([
      'core',
      'charts',
    ]);
  });

  it('throws on an unknown toolset rather than silently dropping it', () => {
    expect(() => resolveToolsets({ GSHEETS_TOOLSETS: 'core,chart' })).toThrow(ToolsetConfigError);
    expect(() => resolveToolsets({ GSHEETS_TOOLSETS: 'core,chart' })).toThrow(
      /Unknown toolset: chart\./
    );
  });

  it('lists every unknown name and the valid ones', () => {
    try {
      resolveToolsets({ GSHEETS_TOOLSETS: 'nope,alsonope' });
      expect.unreachable('should have thrown');
    } catch (error) {
      const message = (error as Error).message;
      expect(message).toContain('Unknown toolsets: nope, alsonope');
      expect(message).toContain('core, sheets, formatting, charts, tables, analysis, all');
    }
  });
});

describe('GSHEETS_READ_ONLY', () => {
  it('drops every writing tool', () => {
    const { readOnly, allowed } = resolveToolsets({ GSHEETS_READ_ONLY: 'true' });
    expect(readOnly).toBe(true);
    expect(allowed.size).toBe(READ_ONLY_TOOLS.size);
    for (const name of allowed) expect(READ_ONLY_TOOLS.has(name)).toBe(true);
  });

  it('intersects with the toolset filter', () => {
    const { allowed } = resolveToolsets({
      GSHEETS_TOOLSETS: 'core,charts',
      GSHEETS_READ_ONLY: 'true',
    });
    expect(allowed.has('sheets_get_values')).toBe(true);
    expect(allowed.has('sheets_update_values')).toBe(false);
    // charts has no read-only member, so it contributes nothing here
    expect(allowed.has('sheets_create_chart')).toBe(false);
  });

  it('is off unless the value is exactly true', () => {
    for (const value of ['false', '1', 'yes', '']) {
      expect(resolveToolsets({ GSHEETS_READ_ONLY: value }).readOnly).toBe(false);
    }
    expect(resolveToolsets({ GSHEETS_READ_ONLY: 'TRUE' }).readOnly).toBe(true);
  });
});

describe('annotationsFor', () => {
  it('marks reads read-only and idempotent', () => {
    expect(annotationsFor('sheets_get_values')).toEqual({
      readOnlyHint: true,
      idempotentHint: true,
    });
  });

  it('leaves deletes at the destructive default', () => {
    // destructiveHint defaults to true, so a delete needs no annotation for it
    const annotations = annotationsFor('sheets_delete_sheet');
    expect(annotations.destructiveHint).toBeUndefined();
    expect(annotations.readOnlyHint).toBeUndefined();
  });

  it('treats writes that overwrite existing content as destructive', () => {
    // Per the MCP spec destructiveHint: false means "only additive updates".
    // Overwriting values, formats or merges is not additive.
    for (const name of [
      'sheets_update_values',
      'sheets_batch_update_values',
      'sheets_clear_values',
      'sheets_format_cells',
      'sheets_batch_format_cells',
      'sheets_update_borders',
      'sheets_merge_cells',
      'sheets_unmerge_cells',
      'sheets_update_sheet_properties',
      'sheets_update_chart',
      'sheets_update_table',
      'sheets_insert_link',
      'sheets_insert_date',
      'sheets_delete_rows',
      'sheets_delete_columns',
      'sheets_delete_sheet',
      'sheets_batch_delete_sheets',
      'sheets_delete_chart',
      'sheets_delete_table',
    ]) {
      expect(annotationsFor(name).destructiveHint, name).toBeUndefined();
    }
  });

  it('marks purely additive writes as non-destructive', () => {
    for (const name of [
      'sheets_append_values',
      'sheets_insert_rows',
      'sheets_insert_sheet',
      'sheets_create_spreadsheet',
      'sheets_duplicate_sheet',
      'sheets_copy_to',
      'sheets_create_chart',
      'sheets_add_table',
      'sheets_add_conditional_formatting',
    ]) {
      expect(annotationsFor(name).destructiveHint, name).toBe(false);
    }
  });

  it('does not call a write idempotent when repeating it changes more', () => {
    // A second identical call appends, inserts, creates or deletes again.
    for (const name of [
      'sheets_append_values',
      'sheets_insert_rows',
      'sheets_insert_sheet',
      'sheets_create_spreadsheet',
      'sheets_duplicate_sheet',
      'sheets_copy_to',
      'sheets_create_chart',
      'sheets_add_table',
      'sheets_add_conditional_formatting',
      'sheets_delete_rows',
      'sheets_delete_columns',
    ]) {
      expect(annotationsFor(name).idempotentHint, name).toBeUndefined();
    }
  });

  it('keeps idempotentHint on writes that land on the same result', () => {
    for (const name of [
      'sheets_update_values',
      'sheets_batch_update_values',
      'sheets_clear_values',
      'sheets_format_cells',
      'sheets_merge_cells',
      'sheets_update_chart',
      'sheets_delete_sheet',
    ]) {
      expect(annotationsFor(name).idempotentHint, name).toBe(true);
    }
  });

  it('classifies only registered tools', () => {
    const registered = new Set(REGISTERED_TOOL_NAMES);
    for (const set of [ADDITIVE_TOOLS, NON_IDEMPOTENT_TOOLS]) {
      expect([...set].filter((n) => !registered.has(n))).toEqual([]);
      expect([...set].filter((n) => READ_ONLY_TOOLS.has(n))).toEqual([]);
    }
  });

  it('never emits a hint that just restates a spec default', () => {
    for (const name of REGISTERED_TOOL_NAMES) {
      const a = annotationsFor(name) as Record<string, unknown>;
      expect(a.readOnlyHint).not.toBe(false);
      expect(a.destructiveHint).not.toBe(true);
      expect(a.idempotentHint).not.toBe(false);
      expect(a).not.toHaveProperty('openWorldHint');
    }
  });
});
