// Guards the balancing goals of the first, six-day season.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runPlayer } from '../../tools/simulate.js';

const results = Object.fromEntries(['light', 'medium', 'heavy'].map((t) => [t, runPlayer(t)]));

test('daily players reach the late content within the first season', () => {
  assert.ok(results.heavy.milestones['workshop:suitcase'] <= 5.5, 'heavy reaches the suitcase');
  assert.ok(results.medium.milestones['workshop:suitcase'] <= 6.5, 'medium reaches the suitcase');
  assert.ok(results.medium.research >= 15, 'medium finishes most of the lab');
  assert.ok(results.medium.wardrobe >= 8, 'medium owns a good part of the wardrobe');
});

test('light players still progress', () => {
  assert.ok(results.light.milestones['workshop:console'] <= 6.5);
  assert.ok(results.light.research >= 10);
});

test('active play is clearly faster', () => {
  assert.ok(results.heavy.stars > results.light.stars * 2.5);
  assert.ok(results.medium.stars > results.light.stars * 1.8);
});
