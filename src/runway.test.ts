import test from 'node:test';
import assert from 'node:assert/strict';
import { NATIVE_CATALOG, validateCatalog } from './catalog.js';
import {
  RING_FEEL,
  buildShortlistText,
  computeClassicPose,
  computeFrameHeight,
  computeRingPose,
  computeStageMetrics,
  formatMoneyUSD,
  resolveVariantSelection,
  sanitizeStoredEntries,
  shortestDelta,
  stepClassicBody,
  stepRingSpring,
} from './runway-math.js';

test('catalog validates all 8 products and 41 variants with absolute URLs', () => {
  const byVariant = validateCatalog(NATIVE_CATALOG);
  assert.equal(NATIVE_CATALOG.looks.length, 6);
  assert.equal(NATIVE_CATALOG.items.length, 8);
  assert.equal(byVariant.size, 3 * 7 + 5 * 4);

  for (const item of NATIVE_CATALOG.items) {
    assert.ok(item.image.startsWith('https://reel-ref-try-the-look.vercel.app/assets/'));
    assert.ok(item.url.startsWith('https://nike-makknzjs.myshopify.com/products/'));
  }

  assert.throws(() => validateCatalog({ items: [{ id: '', name: 'Bad', price: -1, variants: [] }] }), /unavailable/);
});

test('desktop ring poses match exact specification table (slots 0 through 5)', () => {
  const W = 1000;
  const H = 600;
  const base = {
    cur: 0,
    bodyCount: 12,
    stageW: W,
    stageH: H,
    isMobile: false,
    fs: 1.08,
    still: false,
    blurEnabled: true,
  };

  const s0 = computeRingPose({ ...base, bodyIndex: 0 });
  assert.ok(Math.abs(s0.scale - 1.08) < 0.001);
  assert.ok(Math.abs(s0.x - 500) < 0.5);
  assert.equal(s0.blur, 0);
  assert.equal(s0.opacity, 1);
  assert.equal(s0.z, 1080);

  const s0Still = computeRingPose({ ...base, bodyIndex: 0, still: true });
  assert.equal(s0Still.opacity, 0);

  const s1 = computeRingPose({ ...base, bodyIndex: 1 });
  assert.ok(Math.abs(s1.scale - 0.952) < 0.002);
  assert.ok(Math.abs(s1.x - 795) < 2);
  assert.ok(Math.abs(s1.blur - 1.8) < 0.01);
  assert.equal(s1.opacity, 1);
  assert.equal(s1.z, 952);

  const sNeg1 = computeRingPose({ ...base, bodyIndex: 11 });
  assert.ok(Math.abs(sNeg1.x - 205) < 2);
  assert.ok(Math.abs(sNeg1.blur - 1.8) < 0.01);

  const s2 = computeRingPose({ ...base, bodyIndex: 2 });
  assert.ok(Math.abs(s2.scale - 0.842) < 0.002);
  assert.ok(Math.abs(s2.x - 952) < 2);
  assert.ok(Math.abs(s2.blur - 3.8) < 0.01);
  assert.equal(s2.z, 842);

  const s3 = computeRingPose({ ...base, bodyIndex: 3 });
  assert.ok(Math.abs(s3.scale - 0.727) < 0.002);
  assert.ok(Math.abs(s3.blur - 5.8) < 0.01);
  assert.equal(s3.z, 727);

  const s4 = computeRingPose({ ...base, bodyIndex: 4 });
  assert.ok(Math.abs(s4.scale - 0.64) < 0.002);
  assert.equal(s4.blur, 6.5);
  assert.ok(Math.abs(s4.opacity - 0.167) < 0.01);
  assert.equal(s4.z, 640);

  const s5 = computeRingPose({ ...base, bodyIndex: 5 });
  assert.equal(s5.opacity, 0);
});

test('mobile classic poses match exact specification table (k=0, 1, 2)', () => {
  const W = 390;

  const p0 = computeClassicPose({
    state: { x: 0, v: 0, g: 0, goal: 0, trip: false, from: 0 },
    stageW: W,
    isMobile: true,
    still: true,
    blurEnabled: true,
  });
  assert.ok(Math.abs(p0.x - 0.3 * W) < 0.1);
  assert.equal(p0.scale, 1);
  assert.equal(p0.opacity, 0);

  const p1 = computeClassicPose({
    state: { x: 1, v: 0, g: 1, goal: 1, trip: false, from: 1 },
    stageW: W,
    isMobile: true,
    still: true,
    blurEnabled: true,
  });
  assert.ok(Math.abs(p1.x - 0.62 * W) < 0.1);
  assert.equal(p1.bottom, 44);
  assert.ok(Math.abs(p1.scale - 0.76) < 0.001);
  assert.ok(Math.abs(p1.opacity - 0.87) < 0.001);
  assert.ok(Math.abs(p1.blur - 0.9) < 0.001);

  const p2 = computeClassicPose({
    state: { x: 2, v: 0, g: 2, goal: 2, trip: false, from: 2 },
    stageW: W,
    isMobile: true,
    still: true,
    blurEnabled: true,
  });
  assert.ok(Math.abs(p2.x - 0.94 * W) < 0.1);
  assert.equal(p2.bottom, 66);
  assert.ok(Math.abs(p2.scale - 0.5776) < 0.001);
  assert.ok(Math.abs(p2.opacity - 0.74) < 0.001);
  assert.ok(Math.abs(p2.blur - 1.8) < 0.001);
});

test('frame height, stage metrics, shortestDelta, and critically damped spring', () => {
  assert.equal(
    computeFrameHeight({
      isMobile: false,
      innerHeight: 900,
      headerHeight: 88,
      fit: true,
      heightMode: 'original',
      heightVh: 100,
      mHeightMode: 'custom',
      mHeightVh: 109,
      latchedVh: 900,
    }),
    812,
  );

  assert.equal(
    computeFrameHeight({
      isMobile: true,
      innerHeight: 844,
      headerHeight: 68,
      fit: true,
      heightMode: 'original',
      heightVh: 100,
      mHeightMode: 'custom',
      mHeightVh: 109,
      latchedVh: 844,
    }),
    Math.round(844 * 1.09),
  );

  const metrics = computeStageMetrics({
    stageW: 1060,
    stageH: 600,
    isMobile: false,
    mode: 'ring',
  });
  assert.equal(metrics.fs, 1.08);
  assert.equal(metrics.hx, 530);
  assert.equal(metrics.hy, 34);
  assert.equal(metrics.modelH, Math.round((600 - 34 - 18) / 1.08));

  assert.equal(shortestDelta(0, 5, 6), -1);
  assert.equal(shortestDelta(5, 0, 6), 1);
  assert.equal(shortestDelta(0, 3, 6), 3);

  let state = { cur: -1.15, vel: 0, settled: false };
  for (let i = 0; i < 300 && !state.settled; i += 1) {
    state = stepRingSpring({
      cur: state.cur,
      vel: state.vel,
      target: 0,
      dt: 1 / 60,
      K: RING_FEEL.balanced.K,
      C: RING_FEEL.balanced.C,
      reducedMotion: false,
    });
  }
  assert.equal(state.settled, true);
  assert.equal(state.cur, 0);

  const classicSnap = stepClassicBody({
    state: { x: 2, v: 0, g: 2, goal: 2, trip: false, from: 2 },
    goal: 1,
    bodyCount: 12,
    dt: 1 / 60,
    dragging: false,
    K: RING_FEEL.balanced.K,
    C: RING_FEEL.balanced.C,
    lag: RING_FEEL.balanced.lag,
    reducedMotion: true,
  });
  assert.equal(classicSnap.settled, true);
  assert.equal(classicSnap.x, 1);
});

test('variant resolution, storage sanitization, money format, and shortlist export', () => {
  const byVariant = validateCatalog(NATIVE_CATALOG);
  const shoe = NATIVE_CATALOG.items[0];
  const resolved = resolveVariantSelection(shoe.variants, ['42']);
  assert.equal(resolved.available, true);
  assert.equal(resolved.match?.id, 57015167090993);
  assert.equal(resolved.isValueAvailable(0, '46'), true);
  assert.equal(resolved.isValueAvailable(0, '99'), false);

  assert.equal(formatMoneyUSD(149), '$149.00');
  assert.equal(formatMoneyUSD(547), '$547.00');

  const clean = sanitizeStoredEntries([
    { id: 57015167090993, quantity: 2 },
    { id: 123, quantity: 0 },
    { id: 456, quantity: 25 },
    { id: 1.5, quantity: 1 },
  ]);
  assert.deepEqual(clean, [{ id: 57015167090993, quantity: 2 }]);

  const text = buildShortlistText(clean, byVariant);
  assert.ok(text.includes('RUNWAY — STYLING SHORTLIST'));
  assert.ok(text.includes('Air Jordan 12 Retro · Size 42 · Quantity 2'));
  assert.ok(text.includes('https://nike-makknzjs.myshopify.com/products/tatum-5-orbit-copy'));
});
