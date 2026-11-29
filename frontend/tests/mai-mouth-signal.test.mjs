import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (error) {
      if (error.code !== 'ERR_MODULE_NOT_FOUND' || !specifier.startsWith('.')) throw error;
      return next(`${specifier}.ts`, context);
    }
  }
});

const {
  rmsFromSamples,
  mouthOpenFromRms,
  smoothMouth
} = await import('../src/services/maiMouthSignal.ts');

test('rmsFromSamples measures a full-scale sine and silence correctly', () => {
  const n = 1024;
  const sine = new Float32Array(n);
  for (let i = 0; i < n; i++) sine[i] = Math.sin((2 * Math.PI * i) / n);
  // RMS of a unit-amplitude sine is 1/sqrt(2).
  assert.ok(Math.abs(rmsFromSamples(sine) - Math.SQRT1_2) < 1e-6);

  const silence = new Float32Array(n);
  assert.equal(rmsFromSamples(silence), 0);

  // startIndex/length window is respected.
  const mixed = new Float32Array([0, 0, 1, -1, 0, 0]);
  assert.equal(rmsFromSamples(mixed, 2, 2), 1);
  assert.equal(rmsFromSamples(mixed, 0, 2), 0);
});

test('mouthOpenFromRms subtracts the silence floor, applies gain, clamps to [0,1]', () => {
  const opts = { silenceFloor: 0.02, gain: 2.2 };
  // Below/at the floor is closed.
  assert.equal(mouthOpenFromRms(0, opts), 0);
  assert.equal(mouthOpenFromRms(0.02, opts), 0);
  // Just above the floor opens proportionally.
  const just = mouthOpenFromRms(0.05, opts);
  assert.ok(just > 0 && just < 1, `expected partial open, got ${just}`);
  assert.ok(Math.abs(just - (0.05 - 0.02) * 2.2) < 1e-9);
  // Loud signal clamps to 1.
  assert.equal(mouthOpenFromRms(1, opts), 1);
  // Non-finite is treated as silence.
  assert.equal(mouthOpenFromRms(Number.NaN, opts), 0);
});

test('smoothMouth eases toward the target and stays within [0,1]', () => {
  // No smoothing jumps straight to target.
  assert.equal(smoothMouth(0, 1, 0), 1);
  // Full smoothing barely moves.
  assert.equal(smoothMouth(0, 1, 1), 0);
  // Half smoothing is halfway on the first step.
  assert.equal(smoothMouth(0, 1, 0.5), 0.5);
  // Converges toward 1 over repeated steps and never exceeds bounds.
  let v = 0;
  for (let i = 0; i < 60; i++) v = smoothMouth(v, 1, 0.35);
  assert.ok(v > 0.99 && v <= 1, `expected convergence to 1, got ${v}`);
  // Release toward 0 also stays bounded.
  let r = 1;
  for (let i = 0; i < 60; i++) r = smoothMouth(r, 0, 0.35);
  assert.ok(r >= 0 && r < 0.01, `expected release to 0, got ${r}`);
});

test('mouth returns to neutral (0) when the target is silence', () => {
  // A silent frame maps to 0 and smoothing pulls an open mouth closed.
  const target = mouthOpenFromRms(0, {});
  assert.equal(target, 0);
  assert.equal(smoothMouth(0.8, target, 0.5), 0.4);
});