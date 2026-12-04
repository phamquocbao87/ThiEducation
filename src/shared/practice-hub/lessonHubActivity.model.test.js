import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLessonHubAssignmentId,
  buildLessonHubExerciseId,
  canManageLessonHubActivities,
  LESSON_HUB_USAGE_MODES,
  resolveLessonPlanHubActivities,
  sanitizeLessonHubActivities,
} from './lessonHubActivity.model.js';

test('Exactly 4 roles (admin, director, academic, teacher) can manage lesson Hub activities', () => {
  for (const allowed of ['admin', 'director', 'academic', 'teacher']) {
    assert.equal(canManageLessonHubActivities(allowed), true, `${allowed} should be allowed`);
  }
  for (const denied of ['lesson_planner', 'student', 'accountant', '', null]) {
    assert.equal(canManageLessonHubActivities(denied), false, `${denied} should be denied`);
  }
});

test('Deterministic exercise & assignment IDs prevent duplicates across repeated lesson plan saves', () => {
  const ex1 = buildLessonHubExerciseId('LH004', 3, 'LAK-G5-PUB-146');
  const ex2 = buildLessonHubExerciseId('LH004', 3, 'LAK-G5-PUB-146');
  const asg = buildLessonHubAssignmentId('LH004', 3, 'LAK-G5-PUB-146');
  assert.equal(ex1, 'ex_lp_LH004_S3_LAK-G5-PUB-146');
  assert.equal(ex1, ex2);
  assert.equal(asg, 'asg_lp_LH004_S3_LAK-G5-PUB-146');
});

test('sanitizeLessonHubActivities deduplicates, defaults usageMode to IN_CLASS, and strips undefined', () => {
  const cleaned = sanitizeLessonHubActivities([
    { lakSkillId: 'LAK-G5-GAME-01', title: 'Fun Factory', activityKind: 'GAME' },
    { lakSkillId: 'LAK-G5-GAME-01', title: 'Duplicate ignored' },
    { lakSkillId: 'LAK-G5-PUB-146', title: 'Complete subject', usageMode: 'HOMEWORK', itemCount: 12 },
  ]);
  assert.equal(cleaned.length, 2);
  assert.equal(cleaned[0].usageMode, LESSON_HUB_USAGE_MODES.IN_CLASS);
  assert.equal(cleaned[1].usageMode, LESSON_HUB_USAGE_MODES.HOMEWORK);
  for (const item of cleaned) {
    for (const [k, v] of Object.entries(item)) {
      assert.notEqual(v, undefined, `Field ${k} must never be undefined`);
    }
  }
});

test('Preservation Guard keeps existing teacher Hub activities intact when lesson_planner saves a lesson plan', () => {
  const previousPlan = {
    attachedHubActivities: [
      { lakSkillId: 'LAK-G5-PUB-146', title: 'Complete subject', usageMode: 'HOMEWORK' },
    ],
  };

  // lesson_planner tries to pass empty or modified attachedHubActivities -> original is preserved!
  const afterLpSave = resolveLessonPlanHubActivities(
    { attachedHubActivities: [] },
    'lesson_planner',
    previousPlan
  );
  assert.equal(afterLpSave.length, 1);
  assert.equal(afterLpSave[0].lakSkillId, 'LAK-G5-PUB-146');
  assert.equal(afterLpSave[0].usageMode, 'HOMEWORK');

  // teacher explicitly updates attachedHubActivities -> updated cleanly!
  const afterTeacherSave = resolveLessonPlanHubActivities(
    {
      attachedHubActivities: [
        { lakSkillId: 'LAK-G5-GAME-01', title: 'Fun Factory', activityKind: 'GAME', usageMode: 'IN_CLASS' },
      ],
    },
    'teacher',
    previousPlan
  );
  assert.equal(afterTeacherSave.length, 1);
  assert.equal(afterTeacherSave[0].lakSkillId, 'LAK-G5-GAME-01');
});
