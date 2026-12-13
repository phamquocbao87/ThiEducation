import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBulkApplyMapping,
  buildPlanPayloadFromTemplate,
  buildTemplateRecord,
  canEditOrDeleteTemplate,
  canShareOrPromoteTemplate,
  filterTemplatesForActor,
  findDuplicateCodeTemplates,
  normalizeVaultLevelCode,
  parseUnitWeekLessonNumbers,
  sanitizeTemplateMaterials,
  sortTemplatesPedagogically,
  TEMPLATE_SCOPES,
} from '../../src/shared/lesson-vault/lessonPlanVault.model.js';
import { buildLessonPlan, LESSON_PLAN_STATUS } from '../../src/shared/models/classroom.model.js';

test('normalizeVaultLevelCode maps Wonders & IELTS variations accurately', () => {
  assert.equal(normalizeVaultLevelCode('Grade 5'), 'WONDERS-G5');
  assert.equal(normalizeVaultLevelCode('', 'Wonders Lớp 5 - 246'), 'WONDERS-G5');
  assert.equal(normalizeVaultLevelCode('G3'), 'WONDERS-G3');
  assert.equal(normalizeVaultLevelCode('Pre-K'), 'WONDERS-GK');
  assert.equal(normalizeVaultLevelCode('Grade 8'), 'IELTS-JUN-1');
  assert.equal(normalizeVaultLevelCode('Lớp 11 IELTS Academic'), 'IELTS-HIGH');
});

test('parseUnitWeekLessonNumbers & sortTemplatesPedagogically sort U1W1L2 before U1W1L10', () => {
  assert.deepEqual(parseUnitWeekLessonNumbers('Unit 1 Week 1 Lesson 5'), {
    unitNumber: 1,
    weekNumber: 1,
    lessonNumber: 5,
  });

  const t10 = buildTemplateRecord(
    { curriculumLevel: 'G5', unitWeek: 'Unit 1 Week 1 Lesson 10', lessonTitle: 'Lesson 10' },
    { id: 'LP001', role: 'lesson_planner' }
  );
  const t2 = buildTemplateRecord(
    { curriculumLevel: 'G5', unitWeek: 'Unit 1 Week 1 Lesson 2', lessonTitle: 'Lesson 2' },
    { id: 'LP001', role: 'lesson_planner' }
  );
  const sorted = sortTemplatesPedagogically([t10, t2]);
  assert.equal(sorted[0].lessonNumber, 2);
  assert.equal(sorted[1].lessonNumber, 10);
});

test('sanitizeTemplateMaterials strips isSessionRecording and keeps pageLocation + PRIVATE_VAULT isolation', () => {
  const cleaned = sanitizeTemplateMaterials([
    {
      id: 'mat_rec_1',
      title: 'Class Zoom Recording',
      url: 'https://drive.google.com/rec',
      isSessionRecording: true,
    },
    {
      id: 'mat_rwc_g5',
      title: 'ReadingWriting Companion G5U1-2',
      type: 'PDF',
      url: 'https://drive.google.com/file/d/abc/preview',
      pageLocation: 'pp. 24 - 26, 86, 88 - 89',
    },
    {
      id: 'priv_1',
      title: 'Teacher Answer Key',
      url: 'https://secret.url',
      matchScope: 'PRIVATE_VAULT',
      pageLocation: 'T28-T45',
    },
  ]);

  assert.equal(cleaned.length, 2);
  assert.equal(cleaned[0].id, 'mat_rwc_g5');
  assert.equal(cleaned[0].pageLocation, 'pp. 24 - 26, 86, 88 - 89');
  assert.equal(cleaned[1].id, 'priv_1');
  assert.equal(cleaned[1].url, '');
  assert.equal(cleaned[1].matchScope, 'PRIVATE_VAULT');
});

test('RBAC: teacher record forces PERSONAL scope & filterTemplatesForActor isolates levels and owners', () => {
  const forgedByTeacher = buildTemplateRecord(
    {
      curriculumLevel: 'WONDERS-G5',
      templateScope: TEMPLATE_SCOPES.OFFICIAL, // Attempted forge
      lessonTitle: 'Teacher Saved Plan',
    },
    { id: 'GV952', name: 'Teacher Maj', role: 'teacher' }
  );
  assert.equal(forgedByTeacher.templateScope, TEMPLATE_SCOPES.PERSONAL);
  assert.equal(forgedByTeacher.ownerTeacherId, 'GV952');

  const otherTeacherPersonal = buildTemplateRecord(
    { curriculumLevel: 'WONDERS-G5', lessonTitle: 'Other Teacher Private' },
    { id: 'GV_OTHER', role: 'teacher' }
  );
  const officialG5 = buildTemplateRecord(
    { curriculumLevel: 'WONDERS-G5', lessonTitle: 'Official G5' },
    { id: 'ACA404', role: 'academic' }
  );
  const officialG1 = buildTemplateRecord(
    { curriculumLevel: 'WONDERS-G1', lessonTitle: 'Official G1' },
    { id: 'ACA404', role: 'academic' }
  );

  const visibleToGv952 = filterTemplatesForActor(
    [forgedByTeacher, otherTeacherPersonal, officialG5, officialG1],
    { id: 'GV952', role: 'teacher' },
    new Set(['WONDERS-G5'])
  );
  assert.equal(visibleToGv952.length, 2);
  assert.deepEqual(
    visibleToGv952.map((x) => x.lessonTitle).sort(),
    ['Official G5', 'Teacher Saved Plan']
  );

  // Student and Accountant see 0 templates
  assert.equal(
    filterTemplatesForActor([officialG5], { id: 'HV801', role: 'student' }).length,
    0
  );
  assert.equal(
    filterTemplatesForActor([officialG5], { id: 'ACC330', role: 'accountant' }).length,
    0
  );
});

test('buildPlanPayloadFromTemplate & buildLessonPlan preserve target class date and sourceTemplate metadata', () => {
  const tpl = buildTemplateRecord(
    {
      id: 'TPL_G5_S10',
      code: 'G5-U1W1-L5',
      curriculumLevel: 'WONDERS-G5',
      unitWeek: 'Unit 1 Week 1 Lesson 5',
      lessonTitle: 'Essential Question: How can experiencing nature change the way you think about it?',
      objectives: ['READING', 'Anchor Text, T28-T45'],
      studentPrep: 'Reading Writing Companion pp. 24 - 26, 86, 88 - 89',
      homework: 'Practice book pp. 5 - 6, 10',
      attachedMaterials: [
        {
          id: 'mat_1',
          title: 'ReadingWriting Companion G5U1-2',
          type: 'PDF',
          url: 'https://drive.google.com/file/d/123/preview',
          pageLocation: 'pp. 24 - 26, 86, 88 - 89',
        },
      ],
    },
    { id: 'ACA404', name: 'Diem Quynh', role: 'academic' }
  );

  const payload = buildPlanPayloadFromTemplate(tpl, {
    sessionIndex: 4,
    scheduledDate: '12/12/2026',
    status: LESSON_PLAN_STATUS.READY,
  });

  const built = buildLessonPlan(
    { id: 'LH008' },
    payload,
    { id: 'GV952', name: 'Teacher Maj', role: 'teacher' }
  );

  assert.equal(built.date, '12/12/2026');
  assert.equal(built.status, LESSON_PLAN_STATUS.READY);
  assert.equal(built.sourceTemplateId, 'TPL_G5_S10');
  assert.equal(built.sourceTemplateCode, 'G5-U1W1-L5');
  assert.equal(built.sourceTemplateVersion, 1);
  assert.equal(built.attachedMaterials[0].pageLocation, 'pp. 24 - 26, 86, 88 - 89');
});

test('buildBulkApplyMapping protects existing planned sessions when onlyUnplanned is true', () => {
  const templates = [
    { id: 'T1', code: 'G5-L1', lessonTitle: 'L1' },
    { id: 'T2', code: 'G5-L2', lessonTitle: 'L2' },
    { id: 'T3', code: 'G5-L3', lessonTitle: 'L3' },
  ];
  const scheduleSessions = [
    { sessionIndex: 1, date: '02/12/2026', label: 'Session 1' },
    { sessionIndex: 2, date: '04/12/2026', label: 'Session 2' },
    { sessionIndex: 3, date: '06/12/2026', label: 'Session 3' },
  ];
  const existingPlans = {
    2: { sessionIndex: 2, lessonTitle: 'Already Taught Custom Plan', status: 'READY' },
  };

  const rowsSafe = buildBulkApplyMapping({
    templates,
    scheduleSessions,
    existingPlans,
    startSessionIndex: 1,
    onlyUnplanned: true,
  });
  assert.equal(rowsSafe[0].action, 'APPLY_NEW');
  assert.equal(rowsSafe[1].action, 'SKIP_EXISTING');
  assert.equal(rowsSafe[2].action, 'APPLY_NEW');
});

test('canEditOrDeleteTemplate enforces 7-role RBAC matching firestore.rules (FB-20261213-01)', () => {
  const officialTpl = {
    id: 'TPL_OFF_1',
    templateScope: TEMPLATE_SCOPES.OFFICIAL,
    ownerTeacherId: '',
  };
  const gv952PersonalTpl = {
    id: 'TPL_PER_952',
    templateScope: TEMPLATE_SCOPES.PERSONAL,
    ownerTeacherId: 'GV952',
  };

  for (const role of ['admin', 'director', 'academic', 'lesson_planner']) {
    assert.equal(canEditOrDeleteTemplate(officialTpl, { id: 'U1', role }), true);
    assert.equal(canEditOrDeleteTemplate(gv952PersonalTpl, { id: 'U1', role }), true);
  }

  // Teacher owns PERSONAL -> allowed; OFFICIAL or other teacher's PERSONAL -> denied
  assert.equal(canEditOrDeleteTemplate(officialTpl, { id: 'GV952', role: 'teacher' }), false);
  assert.equal(canEditOrDeleteTemplate(gv952PersonalTpl, { id: 'GV952', role: 'teacher' }), true);
  assert.equal(canEditOrDeleteTemplate(gv952PersonalTpl, { id: 'GV830', role: 'teacher' }), false);

  // Student & Accountant -> always denied
  assert.equal(canEditOrDeleteTemplate(officialTpl, { id: 'HV801', role: 'student' }), false);
  assert.equal(canEditOrDeleteTemplate(gv952PersonalTpl, { id: 'HV801', role: 'student' }), false);
  assert.equal(canEditOrDeleteTemplate(officialTpl, { id: 'ACC330', role: 'accountant' }), false);
});

test('findDuplicateCodeTemplates detects same level + code while excluding self and deleted records', () => {
  const list = [
    { id: 'T1', curriculumLevel: 'WONDERS-G5', code: 'G5-U1W1-L1', isDeleted: false },
    { id: 'T2', curriculumLevel: 'WONDERS-G5', code: 'g5-u1w1-l1', isDeleted: false },
    { id: 'T3', curriculumLevel: 'WONDERS-G5', code: 'G5-U1W1-L1', isDeleted: true },
    { id: 'T4', curriculumLevel: 'WONDERS-G4', code: 'G5-U1W1-L1', isDeleted: false },
  ];

  const dupAll = findDuplicateCodeTemplates(list, { curriculumLevel: 'WONDERS-G5', code: 'G5-U1W1-L1' });
  assert.deepEqual(dupAll.map((x) => x.id), ['T1', 'T2']);

  const dupExcludeSelf = findDuplicateCodeTemplates(list, {
    curriculumLevel: 'WONDERS-G5',
    code: 'G5-U1W1-L1',
    excludeId: 'T1',
  });
  assert.deepEqual(dupExcludeSelf.map((x) => x.id), ['T2']);

  const noDup = findDuplicateCodeTemplates(list, { curriculumLevel: 'WONDERS-G5', code: 'G5-U1W1-L9' });
  assert.equal(noDup.length, 0);
});

test('SHARED scope (Option A): teacher shares to same-level peers while keeping owner-only edit/delete', () => {
  const sharedByMaj = buildTemplateRecord(
    {
      curriculumLevel: 'WONDERS-G5',
      templateScope: TEMPLATE_SCOPES.SHARED,
      code: 'G5-U1W1-L2',
      lessonTitle: 'Shared by Ms. Maj for G5',
    },
    { id: 'GV952', name: 'Teacher Maj', role: 'teacher' }
  );
  assert.equal(sharedByMaj.templateScope, TEMPLATE_SCOPES.SHARED);
  assert.equal(sharedByMaj.ownerTeacherId, 'GV952');

  // Ms. Aira (GV830, teaching G5) CAN see & apply Ms. Maj's SHARED G5 template
  const visibleToAira = filterTemplatesForActor(
    [sharedByMaj],
    { id: 'GV830', role: 'teacher' },
    new Set(['WONDERS-G5'])
  );
  assert.equal(visibleToAira.length, 1);

  // Teacher teaching G1 CANNOT see G5 SHARED template
  const visibleToG1 = filterTemplatesForActor(
    [sharedByMaj],
    { id: 'GV791', role: 'teacher' },
    new Set(['WONDERS-G1'])
  );
  assert.equal(visibleToG1.length, 0);

  // Edit/Delete: owner GV952 & Academic YES; peer GV830 NO
  assert.equal(canEditOrDeleteTemplate(sharedByMaj, { id: 'GV952', role: 'teacher' }), true);
  assert.equal(canEditOrDeleteTemplate(sharedByMaj, { id: 'ACA545', role: 'academic' }), true);
  assert.equal(canEditOrDeleteTemplate(sharedByMaj, { id: 'GV830', role: 'teacher' }), false);

  // Share/Promote actions
  const personalByMaj = { ...sharedByMaj, templateScope: TEMPLATE_SCOPES.PERSONAL };
  assert.equal(canShareOrPromoteTemplate(personalByMaj, { id: 'GV952', role: 'teacher' }), 'SHARE_LEVEL');
  assert.equal(canShareOrPromoteTemplate(sharedByMaj, { id: 'GV952', role: 'teacher' }), null);
  assert.equal(canShareOrPromoteTemplate(sharedByMaj, { id: 'ACA545', role: 'academic' }), 'PROMOTE_OFFICIAL');
  assert.equal(canShareOrPromoteTemplate(personalByMaj, { id: 'GV830', role: 'teacher' }), null);
});
