// Test notification triggers with captured notification calls on a disposable emulator.
// This does not test delivery, permission rules or NotificationService persistence.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { deleteDoc, doc, getDoc, setDoc, terminate } from 'firebase/firestore';

if (process.env.LAK_USE_FIREBASE_EMULATOR !== 'true') throw new Error('Refusing to run outside emulator');
const server = await createServer({ configFile: false, server: { middlewareMode: true }, appType: 'custom' });
let db, classRef, planRef, questionRef, logRef;
try {
  const firebase = await server.ssrLoadModule('/src/core/services/firebase.js');
  assert.equal(firebase.firebaseConfig.projectId, 'demo-lakeducation');
  assert.equal(firebase.IS_LOCAL_EMULATOR, true);
  db = firebase.db;
  const { NotificationService } = await server.ssrLoadModule('/src/core/services/NotificationService.js');
  const { LessonPlanManagementService } = await server.ssrLoadModule('/src/modules/lesson-plans/services/LessonPlanManagementService.js');
  const { LessonQuestionService } = await server.ssrLoadModule('/src/modules/lesson-reader/services/LessonQuestionService.js');
  const { LessonReadingTrackerService } = await server.ssrLoadModule('/src/modules/lesson-reader/services/LessonReadingTrackerService.js');
  const calls = [];
  NotificationService.sendNotification = async (payload) => { calls.push(payload); return payload; };
  LessonReadingTrackerService.getReadingLog = async () => null;
  const classId = `QC_LESSON_TX_${Date.now()}`;
  const studentId = 'QC_STUDENT';
  classRef = doc(db, 'classes', classId);
  planRef = doc(db, 'classes', classId, 'lesson_plans', 'SESSION_1');
  const cls = { id: classId, name: 'QC class', teacherId: 'QC_TEACHER', lessonPlans: {} };
  await setDoc(classRef, cls);
  await LessonPlanManagementService.save(classId, 1,
    { lessonTitle: 'QC lesson', status: 'READY', expectedUpdatedAt: null },
    { id: 'QC_PLANNER', role: 'lesson_planner', name: 'QC Planner' });
  const teacherNotifications = calls.filter((item) => item.recipientId === 'QC_TEACHER' && item.metadata.classId === classId);
  assert.equal(teacherNotifications.length, 1);
  assert.equal(teacherNotifications[0].requirePersistence, true);
  calls.length = 0;
  const question = await LessonQuestionService.createQuestion({
    classItem: cls, lessonPrep: { sessionIndex: 1 },
    studentUser: { id: studentId, name: 'QC Student' }, questionText: 'QC question',
  });
  questionRef = doc(db, 'lesson_questions', question.id);
  logRef = doc(db, 'lesson_reading_logs', LessonReadingTrackerService.buildLogId(classId, 1, studentId));
  const plannerNotifications = calls.filter((item) => item.recipientRole === 'lesson_planner' && item.metadata.questionId === question.id);
  assert.equal(plannerNotifications.length, 1);
  assert.equal(plannerNotifications[0].requirePersistence, true);
  assert.equal(calls.filter((item) => item.recipientId === 'QC_TEACHER' && item.metadata.questionId === question.id).length, 1);
  assert.equal(calls.filter((item) => item.recipientRole === 'academic' && item.metadata.questionId === question.id).length, 1);
  // Ensure any fire-and-forget reading log write settles before cleanup.
  await new Promise((resolve) => setTimeout(resolve, 500));
  console.log('PASS: captured one teacher plan update and planner/teacher/academic question notifications');
} finally {
  for (const ref of [questionRef, logRef, planRef, classRef]) if (ref) await deleteDoc(ref);
  for (const ref of [questionRef, logRef, planRef, classRef]) {
    if (ref) assert.equal((await getDoc(ref)).exists(), false, `fixture residue: ${ref.path}`);
  }
  if (db) await terminate(db);
  await server.close();
}
