import assert from 'node:assert/strict';
import { test } from 'node:test';
import { devicesLabel, formatTime, modeFor } from './state.js';

test('режим капсулы', () => {
  assert.equal(modeFor({ hover: false, alert: false, active: false }), 'idle');
  assert.equal(modeFor({ hover: false, alert: false, active: true }), 'compact');
  assert.equal(modeFor({ hover: true, alert: false, active: false }), 'expanded');
  assert.equal(modeFor({ hover: false, alert: true, active: false }), 'expanded');
});

test('формат времени', () => {
  assert.equal(formatTime(300_000), '5:00');
  assert.equal(formatTime(59_001), '1:00');
  assert.equal(formatTime(1), '0:01');
  assert.equal(formatTime(-500), '0:00');
});

test('подпись микрофона и камеры', () => {
  assert.equal(devicesLabel('', ''), '');
  assert.equal(devicesLabel('Zoom', ''), 'Микрофон: Zoom');
  assert.equal(devicesLabel('Zoom', 'Zoom'), 'Микрофон и камера: Zoom');
  assert.equal(devicesLabel('Zoom', 'OBS'), 'Микрофон: Zoom, камера: OBS');
});
