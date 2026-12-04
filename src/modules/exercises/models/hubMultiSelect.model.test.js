import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBatchHubExercisesPayload,
  buildUniqueAssignmentId,
  buildUniqueExerciseId,
  formatSaveActionLabel,
  resolveClassOptionsWithRoster,
  toggleHubSelection,
} from './hubMultiSelect.model.js';

const ITEM_A = {
  lakSkillId: 'LAK-G5-PUB-009',
  ixlFullRef: 'G5.C.1',
  curriculumLevel: 'WONDERS-G5',
  elaDomain: 'Phonics & Foundational Reading',
  activityKind: 'PRACTICE',
  title: 'Read and spell sight words',
  itemCount: 10,
  instructionsVi: 'Nghe và gõ từ.',
  instructionsEn: 'Listen and spell.',
};

const ITEM_B = {
  lakSkillId: 'LAK-G5-PUB-146',
  ixlFullRef: 'G5.MM.2',
  curriculumLevel: 'WONDERS-G5',
  elaDomain: 'Grammar & Mechanics',
  activityKind: 'PRACTICE',
  title: 'Identify the complete subject or complete predicate of a sentence',
  itemCount: 12,
  instructionsVi: 'Chọn chủ ngữ hoặc vị ngữ.',
  instructionsEn: 'Select subject or predicate.',
};

const ITEM_GAME = {
  lakSkillId: 'LAK-G1-GAME-01',
  ixlFullRef: 'G1.GAME.1',
  curriculumLevel: 'WONDERS-G1',
  elaDomain: 'Interactive Language Arcade',
  activityKind: 'GAME',
  title: 'Noun & Verb Garden Sprint',
  itemCount: 8,
  instructionsVi: 'Chơi 5 cảnh game.',
  instructionsEn: 'Play 5 scenes.',
};

test('toggleHubSelection adds/removes items preserving order in multi-select and replaces in edit single-select', () => {
  let list = [];
  list = toggleHubSelection(list, ITEM_A, true);
  list = toggleHubSelection(list, ITEM_B, true);
  list = toggleHubSelection(list, ITEM_GAME, true);
  assert.deepEqual(
    list.map((x) => x.lakSkillId),
    ['LAK-G5-PUB-009', 'LAK-G5-PUB-146', 'LAK-G1-GAME-01']
  );

  // Removing middle item keeps A & GAME in order
  list = toggleHubSelection(list, ITEM_B, true);
  assert.deepEqual(list.map((x) => x.lakSkillId), ['LAK-G5-PUB-009', 'LAK-G1-GAME-01']);

  // Single-select mode replaces
  const single = toggleHubSelection(list, ITEM_B, false);
  assert.deepEqual(single.map((x) => x.lakSkillId), ['LAK-G5-PUB-146']);
});

test('Unique ID generators produce 100% collision-free IDs within the exact same millisecond', () => {
  const fixedNow = 1796400000000;
  const exIds = new Set(Array.from({ length: 50 }, (_, i) => buildUniqueExerciseId(i, fixedNow)));
  const asgIds = new Set(Array.from({ length: 50 }, (_, i) => buildUniqueAssignmentId(i, fixedNow)));
  assert.equal(exIds.size, 50);
  assert.equal(asgIds.size, 50);
});

test('buildBatchHubExercisesPayload builds clean undefined-free independent exercises with optional batchPrefix', () => {
  const batch = buildBatchHubExercisesPayload(
    [ITEM_A, ITEM_B, ITEM_GAME],
    {
      status: 'PUBLISHED',
      attemptsAllowed: 2,
      dueAt: '2026-12-06T21:00',
      batchPrefix: 'Week 3',
    },
    { isEnglish: false, nowMs: 1796400000000 }
  );

  assert.equal(batch.length, 3);
  assert.equal(batch[0].title, '[Lớp 5 • Week 3] Read and spell sight words');
  assert.equal(batch[1].title, '[Lớp 5 • Week 3] Identify the complete subject or complete predicate of a sentence');
  assert.equal(batch[2].title, '[Lớp 1 • Week 3] Noun & Verb Garden Sprint');
  assert.equal(batch[2].hubRef.activityKind, 'GAME');
  assert.equal(batch[0].attemptsAllowed, 2);
  assert.equal(batch[0].dueAt, '2026-12-06T21:00');

  for (const doc of batch) {
    for (const [k, v] of Object.entries(doc)) {
      assert.notEqual(v, undefined, `Field ${k} must never be undefined`);
    }
  }
});

test('resolveClassOptionsWithRoster matches students accurately and disables 0-student classes', () => {
  const classes = [
    { id: 'LH004', name: 'WP02 G5 Ms. Maj', studentIds: ['HV196', 'HV197'] },
    { id: 'LH_EMPTY', name: 'Empty Class', studentIds: [] },
  ];
  const students = [
    { id: 'HV196', code: 'HV196', name: 'Subin' },
    { id: 'HV197', code: 'HV197', name: 'Anna' },
    { id: 'HV999', code: 'HV999', name: 'Other Class Student' },
  ];

  const opts = resolveClassOptionsWithRoster(classes, students);
  assert.equal(opts[0].studentCount, 2);
  assert.equal(opts[0].disabled, false);
  assert.equal(opts[1].studentCount, 0);
  assert.equal(opts[1].disabled, true);
});

test('formatSaveActionLabel reflects single vs multi-select and instant class assignment counts', () => {
  assert.equal(formatSaveActionLabel({ isHubMode: true, selectedCount: 1, instantClassCount: 0, isEnglish: false }), 'Lưu Bài Tập');
  assert.equal(formatSaveActionLabel({ isHubMode: true, selectedCount: 3, instantClassCount: 0, isEnglish: false }), 'Lưu 3 Bài Tập');
  assert.equal(formatSaveActionLabel({ isHubMode: true, selectedCount: 3, instantClassCount: 2, isEnglish: false }), 'Lưu & Giao 3 Bài (2 Lớp)');
  assert.equal(formatSaveActionLabel({ isHubMode: true, selectedCount: 3, instantClassCount: 1, isEnglish: true }), 'Save & Assign 3 Items (1 Class)');
});
