import { EXERCISE_MODES, EXERCISE_STATUS } from './exercise.model.js';
import { formatGradeShortLabel } from './hubCatalogSort.model.js';

/**
 * Collision-safe unique ID generators for batch creation within the same millisecond.
 */
export function buildUniqueExerciseId(index = 0, nowMs = Date.now()) {
  const rand = Math.random().toString(36).slice(2, 6);
  return `ex_${nowMs}_${index}_${rand}`;
}

export function buildUniqueAssignmentId(index = 0, nowMs = Date.now()) {
  const rand = Math.random().toString(36).slice(2, 6);
  return `asg_${nowMs}_${index}_${rand}`;
}

/**
 * Toggles an item inside the selected Hub items list while preserving selection order.
 * In single-select mode (`allowMultiSelect = false`), replaces selection with `[clickedItem]`.
 */
export function toggleHubSelection(currentItems = [], clickedItem, allowMultiSelect = true) {
  if (!clickedItem?.lakSkillId) return Array.isArray(currentItems) ? currentItems : [];
  const safeList = Array.isArray(currentItems) ? currentItems : [];

  if (!allowMultiSelect) {
    return [clickedItem];
  }

  const exists = safeList.some((item) => item.lakSkillId === clickedItem.lakSkillId);
  if (exists) {
    return safeList.filter((item) => item.lakSkillId !== clickedItem.lakSkillId);
  }
  return [...safeList, clickedItem];
}

export function formatAutoHubExerciseTitle(hubAct, { isEnglish = false, batchPrefix = '' } = {}) {
  if (!hubAct) return '';
  const gradeLabel = formatGradeShortLabel(hubAct, isEnglish);
  const cleanPrefix = String(batchPrefix || '').trim();
  if (cleanPrefix) {
    return `[${gradeLabel} • ${cleanPrefix}] ${hubAct.title}`;
  }
  return `[${gradeLabel}] ${hubAct.title}`;
}

export function buildHubRefPayload(hubAct) {
  return {
    lakSkillId: String(hubAct.lakSkillId || ''),
    title: String(hubAct.title || ''),
    curriculumLevel: String(hubAct.curriculumLevel || ''),
    wondersRef: String(hubAct.wondersRef || ''),
    elaDomain: String(hubAct.elaDomain || ''),
    ixlFullRef: String(hubAct.ixlFullRef || ''),
    activityKind: String(hubAct.activityKind || 'PRACTICE'),
    engineArchetype: String(hubAct.engineArchetype || ''),
    itemCount: Number(hubAct.itemCount || 1),
    totalPoints: Number(hubAct.totalPoints || 100),
    contentVersion: Number(hubAct.contentVersion || 1),
  };
}

/**
 * Builds an array of independent, Firestore-safe `HUB_LINKED` exercise payloads from 1..N selected Hub activities.
 */
export function buildBatchHubExercisesPayload(
  selectedHubItems = [],
  formValues = {},
  { isEnglish = false, existingExercise = null, nowMs = Date.now() } = {}
) {
  const items = Array.isArray(selectedHubItems) ? selectedHubItems.filter((x) => x?.lakSkillId) : [];
  const isSingle = items.length === 1;
  const isEditing = Boolean(existingExercise?.id);

  return items.map((hubAct, idx) => {
    const id = isEditing && idx === 0 ? existingExercise.id : buildUniqueExerciseId(idx, nowMs);
    const customSingleTitle = isSingle ? String(formValues.title || '').trim() : '';
    const title =
      customSingleTitle ||
      formatAutoHubExerciseTitle(hubAct, {
        isEnglish,
        batchPrefix: isSingle ? '' : formValues.batchPrefix,
      });

    const defaultDesc = isEnglish
      ? hubAct.instructionsEn || ''
      : hubAct.instructionsVi || hubAct.instructionsEn || '';

    const description =
      isSingle && formValues.description !== undefined
        ? String(formValues.description || '').trim()
        : String(defaultDesc || '').trim();

    return {
      ...(isEditing && idx === 0 ? existingExercise : {}),
      id,
      title,
      status: formValues.status || EXERCISE_STATUS.PUBLISHED,
      attemptsAllowed: Math.max(1, Number(formValues.attemptsAllowed || 1)),
      dueAt: String(formValues.dueAt || ''),
      description,
      exerciseMode: EXERCISE_MODES.HUB_LINKED,
      level: String(hubAct.curriculumLevel || ''),
      hubRef: buildHubRefPayload(hubAct),
      manualContent: '',
      externalUrl: '',
      questions: [],
    };
  });
}

/**
 * Resolves assignable classes along with their active enrolled student rosters.
 */
export function resolveClassOptionsWithRoster(assignableClasses = [], allStudents = []) {
  const safeClasses = Array.isArray(assignableClasses) ? assignableClasses : [];
  const safeStudents = Array.isArray(allStudents) ? allStudents : [];

  return safeClasses.map((cls) => {
    const rawIds = new Set(Array.isArray(cls.studentIds) ? cls.studentIds.filter(Boolean) : []);
    const seenStudentKeys = new Set();
    const roster = [];

    for (const stu of safeStudents) {
      const sid = stu.id || stu.code;
      const scode = stu.code || stu.id;
      const inRoster =
        rawIds.has(sid) ||
        rawIds.has(scode) ||
        (Array.isArray(stu.enrolledClassIds) && stu.enrolledClassIds.includes(cls.id)) ||
        stu.classId === cls.id;

      if (inRoster && sid && !seenStudentKeys.has(sid)) {
        seenStudentKeys.add(sid);
        roster.push(stu);
      }
    }

    return {
      classId: cls.id,
      className: cls.name || cls.code || cls.id,
      classItem: cls,
      roster,
      studentCount: roster.length,
      disabled: roster.length === 0,
    };
  });
}

export function formatSaveActionLabel({
  isHubMode = false,
  selectedCount = 0,
  instantClassCount = 0,
  isEditing = false,
  isEnglish = false,
  defaultSaveLabel = '',
} = {}) {
  if (isEditing) {
    return defaultSaveLabel || (isEnglish ? 'Save Changes' : 'Lưu Bài Tập');
  }

  const itemCount = isHubMode ? Math.max(1, Number(selectedCount || 1)) : 1;
  const clsCount = Math.max(0, Number(instantClassCount || 0));

  if (clsCount > 0) {
    if (itemCount >= 2) {
      return isEnglish
        ? `Save & Assign ${itemCount} Items (${clsCount} ${clsCount === 1 ? 'Class' : 'Classes'})`
        : `Lưu & Giao ${itemCount} Bài (${clsCount} Lớp)`;
    }
    return isEnglish
      ? `Save & Assign (${clsCount} ${clsCount === 1 ? 'Class' : 'Classes'})`
      : `Lưu & Giao Ngay (${clsCount} Lớp)`;
  }

  if (isHubMode && selectedCount >= 2) {
    return isEnglish ? `Save ${selectedCount} Exercises` : `Lưu ${selectedCount} Bài Tập`;
  }

  return defaultSaveLabel || (isEnglish ? 'Save Exercise' : 'Lưu Bài Tập');
}
