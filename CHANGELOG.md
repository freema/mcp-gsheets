# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.11.3] - 2026-12-22

### Fixed
- `sheets_format_cells` and `sheets_batch_format_cells` no longer reset
  formatting they were not asked to change. The request used the field mask
  `userEnteredFormat`, which covers the whole cell format, so "make the header
  bold" also cleared background colour, number format and borders. The mask
  now lists only the properties that were set (for example
  `userEnteredFormat.textFormat.bold`). A format that sets nothing is rejected.
- `sheets_insert_rows` no longer overwrites existing rows. With `values` and
  no `rows` it inserted one row and then wrote every value row, so the rows
  below the new one were overwritten. `rows` now defaults to the number of
  value rows, and a `rows` smaller than `values` is rejected before anything
  is sent.
- `sheets_insert_date` writes the day that was asked for. Dates were formatted
  through UTC, so east of UTC `2026-12-22` was written as `2026-12-21`. The
  date number format is now applied to the cell the date went into, not to A1
  of the first sheet.
- `sheets_update_chart` uses the `sourceRange` of each series (it charted
  A1:A100 whatever was passed) and updates pie chart series too. It moves the
  chart only when `position` is given and sends a valid field mask for the
  move; the old mask `position` is not a field of the overlay position.
- `sheets_create_chart` honours `domainRange` for PIE charts and no longer
  sends `COMBO` as a series type.
- `sheets_check_access` returns its result as tool content (clients received
  an empty result) and no longer sends `[['']]` to A1 to test write access.
  Write access is probed with an empty write that has nothing to apply;
  `canWrite` is `null` when the answer is not clear from the response.
- `sheets_insert_link` doubles quotes in the URL and display text, so a quote
  can no longer break the `HYPERLINK` formula or turn the rest of the text
  into formula.
- Failed tool calls set `isError: true`. Errors were returned as ordinary
  results, so clients treated them as success.
- README: corrected parameter names (`text`, `formatRequests`, `rules`, chart
  parameters, sheet properties) and added `sheets_get_border_map` and
  `sheets_compare_ranges` to the tool list.
- `package.json` no longer points `types` at a `dist/index.d.ts` that is not
  in the package.

### Changed
- Chart types `HISTOGRAM`, `CANDLESTICK` and `WATERFALL` are rejected with a
  clear error and removed from the tool schemas. They need their own chart
  spec in the Sheets API; they were sent as a basic chart, whose type list
  does not contain them.
- Tool annotations: `destructiveHint: false` is now set only on writes that
  purely add (append, insert, create, duplicate, copy). Tools that overwrite
  values, formatting or merges keep the default `destructiveHint: true`.
  `idempotentHint` is no longer set on inserts, creates, duplicates, copies
  and row/column deletes, where a repeated call changes more.

## [1.11.2] - 2026-11-23

### Changed
- `googleapis` 182.0.0 → 189.0.0 (runtime dependency, not bundled; the
  `package.json` range moves from `^182.0.0` to `^189.0.0`, so installs pick
  up the new client).
- Dev dependencies: `globals` 17.14.0, `eslint-plugin-prettier` 5.5.7,
  `@vitest/ui` 5.1.0, `tsx` 4.23.15.

## [1.11.1] - 2026-11-06

### Security
`dist/index.js` is a single bundle: `zod`, the stdio server part of
`@modelcontextprotocol/sdk` and the SDK's JSON Schema validator (`ajv`,
`fast-uri`) are compiled into it and are not loaded from `node_modules` at
runtime. The published 1.11.0 artifact therefore contains zod 4.6.5,
SDK 1.30.0 and fast-uri 3.1.0, and only a new release replaces them.

- Bundled `zod` 4.6.5 → 4.6.7. Fixes
  [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5)
  (memory exhaustion while validating an oversized array). The affected code
  validates tool arguments, so it was present and in use in 1.11.0. The server
  only speaks stdio, so that input comes from the MCP client that started it,
  not from the network.
- Bundled `@modelcontextprotocol/sdk` 1.30.0 → 1.32.2. The SDK advisories
  fixed in that range (GHSA-f897-62hf-6gxq, GHSA-6qxp-vccf-f47h,
  GHSA-22jm-h49p-29qw, GHSA-46jr-4wx8-v453) concern servers reachable over
  HTTP, the OAuth client and the experimental task store. The bundle contains
  no HTTP transport and no OAuth client, and this server does not use the task
  store, so 1.11.0 was not exposed to them, but `npm audit` reported them for
  every install.
- Bundled `fast-uri` 3.1.0 → 3.1.9.
- Dependency floors raised to `@modelcontextprotocol/sdk ^1.32.2` and
  `zod ^4.6.7`, so the copies npm installs next to the bundle are the fixed
  versions as well.
- Lockfile: `hono`, `@hono/node-server`, `proxy-addr`, `body-parser`, `qs`,
  `express-rate-limit` and `ip-address` updated to patched versions. These are
  dependencies of the SDK's HTTP transports; npm installs them, but they are
  not part of the bundle and this server never loads them.

`npm audit --omit=dev` reports 0 vulnerabilities.

### Changed
- Dev dependencies: `tsup` 8.5.1 → 9.0.0 (esbuild 0.27 → 0.28), `eslint`
  10.8.1 → 10.14.0, `typescript-eslint` 8.71.0 → 8.72.1. tsup 9 needs
  Node.js 22.18+, 24.11+ or 26+ to build from source; the runtime requirement
  is unchanged (Node.js 22+).

The tool definitions returned by `tools/list` are byte-for-byte identical to
1.11.0.

## [1.11.0] - 2026-10-25

### Changed
- **Breaking:** Node.js 22 or newer is now required (`engines.node >=22.0.0`).
  Node.js 20 reached end of life in April 2026, and `googleapis` 182 no longer
  supports it. CI tests Node 22 and 24.
- Docker image moved from `node:18-alpine` to `node:24-alpine`.
- Dependencies: `googleapis` 176 → 182, `prettier` 3.9.10, `vitest`,
  `@vitest/ui` and `@vitest/coverage-v8` 4 → 5.

The tool definitions returned by `tools/list` are byte-for-byte identical to
1.10.3.

Releases 1.9.0 – 1.10.3 are documented in the
[GitHub releases](https://github.com/freema/mcp-gsheets/releases).

## [1.8.0] - 2026-04-21

### Added
- **2 new formatting-analysis tools** (contributed by @marcin-uliasz in #125):
  - `sheets_get_border_map` — compact 2D map of horizontal/vertical border lines for a range (resolves the "right border of N vs left border of N+1" ambiguity)
  - `sheets_compare_ranges` — position-by-position formatting diff between two equally-sized ranges, optionally filtered by field
- **2 new structural tools** (contributed by @master-nevi in #126):
  - `sheets_delete_columns` — delete columns via a full-column A1 range (e.g. `Sheet1!B:D`)
  - `sheets_delete_rows` — delete rows via a full-row A1 range (e.g. `Sheet1!2:4`)
- `normalizeFormulas` option (default: true) for `sheets_get_conditional_formatting` and `sheets_get_full_sheet_snapshot` — normalizes non-English locale formulas (e.g. Polish `;` separators) to canonical English form, with the original preserved under `_formulaLocaleRaw`
- `includeConditionalFormatting` option (default: true) for `sheets_get_full_sheet_snapshot`
- Major test-coverage expansion: `google-auth`, `validation-helpers`, `response-helpers`, `formula-locale`, `json-parser`, `error-messages`, plus edge cases for `append-values`, `batch-update-values`, `create-chart`, `update-values`, `insert-rows`, and `range-helpers`

### Changed
- `sheets_compare_ranges`: removed unused `mode` parameter from the input schema (the tool always compared position-by-position)
- `create-chart`: simplify axis title assignment (outer truthy check already implies inner non-undefined)

### Fixed
- Polish and other non-English locales: conditional formatting formulas are now returned with English-locale separators by default, making them directly usable across MCP clients
- Server version string bumped to match package version

## [1.7.1] - 2026-04-16

### Fixed
- Resolve strict TypeScript errors (`noUncheckedIndexedAccess`) and ESLint violations in new tools
- Fix publish workflow: upgrade Node.js 18 to 22 (vitest 4.x requirement)
- Fix CI workflow: drop Node 18 from test matrix, minimum now Node 20
- Fix server version string (was stuck at 1.6.0)

### Changed
- Extract duplicated `colToLetter`, `gridRangeToA1`, and sheet-not-found logic into shared `range-helpers.ts`
- Reduce bundle size by removing code duplication across tool files
- Add unit tests for all new read/snapshot tools and shared utilities
- Document `sheets_get_basic_filter` and `sheets_get_data_validation` in README
- Update minimum Node.js requirement to 20.0.0

## [1.7.0] - 2026-04-16

### Added
- **9 new read/snapshot tools** (contributed by @marcin-uliasz in #124):
  - `sheets_get_merged_cells` — list all merged cell ranges
  - `sheets_get_sheet_dimensions` — column widths, row heights, frozen rows/cols
  - `sheets_get_sheet_formatting` — raw cell formatting for a range
  - `sheets_get_conditional_formatting` — conditional formatting rules and banded ranges
  - `sheets_get_full_sheet_snapshot` — comprehensive one-shot sheet metadata
  - `sheets_get_sheet_structure` — lightweight structural metadata
  - `sheets_get_formatting_compact` — run-length encoded formatting (90%+ smaller)
  - `sheets_get_basic_filter` — AutoFilter configuration
  - `sheets_get_data_validation` — data validation rules (checkboxes, dropdowns)
- MCP prompts and resources support
- Claude Code plugin configuration
- Input schema validation tests for nested array items

### Fixed
- Nested array `items` missing in tool schemas for `sheets_append_values`, `sheets_update_values`, `sheets_insert_rows`, `sheets_batch_update_values` (#122)

### Changed
- Migrate ESLint to flat config API
- Externalize `dotenv` in build to prevent double-loading
- Bump version to 1.7.0

## [1.5.3] - 2025-01-04

### Added
- **Simplified Private Key Authentication**: Support for direct private key + email authentication
  - New `GOOGLE_PRIVATE_KEY` and `GOOGLE_CLIENT_EMAIL` environment variables for simplified authentication
  - Most user-friendly authentication method requiring only two fields from service account JSON
  - Automatic handling of escaped newlines in private key (`\\n` → `\n`)
  - Comprehensive validation for private key format (BEGIN/END markers) and email format
  - `GOOGLE_PROJECT_ID` is now optional when using this authentication method

### Changed
- Enhanced authentication validation to support three authentication methods (file path, full JSON string, or private key + email)
- Updated error messages to include the new authentication option
- Improved documentation with detailed examples for all three authentication approaches
- Updated `.env.example` to show all three authentication options

## [1.5.0] - 2025-09-22

### Added
- **New Tool: sheets_insert_rows** - Insert new rows at specific position with optional data
  - Support for inserting rows before or after a specified anchor point
  - Optional data population for newly inserted rows
  - Inherit formatting from previous row option
  - Flexible value input options (RAW or USER_ENTERED)

### Changed
- **Enhanced sheets_append_values Description** - Added explicit warning about default OVERWRITE behavior
  - Clarified that default `insertDataOption` is `OVERWRITE`
  - Added note about using `INSERT_ROWS` option to insert new rows instead of overwriting

### Documentation
- Added detailed documentation for sheets_insert_rows tool with examples
- Updated README to highlight the default OVERWRITE behavior in sheets_append_values

## [1.4.0] - 2025-08-11

### Added
- **HYPERLINK Formula Support**: New tools for inserting clickable links and dates with locale-aware formatting
  - `sheets_insert_link` - Insert HYPERLINK formulas with proper separator support (EU/US)
  - `sheets_insert_date` - Insert formatted dates with automatic parsing and locale support
  - Support for EU format (semicolon separator) and US format (comma separator)
  - Default to EU format (`useEUFormat: true`) for better international compatibility
  - Automatic date parsing for various formats (ISO, EU, US) and relative dates (today, tomorrow, yesterday)

### Fixed
- HYPERLINK formula parsing errors in non-US locales
- Date formatting issues for different regional settings

## [1.3.1] - 2025-07-12

### Added
- **Alternative Authentication Method**: Support for service account credentials as JSON string
  - New `GOOGLE_SERVICE_ACCOUNT_KEY` environment variable for JSON string authentication
  - Useful for containerized environments, CI/CD pipelines, and deployment scenarios where file management is difficult
  - Falls back to JSON string authentication when `GOOGLE_APPLICATION_CREDENTIALS` is not provided
  - Automatic project ID extraction from service account credentials
  - Enhanced validation with detailed error messages for invalid JSON format

### Changed
- Updated authentication validation to support both file-based and JSON string methods
- Enhanced documentation with examples for both authentication approaches
- Updated `.env.example` to show both authentication options

## [1.3.0] - 2025-01-29

### Added
- **Chart Legend Support**: Series titles for meaningful legend labels
  - Optional `title` property for chart series to specify custom legend labels
  - Auto-detection of series names from header row above data ranges
  - Smart range expansion to include header rows for proper legend labeling
  - Support for both explicit titles and automatic detection from spreadsheet headers

### Fixed
- **Sheet Name Handling**: Proper support for sheet names containing spaces
  - Fixed extraction of quoted sheet names (e.g., "My Sheet"!A1:B5) 
  - Removed surrounding quotes from sheet names during parsing
  - Enhanced error messages to show available sheets when sheet not found
- **Chart Position API**: Corrected chart position structure for Google Sheets API
  - Removed conflicting root-level `sheetId` from position object
  - Updated to use only `overlayPosition.anchorCell.sheetId` structure
  - Fixed "oneof field 'location' is already set" API errors
- **Type Safety**: Enhanced TypeScript validation and error handling
  - Added proper null/undefined handling for series title detection
  - Improved range parsing with comprehensive error checking
  - Updated validators to support new series title functionality

### Changed
- Updated tool descriptions to explain series naming and sheet name quoting
- Enhanced input schema documentation with examples for proper usage
- Improved chart creation logic to handle both basic and advanced use cases

## [1.1.0] - 2025-01-28

### Added
- Central type definitions in `src/types/common.ts` for shared types across the codebase
- Centralized error messages in `src/utils/error-messages.ts` for consistency
- Generic validation system in `src/utils/validation-helpers.ts` to reduce code duplication
- Response formatting helpers in `src/utils/response-helpers.ts` for consistent API responses
- **Batch operations**:
  - `sheets_batch_delete_sheets` - Delete multiple sheets in a single operation
  - `sheets_batch_format_cells` - Format multiple cell ranges in a single operation
- **Chart management**:
  - `sheets_create_chart` - Create charts (COLUMN, BAR, LINE, AREA, PIE, SCATTER, COMBO, HISTOGRAM, CANDLESTICK, WATERFALL)
  - `sheets_update_chart` - Update existing charts (position, type, title, series, etc.)
  - `sheets_delete_chart` - Delete charts from spreadsheets

### Changed
- Refactored validators to use generic validation system (`createRangeValidator`, `createSheetValidator`)
- Updated all type definitions to use shared types from `common.ts`
- Standardized error messages across all validators
- Improved response formatting consistency using helper functions

### Fixed
- Eliminated type definition redundancies between `types/tools.ts` and `types/sheets.ts`
- Removed duplicate validation logic across validator functions
- Fixed inconsistent error message formatting

## [1.0.0] - 2025-01-27

### Initial Release
- Google Sheets MCP server implementation
- Support for all major Google Sheets operations:
  - Reading and writing values
  - Batch operations
  - Sheet management (create, delete, duplicate)
  - Cell formatting
  - Conditional formatting
  - Merging cells
- Comprehensive test suite
- Full TypeScript support
- Error handling and validation