import { describe, it, expect } from 'vitest';
import { handleError } from '../../../src/utils/error-handler';

describe('handleError isError flag', () => {
  it.each([{ code: 401 }, { code: 403 }, { code: 404 }, { code: 429 }, { code: 400 }])(
    'marks an API error %o as a tool error',
    (error) => {
      expect(handleError(error).isError).toBe(true);
    }
  );

  it('marks validation and unknown errors as tool errors', () => {
    expect(handleError(new Error('Rows must be a positive number')).isError).toBe(true);
    expect(handleError(undefined).isError).toBe(true);
  });
});
