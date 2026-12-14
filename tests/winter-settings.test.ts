import assert from 'node:assert/strict';
import {inSeason} from '../src/winter-settings.ts';

for (const [stamp,active] of [
  ['2026-11-30T14:59:59Z', false],
  ['2026-11-30T15:00:00Z', true],
  ['2026-12-13T07:00:00Z', true],
  ['2027-01-01T00:00:00Z', true],
  ['2027-02-28T14:59:59Z', true],
  ['2027-02-28T15:00:00Z', false],
  ['2028-02-29T14:59:59Z', true],
  ['2028-02-29T15:00:00Z', false],
  ['2028-07-10T12:00:00Z', false],
] as const) {
  assert.equal(inSeason(new Date(stamp)), active);
}
console.log('PASS: automatic winter background at Seoul date boundaries, including leap years');
