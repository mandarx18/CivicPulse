import test from 'node:test';
import assert from 'node:assert/strict';
import { distanceMeters, priorityScore } from '../src/lib/geo.js';

test('distance is zero for identical coordinates', () => {
  assert.equal(distanceMeters(18.5204, 73.8567, 18.5204, 73.8567), 0);
});

test('nearby points are within duplicate threshold', () => {
  assert.ok(distanceMeters(18.5204, 73.8567, 18.5207, 73.8567) < 50);
});

test('distant points are outside duplicate threshold', () => {
  assert.ok(distanceMeters(18.5204, 73.8567, 18.5214, 73.8567) > 50);
});

test('priority score follows weighted formula and cap', () => {
  assert.equal(priorityScore(5, 10, new Date(Date.now() - 14 * 86_400_000)), 100);
  assert.equal(priorityScore(1, 1, new Date()), 11);
});

