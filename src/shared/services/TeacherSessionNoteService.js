import { collection, doc, getDocs, query, setDoc, where } from 'firebase/firestore';
import { db, IS_FIREBASE_ENABLED } from '../../core/services/firebase.js';
import { NotificationService, NOTIFICATION_TYPES } from '../../core/services/NotificationService.js';

const READ_ROLES = new Set(['admin', 'director', 'academic', 'teacher', 'lesson_planner']);
const MANAGER_WRITE_ROLES = new Set(['admin', 'director', 'academic']);

/**
 * Shared Service for Teacher Internal Session Handover / Slide Progress Notes
 * Backed by isolated `teacher_session_notes` collection (`${classId}__${sessionIndex}`).
 * Strictly inaccessible to `student` and `accountant`.
 */
export class TeacherSessionNoteService {
  static COLLECTION_NAME = 'teacher_session_notes';

  static buildNoteId(classId, sessionIndex) {
    return `${String(classId || '').trim()}__${Number(sessionIndex) || 1}`;
  }

  static canReadNotes(role) {
    return READ_ROLES.has(String(role || '').toLowerCase());
  }

  static canWriteNotes(actor, cls = null) {
    const role = String(actor?.role || '').toLowerCase();
    if (MANAGER_WRITE_ROLES.has(role)) return true;
    if (role === 'teacher') {
      if (!cls) return false;
      const actorId = String(actor?.id || actor?.code || '').trim().toUpperCase();
      const clsTeacherId = String(cls?.teacherId || '').trim().toUpperCase();
      return Boolean(actorId && clsTeacherId && actorId === clsTeacherId);
    }
    return false;
  }

  static buildNotificationPayload({ cls, sessionIndex, noteText, actor }) {
    const classCode = String(cls?.code || cls?.id || '');
    const className = String(cls?.name || classCode);
    const actorId = String(actor?.id || actor?.code || 'system');
    const actorName = String(actor?.name || 'Teacher');
    const actorRole = String(actor?.role || 'teacher');
    const preview =
      noteText.length > 120 ? `${noteText.slice(0, 120)}...` : noteText;

    return {
      type: NOTIFICATION_TYPES.TEACHER_SESSION_NOTE,
      recipientRole: 'academic',
      targetKeys: ['ROLE:academic', 'ROLE:admin', 'ROLE:director'],
      title: `📝 Ghi chú buổi ${sessionIndex} — ${className}`,
      message: `${actorName}: ${preview}`,
      actionUrl: '/courses-classes',
      metadata: {
        classId: String(cls?.id || ''),
        classCode,
        sessionIndex: Number(sessionIndex) || 1,
      },
      createdBy: actorId,
      createdByName: actorName,
      createdByRole: actorRole,
    };
  }

  static async getNotesMapByClass(classId, currentUser) {
    const role = String(currentUser?.role || '').toLowerCase();
    if (!classId || !this.canReadNotes(role)) return {};
    if (!IS_FIREBASE_ENABLED || !db) return {};

    try {
      const colRef = collection(db, this.COLLECTION_NAME);
      const q =
        role === 'teacher'
          ? query(
              colRef,
              where('classId', '==', String(classId)),
              where('teacherId', '==', String(currentUser?.id || currentUser?.code || ''))
            )
          : query(colRef, where('classId', '==', String(classId)));
      const snap = await getDocs(q);
      const map = {};
      snap.docs.forEach((d) => {
        const data = { ...d.data(), id: d.id };
        const idx = Number(data.sessionIndex);
        if (idx > 0) map[idx] = data;
      });
      return map;
    } catch (err) {
      console.warn('[TeacherSessionNoteService] Lỗi đọc teacher_session_notes:', err?.message);
      return {};
    }
  }

  static async saveSessionNote({ cls, sessionIndex, sessionDate = '', noteText = '', actor }) {
    if (!cls?.id) throw new Error('Thiếu thông tin lớp học.');
    if (!this.canWriteNotes(actor, cls)) {
      throw new Error('Bạn không có quyền ghi chú cho buổi học của lớp này.');
    }

    const cleanNote = String(noteText || '').trim();
    if (cleanNote.length < 2) {
      throw new Error('Vui lòng nhập nội dung ghi chú (tối thiểu 2 ký tự).');
    }

    const idx = Number(sessionIndex) || 1;
    const id = this.buildNoteId(cls.id, idx);
    const now = new Date().toISOString();
    const actorId = String(actor?.id || actor?.code || '');
    const actorName = String(actor?.name || actor?.email || 'Giáo viên');
    const actorRole = String(actor?.role || 'teacher');

    const payload = {
      id,
      classId: String(cls.id),
      className: String(cls.name || cls.id),
      teacherId: String(cls.teacherId || actorId),
      sessionIndex: idx,
      sessionDate: String(sessionDate || ''),
      noteText: cleanNote,
      updatedById: actorId,
      updatedByName: actorName,
      updatedByRole: actorRole,
      updatedAt: now,
    };

    if (IS_FIREBASE_ENABLED && db) {
      await setDoc(doc(db, this.COLLECTION_NAME, id), payload, { merge: true });
      await NotificationService.sendNotification(
        this.buildNotificationPayload({
          cls,
          sessionIndex: idx,
          noteText: cleanNote,
          actor,
        })
      );
    }

    return payload;
  }
}

export default TeacherSessionNoteService;
