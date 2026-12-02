// Runs the actual application service against demo-lakeducation emulator only.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { doc, getDoc, setDoc, deleteDoc, terminate } from 'firebase/firestore';

if (process.env.LAK_USE_FIREBASE_EMULATOR !== 'true') throw new Error('Refusing to run outside emulator');
const server = await createServer({ configFile: false, server: { middlewareMode: true }, appType: 'custom' });
let db;
let classRef;
let planRef;
try {
  const firebase = await server.ssrLoadModule('/src/core/services/firebase.js');
  assert.equal(firebase.firebaseConfig.projectId, 'demo-lakeducation');
  assert.equal(firebase.IS_LOCAL_EMULATOR, true);
  db = firebase.db;
  const { ClassroomRealtimeService } = await server.ssrLoadModule('/src/shared/services/ClassroomRealtimeService.js');
  const classId = `QC_LESSON_TX_${Date.now()}`;
  classRef = doc(db, 'classes', classId);
  planRef = doc(db, 'classes', classId, 'lesson_plans', 'SESSION_1');
  const actor = { id: 'QC_ACADEMIC', role: 'academic', name: 'QC' };
  await setDoc(classRef, { id: classId, name: 'Isolated QC', lessonPlans: {} });
  const first = await ClassroomRealtimeService.saveLessonPlan(classId, 1,
    { lessonTitle: 'First', status: 'READY', expectedUpdatedAt: null }, actor);
  const staleVersion = first.updatedAt;
  await new Promise((resolve) => setTimeout(resolve, 5));
  const second = await ClassroomRealtimeService.saveLessonPlan(classId, 1,
    { lessonTitle: 'Second', status: 'READY', expectedUpdatedAt: staleVersion }, actor);
  assert.notEqual(second.updatedAt, staleVersion, 'second write must change the version');
  await assert.rejects(ClassroomRealtimeService.saveLessonPlan(classId, 1,
    { lessonTitle: 'Stale overwrite', status: 'READY', expectedUpdatedAt: staleVersion }, actor));
  const classDoc = await getDoc(classRef);
  const planDoc = await getDoc(planRef);
  assert.equal(classDoc.data().lessonPlans['1'].lessonTitle, 'Second');
  assert.deepEqual(classDoc.data().lessonPlans['1'], planDoc.data());
  console.log('PASS: stale save rejected and both persisted copies match');
  const contenders = await Promise.allSettled(['Concurrent A', 'Concurrent B'].map((lessonTitle) =>
    ClassroomRealtimeService.saveLessonPlan(classId, 1,
      { lessonTitle, status: 'READY', expectedUpdatedAt: second.updatedAt }, actor)));
  assert.equal(contenders.filter((result) => result.status === 'fulfilled').length, 1,
    'exactly one concurrent writer must succeed');
  assert.equal(contenders.filter((result) => result.status === 'rejected').length, 1,
    'the stale concurrent writer must be rejected');
  const finalClass = await getDoc(classRef);
  const finalPlan = await getDoc(planRef);
  assert.deepEqual(finalClass.data().lessonPlans['1'], finalPlan.data());
  assert.ok(['Concurrent A', 'Concurrent B'].includes(finalPlan.data().lessonTitle));
  console.log('PASS: concurrent writers conflict and both persisted copies match');
} finally {
  if (planRef) await deleteDoc(planRef);
  if (classRef) await deleteDoc(classRef);
  if (planRef) assert.equal((await getDoc(planRef)).exists(), false, 'plan residue');
  if (classRef) assert.equal((await getDoc(classRef)).exists(), false, 'class residue');
  if (db) await terminate(db);
  await server.close();
}
