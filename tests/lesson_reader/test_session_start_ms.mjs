import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveLessonPlanSessionStartMs } from '../../src/shared/utils/classSessionUtils.js';
import {
  evaluatePrepStatus,
  mergeReadingLogRecords,
  PREP_STATUS,
} from '../../src/modules/lesson-reader/models/lessonReader.model.js';

const mockClassLH002 = {
  id: 'LH002',
  name: 'WP03 G5 Ms. Maj/357 7:20-9:20 pm',
  startDate: '17/11/2026',
  totalSessions: 12,
  schedule: 'Tue, Thu, Sat (19:20 - 21:20)',
  scheduleData: {
    days: [2, 4, 6],
    startTime: '19:20',
    endTime: '21:20',
    baseTimezoneOffset: 7,
  },
};

test('BG-20261205-01: Reading future Session 10 (2026-12-04) during Session 8 live window (2026-12-01 19:24 VN) resolves 2026-12-04T12:20:00Z and awards 100% PREPARED', () => {
  const session10Plan = {
    sessionIndex: 10,
    date: '2026-12-04',
    objectives: new Array(14).fill('Objective'),
  };

  // Haide opened Session 10 at 2026-12-01T12:24:57.416Z (19:24:57 VN on Dec 1 — 4m57s into Session 8!)
  const haideOpenMs = Date.parse('2026-12-01T12:24:57.416Z');
  const resolvedStartMs = resolveLessonPlanSessionStartMs(mockClassLH002, session10Plan, {
    now: haideOpenMs,
  });

  // Must match 2026-12-04 19:20 UTC+7 === 2026-12-04T12:20:00.000Z (NOT 2026-12-01T12:20:00.000Z!)
  assert.equal(new Date(resolvedStartMs).toISOString(), '2026-12-04T12:20:00.000Z');
  assert.equal(haideOpenMs <= resolvedStartMs, true, 'Early reading 3 days ahead must be BEFORE sessionStartMs');

  const isBeforeSession = haideOpenMs <= resolvedStartMs;
  const preClassActiveSeconds = isBeforeSession ? 241 : 0;
  const postClassActiveSeconds = isBeforeSession ? 0 : 241;

  const evalRes = evaluatePrepStatus({
    preClassActiveSeconds,
    postClassActiveSeconds,
    maxScrollPercent: 100,
    minRequiredSeconds: 112,
    materialsTotalCount: 3,
    materialsCompletedCount: 3,
    materialActiveSeconds: 428,
  });

  assert.equal(evalRes.prepStatus, PREP_STATUS.PREPARED);
  assert.equal(evalRes.prepScore, 100);
});

test('BG-20261205-01: Supports DD/MM/YYYY format, explicitDateOnly override of stale base.sessionStartMs, and post-class detection after true session start', () => {
  const planDmy = {
    sessionIndex: 11,
    date: '08/12/2026',
  };
  const explicitMs = resolveLessonPlanSessionStartMs(mockClassLH002, planDmy, {
    explicitDateOnly: true,
  });
  assert.equal(new Date(explicitMs).toISOString(), '2026-12-08T12:20:00.000Z');

  // Reading AFTER 2026-12-08 19:20 VN (e.g. 20:00 VN = 13:00Z) must be post-session
  const lateReadMs = Date.parse('2026-12-08T13:00:00.000Z');
  assert.equal(lateReadMs <= explicitMs, false);

  // Dateless plan returns null when explicitDateOnly=true, and resolves generated session schedule otherwise
  const datelessPlan = { sessionIndex: 2, date: '' };
  assert.equal(
    resolveLessonPlanSessionStartMs(mockClassLH002, datelessPlan, { explicitDateOnly: true }),
    null
  );
  const generatedMs = resolveLessonPlanSessionStartMs(mockClassLH002, datelessPlan);
  assert.equal(typeof generatedMs, 'number');
  assert.ok(generatedMs > 0);
});

test('BG-20261209-01: mergeReadingLogRecords preserves monotonic notesCount and questionsCount against stale local timer flushes', () => {
  const remoteBaseWithQa = {
    id: 'READ_LH007_S2_HV555',
    preClassActiveSeconds: 245,
    postClassActiveSeconds: 0,
    maxScrollPercent: 100,
    notesCount: 2,
    questionsCount: 2,
    materialLogs: {},
  };
  const staleLocalHeartbeat = {
    id: 'READ_LH007_S2_HV555',
    preClassActiveSeconds: 250,
    postClassActiveSeconds: 0,
    maxScrollPercent: 100,
    notesCount: 0,
    questionsCount: 0,
    materialLogs: {},
  };
  const merged = mergeReadingLogRecords(remoteBaseWithQa, staleLocalHeartbeat);
  assert.equal(merged.preClassActiveSeconds, 250);
  assert.equal(merged.notesCount, 2, 'notesCount must never be clobbered to 0 by stale local cache');
  assert.equal(merged.questionsCount, 2, 'questionsCount must never be clobbered to 0 by stale local cache');
});
