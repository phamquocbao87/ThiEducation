import { collection, doc, getDoc, getDocs, setDoc, writeBatch } from 'firebase/firestore';
import { db, IS_FIREBASE_ENABLED } from '../../core/services/firebase';
import { formatGradeShortLabel } from './hubCatalogSort.model';
import {
  buildLessonHubAssignmentId,
  buildLessonHubExerciseId,
  canManageLessonHubActivities,
  LESSON_HUB_USAGE_MODES,
} from './lessonHubActivity.model';

/**
 * Idempotently syncs `HOMEWORK` Hub activities attached to a `READY` lesson plan
 * into `exercises` and `exercise_assignments` for the target class (`cls.id`).
 * - Deterministic IDs (`ex_lp_...` & `asg_lp_...`) guarantee 0 duplicates even if a teacher saves 10 times.
 * - If plan status is `DRAFT`, or an item is switched from `HOMEWORK` -> `IN_CLASS` / removed,
 *   any previously synced assignment is cleanly soft-revoked (`isDeleted: true`).
 */
export class LessonPlanHomeworkSyncService {
  static async resolveClassCurriculumLevel(cls) {
    if (!cls) return 'ALL';
    const direct =
      cls.courseLevel || cls.level || cls.curriculumLevelCode || cls.levelCode || '';
    if (direct) return String(direct).trim();
    if (!IS_FIREBASE_ENABLED || !db || !cls.courseId) return 'ALL';
    try {
      const cSnap = await getDoc(doc(db, 'courses', String(cls.courseId)));
      if (cSnap.exists()) {
        const cData = cSnap.data() || {};
        return String(cData.level || cData.curriculumLevelCode || 'ALL').trim() || 'ALL';
      }
    } catch {
      // Ignore read miss
    }
    return 'ALL';
  }

  static async syncForLessonPlan({ cls, savedPlan, previousPlan = null, actor }) {
    if (!IS_FIREBASE_ENABLED || !db || !cls?.id || !savedPlan) return { synced: 0, revoked: 0 };
    if (!canManageLessonHubActivities(actor?.role)) return { synced: 0, revoked: 0 };

    const sessionIndex = Math.max(1, Number(savedPlan.sessionIndex) || 1);
    const isReady = savedPlan.status === 'READY';

    const activeHomeworkItems = isReady
      ? (savedPlan.attachedHubActivities || []).filter(
          (a) => a?.lakSkillId && a.usageMode === LESSON_HUB_USAGE_MODES.HOMEWORK
        )
      : [];

    const prevHomeworkItems = (previousPlan?.attachedHubActivities || []).filter(
      (a) => a?.lakSkillId && a.usageMode === LESSON_HUB_USAGE_MODES.HOMEWORK
    );

    if (activeHomeworkItems.length === 0 && prevHomeworkItems.length === 0) {
      return { synced: 0, revoked: 0 };
    }

    const activeSkillSet = new Set(activeHomeworkItems.map((x) => x.lakSkillId));
    const revokedItems = prevHomeworkItems.filter((x) => !activeSkillSet.has(x.lakSkillId));

    // Resolve enrolled students for this class if syncing active homework
    let targetStudents = [];
    if (activeHomeworkItems.length > 0) {
      const rawStudentIds = Array.isArray(cls.studentIds) ? cls.studentIds.filter(Boolean) : [];
      if (rawStudentIds.length > 0) {
        try {
          const usersSnap = await getDocs(collection(db, 'users'));
          const idSet = new Set(rawStudentIds);
          const seen = new Set();
          usersSnap.docs.forEach((d) => {
            const u = { id: d.id, ...d.data() };
            if (u.isDeleted || u.role !== 'student') return;
            const sid = u.id || u.code;
            if ((idSet.has(u.id) || idSet.has(u.code)) && sid && !seen.has(sid)) {
              seen.add(sid);
              targetStudents.push({
                id: sid,
                code: u.code || sid,
                name: u.name || u.englishName || sid,
                englishName: u.englishName || '',
                avatar: u.avatar || '',
              });
            }
          });
        } catch {
          targetStudents = rawStudentIds.map((sid) => ({
            id: sid,
            code: sid,
            name: sid,
            englishName: '',
            avatar: '',
          }));
        }
      }
    }

    const nowIso = new Date().toISOString();
    const batch = writeBatch(db);

    for (const item of activeHomeworkItems) {
      const exId = buildLessonHubExerciseId(cls.id, sessionIndex, item.lakSkillId);
      const asgId = buildLessonHubAssignmentId(cls.id, sessionIndex, item.lakSkillId);

      // Preserve original createdAt if already exists so sorting stays stable across edits
      let existingCreatedAt = nowIso;
      try {
        const existingSnap = await getDoc(doc(db, 'exercise_assignments', asgId));
        if (existingSnap.exists() && existingSnap.data()?.createdAt) {
          existingCreatedAt = existingSnap.data().createdAt;
        }
      } catch {
        // Ignore read miss
      }

      const gradeBadge = formatGradeShortLabel(item, false);
      const title = `[${gradeBadge} • Buổi ${sessionIndex}] ${item.title}`;

      const exPayload = {
        id: exId,
        title,
        status: 'PUBLISHED',
        attemptsAllowed: 2,
        dueAt: '',
        description: item.instructionsVi || item.instructionsEn || '',
        exerciseMode: 'HUB_LINKED',
        level: item.curriculumLevel || '',
        sourceLessonPlanId: savedPlan.id || `LP_${cls.id}_SESSION_${sessionIndex}`,
        sourceClassId: cls.id,
        sourceSessionIndex: sessionIndex,
        hubRef: {
          lakSkillId: item.lakSkillId,
          title: item.title,
          curriculumLevel: item.curriculumLevel || '',
          wondersRef: item.wondersRef || '',
          elaDomain: item.elaDomain || '',
          ixlFullRef: item.ixlFullRef || '',
          activityKind: item.activityKind || 'PRACTICE',
          engineArchetype: item.engineArchetype || '',
          itemCount: Number(item.itemCount || 10),
          totalPoints: Number(item.totalPoints || 100),
          contentVersion: Number(item.contentVersion || 1),
        },
        manualContent: '',
        externalUrl: '',
        questions: [],
        isDeleted: false,
        createdBy: cls.teacherId || actor?.id || '',
        createdByName: cls.teacherName || actor?.name || '',
        createdAt: existingCreatedAt,
        updatedAt: nowIso,
      };

      const asgPayload = {
        id: asgId,
        exerciseId: exId,
        title,
        exerciseMode: 'HUB_LINKED',
        hubRef: exPayload.hubRef,
        scopeType: 'class',
        classId: cls.id,
        className: cls.name || cls.id,
        targetStudentIds: targetStudents.map((s) => s.id),
        targetStudentNames: targetStudents.map((s) => s.name),
        targetStudents,
        assignedBy: actor?.name || actor?.englishName || actor?.id || 'Teacher',
        assignedById: cls.teacherId || actor?.id || '',
        assignedByRole: actor?.role || '',
        dueAt: '',
        attemptsAllowed: 2,
        notes: `Bài tập về nhà Buổi ${sessionIndex}`,
        sourceLessonPlanId: exPayload.sourceLessonPlanId,
        sourceSessionIndex: sessionIndex,
        status: 'OPEN',
        createdAt: existingCreatedAt,
        updatedAt: nowIso,
        isDeleted: false,
      };

      batch.set(doc(db, 'exercises', exId), exPayload, { merge: true });
      batch.set(doc(db, 'exercise_assignments', asgId), asgPayload, { merge: true });
    }

    for (const rev of revokedItems) {
      const exId = buildLessonHubExerciseId(cls.id, sessionIndex, rev.lakSkillId);
      const asgId = buildLessonHubAssignmentId(cls.id, sessionIndex, rev.lakSkillId);
      batch.set(doc(db, 'exercise_assignments', asgId), { isDeleted: true, deletedAt: nowIso }, { merge: true });
      batch.set(doc(db, 'exercises', exId), { isDeleted: true, deletedAt: nowIso }, { merge: true });
    }

    await batch.commit();
    return { synced: activeHomeworkItems.length, revoked: revokedItems.length };
  }
}
