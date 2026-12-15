import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatShortPlanDate,
  resolveNearestSessionMeta,
} from '../../src/modules/lesson-reader/models/lessonReader.model.js';

test('FB-20261215-01: formatShortPlanDate normalizes DD/MM/YYYY and YYYY-MM-DD', () => {
  assert.equal(formatShortPlanDate('15/12/2026'), '15/12');
  assert.equal(formatShortPlanDate('5/1/2026'), '05/01');
  assert.equal(formatShortPlanDate('2026-12-15'), '15/12');
  assert.equal(formatShortPlanDate(''), '');
});

test('FB-20261215-01: resolveNearestSessionMeta prioritizes today session over past and future', () => {
  const plans = [
    { sessionIndex: 1, date: '17/11/2026' },
    { sessionIndex: 12, date: '12/12/2026' },
    { sessionIndex: 13, date: '15/12/2026' },
    { sessionIndex: 14, date: '17/12/2026' },
  ];
  const nowMs = Date.parse('2026-12-15T13:00:00Z'); // 20:00 VN on 15/12/2026
  const meta = resolveNearestSessionMeta(plans, nowMs);
  assert.equal(meta.nearestSessionIndex, 13);
  assert.equal(meta.nearestDateShort, '15/12');
  assert.equal(meta.nearestState, 'today');
  assert.equal(meta.stateBySessionIndex[12], 'past');
  assert.equal(meta.stateBySessionIndex[13], 'today');
  assert.equal(meta.stateBySessionIndex[14], 'upcoming');
});

test('FB-20261215-01: resolveNearestSessionMeta picks earliest upcoming when no today session exists', () => {
  const plans = [
    { sessionIndex: 1, date: '2026-12-07' },
    { sessionIndex: 4, date: '2026-12-14' },
    { sessionIndex: 5, date: '2026-12-16' },
    { sessionIndex: 6, date: '2026-12-18' },
  ];
  const nowMs = Date.parse('2026-12-15T10:00:00Z'); // 17:00 VN on 15/12/2026
  const meta = resolveNearestSessionMeta(plans, nowMs);
  assert.equal(meta.nearestSessionIndex, 5);
  assert.equal(meta.nearestDateShort, '16/12');
  assert.equal(meta.nearestState, 'upcoming');
});

test('FB-20261215-01: resolveNearestSessionMeta falls back to latest past session if all READY plans are past', () => {
  const plans = [
    { sessionIndex: 1, date: '17/11/2026' },
    { sessionIndex: 5, date: '26/11/2026' },
    { sessionIndex: 3, date: '21/11/2026' },
  ];
  const nowMs = Date.parse('2026-12-15T10:00:00Z');
  const meta = resolveNearestSessionMeta(plans, nowMs);
  assert.equal(meta.nearestSessionIndex, 5);
  assert.equal(meta.nearestDateShort, '26/11');
  assert.equal(meta.nearestState, 'past');
});
