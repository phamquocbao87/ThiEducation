export const LESSON_HUB_USAGE_MODES = {
  IN_CLASS: 'IN_CLASS',
  HOMEWORK: 'HOMEWORK',
};

export const HUB_LESSON_IMPORT_ROLES = ['admin', 'director', 'academic', 'teacher'];

export function canManageLessonHubActivities(role) {
  return HUB_LESSON_IMPORT_ROLES.includes(String(role || '').trim().toLowerCase());
}

export function buildLessonHubExerciseId(classId, sessionIndex, lakSkillId) {
  const safeClass = String(classId || '').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeSession = Math.max(1, Number(sessionIndex) || 1);
  const safeSkill = String(lakSkillId || '').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  return `ex_lp_${safeClass}_S${safeSession}_${safeSkill}`;
}

export function buildLessonHubAssignmentId(classId, sessionIndex, lakSkillId) {
  const safeClass = String(classId || '').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeSession = Math.max(1, Number(sessionIndex) || 1);
  const safeSkill = String(lakSkillId || '').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  return `asg_lp_${safeClass}_S${safeSession}_${safeSkill}`;
}

export function sanitizeLessonHubActivities(rawList) {
  if (!Array.isArray(rawList)) return [];
  const seen = new Set();
  const result = [];

  for (const item of rawList) {
    const lakSkillId = String(item?.lakSkillId || '').trim();
    const title = String(item?.title || '').trim();
    if (!lakSkillId || !title || seen.has(lakSkillId)) continue;
    seen.add(lakSkillId);

    const usageMode =
      item?.usageMode === LESSON_HUB_USAGE_MODES.HOMEWORK
        ? LESSON_HUB_USAGE_MODES.HOMEWORK
        : LESSON_HUB_USAGE_MODES.IN_CLASS;

    result.push({
      lakSkillId,
      title,
      curriculumLevel: String(item?.curriculumLevel || '').trim(),
      wondersRef: String(item?.wondersRef || '').trim(),
      elaDomain: String(item?.elaDomain || '').trim(),
      ixlFullRef: String(item?.ixlFullRef || '').trim(),
      ixlPermacode: String(item?.ixlPermacode || '').trim(),
      activityKind: String(item?.activityKind || 'PRACTICE').trim(),
      engineArchetype: String(item?.engineArchetype || '').trim(),
      itemCount: Math.max(1, Number(item?.itemCount || 10)),
      totalPoints: Math.max(1, Number(item?.totalPoints || 100)),
      contentVersion: Math.max(1, Number(item?.contentVersion || 1)),
      instructionsEn: String(item?.instructionsEn || '').trim(),
      instructionsVi: String(item?.instructionsVi || '').trim(),
      usageMode,
    });
  }

  return result;
}

/**
 * Resolves the `attachedHubActivities` array during `buildLessonPlan`:
 * - For the 4 authorized roles (`admin`, `director`, `academic`, `teacher`), uses `planData.attachedHubActivities` if provided, else preserves `previousPlan.attachedHubActivities`.
 * - For `lesson_planner` (or any other role), strictly preserves `previousPlan.attachedHubActivities` so unauthorized edits are blocked AND existing teacher-linked activities are never wiped out.
 */
export function resolveLessonPlanHubActivities(planData = {}, actorRole = '', previousPlan = null) {
  if (!canManageLessonHubActivities(actorRole)) {
    return sanitizeLessonHubActivities(previousPlan?.attachedHubActivities);
  }
  if (Object.prototype.hasOwnProperty.call(planData || {}, 'attachedHubActivities')) {
    return sanitizeLessonHubActivities(planData.attachedHubActivities);
  }
  return sanitizeLessonHubActivities(previousPlan?.attachedHubActivities);
}
