import { describe, expect, it } from 'vitest';
import { unwrapDbError } from './dbName';

describe('unwrapDbError', () => {
  it('shows the real SQLite error instead of the finalizeAsync wrapper', () => {
    const e = new Error("Call to function 'NativeStatement.finalizeAsync' has been rejected.\n→ Caused by: Error code : CHECK constraint failed: credit_paise>=0");
    expect(unwrapDbError(e).message).toBe('CHECK constraint failed: credit_paise>=0');
  });
  it('leaves other errors alone', () => { const e = new Error('Select a party'); expect(unwrapDbError(e)).toBe(e); });
});
