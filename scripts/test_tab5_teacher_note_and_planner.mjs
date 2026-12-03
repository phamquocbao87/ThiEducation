import test from 'node:test';
import assert from 'node:assert/strict';
import { TeacherSessionNoteService } from '../src/shared/services/TeacherSessionNoteService.js';
import { NOTIFICATION_TYPES } from '../src/core/services/NotificationService.js';

const clsLH002 = { id: 'LH002', code: 'LH002', name: 'Wonders G5 Class 2', teacherId: 'GV952' };

test('TeacherSessionNoteService: 7-role read/write RBAC & class ownership', () => {
  assert.equal(TeacherSessionNoteService.buildNoteId('LH002', 3), 'LH002__3');

  // Read permissions: admin, director, academic, teacher, lesson_planner -> true; student, accountant -> false
  for (const r of ['admin', 'director', 'academic', 'teacher', 'lesson_planner']) {
    assert.equal(TeacherSessionNoteService.canReadNotes(r), true, `${r} should read notes`);
  }
  for (const r of ['student', 'accountant', 'guest', '']) {
    assert.equal(TeacherSessionNoteService.canReadNotes(r), false, `${r} must NOT read notes`);
  }

  // Write permissions
  assert.equal(TeacherSessionNoteService.canWriteNotes({ id: 'GV952', role: 'teacher' }, clsLH002), true);
  assert.equal(TeacherSessionNoteService.canWriteNotes({ id: 'GV791', role: 'teacher' }, clsLH002), false);
  assert.equal(TeacherSessionNoteService.canWriteNotes({ id: 'ACA404', role: 'academic' }, clsLH002), true);
  assert.equal(TeacherSessionNoteService.canWriteNotes({ id: 'ADM001', role: 'admin' }, clsLH002), true);
  assert.equal(TeacherSessionNoteService.canWriteNotes({ id: 'LP001', role: 'lesson_planner' }, clsLH002), false);
  assert.equal(TeacherSessionNoteService.canWriteNotes({ id: 'HV768', role: 'student' }, clsLH002), false);
  assert.equal(TeacherSessionNoteService.canWriteNotes({ id: 'ACC330', role: 'accountant' }, clsLH002), false);
});

test('TeacherSessionNoteService: notification payload targets Admin, Academic & Director', async () => {
  const teacherActor = { id: 'GV952', name: 'Teacher Maj', role: 'teacher' };
  const payload = TeacherSessionNoteService.buildNotificationPayload({
    cls: clsLH002,
    sessionIndex: 2,
    noteText: 'Đã dạy đến Slide 18 Lesson 2; bé Minh cần chú ý phát âm /th/.',
    actor: teacherActor,
  });

  assert.equal(payload.type, NOTIFICATION_TYPES.TEACHER_SESSION_NOTE);
  assert.deepEqual(payload.targetKeys, ['ROLE:academic', 'ROLE:admin', 'ROLE:director']);
  assert.ok(payload.title.includes('Buổi 2') || payload.title.includes('buổi 2'));
  assert.ok(payload.message.includes('Slide 18'));

  // Reject student or non-owner teacher trying to saveSessionNote
  await assert.rejects(
    () =>
      TeacherSessionNoteService.saveSessionNote({
        cls: clsLH002,
        sessionIndex: 2,
        noteText: 'Hack note',
        actor: { id: 'HV768', role: 'student' },
      }),
    /không có quyền/
  );
  await assert.rejects(
    () =>
      TeacherSessionNoteService.saveSessionNote({
        cls: clsLH002,
        sessionIndex: 2,
        noteText: ' ',
        actor: teacherActor,
      }),
    /tối thiểu 2 ký tự/
  );
});
