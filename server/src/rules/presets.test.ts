import assert from 'node:assert/strict';
import test from 'node:test';
import { buildPresetCatalog } from './presets.js';

test('buildPresetCatalog includes all curated thematic sections with zero redundant "Likes" suffix', () => {
  const catalog = buildPresetCatalog([]);
  assert.ok(catalog.length >= 140, `Expected 140+ presets, got ${catalog.length}`);

  const routines = catalog.filter((p) => p.section === 'routines');
  const places = catalog.filter((p) => p.section === 'places');
  const scenarios = catalog.filter((p) => p.section === 'scenarios');
  const vibes = catalog.filter((p) => p.section === 'vibes');

  assert.equal(routines.length, 10);
  assert.equal(places.length, 10);
  assert.equal(scenarios.length, 10);
  assert.equal(vibes.length, 12);

  // Verify no redundant "Likes" suffix on preset names
  const withLikesSuffix = catalog.filter((p) => /\bLikes\b$/i.test(p.name));
  assert.deepEqual(
    withLikesSuffix.map((p) => p.name),
    []
  );
});
