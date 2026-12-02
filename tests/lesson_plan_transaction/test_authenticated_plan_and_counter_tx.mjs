// Runs against REAL root firestore.rules + Auth Emulator (demo-lakeducation):
// 1. Authenticated lesson_planner concurrent saveLessonPlan version conflict check
// 2. Concurrent LP001/LP002/LP003/LP004 atomic counter generation (0 collisions)
// 3. Teacher lesson-plan update notification routing (lesson_planner + academic, NEVER director)
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { deleteDoc, doc, getDoc, terminate } from 'firebase/firestore';

if (process.env.LAK_USE_FIREBASE_EMULATOR !== 'true') {
  throw new Error('Refusing to run outside emulator');
}

const FS_HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
const DB_REST = `http://${FS_HOST}/v1/projects/demo-lakeducation/databases/lakeducationdb/documents`;

async function ownerPatch(path, fields) {
  const fsVal = (v) => {
    if (typeof v === 'boolean') return { booleanValue: v };
    if (typeof v === 'number') return { integerValue: String(v) };
    if (Array.isArray(v)) return { arrayValue: { values: v.map(fsVal) } };
    if (v && typeof v === 'object') {
      return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, val]) => [k, fsVal(val)])) } };
    }
    return { stringValue: String(v ?? '') };
  };
  const res = await fetch(`${DB_REST}/${path}`, {
    method: 'PATCH',
    headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, fsVal(v)])) }),
  });
  assert.equal(res.status, 200, `Failed ownerPatch ${path}: ${res.status}`);
}

const server = await createServer({ configFile: false, server: { middlewareMode: true }, appType: 'custom' });
let db;
const cleanupRefs = [];

try {
  const firebase = await server.ssrLoadModule('/src/core/services/firebase.js');
  assert.equal(firebase.firebaseConfig.projectId, 'demo-lakeducation');
  assert.equal(firebase.IS_LOCAL_EMULATOR, true);
  db = firebase.db;
  const auth = firebase.auth;

  const { ClassroomRealtimeService } = await server.ssrLoadModule('/src/shared/services/ClassroomRealtimeService.js');
  const { UserService } = await server.ssrLoadModule('/src/modules/users/services/UserService.js');
  const { NotificationService } = await server.ssrLoadModule('/src/core/services/NotificationService.js');

  // 1. Sign up Academic manager in Auth Emulator & seed security_profiles
  const acaCred = await createUserWithEmailAndPassword(auth, `aca_${Date.now()}@lak.test`, 'Pass1234!');
  await ownerPatch(`security_profiles/${acaCred.user.uid}`, {
    uid: acaCred.user.uid,
    userId: 'ACA_TX_TEST',
    role: 'academic',
    status: 'active',
  });
  cleanupRefs.push(doc(db, 'security_profiles', acaCred.user.uid));

  const academicActor = { id: 'ACA_TX_TEST', code: 'ACA_TX_TEST', name: 'Academic Tester', role: 'academic' };

  // 2. Test 4 CONCURRENT lesson_planner account creations -> unique sequential LP codes (LP001..LP004)
  const parallelCreates = await Promise.all(
    [1, 2, 3, 4].map((idx) =>
      UserService.createUser(academicActor, {
        name: `Planner Concurrent ${idx}`,
        englishName: `Planner${idx}`,
        email: `lp_conc_${Date.now()}_${idx}@lak.test`,
        phoneNumber: `091888000${idx}`,
        role: 'lesson_planner',
      })
    )
  );
  const generatedCodes = parallelCreates.map((u) => u.code);
  const uniqueCodes = new Set(generatedCodes);
  assert.equal(uniqueCodes.size, 4, `Expected 4 unique LP codes under concurrency, got: ${generatedCodes.join(', ')}`);
  for (const code of generatedCodes) {
    assert.match(code, /^LP\d{3,}$/);
    cleanupRefs.push(doc(db, 'users', code));
    cleanupRefs.push(doc(db, 'staff_directory', code));
    // Verify staff_directory stripped all sensitive fields
    const dirSnap = await getDoc(doc(db, 'staff_directory', code));
    assert.equal(dirSnap.exists(), true);
    const dirData = dirSnap.data();
    assert.equal('phoneNumber' in dirData, false, 'staff_directory must not contain phoneNumber');
    assert.equal('password' in dirData, false, 'staff_directory must not contain password');
    assert.equal('hourlyRate' in dirData, false, 'staff_directory must not contain hourlyRate');
  }
  console.log('PASS: 4 concurrent LP creations produced unique codes with zero-PII staff_directory:', generatedCodes.join(', '));

  // 3. Sign in as real lesson_planner in Auth Emulator & test authenticated transaction + conflict under root firestore.rules
  const lpCode = generatedCodes[0];
  const lpCred = await createUserWithEmailAndPassword(auth, `lp_auth_${Date.now()}@lak.test`, 'Pass1234!');
  await ownerPatch(`security_profiles/${lpCred.user.uid}`, {
    uid: lpCred.user.uid,
    userId: lpCode,
    role: 'lesson_planner',
    status: 'active',
  });
  cleanupRefs.push(doc(db, 'security_profiles', lpCred.user.uid));

  const classId = `CLS_AUTH_TX_${Date.now()}`;
  await ownerPatch(`classes/${classId}`, {
    id: classId,
    name: 'Wonders G5 Auth Tx',
    teacherId: 'GV_TX_01',
    lessonPlans: {},
  });
  cleanupRefs.push(doc(db, 'classes', classId, 'lesson_plans', 'SESSION_1'));
  cleanupRefs.push(doc(db, 'classes', classId));

  const lpActor = { id: lpCode, code: lpCode, name: 'Planner One', role: 'lesson_planner' };
  const saved1 = await ClassroomRealtimeService.saveLessonPlan(
    classId,
    1,
    {
      unitWeek: 'Unit 2 Week 1',
      lessonTitle: 'Text Set 1: Wonders\nEssential Question: How do we investigate?',
      readingLessonGoals: 'Identify central idea',
      writingLessonGoals: 'Write informative paragraph',
      status: 'READY',
      expectedUpdatedAt: null,
    },
    lpActor
  );
  assert.ok(saved1.updatedAt);
  assert.equal(saved1.readingLessonGoals, 'Identify central idea');
  assert.equal(saved1.writingLessonGoals, 'Write informative paragraph');

  // Concurrent race as authenticated lesson_planner
  const race = await Promise.allSettled([
    ClassroomRealtimeService.saveLessonPlan(classId, 1, { lessonTitle: 'Race A', status: 'READY', expectedUpdatedAt: saved1.updatedAt }, lpActor),
    ClassroomRealtimeService.saveLessonPlan(classId, 1, { lessonTitle: 'Race B', status: 'READY', expectedUpdatedAt: saved1.updatedAt }, lpActor),
  ]);
  assert.equal(race.filter((r) => r.status === 'fulfilled').length, 1, 'Exactly 1 concurrent save must win');
  assert.equal(race.filter((r) => r.status === 'rejected').length, 1, 'Stale concurrent save must reject');
  console.log('PASS: Authenticated lesson_planner saveLessonPlan & conflict guard succeeded under root firestore.rules');

  // 4. Verify Director does NOT receive per-session LESSON_PLAN_DUE_REMINDER broadcast (FR-05)
  const sampleNoti = {
    id: 'NOTI_TEST_DIRECTOR_FILTER',
    type: 'LESSON_PLAN_DUE_REMINDER',
    targetKeys: ['ROLE:lesson_planner', 'ROLE:academic'],
    title: 'Reminder',
  };
  assert.equal(NotificationService.isNotificationForUser(sampleNoti, { id: lpCode, role: 'lesson_planner' }), true);
  assert.equal(NotificationService.isNotificationForUser(sampleNoti, { id: 'ACA01', role: 'academic' }), true);
  assert.equal(NotificationService.isNotificationForUser(sampleNoti, { id: 'DIR505', role: 'director' }), false);
  console.log('PASS: Notification routing delivers to lesson_planner + academic while excluding director');
} finally {
  // Clean up via owner REST so rules on delete never leave residue
  for (const ref of cleanupRefs) {
    await fetch(`${DB_REST}/${ref.path}`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer owner' },
    }).catch(() => {});
  }
  await fetch(`${DB_REST}/system_counters/lesson_planner`, {
    method: 'DELETE',
    headers: { Authorization: 'Bearer owner' },
  }).catch(() => {});
  if (db) await terminate(db);
  await server.close();
}
