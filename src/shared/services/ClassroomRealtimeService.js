import { collection, deleteDoc, doc, getDoc, getDocs, onSnapshot, query, runTransaction, setDoc, where } from 'firebase/firestore';
import { auth, db } from '../../core/services/firebase';
import { PermissionService } from '../../core/services/PermissionService';
import { NOTIFICATION_TYPES, NotificationService } from '../../core/services/NotificationService';
import { BaseModuleService } from './BaseModuleService';
import {
  buildAttendance,
  buildAttention,
  buildEvaluationUnlockState,
  buildTeacherCheckIn,
  buildQuickNote,
  buildLessonPlan,
  buildStudentEvaluation,
  classroomSessionId,
} from '../models/classroom.model';
import {
  findClassSession,
  mergeSessionEvaluationDocs,
  normalizeSessionDateKey,
  parseSessionDateMs,
} from '../utils/classSessionUtils';
import { sortClassesSmartly } from '../utils/scheduleUtils';
import { LessonPlanHomeworkSyncService } from '../practice-hub/LessonPlanHomeworkSyncService';

/** Shared read/write boundary for classroom details and Dashboard monitoring. */
export class ClassroomRealtimeService extends BaseModuleService {
  static subscribeClass(id, next, error) {
    return onSnapshot(doc(db, 'classes', id), (snap) => next(snap.exists() ? { ...snap.data(), id: snap.id } : null), error);
  }

  static subscribeClasses(user, next, error) {
    if (!user || !PermissionService.canAccessModule(user.role, 'classroom')) return () => { };
    const ref = collection(db, 'classes');
    const source = user.role === 'teacher' ? query(ref, where('teacherId', '==', user.id)) : ref;
    return onSnapshot(source, (snap) => next(sortClassesSmartly(snap.docs.map((d) => ({ ...d.data(), id: d.id }))
      .filter((c) => !c.isDeleted && c.status !== 'Deleted'))), error);
  }

  static subscribeSession(id, next, error) {
    return onSnapshot(doc(db, 'session_evaluations', id), (snap) => next(snap.exists() ? snap.data() : null), error);
  }

  /**
   * Lắng nghe realtime buổi học kèm hợp nhất các document cũ cùng ngày/sessionStart
   * (xử lý các lớp từng đổi giờ học trong `scheduleHistory`, VD: 19:00 -> 19:20).
   */
  static subscribeSessionWithHistoryMerge(classId, expectedSessionId, sessionMeta, next, error) {
    if (!classId || !expectedSessionId) {
      next(null);
      return () => { };
    }
    const targetStart = Number(sessionMeta?.start || sessionMeta?.sessionStart || 0) || null;
    const targetDateKey = normalizeSessionDateKey(sessionMeta?.date || targetStart);
    const ref = query(collection(db, 'session_evaluations'), where('classId', '==', classId));

    return onSnapshot(
      ref,
      (snap) => {
        if (snap.empty) {
          next(null);
          return;
        }
        const docs = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
        const matched = docs.filter((d) => {
          if (d.id === expectedSessionId) return true;
          if (targetStart && Number(d.sessionStart) === targetStart) return true;
          if (targetDateKey && normalizeSessionDateKey(d.date) === targetDateKey) return true;
          return false;
        });
        if (!matched.length) {
          next(null);
          return;
        }
        matched.sort((a, b) => {
          const aExact = a.id === expectedSessionId ? 1 : 0;
          const bExact = b.id === expectedSessionId ? 1 : 0;
          if (aExact !== bExact) return aExact - bExact;
          return String(a.updatedAt || a.createdAt || '').localeCompare(String(b.updatedAt || b.createdAt || ''));
        });
        let merged = null;
        matched.forEach((d) => {
          merged = mergeSessionEvaluationDocs(merged, d);
        });
        const exactDoc = matched.find((d) => d.id === expectedSessionId);
        if (merged) {
          merged = {
            ...merged,
            id: exactDoc?.id || merged.id || expectedSessionId,
            sessionId: exactDoc?.sessionId || merged.sessionId || expectedSessionId,
          };
        }
        next(merged);
      },
      error
    );
  }

  /**
   * Đọc danh sách lịch sử đánh giá thực tế của lớp học từ Firestore `session_evaluations`
   */
  static async getEvaluationHistory(classId) {
    if (!classId) return [];
    try {
      const ref = collection(db, 'session_evaluations');
      const q = query(ref, where('classId', '==', classId));
      const snap = await getDocs(q);
      if (snap.empty) return [];
      return snap.docs
        .map((d) => ({ ...d.data(), id: d.id }))
        .sort((a, b) => {
          const timeA =
            Number(a.sessionStart) ||
            parseSessionDateMs(a.date || a.sessionDate) ||
            Date.parse(a.createdAt || '') ||
            0;
          const timeB =
            Number(b.sessionStart) ||
            parseSessionDateMs(b.date || b.sessionDate) ||
            Date.parse(b.createdAt || '') ||
            0;
          return timeB - timeA;
        });
    } catch (err) {
      console.warn('[ClassroomRealtimeService] Error loading evaluation history:', err.message);
      return [];
    }
  }

  static subscribeAttendance(user, next, error) {
    const ref = collection(db, 'classroom_live');
    const source = user.role === 'teacher' ? query(ref, where('teacherId', '==', user.id)) : ref;
    return onSnapshot(source, (snap) => next(Object.fromEntries(snap.docs.map((d) => [d.id, d.data()]))), error);
  }

  static async loadRoster(cls) {
    return Promise.all([...new Set(cls.studentIds || [])].map(async (id) => {
      let data = null;
      try {
        const snapshot = await getDoc(doc(db, 'users', id));
        if (snapshot.exists()) data = snapshot.data();
      } catch {
        // Guard (BG-20261213-01): Student / lesson_planner bị firestore.rules chặn đọc users/{otherId} (chống lộ SĐT/PII).
        // Fallback sang staff_directory (chỉ chứa tên hiển thị, 0 PII) để không làm gãy roster và màn hình Evaluation của Học viên.
        try {
          const dirSnap = await getDoc(doc(db, 'staff_directory', id));
          if (dirSnap.exists()) data = dirSnap.data();
        } catch {
          data = null;
        }
      }
      if (!data) return { id, name: id, avatar: '', englishName: '', missingProfile: true, phone: '', parentPhone: '', parentName: '' };
      return {
        id,
        name: data.name || data.englishName || id,
        avatar: data.avatar || '',
        englishName: data.englishName || '',
        phone: data.phone || data.parentPhone || '',
        parentPhone: data.parentPhone || data.phone || '',
        parentName: data.parentName || '',
      };
    }));
  }

  static async mark(classId, expectedSessionId, changes, user) {
    if (!user?.id || !PermissionService.canTakeClassroomAttendance(user.role)) throw new Error('ATTENDANCE_FORBIDDEN');
    return runTransaction(db, async (transaction) => {
      const classRef = doc(db, 'classes', classId);
      const profileRef = doc(db, 'users', user.id);
      const [snapshot, profileSnapshot] = await Promise.all([transaction.get(classRef), transaction.get(profileRef)]);
      if (!snapshot.exists() || !profileSnapshot.exists()) throw new Error('CLASS_NOT_FOUND');
      const cls = { ...snapshot.data(), id: snapshot.id };
      const profile = profileSnapshot.data();
      if (profile.role !== 'teacher' || profile.status !== 'active'
        || cls.teacherId !== user.id || cls.isDeleted) throw new Error('ATTENDANCE_FORBIDDEN');
      if (auth.currentUser && profile.uid && profile.uid !== auth.currentUser.uid) {
        throw new Error('ATTENDANCE_FORBIDDEN');
      }
      const now = Date.now();
      const session = findClassSession(cls, now);
      if (classroomSessionId(classId, session) !== expectedSessionId) throw new Error('SESSION_CLOSED');
      const sessionRef = doc(db, 'session_evaluations', expectedSessionId);
      const previous = await transaction.get(sessionRef);
      const old = previous.exists() ? previous.data() : {};
      const studentSnapshots = await Promise.all((cls.studentIds || []).map((id) => transaction.get(doc(db, 'users', id))));
      const attendance = buildAttendance(cls, old, changes, user, now);
      const roster = (cls.studentIds || []).map((id, index) => ({
        ...(old.roster || []).find((s) => s.id === id), id,
        name: studentSnapshots[index].data()?.name || (old.roster || []).find((s) => s.id === id)?.name || id,
        present: attendance.presence[id] === 'UNMARKED' ? null : attendance.presence[id] === 'ONLINE'
      }));
      transaction.set(sessionRef, {
        ...old,
        ...attendance,
        id: expectedSessionId,
        teacherId: cls.teacherId,
        teacherName: cls.teacherName || '',
        className: cls.name || classId,
        roster,
        checkInStatus: attendance.teacherCheckIn?.status || 'CHECKED_IN',
        checkInAt: attendance.teacherCheckIn?.checkedInAt || new Date(now).toISOString(),
        createdAt: old.createdAt || attendance.updatedAt,
      });
      transaction.set(doc(db, 'classroom_live', classId), {
        ...(old || {}),
        ...attendance,
        teacherId: cls.teacherId,
        checkInStatus: attendance.teacherCheckIn?.status || 'CHECKED_IN',
        checkInAt: attendance.teacherCheckIn?.checkedInAt || new Date(now).toISOString(),
      });
      return attendance;
    });
  }

  static async markAttention(classId, expectedSessionId, studentId, attentionStatus, user) {
    if (!user?.id || !PermissionService.canTakeClassroomAttendance(user.role)) throw new Error('ATTENDANCE_FORBIDDEN');
    return runTransaction(db, async (transaction) => {
      const classRef = doc(db, 'classes', classId);
      const profileRef = doc(db, 'users', user.id);
      const [snapshot, profileSnapshot] = await Promise.all([transaction.get(classRef), transaction.get(profileRef)]);
      if (!snapshot.exists() || !profileSnapshot.exists()) throw new Error('CLASS_NOT_FOUND');
      const cls = { ...snapshot.data(), id: snapshot.id };
      const profile = profileSnapshot.data();
      if (profile.role !== 'teacher' || profile.status !== 'active'
        || cls.teacherId !== user.id || cls.isDeleted) throw new Error('ATTENDANCE_FORBIDDEN');
      if (auth.currentUser && profile.uid && profile.uid !== auth.currentUser.uid) {
        throw new Error('ATTENDANCE_FORBIDDEN');
      }
      const now = Date.now();
      const session = findClassSession(cls, now);
      if (classroomSessionId(classId, session) !== expectedSessionId) throw new Error('SESSION_CLOSED');
      const sessionRef = doc(db, 'session_evaluations', expectedSessionId);
      const previous = await transaction.get(sessionRef);
      const old = previous.exists() ? previous.data() : {};
      const updated = buildAttention(cls, old, { [studentId]: attentionStatus }, user, now);
      transaction.set(sessionRef, {
        ...old,
        ...updated,
        id: expectedSessionId,
        teacherId: cls.teacherId,
        teacherName: cls.teacherName || '',
        className: cls.name || classId,
        checkInStatus: updated.teacherCheckIn?.status || 'CHECKED_IN',
        checkInAt: updated.teacherCheckIn?.checkedInAt || new Date(now).toISOString(),
        createdAt: old.createdAt || updated.updatedAt,
      });
      transaction.set(doc(db, 'classroom_live', classId), {
        ...(old || {}),
        ...updated,
        teacherId: cls.teacherId,
        checkInStatus: updated.teacherCheckIn?.status || 'CHECKED_IN',
        checkInAt: updated.teacherCheckIn?.checkedInAt || new Date(now).toISOString(),
      });
      return updated;
    });
  }

  static async markTeacherCheckIn(classId, expectedSessionId, user, method = 'AUTO_HOST_OPEN') {
    if (!user?.id || !PermissionService.canAccessModule(user.role, 'classroom')) throw new Error('FORBIDDEN');
    return runTransaction(db, async (transaction) => {
      const classRef = doc(db, 'classes', classId);
      const actorRef = doc(db, 'users', user.id);
      const [snapshot, actorSnapshot] = await Promise.all([transaction.get(classRef), transaction.get(actorRef)]);
      if (!snapshot.exists() || !actorSnapshot.exists()) throw new Error('CLASS_NOT_FOUND');
      const cls = { ...snapshot.data(), id: snapshot.id };
      const actor = actorSnapshot.data();
      const isTeacher = user.role === 'teacher' && cls.teacherId === user.id;
      const isAcademicOrAdmin = ['admin', 'director', 'academic'].includes(user.role);
      if (!isTeacher && !isAcademicOrAdmin) throw new Error('FORBIDDEN');

      const now = Date.now();
      const session = findClassSession(cls, now);
      if (classroomSessionId(classId, session) !== expectedSessionId) throw new Error('SESSION_CLOSED');
      const sessionRef = doc(db, 'session_evaluations', expectedSessionId);
      const previous = await transaction.get(sessionRef);
      const old = previous.exists() ? previous.data() : {};

      const checkInRecord = buildTeacherCheckIn(cls, old, user, method, now);
      transaction.set(sessionRef, {
        ...old,
        ...checkInRecord,
        id: expectedSessionId,
        teacherId: cls.teacherId,
        teacherName: cls.teacherName || '',
        className: cls.name || classId,
        checkInStatus: 'CHECKED_IN',
        checkInAt: checkInRecord.teacherCheckIn.checkedInAt,
        createdAt: old.createdAt || checkInRecord.updatedAt,
      });
      transaction.set(doc(db, 'classroom_live', classId), {
        ...(old || {}),
        ...checkInRecord,
        teacherId: cls.teacherId,
        checkInStatus: 'CHECKED_IN',
        checkInAt: checkInRecord.teacherCheckIn.checkedInAt,
      });
      return checkInRecord;
    });
  }

  /**
   * Lưu ghi chú nhanh (1-chạm / short text) cho một học viên trong giờ học
   */
  static async saveQuickNote(classId, expectedSessionId, studentId, noteData, user) {
    if (!user?.id || !PermissionService.canAccessModule(user.role, 'classroom')) throw new Error('FORBIDDEN');
    return runTransaction(db, async (transaction) => {
      const classRef = doc(db, 'classes', classId);
      const actorRef = doc(db, 'users', user.id);
      const [snapshot, actorSnapshot] = await Promise.all([transaction.get(classRef), transaction.get(actorRef)]);
      if (!snapshot.exists() || !actorSnapshot.exists()) throw new Error('CLASS_NOT_FOUND');
      const cls = { ...snapshot.data(), id: snapshot.id };
      const isTeacher = user.role === 'teacher' && cls.teacherId === user.id;
      const isAcademicOrAdmin = ['admin', 'director', 'academic'].includes(user.role);
      if (!isTeacher && !isAcademicOrAdmin) throw new Error('FORBIDDEN');

      const now = Date.now();
      const session = findClassSession(cls, now);
      if (classroomSessionId(classId, session) !== expectedSessionId) throw new Error('SESSION_CLOSED');
      const sessionRef = doc(db, 'session_evaluations', expectedSessionId);
      const previous = await transaction.get(sessionRef);
      const old = previous.exists() ? previous.data() : {};

      const updatedRecord = buildQuickNote(cls, old, studentId, noteData, user, now);
      transaction.set(sessionRef, {
        ...old,
        ...updatedRecord,
        id: expectedSessionId,
        teacherId: cls.teacherId,
        teacherName: cls.teacherName || '',
        className: cls.name || classId,
        updatedAt: updatedRecord.updatedAt,
      }, { merge: true });

      transaction.set(doc(db, 'classroom_live', classId), {
        ...(old || {}),
        ...updatedRecord,
        teacherId: cls.teacherId,
      }, { merge: true });

      return updatedRecord;
    });
  }

  /**
   * Lưu đánh giá chi tiết (số sao, nhận xét) cho học viên sau buổi học
   */
  static async saveStudentEvaluation(classId, expectedSessionId, studentId, evalData, user) {
    if (!user?.id || !PermissionService.canEvaluateStudents(user.role)) throw new Error('EVALUATION_FORBIDDEN');
    return runTransaction(db, async (transaction) => {
      const classRef = doc(db, 'classes', classId);
      const [snapshot] = await Promise.all([transaction.get(classRef)]);
      if (!snapshot.exists()) throw new Error('CLASS_NOT_FOUND');
      const cls = { ...snapshot.data(), id: snapshot.id };
      const isTeacher = user.role === 'teacher' && cls.teacherId === user.id;
      const isAcademicOrAdmin = ['admin', 'director', 'academic'].includes(user.role);
      if (!isTeacher && !isAcademicOrAdmin) throw new Error('EVALUATION_FORBIDDEN');

      const now = Date.now();
      const sessionRef = doc(db, 'session_evaluations', expectedSessionId);
      const liveRef = doc(db, 'classroom_live', classId);
      const [previous, liveSnap] = await Promise.all([transaction.get(sessionRef), transaction.get(liveRef)]);
      const old = previous.exists() ? previous.data() : {};
      const existingLive = liveSnap.exists() ? liveSnap.data() : null;

      const updatedRecord = buildStudentEvaluation(cls, old, studentId, { ...evalData, sessionId: expectedSessionId }, user, now);
      transaction.set(sessionRef, {
        ...old,
        ...updatedRecord,
        id: expectedSessionId,
        teacherId: cls.teacherId,
        teacherName: cls.teacherName || '',
        className: cls.name || classId,
        updatedAt: updatedRecord.updatedAt,
      }, { merge: true });

      // Guard (BG-20261213-01): Chỉ đồng bộ classroom_live khi lưu buổi mới nhất hoặc cùng buổi,
      // cấm ghi đè ngược classroom_live khi giáo viên lưu đánh giá bù cho buổi cũ trong quá khứ.
      const existingLiveStart = Number(existingLive?.sessionStart || 0);
      const targetStart = Number(updatedRecord.sessionStart || 0);
      const shouldUpdateLive = !existingLive
        || existingLive.sessionId === expectedSessionId
        || (targetStart > 0 && targetStart >= existingLiveStart);
      if (shouldUpdateLive) {
        transaction.set(liveRef, {
          ...(old || {}),
          ...updatedRecord,
          teacherId: cls.teacherId,
        }, { merge: true });
      }

      return updatedRecord;
    });
  }

  /**
   * Lưu toàn bộ đánh giá của buổi học (batch) trong một transaction
   */
  static async saveAllEvaluations(classId, expectedSessionId, evaluationsMap, user) {
    if (!user?.id || !PermissionService.canEvaluateStudents(user.role)) throw new Error('EVALUATION_FORBIDDEN');
    return runTransaction(db, async (transaction) => {
      const classRef = doc(db, 'classes', classId);
      const [snapshot] = await Promise.all([transaction.get(classRef)]);
      if (!snapshot.exists()) throw new Error('CLASS_NOT_FOUND');
      const cls = { ...snapshot.data(), id: snapshot.id };
      const isTeacher = user.role === 'teacher' && cls.teacherId === user.id;
      const isAcademicOrAdmin = ['admin', 'director', 'academic'].includes(user.role);
      if (!isTeacher && !isAcademicOrAdmin) throw new Error('EVALUATION_FORBIDDEN');

      const now = Date.now();
      const sessionRef = doc(db, 'session_evaluations', expectedSessionId);
      const liveRef = doc(db, 'classroom_live', classId);
      const [previous, liveSnap] = await Promise.all([transaction.get(sessionRef), transaction.get(liveRef)]);
      const old = previous.exists() ? previous.data() : {};
      const existingLive = liveSnap.exists() ? liveSnap.data() : null;

      let currentRecord = { ...old };
      for (const [studentId, evalData] of Object.entries(evaluationsMap || {})) {
        currentRecord = buildStudentEvaluation(cls, currentRecord, studentId, { ...evalData, sessionId: expectedSessionId }, user, now);
      }

      transaction.set(sessionRef, {
        ...old,
        ...currentRecord,
        id: expectedSessionId,
        teacherId: cls.teacherId,
        teacherName: cls.teacherName || '',
        className: cls.name || classId,
        updatedAt: currentRecord.updatedAt,
      }, { merge: true });

      // Guard (BG-20261213-01): Bảo vệ classroom_live không bị ghi đè ngược khi lưu bù buổi cũ.
      const existingLiveStart = Number(existingLive?.sessionStart || 0);
      const targetStart = Number(currentRecord.sessionStart || 0);
      const shouldUpdateLive = !existingLive
        || existingLive.sessionId === expectedSessionId
        || (targetStart > 0 && targetStart >= existingLiveStart);
      if (shouldUpdateLive) {
        transaction.set(liveRef, {
          ...(old || {}),
          ...currentRecord,
          teacherId: cls.teacherId,
        }, { merge: true });
      }

      return currentRecord;
    });
  }

  /**
   * Giáo viên gửi yêu cầu mở khóa đánh giá cho một buổi học đã quá hạn 18 tiếng
   */
  static async requestSessionEvaluationUnlock(classId, expectedSessionId, payload = {}, user) {
    if (!user?.id || !PermissionService.canRequestEvaluationUnlock(user.role)) {
      throw new Error('UNLOCK_REQUEST_FORBIDDEN');
    }
    const { updatedRecord, cls } = await runTransaction(db, async (transaction) => {
      const classRef = doc(db, 'classes', classId);
      const snapshot = await transaction.get(classRef);
      if (!snapshot.exists()) throw new Error('CLASS_NOT_FOUND');
      const classDoc = { ...snapshot.data(), id: snapshot.id };
      if (classDoc.teacherId !== user.id) throw new Error('UNLOCK_REQUEST_FORBIDDEN');

      const sessionRef = doc(db, 'session_evaluations', expectedSessionId);
      const previous = await transaction.get(sessionRef);
      const old = previous.exists() ? previous.data() : {};
      const now = Date.now();

      const nextRecord = buildEvaluationUnlockState(
        classDoc,
        old,
        'REQUEST',
        { ...payload, sessionId: expectedSessionId },
        user,
        now
      );

      transaction.set(sessionRef, nextRecord, { merge: true });
      return { updatedRecord: nextRecord, cls: classDoc };
    });

    const targetStartMs = updatedRecord.sessionStart || payload.sessionStart || '';
    const dateLabel = payload.date || updatedRecord.date || '';
    const reasonText = updatedRecord.unlockState?.requestReason || '';

    try {
      await NotificationService.sendNotification({
        recipientRole: 'academic',
        type: NOTIFICATION_TYPES.EVALUATION_UNLOCK_REQUESTED,
        title: `📨 Yêu cầu mở khóa đánh giá — ${cls.name || classId}`,
        message: `Giáo viên ${user.name || cls.teacherName || 'GV'} yêu cầu mở khóa đánh giá buổi học ${dateLabel} (quá hạn 18h).${reasonText ? ` Lý do: ${reasonText}` : ''}`,
        actionUrl: `/classroom/${encodeURIComponent(classId)}?tab=evaluation${targetStartMs ? `&sessionDateMs=${targetStartMs}` : ''}`,
        metadata: {
          classId,
          className: cls.name || classId,
          sessionId: expectedSessionId,
          sessionStart: targetStartMs,
          sessionDate: dateLabel,
          reason: reasonText,
        },
        createdBy: user.id,
        createdByName: user.name || cls.teacherName || 'Teacher',
        createdByRole: user.role,
      });
    } catch (err) {
      console.warn('[ClassroomRealtimeService] Notification error on unlock request:', err);
    }

    return updatedRecord;
  }

  /**
   * Giáo vụ / IT / Giám đốc mở khóa đánh giá lại buổi học quá hạn (mở thêm 18 tiếng)
   */
  static async unlockSessionEvaluation(classId, expectedSessionId, payload = {}, user) {
    if (!user?.id || !PermissionService.canUnlockSessionEvaluation(user.role)) {
      throw new Error('EVALUATION_UNLOCK_FORBIDDEN');
    }
    const { updatedRecord, cls } = await runTransaction(db, async (transaction) => {
      const classRef = doc(db, 'classes', classId);
      const snapshot = await transaction.get(classRef);
      if (!snapshot.exists()) throw new Error('CLASS_NOT_FOUND');
      const classDoc = { ...snapshot.data(), id: snapshot.id };

      const sessionRef = doc(db, 'session_evaluations', expectedSessionId);
      const previous = await transaction.get(sessionRef);
      const old = previous.exists() ? previous.data() : {};
      const now = Date.now();

      const nextRecord = buildEvaluationUnlockState(
        classDoc,
        old,
        'UNLOCK',
        { ...payload, sessionId: expectedSessionId },
        user,
        now
      );

      transaction.set(sessionRef, nextRecord, { merge: true });
      return { updatedRecord: nextRecord, cls: classDoc };
    });

    const targetStartMs = updatedRecord.sessionStart || payload.sessionStart || '';
    const dateLabel = payload.date || updatedRecord.date || '';

    if (cls.teacherId) {
      try {
        await NotificationService.sendNotification({
          recipientId: cls.teacherId,
          recipientRole: 'teacher',
          type: NOTIFICATION_TYPES.EVALUATION_UNLOCK_APPROVED,
          title: `🔓 Session Evaluation Unlocked (18h) — ${cls.name || classId}`,
          message: `${user.name || 'Academic'} unlocked session ${dateLabel} (${cls.name || classId}) for 18 hours. You may now complete or update student feedback.`,
          actionUrl: `/classroom/${encodeURIComponent(classId)}?tab=evaluation${targetStartMs ? `&sessionDateMs=${targetStartMs}` : ''}`,
          metadata: {
            classId,
            className: cls.name || classId,
            sessionId: expectedSessionId,
            sessionStart: targetStartMs,
            sessionDate: dateLabel,
            unlockedUntilMs: updatedRecord.unlockState?.unlockedUntilMs,
          },
          createdBy: user.id,
          createdByName: user.name || 'Academic',
          createdByRole: user.role,
        });
      } catch (err) {
        console.warn('[ClassroomRealtimeService] Notification error on unlock approval:', err);
      }
    }

    return updatedRecord;
  }

  /**
   * Giáo vụ / IT / Giám đốc khóa lại ngay buổi học đang mở khóa tạm thời
   */
  static async relockSessionEvaluation(classId, expectedSessionId, payload = {}, user) {
    if (!user?.id || !PermissionService.canUnlockSessionEvaluation(user.role)) {
      throw new Error('EVALUATION_UNLOCK_FORBIDDEN');
    }
    return runTransaction(db, async (transaction) => {
      const classRef = doc(db, 'classes', classId);
      const snapshot = await transaction.get(classRef);
      if (!snapshot.exists()) throw new Error('CLASS_NOT_FOUND');
      const classDoc = { ...snapshot.data(), id: snapshot.id };

      const sessionRef = doc(db, 'session_evaluations', expectedSessionId);
      const previous = await transaction.get(sessionRef);
      const old = previous.exists() ? previous.data() : {};
      const now = Date.now();

      const nextRecord = buildEvaluationUnlockState(
        classDoc,
        old,
        'RELOCK',
        { ...payload, sessionId: expectedSessionId },
        user,
        now
      );

      transaction.set(sessionRef, nextRecord, { merge: true });
      return nextRecord;
    });
  }

  /**
   * Khôi phục nguyên trạng bản ghi đánh giá buổi học (phục vụ Quản trị / QC Teardown không để lại dữ liệu rác)
   */
  static async restoreSessionEvaluationSnapshot(sessionId, snapshotData = null, existsBefore = false, user = null) {
    if (!user?.id || !PermissionService.canUnlockSessionEvaluation(user.role)) {
      throw new Error('EVALUATION_UNLOCK_FORBIDDEN');
    }
    const sessionRef = doc(db, 'session_evaluations', sessionId);
    if (existsBefore && snapshotData) {
      await setDoc(sessionRef, snapshotData);
    } else {
      await deleteDoc(sessionRef);
    }
    return true;
  }

  /**
   * Lưu giáo án buổi học (hỗ trợ soạn trước đa buổi cho giáo viên)
   * Lưu trực tiếp vào doc classes/{classId} (map lessonPlans) và sub-collection lesson_plans
   */
  static async saveLessonPlan(classId, sessionIndex, planData, user) {
    if (!user?.id || !(PermissionService.canAccessModule(user.role, 'classroom') || PermissionService.canAccessModule(user.role, 'lessonPlans'))) throw new Error('FORBIDDEN');
    const classRef = doc(db, 'classes', classId);
    const subColRef = doc(db, 'classes', classId, 'lesson_plans', `SESSION_${sessionIndex}`);
    const txResult = await runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(classRef);
      if (!snapshot.exists()) throw new Error('CLASS_NOT_FOUND');
      const cls = { ...snapshot.data(), id: snapshot.id };
      const isTeacher = user.role === 'teacher' && cls.teacherId === user.id;
      const isAcademicOrAdmin = ['admin', 'director', 'academic', 'lesson_planner'].includes(user.role);
      if (!isTeacher && !isAcademicOrAdmin) throw new Error('FORBIDDEN');
      const previous = cls.lessonPlans?.[sessionIndex] || null;
      if (Object.prototype.hasOwnProperty.call(planData, 'expectedUpdatedAt') &&
        (previous?.updatedAt || null) !== planData.expectedUpdatedAt) {
        throw new Error('Giáo án đã được người khác cập nhật. Vui lòng sao chép nội dung đang nhập và mở lại giáo án.');
      }
      // A version timestamp must advance even if two saves land in the same millisecond.
      const previousMs = Date.parse(previous?.updatedAt || '') || 0;
      const now = Math.max(Date.now(), previousMs + 1);
      const plan = buildLessonPlan(cls, { ...planData, sessionIndex }, user, now, previous);
      transaction.set(classRef, { lessonPlans: { [sessionIndex]: plan }, updatedAt: new Date(now).toISOString() }, { merge: true });
      transaction.set(subColRef, plan, { merge: true });
      return { savedPlan: plan, cls, previousPlan: previous };
    });
    const savedPlan = txResult.savedPlan;

    // Tự động đồng bộ chống trùng các mục Bài tập về nhà (HOMEWORK) sang kho Bài Tập cho lớp
    try {
      await LessonPlanHomeworkSyncService.syncForLessonPlan({
        cls: txResult.cls,
        savedPlan: txResult.savedPlan,
        previousPlan: txResult.previousPlan,
        actor: user,
      });
    } catch (syncErr) {
      console.warn('[ClassroomRealtimeService] Lỗi đồng bộ bài tập LAK Hub từ giáo án:', syncErr?.message);
    }

    // Tự động hủy/đóng mọi reminder_jobs nhắc soạn giáo án cho buổi này
    try {
      const remSnap = await getDocs(
        query(
          collection(db, 'reminder_jobs'),
          where('classId', '==', classId),
          where('kind', 'in', ['PLAN_24H', 'LESSON_PLAN_24H'])
        )
      );
      const nowIso = new Date().toISOString();
      await Promise.all(
        remSnap.docs
          .filter((d) => Number(d.data()?.sessionIndex) === Number(sessionIndex) && (d.data()?.status === 'SENT' || d.data()?.status === 'RETRY_PENDING'))
          .map((d) =>
            setDoc(
              d.ref,
              { status: 'RESOLVED', resolvedReason: 'PLAN_SAVED', resolvedAt: nowIso, updatedAt: nowIso },
              { merge: true }
            )
          )
      );
    } catch {
      // Non-blocking cleanup
    }

    // Khi Giáo viên tự cập nhật giáo án tại Classroom -> thông báo cho Lesson Planner & Giáo vụ (không spam Giám đốc theo FR-05)
    if (user?.role === 'teacher' && savedPlan?.lessonTitle) {
      NotificationService.sendNotification({
        recipientId: null,
        recipientRole: 'lesson_planner',
        targetKeys: ['ROLE:lesson_planner', 'ROLE:academic'],
        type: NOTIFICATION_TYPES.LESSON_PLAN_DUE_REMINDER,
        title: `📘 Giáo viên đã cập nhật giáo án (${classId} • Buổi ${sessionIndex})`,
        message: `${user.englishName || user.name || user.id} vừa cập nhật: "${String(savedPlan.lessonTitle).slice(0, 100)}"`,
        actionUrl: `/lesson-plans?classId=${encodeURIComponent(classId)}&session=${sessionIndex}`,
        metadata: { classId, sessionIndex, updatedByTeacherId: user.id },
        createdBy: user.id,
        createdByName: user.englishName || user.name || user.id,
        createdByRole: 'teacher',
      }).catch(() => { });
    }

    return savedPlan;
  }
}
