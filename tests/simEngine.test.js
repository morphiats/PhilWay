import test from 'node:test';
import assert from 'node:assert/strict';
import { SEPTA_CORRIDORS, INITIAL_TRAINS } from '../src/data/septaLines.js';
import { buildPolylineIndex, samplePolyline, initialSnapshot, createSimEngine } from '../src/lib/simEngine.js';

test('all route geometries and demo checkpoints are valid', () => {
  for (const corridor of SEPTA_CORRIDORS) {
    assert.ok(corridor.coords.length >= 2);
    assert.equal(corridor.coords.length, corridor.stops.length);
    for (const [lng, lat] of corridor.coords) {
      assert.ok(Number.isFinite(lng) && lng >= -180 && lng <= 180);
      assert.ok(Number.isFinite(lat) && lat >= -90 && lat <= 90);
    }
    const index = buildPolylineIndex(corridor.coords);
    assert.ok(index.totalMeters > 0);
    assert.deepEqual(samplePolyline(index, 0).coords, corridor.coords[0]);
    const end = samplePolyline(index, 1).coords;
    assert.ok(end.every((n, i) => Math.abs(n - corridor.coords.at(-1)[i]) < 1e-8));
  }
});

test('initial snapshots contain six selectable, labelled trains', () => {
  const snapshot = initialSnapshot(INITIAL_TRAINS);
  assert.equal(snapshot.length, 6);
  assert.equal(new Set(snapshot.map((t) => t.id)).size, 6);
  for (const train of snapshot) {
    assert.ok(train.coords.every(Number.isFinite));
    assert.ok(train.dest && train.nextStop && Number.isFinite(train.bearing));
    assert.deepEqual(train.trail, []);
  }
});

test('simulation moves, pauses, respects speed and cleans up its frame loop', () => {
  const originalRAF = globalThis.requestAnimationFrame;
  const originalCancel = globalThis.cancelAnimationFrame;
  const pending = new Map();
  let nextId = 0;
  let now = 0;
  globalThis.requestAnimationFrame = (cb) => { pending.set(++nextId, cb); return nextId; };
  globalThis.cancelAnimationFrame = (id) => pending.delete(id);
  const frame = (delta) => {
    now += delta;
    const callbacks = [...pending.values()];
    pending.clear();
    callbacks.forEach((cb) => cb(now));
  };
  let latest;
  const engine = createSimEngine({ trains: INITIAL_TRAINS, onFrame: (snapshot) => { latest = snapshot; } });
  try {
    engine.start();
    engine.start();
    assert.equal(pending.size, 1);
    assert.equal(latest.length, INITIAL_TRAINS.length);
    frame(50);
    const first = latest[0].progress;
    frame(50);
    const change = latest[0].progress - first;
    assert.ok(change > 0);
    engine.setPaused(true);
    const pausedAt = latest[0].progress;
    frame(50);
    assert.equal(latest[0].progress, pausedAt);
    engine.setSpeedMultiplier(4);
    engine.setPaused(false);
    frame(50);
    frame(50);
    assert.ok(Math.abs((latest[0].progress - pausedAt) / change - 4) < 0.001);
    engine.stop();
    assert.equal(pending.size, 0);
  } finally {
    engine.stop();
    globalThis.requestAnimationFrame = originalRAF;
    globalThis.cancelAnimationFrame = originalCancel;
  }
});
