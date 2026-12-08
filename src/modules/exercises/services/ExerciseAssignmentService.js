import { collection, doc, getDocs, setDoc, writeBatch } from 'firebase/firestore';
import { auth, db, IS_FIREBASE_ENABLED } from '../../../core/services/firebase';
import { BaseModuleService } from '../../../shared/services/BaseModuleService';
import { buildUniqueAssignmentId } from '../models/hubMultiSelect.model';

function buildAssignmentPayload(exercise, classItem, students, actor, extra = {}, index = 0) {
  const id = buildUniqueAssignmentId(index);
  const targetStudents = (students || []).map((s) => ({
    id: s.id || s.code,
    code: s.code || s.id,
    name: s.name || s.englishName || s.id,
    englishName: s.englishName || '',
    avatar: s.avatar || '',
  }));

  const rawPayload = {
    id,
    exerciseId: exercise.id,
    title: exercise.title || 'English Exercise',
    exerciseMode: exercise.exerciseMode || '',
    hubRef: exercise.hubRef || null,
    scopeType: extra.scopeType || (classItem ? 'class' : 'students'),
    classId: classItem?.id || '',
    className: classItem?.name || '',
    targetStudentIds: targetStudents.map((s) => s.id),
    targetStudentNames: targetStudents.map((s) => s.name),
    targetStudents,
    assignedBy: actor?.name || actor?.englishName || actor?.id || 'Teacher',
    assignedById: actor?.id || '',
    assignedByRole: actor?.role || '',
    dueAt: extra.dueAt !== undefined ? extra.dueAt : exercise.dueAt || '',
    attemptsAllowed: Number(extra.attemptsAllowed || exercise.attemptsAllowed || 1),
    notes: extra.notes || '',
    status: 'OPEN',
    createdAt: new Date().toISOString(),
    isDeleted: false,
  };

  return Object.fromEntries(Object.entries(rawPayload).filter(([, v]) => v !== undefined));
}

export class ExerciseAssignmentService extends BaseModuleService {
  static COLLECTION_NAME = 'exercise_assignments';

  static async getAll() {
    if (!IS_FIREBASE_ENABLED || !db) return [];
    if (typeof auth?.authStateReady === 'function') {
      await auth.authStateReady().catch(() => {});
    }
    const snap = await getDocs(collection(db, this.COLLECTION_NAME));
    return snap.docs
      .map((item) => ({ id: item.id, ...item.data() }))
      .filter((item) => !item.isDeleted)
      .sort((a, b) =>
        String(b.createdAt || b.updatedAt || '').localeCompare(
          String(a.createdAt || a.updatedAt || '')
        )
      );
  }

  static async assign(exercise, classItem, students, actor, extra = {}) {
    const payload = buildAssignmentPayload(exercise, classItem, students, actor, extra, 0);
    if (IS_FIREBASE_ENABLED && db) {
      await setDoc(doc(db, this.COLLECTION_NAME, payload.id), payload);
    }
    return payload;
  }

  /**
   * Atomically creates N * M assignments across multiple exercises and multiple target classes.
   * `classTargets` = [{ classItem, roster }, ...]
   */
  static async assignBatch(exercises = [], classTargets = [], actor, extra = {}) {
    const exList = Array.isArray(exercises) ? exercises : [];
    const clsList = Array.isArray(classTargets) ? classTargets.filter((c) => c?.classItem?.id) : [];
    if (exList.length === 0 || clsList.length === 0) return [];

    const payloads = [];
    let seq = 0;
    for (const ex of exList) {
      for (const target of clsList) {
        payloads.push(
          buildAssignmentPayload(
            ex,
            target.classItem,
            target.roster || [],
            actor,
            {
              ...extra,
              scopeType: 'class',
              dueAt: extra.dueAt !== undefined ? extra.dueAt : ex.dueAt || '',
              attemptsAllowed: Number(extra.attemptsAllowed || ex.attemptsAllowed || 1),
            },
            seq++
          )
        );
      }
    }

    if (IS_FIREBASE_ENABLED && db && payloads.length > 0) {
      const batch = writeBatch(db);
      for (const p of payloads) {
        batch.set(doc(db, this.COLLECTION_NAME, p.id), p);
      }
      await batch.commit();
    }
    return payloads;
  }

  static async softDelete(id) {
    if (IS_FIREBASE_ENABLED && db && id) {
      await setDoc(
        doc(db, this.COLLECTION_NAME, id),
        { isDeleted: true, deletedAt: new Date().toISOString() },
        { merge: true }
      );
    }
  }

  static scope(records, user) {
    if (!records || !Array.isArray(records)) return [];
    if (user?.role === 'student') {
      const studentId = user.id;
      const studentCode = user.code;
      const classId = user.classId;
      const enrolledIds = Array.isArray(user.enrolledClassIds) ? user.enrolledClassIds : [];
      return records.filter((item) => {
        if (item.targetStudentIds?.includes(studentId) || item.targetStudentIds?.includes(studentCode)) {
          return true;
        }
        if (classId && item.classId === classId) {
          return true;
        }
        if (item.classId && enrolledIds.includes(item.classId)) {
          return true;
        }
        return false;
      });
    }
    if (user?.role === 'teacher') {
      return records.filter(
        (item) =>
          item.assignedById === user.id ||
          item.assignedBy === user.id ||
          item.assignedBy === user.name
      );
    }
    return records;
  }
}
