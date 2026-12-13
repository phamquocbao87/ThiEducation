import { LESSON_PLAN_STATUS } from '../models/classroom.model.js';
import { sanitizeLessonHubActivities } from '../practice-hub/lessonHubActivity.model.js';
import { matchLikeSearch } from '../utils/searchUtils.js';

export const TEMPLATE_SCOPES = Object.freeze({
  OFFICIAL: 'OFFICIAL',
  SHARED: 'SHARED',
  PERSONAL: 'PERSONAL',
});

export const VAULT_LEVEL_OPTIONS = [
  { value: 'ALL', shortCode: 'ALL', order: 0, labelEn: 'All Levels (PK → G12)', labelVi: 'Tất cả cấp độ (PK → Lớp 12)' },
  { value: 'WONDERS-GK', shortCode: 'GK', order: 10, labelEn: 'Pre-K & Kindergarten (GK)', labelVi: 'Mầm non & Mẫu giáo (PK–GK)' },
  { value: 'WONDERS-G1', shortCode: 'G1', order: 20, labelEn: 'Wonders Grade 1 (G1)', labelVi: 'Wonders Lớp 1 (G1)' },
  { value: 'WONDERS-G2', shortCode: 'G2', order: 30, labelEn: 'Wonders Grade 2 (G2)', labelVi: 'Wonders Lớp 2 (G2)' },
  { value: 'WONDERS-G3', shortCode: 'G3', order: 40, labelEn: 'Wonders Grade 3 (G3)', labelVi: 'Wonders Lớp 3 (G3)' },
  { value: 'WONDERS-G4', shortCode: 'G4', order: 50, labelEn: 'Wonders Grade 4 (G4)', labelVi: 'Wonders Lớp 4 (G4)' },
  { value: 'WONDERS-G5', shortCode: 'G5', order: 60, labelEn: 'Wonders Grade 5 (G5)', labelVi: 'Wonders Lớp 5 (G5)' },
  { value: 'WONDERS-G6', shortCode: 'G6', order: 70, labelEn: 'Wonders Grade 6 (G6)', labelVi: 'Wonders Lớp 6 (G6)' },
  { value: 'IELTS-JUN-1', shortCode: 'G7-8', order: 80, labelEn: 'Grade 7–8 • IELTS Junior', labelVi: 'Lớp 7–8 • IELTS Junior' },
  { value: 'IELTS-HIGH', shortCode: 'G9-12', order: 90, labelEn: 'Grade 9–12 • IELTS Academic', labelVi: 'Lớp 9–12 • IELTS Academic' },
  { value: 'GENERAL', shortCode: 'GEN', order: 99, labelEn: 'General / Multi-Level', labelVi: 'Chương trình chung / Đa cấp độ' },
];

const LEVEL_META_MAP = Object.fromEntries(VAULT_LEVEL_OPTIONS.map((o) => [o.value, o]));

export const OFFICIAL_TEMPLATE_MANAGER_ROLES = ['admin', 'director', 'academic', 'lesson_planner'];
export const VAULT_READER_ROLES = ['admin', 'director', 'academic', 'lesson_planner', 'teacher'];

export function canManageOfficialTemplates(role) {
  return OFFICIAL_TEMPLATE_MANAGER_ROLES.includes(String(role || '').trim().toLowerCase());
}

export function canAccessLessonVault(role) {
  return VAULT_READER_ROLES.includes(String(role || '').trim().toLowerCase());
}

/**
 * Kiểm tra actor hiện tại có quyền Sửa / Xóa một bản ghi mẫu cụ thể hay không
 * Khớp 1-to-1 với `firestore.rules` (/lesson_plan_templates/{templateId}):
 * - admin / director / academic / lesson_planner: mọi mẫu OFFICIAL & PERSONAL
 * - teacher: CHỈ mẫu PERSONAL do chính giáo viên đó tạo (`ownerTeacherId === actorId`)
 * - student / accountant: luôn false
 */
export function canEditOrDeleteTemplate(template, actor = {}) {
  if (!template || typeof template !== 'object') return false;
  const role = String(actor?.role || '').trim().toLowerCase();
  if (!canAccessLessonVault(role)) return false;
  if (canManageOfficialTemplates(role)) return true;
  if (role === 'teacher') {
    const actorId = String(actor?.id || actor?.userId || actor?.code || '').trim();
    const ownerId = String(template.ownerTeacherId || '').trim();
    const scope = String(template.templateScope || '').toUpperCase();
    return (
      Boolean(actorId) &&
      (scope === TEMPLATE_SCOPES.PERSONAL || scope === TEMPLATE_SCOPES.SHARED) &&
      ownerId === actorId
    );
  }
  return false;
}

/**
 * Kiểm tra actor có thể nâng cấp chia sẻ mẫu hay không:
 * - Manager / Lesson Planner: 'PROMOTE_OFFICIAL' (nếu mẫu chưa phải OFFICIAL)
 * - Teacher (chủ sở hữu mẫu PERSONAL): 'SHARE_LEVEL' (chia sẻ cho các cô dạy cùng cấp độ)
 */
export function canShareOrPromoteTemplate(template, actor = {}) {
  if (!template || typeof template !== 'object') return null;
  const role = String(actor?.role || '').trim().toLowerCase();
  const scope = String(template.templateScope || TEMPLATE_SCOPES.OFFICIAL).toUpperCase();
  if (canManageOfficialTemplates(role)) {
    return scope !== TEMPLATE_SCOPES.OFFICIAL ? 'PROMOTE_OFFICIAL' : null;
  }
  if (role === 'teacher') {
    const actorId = String(actor?.id || actor?.userId || actor?.code || '').trim();
    const ownerId = String(template.ownerTeacherId || '').trim();
    if (Boolean(actorId) && scope === TEMPLATE_SCOPES.PERSONAL && ownerId === actorId) {
      return 'SHARE_LEVEL';
    }
  }
  return null;
}

/**
 * Tìm các mẫu hiện có trùng `curriculumLevel` + `code` (cảnh báo mềm tránh tạo trùng G5-U1W1-L1 x2)
 */
export function findDuplicateCodeTemplates(
  templates = [],
  { curriculumLevel = '', code = '', excludeId = '' } = {}
) {
  const normCode = String(code || '').trim().toUpperCase();
  if (!normCode) return [];
  const normLvl = normalizeVaultLevelCode(curriculumLevel);
  const skipId = String(excludeId || '').trim();

  return (templates || []).filter((tpl) => {
    if (!tpl || tpl.isDeleted) return false;
    if (skipId && String(tpl.id || '') === skipId) return false;
    const tplCode = String(tpl.code || '').trim().toUpperCase();
    const tplLvl = normalizeVaultLevelCode(tpl.curriculumLevel);
    return tplCode === normCode && tplLvl === normLvl;
  });
}

/**
 * Chuẩn hóa tên cấp độ từ Class / Course / Curriculum về mã chuẩn `WONDERS-G1..G6`, `IELTS-JUN-1`, `IELTS-HIGH`
 */
export function normalizeVaultLevelCode(rawLevel = '', fallbackText = '') {
  const combined = `${String(rawLevel || '').trim()} ${String(fallbackText || '').trim()}`.trim();
  if (!combined) return 'GENERAL';

  const upper = combined.toUpperCase();
  if (LEVEL_META_MAP[upper] && upper !== 'ALL') return upper;

  // Khớp trực tiếp chuỗi chuẩn nằm bên trong chuỗi kết hợp
  for (const opt of VAULT_LEVEL_OPTIONS) {
    if (opt.value !== 'ALL' && opt.value !== 'GENERAL' && upper.includes(opt.value)) {
      return opt.value;
    }
  }

  if (/\b(PRE-?K|GK|KINDER|MAU GIAO|MẦM NON|MẪU GIÁO)\b/i.test(combined)) {
    return 'WONDERS-GK';
  }
  if (/\b(G9|G10|G11|G12|GRADE\s*(9|10|11|12)|LOP\s*(9|10|11|12)|LỚP\s*(9|10|11|12)|IELTS[\s_-]*HIGH|IELTS[\s_-]*ACADEMIC)\b/i.test(combined)) {
    return 'IELTS-HIGH';
  }
  if (/\b(G7|G8|IJ1|GRADE\s*[78]|LOP\s*[78]|LỚP\s*[78]|IELTS[\s_-]*JUN)\b/i.test(combined)) {
    return 'IELTS-JUN-1';
  }

  const gradeMatch = combined.match(/\b(?:WONDERS[\s_-]*)?(?:G|GRADE\s*|LOP\s*|LỚP\s*)([1-6])\b/i);
  if (gradeMatch) {
    return `WONDERS-G${gradeMatch[1]}`;
  }

  const directTrimmed = String(rawLevel || '').trim().toUpperCase();
  if (directTrimmed && directTrimmed !== 'ALL' && directTrimmed !== 'STANDARD') {
    return directTrimmed;
  }
  return 'GENERAL';
}

export function getVaultLevelMeta(levelCode = '', isEnglish = true) {
  const norm = normalizeVaultLevelCode(levelCode);
  const found = LEVEL_META_MAP[norm];
  if (found) {
    return {
      code: found.value,
      shortCode: found.shortCode,
      order: found.order,
      label: isEnglish ? found.labelEn : found.labelVi,
    };
  }
  return {
    code: norm,
    shortCode: norm.slice(0, 8),
    order: 95,
    label: norm,
  };
}

/**
 * Bóc tách tự động số Unit / Week / Lesson từ chuỗi `Unit 1 Week 2 Lesson 5` hoặc `Buổi 3`
 */
export function parseUnitWeekLessonNumbers(unitWeekStr = '', fallbackOrder = 1) {
  const text = String(unitWeekStr || '').trim();
  const unitMatch = text.match(/\b(?:unit|u)\s*(\d+)/i);
  const weekMatch = text.match(/\b(?:week|w|tuan|tuần)\s*(\d+)/i);
  const lessonMatch = text.match(/\b(?:lesson|l|day|session|buoi|buổi)\s*(\d+)/i);

  const unitNumber = unitMatch ? Math.max(1, parseInt(unitMatch[1], 10)) : 1;
  const weekNumber = weekMatch ? Math.max(1, parseInt(weekMatch[1], 10)) : 1;
  const lessonNumber = lessonMatch
    ? Math.max(1, parseInt(lessonMatch[1], 10))
    : Math.max(1, Number(fallbackOrder) || 1);

  return { unitNumber, weekNumber, lessonNumber };
}

export function buildShortTemplateCode({ curriculumLevel, unitNumber, weekNumber, lessonNumber, customCode = '' }) {
  const cleanCustom = String(customCode || '').trim();
  if (cleanCustom) return cleanCustom;
  const lvlMeta = getVaultLevelMeta(curriculumLevel, true);
  const u = Math.max(1, Number(unitNumber) || 1);
  const w = Math.max(1, Number(weekNumber) || 1);
  const l = Math.max(1, Number(lessonNumber) || 1);
  return `${lvlMeta.shortCode}-U${u}W${w}-L${l}`;
}

/**
 * Khử sạch 100% video ghi hình buổi học riêng (isSessionRecording) và undefined
 * Giữ nguyên pageLocation ("pp. 24 - 26, 86, 88 - 89") & ẩn URL cho PRIVATE_VAULT
 */
export function sanitizeTemplateMaterials(rawMaterials = []) {
  if (!Array.isArray(rawMaterials)) return [];
  const seen = new Set();
  const result = [];

  for (const m of rawMaterials) {
    if (!m || typeof m !== 'object') continue;
    if (m.isSessionRecording === true || m.targetType === 'session_recording') continue;
    const id = String(m.id || m.materialId || '').trim();
    const title = String(m.title || m.fileName || '').trim();
    if (!id || !title) continue;

    const dedupKey = `${id}::${String(m.pageLocation || '').trim()}`;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);

    const isPrivateVault = String(m.matchScope || '').toUpperCase() === 'PRIVATE_VAULT';
    result.push({
      id,
      title,
      type: String(m.type || 'PDF').trim(),
      url: isPrivateVault ? '' : String(m.url || '').trim(),
      matchScope: isPrivateVault ? 'PRIVATE_VAULT' : String(m.matchScope || 'COURSE').trim(),
      pageLocation: String(m.pageLocation || '').trim(),
    });
  }

  return result;
}

export function parseTemplateObjectives(rawObjectives) {
  if (Array.isArray(rawObjectives)) {
    return rawObjectives.map((item) => String(item || '').trim()).filter(Boolean);
  }
  if (typeof rawObjectives === 'string') {
    return rawObjectives
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
  }
  return [];
}

export function isPlanContentPopulated(plan) {
  if (!plan || typeof plan !== 'object') return false;
  const hasObj = Array.isArray(plan.objectives)
    ? plan.objectives.some((x) => String(x || '').trim())
    : Boolean(String(plan.objectives || '').trim());
  return Boolean(
    String(plan.lessonTitle || '').trim() ||
      hasObj ||
      String(plan.studentPrep || '').trim() ||
      String(plan.homework || '').trim() ||
      String(plan.readingLessonGoals || '').trim() ||
      String(plan.writingLessonGoals || '').trim() ||
      (Array.isArray(plan.attachedMaterials) && plan.attachedMaterials.length > 0)
  );
}

/**
 * Chuyển đổi từ dữ liệu Form hoặc Giáo án buổi học của Lớp sang Bản ghi Mẫu Chuẩn (Zero-Undefined)
 */
export function buildTemplateRecord(input = {}, actor = {}, existing = null, now = Date.now()) {
  const role = String(actor?.role || '').trim().toLowerCase();
  const actorId = String(actor?.id || actor?.userId || '').trim();
  const actorName = String(actor?.englishName || actor?.name || actorId || 'Staff').trim();

  // Cưỡng chế bảo mật RBAC:
  // - Giáo viên chỉ được tạo/cập nhật PERSONAL hoặc SHARED (dùng chung cấp độ) của chính mình, TUYỆT ĐỐI không được giả mạo OFFICIAL
  const requestedScope = String(input.templateScope || existing?.templateScope || TEMPLATE_SCOPES.OFFICIAL).toUpperCase();
  const templateScope =
    role === 'teacher'
      ? requestedScope === TEMPLATE_SCOPES.SHARED
        ? TEMPLATE_SCOPES.SHARED
        : TEMPLATE_SCOPES.PERSONAL
      : requestedScope === TEMPLATE_SCOPES.PERSONAL
      ? TEMPLATE_SCOPES.PERSONAL
      : requestedScope === TEMPLATE_SCOPES.SHARED
      ? TEMPLATE_SCOPES.SHARED
      : TEMPLATE_SCOPES.OFFICIAL;

  const ownerTeacherId =
    templateScope === TEMPLATE_SCOPES.PERSONAL || templateScope === TEMPLATE_SCOPES.SHARED
      ? String(role === 'teacher' ? actorId : input.ownerTeacherId || existing?.ownerTeacherId || actorId).trim()
      : '';

  const curriculumLevel = normalizeVaultLevelCode(
    input.curriculumLevel || existing?.curriculumLevel || '',
    `${input.courseName || ''} ${input.className || ''}`
  );

  const parsedNums = parseUnitWeekLessonNumbers(
    input.unitWeek ?? existing?.unitWeek ?? '',
    input.orderIndex || input.sessionIndex || existing?.orderIndex || 1
  );

  const unitNumber = Math.max(1, Number(input.unitNumber) || parsedNums.unitNumber || 1);
  const weekNumber = Math.max(1, Number(input.weekNumber) || parsedNums.weekNumber || 1);
  const lessonNumber = Math.max(1, Number(input.lessonNumber) || parsedNums.lessonNumber || 1);
  const orderIndex = Math.max(
    1,
    Number(input.orderIndex) ||
      existing?.orderIndex ||
      (unitNumber - 1) * 20 + (weekNumber - 1) * 5 + lessonNumber
  );

  const code = buildShortTemplateCode({
    curriculumLevel,
    unitNumber,
    weekNumber,
    lessonNumber,
    customCode: input.code || existing?.code || '',
  });

  const nowIso = new Date(now).toISOString();
  const nextVersion = Math.max(1, (Number(existing?.version) || 0) + 1);
  const id = String(input.id || existing?.id || `TPL_${curriculumLevel}_${now}_${Math.random().toString(36).slice(2, 6)}`).trim();

  return {
    id,
    code,
    curriculumLevel,
    series: String(input.series ?? existing?.series ?? 'McGraw-Hill Wonders (USA)').trim(),
    courseId: String(input.courseId ?? existing?.courseId ?? 'ALL').trim() || 'ALL',
    unitNumber,
    weekNumber,
    lessonNumber,
    orderIndex,
    unitWeek: String(input.unitWeek ?? existing?.unitWeek ?? `Unit ${unitNumber} Week ${weekNumber} Lesson ${lessonNumber}`).trim(),
    lessonTitle: String(input.lessonTitle ?? existing?.lessonTitle ?? '').trim(),
    objectives: parseTemplateObjectives(input.objectives ?? existing?.objectives ?? []),
    readingLessonGoals: String(input.readingLessonGoals ?? existing?.readingLessonGoals ?? '').trim(),
    writingLessonGoals: String(input.writingLessonGoals ?? existing?.writingLessonGoals ?? '').trim(),
    readingDailyTime: String(input.readingDailyTime ?? existing?.readingDailyTime ?? '60+ mins').trim(),
    writingDailyTime: String(input.writingDailyTime ?? existing?.writingDailyTime ?? '30+ mins').trim(),
    studentPrep: String(input.studentPrep ?? existing?.studentPrep ?? '').trim(),
    homework: String(input.homework ?? existing?.homework ?? '').trim(),
    slideLink: String(input.slideLink ?? existing?.slideLink ?? '').trim(),
    teacherNotes: String(input.teacherNotes ?? existing?.teacherNotes ?? '').trim(),
    attachedMaterials: sanitizeTemplateMaterials(input.attachedMaterials ?? existing?.attachedMaterials ?? []),
    attachedHubActivities: sanitizeLessonHubActivities(input.attachedHubActivities ?? existing?.attachedHubActivities ?? []),
    templateScope,
    ownerTeacherId,
    ownerName: existing?.ownerName || actorName,
    sourceClassId: String(input.sourceClassId ?? existing?.sourceClassId ?? '').trim(),
    version: nextVersion,
    usageCount: Math.max(0, Number(existing?.usageCount ?? input.usageCount) || 0),
    isDeleted: Boolean(input.isDeleted ?? false),
    createdBy: String(existing?.createdBy || actorId || 'SYSTEM').trim(),
    createdByName: String(existing?.createdByName || actorName).trim(),
    createdByRole: String(existing?.createdByRole || role || 'academic').trim(),
    updatedBy: actorId || 'SYSTEM',
    updatedByName: actorName,
    createdAt: String(existing?.createdAt || nowIso),
    updatedAt: nowIso,
  };
}

/**
 * Đổ dữ liệu từ Bản Mẫu Chuẩn sang Payload lưu vào buổi học của Lớp Đích
 * Tuyệt đối giữ nguyên ngày dạy `scheduledDate` theo TKB lớp đích (không chép ngày cũ)
 */
export function buildPlanPayloadFromTemplate(template, { sessionIndex = 1, scheduledDate = '', status = LESSON_PLAN_STATUS.READY } = {}) {
  if (!template || typeof template !== 'object') {
    throw new Error('INVALID_LESSON_TEMPLATE');
  }
  const safeStatus = status === LESSON_PLAN_STATUS.DRAFT ? LESSON_PLAN_STATUS.DRAFT : LESSON_PLAN_STATUS.READY;

  return {
    sessionIndex: Math.max(1, Number(sessionIndex) || 1),
    date: String(scheduledDate || '').trim(),
    unitWeek: String(template.unitWeek || '').trim(),
    lessonTitle: String(template.lessonTitle || '').trim(),
    objectives: parseTemplateObjectives(template.objectives),
    readingLessonGoals: String(template.readingLessonGoals || '').trim(),
    writingLessonGoals: String(template.writingLessonGoals || '').trim(),
    readingDailyTime: String(template.readingDailyTime || '60+ mins').trim(),
    writingDailyTime: String(template.writingDailyTime || '30+ mins').trim(),
    studentPrep: String(template.studentPrep || '').trim(),
    homework: String(template.homework || '').trim(),
    slideLink: String(template.slideLink || '').trim(),
    teacherNotes: String(template.teacherNotes || '').trim(),
    attachedMaterials: sanitizeTemplateMaterials(template.attachedMaterials),
    attachedHubActivities: sanitizeLessonHubActivities(template.attachedHubActivities),
    status: safeStatus,
    sourceTemplateId: String(template.id || '').trim(),
    sourceTemplateCode: String(template.code || '').trim(),
    sourceTemplateTitle: String(template.lessonTitle || '').slice(0, 120).trim(),
    sourceTemplateVersion: Math.max(1, Number(template.version) || 1),
  };
}

/**
 * Sắp xếp sư phạm tự nhiên: Cấp độ -> Thứ tự lộ trình (Unit -> Week -> Lesson -> orderIndex)
 */
export function sortTemplatesPedagogically(templates = []) {
  return [...(templates || [])].sort((a, b) => {
    const lvlA = getVaultLevelMeta(a?.curriculumLevel, true).order;
    const lvlB = getVaultLevelMeta(b?.curriculumLevel, true).order;
    if (lvlA !== lvlB) return lvlA - lvlB;

    const scopeWeight = (sc) =>
      sc === TEMPLATE_SCOPES.OFFICIAL ? 0 : sc === TEMPLATE_SCOPES.SHARED ? 1 : 2;
    const scopeWeightA = scopeWeight(a?.templateScope);
    const scopeWeightB = scopeWeight(b?.templateScope);
    if (scopeWeightA !== scopeWeightB) return scopeWeightA - scopeWeightB;

    const uDiff = (Number(a?.unitNumber) || 1) - (Number(b?.unitNumber) || 1);
    if (uDiff !== 0) return uDiff;

    const wDiff = (Number(a?.weekNumber) || 1) - (Number(b?.weekNumber) || 1);
    if (wDiff !== 0) return wDiff;

    const lDiff = (Number(a?.lessonNumber) || 1) - (Number(b?.lessonNumber) || 1);
    if (lDiff !== 0) return lDiff;

    const ordDiff = (Number(a?.orderIndex) || 1) - (Number(b?.orderIndex) || 1);
    if (ordDiff !== 0) return ordDiff;

    return String(a?.code || a?.id || '').localeCompare(String(b?.code || b?.id || ''));
  });
}

/**
 * Lọc danh sách mẫu theo đúng quyền 7 Roles & Cô lập cấp độ Giáo viên (Rule 04)
 */
export function filterTemplatesForActor(templates = [], actor = {}, teacherAllowedLevels = null) {
  const role = String(actor?.role || '').trim().toLowerCase();
  const actorId = String(actor?.id || actor?.userId || '').trim();
  if (!canAccessLessonVault(role)) return [];

  const allowedSet =
    teacherAllowedLevels instanceof Set
      ? teacherAllowedLevels
      : Array.isArray(teacherAllowedLevels)
      ? new Set(teacherAllowedLevels.map((lvl) => normalizeVaultLevelCode(lvl)))
      : null;

  return sortTemplatesPedagogically(
    (templates || []).filter((tpl) => {
      if (!tpl || tpl.isDeleted === true) return false;
      if (role === 'teacher') {
        if (tpl.templateScope === TEMPLATE_SCOPES.PERSONAL) {
          return String(tpl.ownerTeacherId || '') === actorId;
        }
        if (tpl.templateScope === TEMPLATE_SCOPES.SHARED && String(tpl.ownerTeacherId || '') === actorId) {
          return true;
        }
        if (allowedSet && allowedSet.size > 0) {
          const normTplLvl = normalizeVaultLevelCode(tpl.curriculumLevel);
          return normTplLvl === 'GENERAL' || allowedSet.has(normTplLvl);
        }
        return true;
      }
      return true;
    })
  );
}

/**
 * Tìm kiếm 2 chiều tiếng Việt không dấu & Wildcard `%like%` chuẩn `searchUtils.js`
 */
export function filterTemplatesByCriteria(
  templates = [],
  { levelFilter = 'ALL', scopeFilter = 'ALL', unitFilter = 'ALL', queryText = '', actorId = '' } = {}
) {
  const normLevel = levelFilter && levelFilter !== 'ALL' ? normalizeVaultLevelCode(levelFilter) : 'ALL';
  const q = String(queryText || '').trim();

  return (templates || []).filter((tpl) => {
    if (!tpl || tpl.isDeleted) return false;
    if (normLevel !== 'ALL' && normalizeVaultLevelCode(tpl.curriculumLevel) !== normLevel) {
      return false;
    }
    if (scopeFilter === TEMPLATE_SCOPES.OFFICIAL && tpl.templateScope !== TEMPLATE_SCOPES.OFFICIAL) {
      return false;
    }
    if (scopeFilter === TEMPLATE_SCOPES.SHARED && tpl.templateScope !== TEMPLATE_SCOPES.SHARED) {
      return false;
    }
    if (scopeFilter === TEMPLATE_SCOPES.PERSONAL) {
      if (tpl.templateScope !== TEMPLATE_SCOPES.PERSONAL) return false;
      if (actorId && tpl.ownerTeacherId && String(tpl.ownerTeacherId) !== String(actorId)) {
        // Manager viewing MY_TEMPLATES tab sees all PERSONAL templates if actorId isn't teacher-locked
      }
    }
    if (scopeFilter === 'MINE' && String(tpl.ownerTeacherId || tpl.createdBy || '') !== String(actorId)) {
      return false;
    }
    if (unitFilter !== 'ALL' && Number(tpl.unitNumber) !== Number(unitFilter)) {
      return false;
    }
    if (!q) return true;

    const materialTitles = (tpl.attachedMaterials || []).map((m) => `${m.title || ''} ${m.pageLocation || ''}`).join(' ');
    const objText = Array.isArray(tpl.objectives) ? tpl.objectives.join(' ') : String(tpl.objectives || '');
    const haystack = [
      tpl.code,
      tpl.curriculumLevel,
      tpl.series,
      tpl.unitWeek,
      tpl.lessonTitle,
      objText,
      tpl.studentPrep,
      tpl.homework,
      tpl.readingLessonGoals,
      tpl.writingLessonGoals,
      materialTitles,
    ]
      .filter(Boolean)
      .join(' • ');
    return matchLikeSearch(haystack, q);
  });
}

/**
 * Sinh bảng đối chiếu trước khi Áp Lộ Trình Hàng Loạt (`Buổi startSessionIndex -> N`)
 */
export function buildBulkApplyMapping({
  templates = [],
  scheduleSessions = [],
  existingPlans = {},
  startSessionIndex = 1,
  onlyUnplanned = true,
}) {
  const startIdx = Math.max(1, Number(startSessionIndex) || 1);
  const rows = [];

  templates.forEach((tpl, offset) => {
    const targetSessionIndex = startIdx + offset;
    const sched = (scheduleSessions || []).find((s) => Number(s.sessionIndex) === targetSessionIndex) || null;
    const existing = existingPlans?.[targetSessionIndex] || existingPlans?.[String(targetSessionIndex)] || null;
    const alreadyPlanned = isPlanContentPopulated(existing);
    const willSkip = Boolean(onlyUnplanned && alreadyPlanned);

    rows.push({
      targetSessionIndex,
      scheduledDate: sched?.date || existing?.date || '',
      scheduleLabel: sched?.label || `Session ${targetSessionIndex}`,
      template: tpl,
      existingPlan: existing,
      alreadyPlanned,
      action: willSkip ? 'SKIP_EXISTING' : alreadyPlanned ? 'OVERWRITE' : 'APPLY_NEW',
    });
  });

  return rows;
}
