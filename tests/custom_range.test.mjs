import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PROFILE_ID,
  getSeatRange,
  listRangeProfiles,
  getActiveProfileId,
  setActiveProfileId,
  saveNamedRangeProfile,
  deleteRangeProfile,
  exportProfileJson,
  importProfileJson,
  resetCustomProfilesForTest
} from '../src/data/preflop_tables.mjs';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k)
  };
}

test('Default Profile Protection: default remains immutable and selectable anytime', () => {
  const storage = createMemoryStorage();
  resetCustomProfilesForTest(storage);

  assert.equal(getActiveProfileId(), DEFAULT_PROFILE_ID);
  const profiles = listRangeProfiles();
  assert.equal(profiles.length, 1);
  assert.equal(profiles[0].id, DEFAULT_PROFILE_ID);

  const defaultUtg = getSeatRange('UTG', 'OR');
  assert.equal(defaultUtg.includes('AA'), true);
  assert.equal(defaultUtg.includes('72o'), false);

  // Attempting to delete default must fail safely
  assert.equal(deleteRangeProfile(DEFAULT_PROFILE_ID, storage), false);
  assert.equal(listRangeProfiles().length, 1);
});

test('Named Custom Profiles: Save multiple aliases, switch active profile, and persist', () => {
  const storage = createMemoryStorage();
  resetCustomProfilesForTest(storage);

  // Save custom profile 1: Tight UTG (AA, KK only)
  const tightId = saveNamedRangeProfile(
    'Tight_UTG',
    { OR: { UTG: ['AA', 'KK'] }, DEF: {} },
    storage
  );
  assert.equal(getActiveProfileId(), tightId);
  assert.deepEqual([...getSeatRange('UTG', 'OR')], ['AA', 'KK']);
  // Unmodified seat falls back cleanly to default range
  assert.equal(getSeatRange('BTN', 'OR').includes('AKs'), true);

  // Save custom profile 2: Loose UTG (includes 72o)
  const looseId = saveNamedRangeProfile(
    'Loose_Table',
    { OR: { UTG: ['AA', '72o'] }, DEF: {} },
    storage
  );
  assert.equal(getActiveProfileId(), looseId);
  assert.deepEqual([...getSeatRange('UTG', 'OR')], ['AA', '72o']);

  // Switch back to Tight_UTG
  setActiveProfileId(tightId, storage);
  assert.deepEqual([...getSeatRange('UTG', 'OR')], ['AA', 'KK']);

  // Switch back to default
  setActiveProfileId(DEFAULT_PROFILE_ID, storage);
  assert.equal(getSeatRange('UTG', 'OR').includes('66'), true);
  assert.equal(getSeatRange('UTG', 'OR').includes('72o'), false);

  // Delete Tight_UTG and verify list count
  assert.equal(deleteRangeProfile(tightId, storage), true);
  assert.equal(listRangeProfiles().length, 2);
});

test('JSON Export & Import: Round-trip preservation under a new alias', () => {
  const storage = createMemoryStorage();
  resetCustomProfilesForTest(storage);

  const srcId = saveNamedRangeProfile(
    'JOPT_Main_Day2',
    {
      OR: { UTG: ['QQ+', 'AKs', 'AKo'] },
      DEF: { BB: ['22+', 'A2s+', 'K9s+'] }
    },
    storage
  );

  const jsonText = exportProfileJson(srcId);
  const parsed = JSON.parse(jsonText);
  assert.equal(parsed.name, 'JOPT_Main_Day2');
  assert.deepEqual(parsed.OR.UTG, ['QQ+', 'AKs', 'AKo']);

  const importedId = importProfileJson(jsonText, 'JOPT_Imported_Copy', storage);
  assert.notEqual(importedId, srcId);
  assert.equal(getActiveProfileId(), importedId);
  assert.deepEqual([...getSeatRange('UTG', 'OR')], ['QQ', 'KK', 'AA', 'AKs', 'AKo']);
  assert.equal(getSeatRange('BB', 'DEF').includes('22'), true);
  assert.equal(getSeatRange('BB', 'DEF').includes('K9s'), true);
});
