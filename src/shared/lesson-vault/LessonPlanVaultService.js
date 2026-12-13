import { collection, deleteDoc, doc, getDoc, getDocs, query, runTransaction, setDoc, where } from 'firebase/firestore';
import { auth, db, IS_FIREBASE_ENABLED } from '../../core/services/firebase';
import { BaseModuleService } from '../services/BaseModuleService';
import { ClassroomRealtimeService } from '../services/ClassroomRealtimeService';
import { generateClassSessionDates } from '../utils/classSessionUtils';
import { LESSON_PLAN_STATUS } from '../models/classroom.model';
import { MaterialService } from '../../modules/materials/services/MaterialService';
import {
  buildBulkApplyMapping,
  buildPlanPayloadFromTemplate,
  buildTemplateRecord,
  canAccessLessonVault,
  canManageOfficialTemplates,
  filterTemplatesForActor,
  isPlanContentPopulated,
  normalizeVaultLevelCode,
  TEMPLATE_SCOPES,
} from './lessonPlanVault.model';

function stripUndefinedDeep(obj) {
  if (Array.isArray(obj)) {
    return obj.map((item) => stripUndefinedDeep(item));
  }
  if (obj && typeof obj === 'object') {
    const clean = {};
    Object.entries(obj).forEach(([k, v]) => {
      if (v !== undefined) {
        clean[k] = stripUndefinedDeep(v);
      }
    });
    return clean;
  }
  return obj;
}

export class LessonPlanVaultService extends BaseModuleService {
  static COLLECTION_NAME = 'lesson_plan_templates';

  static async _ensureAuthReady() {
    if (IS_FIREBASE_ENABLED && auth?.authStateReady) {
      await auth.authStateReady();
    }
  }

  /**
   * Xác định cấp độ chuẩn của 1 lớp học (tra từ chính lớp hoặc tra lên khóa học cha)
   */
  static async resolveClassVaultLevel(cls, coursesCache = null) {
    if (!cls) return 'GENERAL';
    const direct = normalizeVaultLevelCode(
      cls.courseLevel || cls.level || cls.curriculumLevelCode || cls.levelCode || '',
      `${cls.courseName || ''} ${cls.name || ''}`
    );
    if (direct && direct !== 'GENERAL') return direct;

    if (cls.courseId) {
      if (Array.isArray(coursesCache)) {
        const matched = coursesCache.find((c) => String(c?.id) === String(cls.courseId));
        if (matched) {
          const fromCache = normalizeVaultLevelCode(matched.level || matched.courseLevel || '', matched.name || '');
          if (fromCache && fromCache !== 'GENERAL') return fromCache;
        }
      }
      if (IS_FIREBASE_ENABLED && db) {
        try {
          await this._ensureAuthReady();
          const cSnap = await getDoc(doc(db, 'courses', String(cls.courseId)));
          if (cSnap.exists()) {
            const cData = cSnap.data() || {};
            const resolved = normalizeVaultLevelCode(cData.level || cData.courseLevel || '', cData.name || '');
            if (resolved && resolved !== 'GENERAL') return resolved;
          }
        } catch {
          // Ignore course lookup failure
        }
      }
    }
    return direct || 'GENERAL';
  }

  /**
   * Trả về tập hợp các Cấp độ Giáo trình mà Giáo viên hiện tại đang phụ trách giảng dạy
   */
  static async resolveTeacherAllowedLevels(actor, providedClasses = null) {
    const role = String(actor?.role || '').trim().toLowerCase();
    const actorId = String(actor?.id || actor?.userId || '').trim();
    if (role !== 'teacher' || !actorId) return null;

    let teacherClasses = Array.isArray(providedClasses)
      ? providedClasses.filter((c) => c && !c.isDeleted && String(c.teacherId) === actorId)
      : null;

    if (!teacherClasses && IS_FIREBASE_ENABLED && db) {
      try {
        await this._ensureAuthReady();
        const q = query(collection(db, 'classes'), where('teacherId', '==', actorId));
        const snap = await getDocs(q);
        teacherClasses = snap.docs
          .map((d) => ({ ...d.data(), id: d.id }))
          .filter((c) => !c.isDeleted && c.status !== 'Deleted');
      } catch {
        teacherClasses = [];
      }
    }

    const levelSet = new Set();
    for (const cls of teacherClasses || []) {
      const lvl = await this.resolveClassVaultLevel(cls);
      if (lvl) levelSet.add(lvl);
    }
    return levelSet;
  }

  /**
   * Đọc danh sách Kho Giáo Án Mẫu theo phân quyền 7 Roles
   * - Teacher chỉ query OFFICIAL + PERSONAL của chính mình để khớp 100% Firestore Security Rules
   */
  static async listTemplates(actor, { classes = null } = {}) {
    const role = String(actor?.role || '').trim().toLowerCase();
    const actorId = String(actor?.id || actor?.userId || '').trim();
    if (!canAccessLessonVault(role) || !IS_FIREBASE_ENABLED || !db) return [];

    await this._ensureAuthReady();
    const colRef = collection(db, this.COLLECTION_NAME);
    const docsMap = new Map();

    if (role === 'teacher') {
      const [officialSnap, sharedSnap, personalSnap] = await Promise.all([
        getDocs(query(colRef, where('templateScope', '==', TEMPLATE_SCOPES.OFFICIAL))).catch(() => ({ docs: [] })),
        getDocs(query(colRef, where('templateScope', '==', TEMPLATE_SCOPES.SHARED))).catch(() => ({ docs: [] })),
        actorId
          ? getDocs(
              query(
                colRef,
                where('templateScope', '==', TEMPLATE_SCOPES.PERSONAL),
                where('ownerTeacherId', '==', actorId)
              )
            ).catch(() => ({ docs: [] }))
          : Promise.resolve({ docs: [] }),
      ]);
      officialSnap.docs.forEach((d) => docsMap.set(d.id, { ...d.data(), id: d.id }));
      sharedSnap.docs.forEach((d) => docsMap.set(d.id, { ...d.data(), id: d.id }));
      personalSnap.docs.forEach((d) => docsMap.set(d.id, { ...d.data(), id: d.id }));
    } else {
      const allSnap = await getDocs(colRef);
      allSnap.docs.forEach((d) => docsMap.set(d.id, { ...d.data(), id: d.id }));
    }

    const allowedLevels = role === 'teacher' ? await this.resolveTeacherAllowedLevels(actor, classes) : null;
    return filterTemplatesForActor(Array.from(docsMap.values()), actor, allowedLevels);
  }

  /**
   * Tạo mới hoặc Cập nhật 1 Mẫu Giáo Án trong Kho (Transaction bảo toàn version & usageCount)
   */
  static async saveTemplate(inputData = {}, actor = {}) {
    const role = String(actor?.role || '').trim().toLowerCase();
    if (!canAccessLessonVault(role)) {
      throw new Error('FORBIDDEN_VAULT_WRITE');
    }
    if (!String(inputData.lessonTitle || '').trim()) {
      throw new Error('LESSON_TITLE_REQUIRED');
    }

    await this._ensureAuthReady();
    const now = Date.now();
    const targetId = String(
      inputData.id ||
        `TPL_${normalizeVaultLevelCode(inputData.curriculumLevel)}_${now}_${Math.random().toString(36).slice(2, 6)}`
    ).trim();
    const docRef = doc(db, this.COLLECTION_NAME, targetId);

    const saved = await runTransaction(db, async (tx) => {
      const snap = await tx.get(docRef);
      const existing = snap.exists() ? { ...snap.data(), id: snap.id } : null;

      if (existing && role === 'teacher') {
        const actorId = String(actor?.id || actor?.userId || '').trim();
        const isTeacherOwned =
          (existing.templateScope === TEMPLATE_SCOPES.PERSONAL ||
            existing.templateScope === TEMPLATE_SCOPES.SHARED) &&
          String(existing.ownerTeacherId || '') === actorId;
        if (!isTeacherOwned) {
          throw new Error('FORBIDDEN_OFFICIAL_TEMPLATE_EDIT');
        }
      }

      const record = stripUndefinedDeep(
        buildTemplateRecord({ ...inputData, id: targetId }, actor, existing, now)
      );
      tx.set(docRef, record);
      return record;
    });

    return saved;
  }

  /**
   * Duyệt nâng cấp Mẫu Cá Nhân của Giáo viên (`PERSONAL`) thành Mẫu Chuẩn Trung Tâm (`OFFICIAL`)
   */
  static async promoteTemplateToOfficial(templateId, actor = {}) {
    const role = String(actor?.role || '').trim().toLowerCase();
    if (!canManageOfficialTemplates(role)) {
      throw new Error('FORBIDDEN_PROMOTE_OFFICIAL');
    }
    await this._ensureAuthReady();
    const docRef = doc(db, this.COLLECTION_NAME, String(templateId));

    return runTransaction(db, async (tx) => {
      const snap = await tx.get(docRef);
      if (!snap.exists()) throw new Error('TEMPLATE_NOT_FOUND');
      const existing = { ...snap.data(), id: snap.id };
      const nowIso = new Date().toISOString();
      const next = stripUndefinedDeep({
        ...existing,
        templateScope: TEMPLATE_SCOPES.OFFICIAL,
        promotedBy: String(actor?.id || 'ADMIN'),
        promotedByName: String(actor?.name || actor?.id || 'Academic'),
        promotedAt: nowIso,
        version: Math.max(1, (Number(existing.version) || 1) + 1),
        updatedAt: nowIso,
      });
      tx.set(docRef, next);
      return next;
    });
  }

  /**
   * Chia sẻ 1 mẫu Cá Nhân (`PERSONAL`) thành Dùng Chung Cấp Độ (`SHARED`) để các cô dạy cùng cấp độ áp sang lớp mình được
   * (Vẫn giữ nguyên `ownerTeacherId` để chỉ tác giả hoặc Quản lý/Lesson Planner mới được Sửa/Xóa)
   */
  static async shareTemplateToLevel(templateId, actor = {}) {
    const role = String(actor?.role || '').trim().toLowerCase();
    if (!canAccessLessonVault(role)) {
      throw new Error('FORBIDDEN_SHARE_TEMPLATE');
    }
    await this._ensureAuthReady();
    const docRef = doc(db, this.COLLECTION_NAME, String(templateId));
    const actorId = String(actor?.id || actor?.userId || '').trim();

    return runTransaction(db, async (tx) => {
      const snap = await tx.get(docRef);
      if (!snap.exists()) throw new Error('TEMPLATE_NOT_FOUND');
      const existing = { ...snap.data(), id: snap.id };

      if (
        role === 'teacher' &&
        (existing.templateScope !== TEMPLATE_SCOPES.PERSONAL ||
          String(existing.ownerTeacherId || '') !== actorId)
      ) {
        throw new Error('FORBIDDEN_SHARE_TEMPLATE');
      }

      const nowIso = new Date().toISOString();
      const next = stripUndefinedDeep({
        ...existing,
        templateScope: TEMPLATE_SCOPES.SHARED,
        sharedBy: actorId || 'USER',
        sharedAt: nowIso,
        version: Math.max(1, (Number(existing.version) || 1) + 1),
        updatedAt: nowIso,
      });
      tx.set(docRef, next);
      return next;
    });
  }

  /**
   * Xóa mềm Mẫu Giáo Án (`isDeleted: true` — bảo toàn trạng thái qua F5, không sống lại)
   */
  static async softDeleteTemplate(templateId, actor = {}) {
    const role = String(actor?.role || '').trim().toLowerCase();
    if (!canAccessLessonVault(role)) throw new Error('FORBIDDEN');
    await this._ensureAuthReady();
    const docRef = doc(db, this.COLLECTION_NAME, String(templateId));
    const snap = await getDoc(docRef);
    if (!snap.exists()) return true;
    const existing = snap.data() || {};
    const actorId = String(actor?.id || actor?.userId || '').trim();

    const isTeacherOwned =
      (existing.templateScope === TEMPLATE_SCOPES.PERSONAL ||
        existing.templateScope === TEMPLATE_SCOPES.SHARED) &&
      String(existing.ownerTeacherId || '') === actorId;
    if (role === 'teacher' && !isTeacherOwned) {
      throw new Error('FORBIDDEN_DELETE_OFFICIAL');
    }

    const nowIso = new Date().toISOString();
    await setDoc(
      docRef,
      {
        isDeleted: true,
        deletedAt: nowIso,
        deletedBy: actorId || 'USER',
        updatedAt: nowIso,
      },
      { merge: true }
    );
    return true;
  }

  /**
   * Xóa cứng (chỉ dùng cho dọn rác QC Zero-Residue Teardown)
   */
  static async hardDeleteTemplateForTeardown(templateId) {
    if (!templateId || !IS_FIREBASE_ENABLED || !db) return;
    await this._ensureAuthReady();
    await deleteDoc(doc(db, this.COLLECTION_NAME, String(templateId)));
  }

  /**
   * Tự động đảm bảo các cuốn sách PDF/Audio đính kèm trong mẫu đã được mở quyền xem cho Lớp Đích
   * (Tuyệt đối không mở cho isSessionRecording hoặc PRIVATE_VAULT)
   */
  static async ensureMaterialsSharedForClass(attachedMaterials = [], targetCls = null, actor = {}) {
    if (!targetCls?.id || !Array.isArray(attachedMaterials) || attachedMaterials.length === 0) return;
    const role = String(actor?.role || '').trim().toLowerCase();
    // lesson_planner không ghi trực tiếp vào collection learning_materials trên firestore.rules
    if (!['admin', 'director', 'academic', 'teacher'].includes(role)) return;

    try {
      const allMaterials = await MaterialService.getAllMaterials();
      const sharedForTarget = new Set(
        MaterialService.getMaterialsSharedForClass(allMaterials, targetCls).map((m) => String(m?.id || ''))
      );
      const allMap = new Map(allMaterials.map((m) => [String(m?.id || ''), m]));

      for (const item of attachedMaterials) {
        if (!item?.id || item.matchScope === 'PRIVATE_VAULT') continue;
        const matId = String(item.id);
        if (sharedForTarget.has(matId)) continue;
        const fullMat = allMap.get(matId);
        if (!fullMat || fullMat.isSessionRecording) continue;

        await MaterialService.shareMaterialToTargets(
          matId,
          [
            {
              targetType: 'class',
              targetId: String(targetCls.id),
              targetName: targetCls.name || targetCls.code || targetCls.id,
            },
          ],
          actor,
          { sendNotification: false }
        ).catch(() => {});
      }
    } catch {
      // Non-blocking material sync
    }
  }

  static async _incrementUsageCount(templateId) {
    if (!templateId || !IS_FIREBASE_ENABLED || !db) return;
    try {
      const docRef = doc(db, this.COLLECTION_NAME, String(templateId));
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(docRef);
        if (!snap.exists()) return;
        const cur = Number(snap.data()?.usageCount) || 0;
        tx.update(docRef, {
          usageCount: cur + 1,
          updatedAt: new Date().toISOString(),
        });
      });
    } catch {
      // Non-blocking usage counter
    }
  }

  /**
   * TIỆN ÍCH 1: Chọn nhanh 1 chạm hiển thị chi tiết ngay tại buổi học (`0ms` Quick Pick)
   */
  static async applyTemplateToClassSession({
    template,
    cls,
    sessionIndex = 1,
    scheduledDate = '',
    status = LESSON_PLAN_STATUS.READY,
    actor = {},
    isEnglish = true,
  }) {
    if (!cls?.id || !template) throw new Error('MISSING_TARGET_CLASS_OR_TEMPLATE');
    await this._ensureAuthReady();

    const idx = Math.max(1, Number(sessionIndex) || 1);
    let targetDate = String(scheduledDate || '').trim();
    if (!targetDate) {
      const total = Math.max(Number(cls.totalSessions) || 12, idx, 24);
      const schedList = generateClassSessionDates(cls, total, isEnglish);
      const matched = schedList.find((s) => Number(s.sessionIndex) === idx);
      targetDate = matched?.date || '';
    }

    const planPayload = buildPlanPayloadFromTemplate(template, {
      sessionIndex: idx,
      scheduledDate: targetDate,
      status,
    });

    const savedPlan = await ClassroomRealtimeService.saveLessonPlan(cls.id, idx, planPayload, actor);
    await this.ensureMaterialsSharedForClass(planPayload.attachedMaterials, cls, actor);
    await this._incrementUsageCount(template.id);

    return savedPlan;
  }

  /**
   * TIỆN ÍCH 4: Áp Bộ Lộ Trình Mẫu Hàng Loạt Cho Lớp Mới Mở (`Buổi startSessionIndex -> N`)
   */
  static async bulkApplyTemplatesToClass({
    templates = [],
    cls,
    startSessionIndex = 1,
    onlyUnplanned = true,
    status = LESSON_PLAN_STATUS.READY,
    actor = {},
    isEnglish = true,
  }) {
    if (!cls?.id || !Array.isArray(templates) || templates.length === 0) {
      return { appliedPlansMap: {}, appliedCount: 0, skippedCount: 0 };
    }
    await this._ensureAuthReady();

    const maxNeeded = Math.max(
      Number(cls.totalSessions) || 12,
      Number(startSessionIndex) + templates.length + 2
    );
    const scheduleSessions = generateClassSessionDates(cls, maxNeeded, isEnglish);
    const mapping = buildBulkApplyMapping({
      templates,
      scheduleSessions,
      existingPlans: cls.lessonPlans || {},
      startSessionIndex,
      onlyUnplanned,
    });

    const appliedPlansMap = {};
    let appliedCount = 0;
    let skippedCount = 0;

    for (const row of mapping) {
      if (row.action === 'SKIP_EXISTING') {
        skippedCount += 1;
        continue;
      }
      const saved = await this.applyTemplateToClassSession({
        template: row.template,
        cls: {
          ...cls,
          lessonPlans: {
            ...(cls.lessonPlans || {}),
            ...appliedPlansMap,
          },
        },
        sessionIndex: row.targetSessionIndex,
        scheduledDate: row.scheduledDate,
        status,
        actor,
        isEnglish,
      });
      appliedPlansMap[row.targetSessionIndex] = saved;
      appliedCount += 1;
    }

    return { appliedPlansMap, appliedCount, skippedCount };
  }

  /**
   * TIỆN ÍCH 3: Trích xuất hàng loạt các buổi học đã soạn đẹp của 1 Lớp hiện có vào Kho Mẫu
   */
  static async importClassSessionsToVault({
    sourceCls,
    sessionIndices = [],
    curriculumLevel = '',
    series = 'McGraw-Hill Wonders (USA)',
    templateScope = TEMPLATE_SCOPES.OFFICIAL,
    actor = {},
  }) {
    if (!sourceCls?.id) throw new Error('SOURCE_CLASS_REQUIRED');
    await this._ensureAuthReady();

    const resolvedLevel =
      curriculumLevel && curriculumLevel !== 'ALL'
        ? normalizeVaultLevelCode(curriculumLevel)
        : await this.resolveClassVaultLevel(sourceCls);

    const plansMap = sourceCls.lessonPlans || {};
    const targetIndices =
      Array.isArray(sessionIndices) && sessionIndices.length > 0
        ? sessionIndices.map(Number).filter((n) => n > 0).sort((a, b) => a - b)
        : Object.keys(plansMap)
            .map(Number)
            .filter((n) => n > 0)
            .sort((a, b) => a - b);

    const createdTemplates = [];
    for (const idx of targetIndices) {
      const plan = plansMap[idx] || plansMap[String(idx)];
      if (!isPlanContentPopulated(plan)) continue;

      const deterministicId = `TPL_${resolvedLevel}_${sourceCls.id}_S${idx}`;
      const saved = await this.saveTemplate(
        {
          id: deterministicId,
          curriculumLevel: resolvedLevel,
          series,
          courseId: sourceCls.courseId || 'ALL',
          orderIndex: idx,
          sessionIndex: idx,
          unitWeek: plan.unitWeek || `Session ${idx}`,
          lessonTitle: plan.lessonTitle || `${sourceCls.name || sourceCls.id} — Session ${idx}`,
          objectives: plan.objectives || [],
          readingLessonGoals: plan.readingLessonGoals || '',
          writingLessonGoals: plan.writingLessonGoals || '',
          readingDailyTime: plan.readingDailyTime || '60+ mins',
          writingDailyTime: plan.writingDailyTime || '30+ mins',
          studentPrep: plan.studentPrep || '',
          homework: plan.homework || '',
          slideLink: plan.slideLink || '',
          teacherNotes: plan.teacherNotes || '',
          attachedMaterials: plan.attachedMaterials || [],
          attachedHubActivities: plan.attachedHubActivities || [],
          templateScope,
          sourceClassId: sourceCls.id,
        },
        actor
      );
      createdTemplates.push(saved);
    }

    return createdTemplates;
  }
}
