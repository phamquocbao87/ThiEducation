import test from 'node:test';
import assert from 'node:assert/strict';
import {
  findClassSession,
  generateClassHolidayDates,
  generateClassSessionDates,
  getClassHolidayMatch,
  isClassHolidayDate,
  resolveEffectiveLessonPlanDate,
  resolveLessonPlanSessionStartMs,
  syncAutoLessonPlanDatesForClass,
} from '../../src/shared/utils/classSessionUtils.js';

test('BG-20261215-01: getClassHolidayMatch parses Christmas Break (Dec 24 - 25), annual DD/MM, ranges & exact dates', () => {
  const cls = {
    holidays: [
      'Tết Dương Lịch (01/01)',
      'Christmas Break (Dec 24 - 25)',
      'Nghỉ lễ 30/4 - 01/5',
      'Nghỉ bù đặc biệt 18/12/2026',
    ],
  };

  assert.equal(isClassHolidayDate(cls, '2026-12-24'), true);
  assert.equal(isClassHolidayDate(cls, '2026-12-25'), true);
  assert.equal(getClassHolidayMatch(cls, '25/12/2026')?.label, 'Christmas Break (Dec 24 - 25)');
  assert.equal(isClassHolidayDate(cls, '2026-12-23'), false);
  assert.equal(isClassHolidayDate(cls, '2026-12-26'), false);

  assert.equal(isClassHolidayDate(cls, '2027-01-01'), true);
  assert.equal(isClassHolidayDate(cls, '2027-04-30'), true);
  assert.equal(isClassHolidayDate(cls, '2027-05-01'), true);
  assert.equal(isClassHolidayDate(cls, '2027-05-02'), false);

  assert.equal(isClassHolidayDate(cls, '2026-12-18'), true);
  assert.equal(isClassHolidayDate(cls, '2027-12-18'), false);
});

test('BG-20261215-01: generateClassSessionDates skips Dec 25 for LH007 (Mon/Wed/Fri) and shifts Session 9 to Dec 28', () => {
  const lh007 = {
    id: 'LH007',
    startDate: '07/12/2026',
    totalSessions: 12,
    schedule: 'Mon, Wed, Fri (7:20 - 9:20pm)',
    scheduleData: {
      days: [1, 3, 5],
      startTime: '19:20',
      endTime: '21:20',
      baseTimezoneOffset: 7,
      holidays: ['Tết Dương Lịch (01/01)', 'Christmas Break (Dec 24 - 25)'],
    },
  };

  const sessions = generateClassSessionDates(lh007, 12, true);
  assert.equal(sessions.length, 12);
  const dates = sessions.map((s) => s.date);
  assert.equal(dates.includes('25/12/2026'), false, 'Dec 25 Christmas holiday must be skipped!');
  assert.equal(dates.includes('01/01/2027'), false, 'Jan 1 New Year holiday must be skipped!');
  assert.equal(sessions[7].date, '23/12/2026'); // Session 8 = Wed 23/12
  assert.equal(sessions[8].date, '28/12/2026'); // Session 9 = Mon 28/12 (shifted over Fri 25/12!)
  assert.equal(sessions[9].date, '30/12/2026'); // Session 10 = Wed 30/12
  assert.equal(sessions[10].date, '04/01/2027'); // Session 11 = Mon 04/01 (shifted over Fri 01/01!)
});

test('BG-20261215-01: generateClassSessionDates skips Dec 24 for LH002 (Tue/Thu/Sat)', () => {
  const lh002 = {
    id: 'LH002',
    startDate: '17/11/2026',
    totalSessions: 20,
    schedule: 'Tue, Thu, Sat (7:20 - 9:20pm)',
    holidays: ['Christmas Break (Dec 24 - 25)'],
  };
  const sessions = generateClassSessionDates(lh002, 20, true);
  const dates = sessions.map((s) => s.date);
  assert.equal(dates.includes('24/12/2026'), false, 'Dec 24 Christmas holiday must be skipped for LH002!');
  assert.equal(dates.includes('22/12/2026'), true);
  assert.equal(dates.includes('26/12/2026'), true);
});

test('BG-20261215-01: findClassSession skips Dec 25 holiday and returns Dec 28 as next session', () => {
  const lh007 = {
    id: 'LH007',
    startDate: '07/12/2026',
    schedule: 'Mon, Wed, Fri (19:20 - 21:20)',
    scheduleData: {
      days: [1, 3, 5],
      startTime: '19:20',
      endTime: '21:20',
      baseTimezoneOffset: 7,
      holidays: ['Christmas Break (Dec 24 - 25)'],
    },
  };
  // Morning of Dec 25, 2026 (10:00 VN = 03:00 UTC)
  const dec25MorningMs = Date.parse('2026-12-25T03:00:00Z');
  const next = findClassSession(lh007, dec25MorningMs);
  assert.ok(next, 'Should find next non-holiday session');
  const vnDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(next.start);
  assert.equal(vnDate, '2026-12-28', 'Next session on Dec 25 morning must skip Dec 25 and land on Dec 28!');
});

test('FB-20261217-01: generateClassHolidayDates interleaves Off: 16/12/2026 between Session 13 and Session 14 for WP02 (LH004)', () => {
  const wp02 = {
    id: 'LH004',
    startDate: '16/11/2026',
    totalSessions: 12,
    schedule: 'Mon, Wed, Fri (7:20 - 9:20pm)',
    scheduleData: {
      days: [1, 3, 5],
      startTime: '19:20',
      endTime: '21:20',
      baseTimezoneOffset: 7,
      holidays: [
        'Tết Dương Lịch (01/01)',
        'Christmas Break (Dec 24 - 25)',
        'Off: 16/12/2026',
      ],
    },
    holidays: [
      'Tết Dương Lịch (01/01)',
      'Christmas Break (Dec 24 - 25)',
      'Off: 16/12/2026',
    ],
    lessonPlans: {
      14: {
        sessionIndex: 14,
        date: '16/12/2026',
        isManualDate: false,
        status: 'READY',
        lessonTitle: 'Unit 1 Week 2 Lesson 7',
      },
      15: {
        sessionIndex: 15,
        date: '21/12/2026',
        isManualDate: false,
        status: 'READY',
      },
    },
  };

  const holidayDates = generateClassHolidayDates(wp02, 19, true);
  const off1612 = holidayDates.find((h) => h.isoDate === '2026-12-16');
  assert.ok(off1612, 'Must detect 2026-12-16 holiday marker');
  assert.equal(off1612.afterSessionIndex, 13);
  assert.equal(off1612.nextSessionIndex, 14);
  assert.equal(off1612.holidayLabel, 'Off: 16/12/2026');

  const xmas2512 = holidayDates.find((h) => h.isoDate === '2026-12-25');
  assert.ok(xmas2512, 'Must detect 2026-12-25 Christmas marker');
  assert.equal(xmas2512.afterSessionIndex, 16);
  assert.equal(xmas2512.nextSessionIndex, 17);

  // Auto-dated Session 14 shifts from stale 16/12/2026 -> 18/12/2026
  const sessions = generateClassSessionDates(wp02, 19, true);
  const sched14 = sessions.find((s) => s.sessionIndex === 14);
  assert.equal(sched14.date, '18/12/2026');
  assert.equal(resolveEffectiveLessonPlanDate(wp02, wp02.lessonPlans[14], sched14), '18/12/2026');
  assert.equal(resolveEffectiveLessonPlanDate(wp02, wp02.lessonPlans[14]), '18/12/2026');

  // Manual-dated plan keeps its explicit date
  const manualPlan = { ...wp02.lessonPlans[14], isManualDate: true };
  assert.equal(resolveEffectiveLessonPlanDate(wp02, manualPlan, sched14), '16/12/2026');

  // resolveLessonPlanSessionStartMs shifts stale holiday date to 18/12/2026 19:20 VN
  const startMs = resolveLessonPlanSessionStartMs(wp02, wp02.lessonPlans[14]);
  const resolvedVnDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(startMs);
  assert.equal(resolvedVnDate, '2026-12-18');

  // syncAutoLessonPlanDatesForClass updates stale non-manual date cleanly
  const syncedPlans = syncAutoLessonPlanDatesForClass(wp02);
  assert.equal(syncedPlans[14].date, '18/12/2026');
  assert.equal(syncedPlans[14].lessonTitle, 'Unit 1 Week 2 Lesson 7');
  assert.equal(syncedPlans[15].date, '21/12/2026');
});
