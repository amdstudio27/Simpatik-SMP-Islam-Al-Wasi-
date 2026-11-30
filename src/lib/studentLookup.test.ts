import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeStudentNisn } from './studentLookup';

test('normalizeStudentNisn trims but preserves leading zeros', () => {
  assert.equal(normalizeStudentNisn(' 0012345678 '), '0012345678');
  assert.equal(normalizeStudentNisn('12345'), '12345');
  assert.equal(normalizeStudentNisn(''), '');
  assert.equal(normalizeStudentNisn(null as unknown as string), '');
});
