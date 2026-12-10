import { BaseModuleService } from '../../../shared/services/BaseModuleService';
import { auth, db, IS_FIREBASE_ENABLED } from '../../../core/services/firebase';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  query,
  where,
} from 'firebase/firestore';
import {
  computeMinRequiredSeconds,
  evaluateMaterialCompletion,
  evaluatePrepStatus,
  mergeMaterialLogMaps,
  mergeReadingLogRecords,
  summarizeMaterialsProgress,
} from '../models/lessonReader.model';
import {
  findClassSession,
  resolveLessonPlanSessionStartMs,
} from '../../../shared/utils/classSessionUtils';

const LOCAL_CACHE_PREFIX = 'lak_lesson_reading_logs_v1';

/**
 * LessonReadingTrackerService — Dedicated Sub-Feature Service (1 Sub-Feature = 1 Class)
 * Quản lý nhật ký thời gian đọc thực tế (Active Reading Time) trên Cloud Firestore (`lesson_reading_logs`)
 * - Cô lập dữ liệu theo từng học viên (studentId).
 * - Hỗ trợ cache LocalStorage 0ms Optimistic UI & bảo toàn qua F5.
 * - Tính toán trạng thái chuẩn bị bài bằng ngưỡng động `max(90, min(300, objectivesCount * 8))` + cuộn >= 80%.
 */
export class LessonReadingTrackerService extends BaseModuleService {
  static COLLECTION_NAME = 'lesson_reading_logs';

  // Hàng đợi tuần tự hóa theo từng logId — chống 100% race condition khi Book Reader và Material Preview cùng flush
  static _writeQueues = new Map();

  static _enqueueWrite(logId, taskFn) {
    const prev = this._writeQueues.get(logId) || Promise.resolve();
    const next = prev.then(taskFn, taskFn);
    const cleanup = next.finally(() => {
      if (this._writeQueues.get(logId) === cleanup) {
        this._writeQueues.delete(logId);
      }
    });
    this._writeQueues.set(logId, cleanup);
    return next;
  }

  static _mergeLogRecords(base, incoming) {
    return mergeReadingLogRecords(base, incoming);
  }

  static buildLogId(classId, sessionIndex, studentId) {
    const cleanClass = String(classId || 'UNKNOWN').trim();
    const cleanSession = Number(sessionIndex) || 1;
    const cleanStudent = String(studentId || 'UNKNOWN').trim();
    return `READ_${cleanClass}_S${cleanSession}_${cleanStudent}`;
  }

  static getCacheKey(studentId) {
    return `${LOCAL_CACHE_PREFIX}_${studentId || 'guest'}`;
  }

  static getLocalCacheMap(studentId) {
    try {
      const raw = localStorage.getItem(this.getCacheKey(studentId));
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  static setLocalCacheItem(studentId, logId, record) {
    try {
      const current = this.getLocalCacheMap(studentId);
      current[logId] = record;
      localStorage.setItem(this.getCacheKey(studentId), JSON.stringify(current));
    } catch {
      // Ignore storage quota errors
    }
  }

  static removeLocalCacheItem(studentId, logId) {
    try {
      const current = this.getLocalCacheMap(studentId);
      if (current[logId]) {
        delete current[logId];
        localStorage.setItem(this.getCacheKey(studentId), JSON.stringify(current));
      }
    } catch {
      // Ignore
    }
  }

  /**
   * Xác định mốc bắt đầu buổi học (sessionStartMs) để phân biệt đọc TRƯỚC giờ học hay SAU giờ học.
   * Ưu tiên tuyệt đối ngày thực tế của giáo án (`lessonPrep.date` + giờ bắt đầu lớp) để học viên đọc sớm
   * các buổi tương lai không bị gán nhầm mốc giờ của buổi học hiện hành.
   */
  static resolveEffectiveSessionStartMs(classItem, lessonPrep) {
    const resolved = resolveLessonPlanSessionStartMs(classItem, lessonPrep);
    if (resolved && resolved > 0) {
      return resolved;
    }
    if (classItem) {
      try {
        const upcoming = findClassSession(classItem, Date.now());
        if (upcoming?.start && upcoming.start > 0) {
          return upcoming.start;
        }
      } catch {
        // Fallback below
      }
    }
    return null;
  }

  /**
   * Merge an toàn 2 map `materialLogs` (local cache vs Firestore) theo nguyên tắc đơn điệu tăng (không bao giờ ghi đè mất giây)
   */
  static mergeMaterialLogs(mapA = {}, mapB = {}) {
    return mergeMaterialLogMaps(mapA, mapB);
  }

  /**
   * Lấy bản ghi đọc bài của 1 học viên cho 1 buổi học cụ thể (ưu tiên merge đơn điệu với LocalCache để chống race condition)
   */
  static async getReadingLog({ classId, sessionIndex, studentId }) {
    if (!classId || !studentId) return null;
    const logId = this.buildLogId(classId, sessionIndex, studentId);
    const cached = this.getLocalCacheMap(studentId)[logId] || null;

    if (IS_FIREBASE_ENABLED && db) {
      try {
        if (typeof auth?.authStateReady === 'function') {
          await auth.authStateReady().catch(() => {});
        }
        const snap = await getDoc(doc(db, this.COLLECTION_NAME, logId));
        if (snap.exists()) {
          const remote = { id: snap.id, ...snap.data() };
          const merged = cached ? this._mergeLogRecords(remote, cached) : remote;
          this.setLocalCacheItem(studentId, logId, merged);
          return merged;
        }
      } catch (err) {
        console.warn('[LessonReadingTrackerService] Lỗi đọc log từ Firestore:', err.message);
      }
    }

    return cached;
  }

  /**
   * Tải toàn bộ nhật ký đọc bài của 1 học viên (để hiển thị badge trên Dashboard cho mọi lớp đang học)
   */
  static async getStudentReadingLogs(studentId) {
    if (!studentId) return {};
    const cacheMap = this.getLocalCacheMap(studentId);

    if (IS_FIREBASE_ENABLED && db) {
      try {
        if (typeof auth?.authStateReady === 'function') {
          await auth.authStateReady().catch(() => {});
        }
        const q = query(
          collection(db, this.COLLECTION_NAME),
          where('studentId', '==', String(studentId))
        );
        const snap = await getDocs(q);
        const merged = { ...cacheMap };
        snap.forEach((d) => {
          const item = { id: d.id, ...d.data() };
          merged[d.id] = merged[d.id] ? this._mergeLogRecords(item, merged[d.id]) : item;
        });
        try {
          localStorage.setItem(this.getCacheKey(studentId), JSON.stringify(merged));
        } catch {
          // ignore
        }
        return merged;
      } catch (err) {
        console.warn('[LessonReadingTrackerService] Lỗi tải danh sách reading logs:', err.message);
      }
    }

    return cacheMap;
  }

  /**
   * Lưu / cộng dồn tiến trình đọc bài thực tế (Heartbeat 30s & Flush khi đóng Reader)
   */
  static async recordReadingProgress({
    classItem,
    lessonPrep,
    studentUser,
    deltaSeconds = 0,
    maxScrollPercent = 0,
    incrementOpenCount = false,
    markCompleted = false,
  }) {
    const classId = classItem?.id || classItem?.code;
    const sessionIndex = Number(lessonPrep?.sessionIndex) || 1;
    const studentId = studentUser?.id || studentUser?.code;

    if (!classId || !studentId) return null;

    const logId = this.buildLogId(classId, sessionIndex, studentId);

    return this._enqueueWrite(logId, async () => {
      const existing = await this.getReadingLog({ classId, sessionIndex, studentId });
      const latestLocal = this.getLocalCacheMap(studentId)[logId] || null;
      const base = this._mergeLogRecords(existing, latestLocal);

      const nowIso = new Date().toISOString();
      const nowMs = Date.now();
      const explicitPlanStartMs = resolveLessonPlanSessionStartMs(classItem, lessonPrep, {
        explicitDateOnly: true,
      });
      const sessionStartMs =
        explicitPlanStartMs ||
        base?.sessionStartMs ||
        this.resolveEffectiveSessionStartMs(classItem, lessonPrep);

      const objectivesCount = Array.isArray(lessonPrep?.objectives) ? lessonPrep.objectives.length : 0;
      const minRequiredSeconds = computeMinRequiredSeconds(objectivesCount);

      const safeDelta = Math.max(0, Math.floor(Number(deltaSeconds) || 0));
      const isBeforeSession = !sessionStartMs || nowMs <= sessionStartMs;

      const prevPre = Number(base?.preClassActiveSeconds) || 0;
      const prevPost = Number(base?.postClassActiveSeconds) || 0;

      const preClassActiveSeconds = prevPre + (isBeforeSession ? safeDelta : 0);
      const postClassActiveSeconds = prevPost + (isBeforeSession ? 0 : safeDelta);
      const totalActiveSeconds = preClassActiveSeconds + postClassActiveSeconds;

      const bestScrollPercent = Math.max(
        Number(base?.maxScrollPercent) || 0,
        Math.min(100, Math.round(Number(maxScrollPercent) || 0))
      );

      const existingMaterialLogs =
        base?.materialLogs && typeof base.materialLogs === 'object' ? base.materialLogs : {};
      const attachedMaterials = Array.isArray(lessonPrep?.attachedMaterials)
        ? lessonPrep.attachedMaterials
        : [];
      const matSummary = summarizeMaterialsProgress(attachedMaterials, existingMaterialLogs);

      const { prepStatus, prepScore } = evaluatePrepStatus({
        preClassActiveSeconds,
        postClassActiveSeconds,
        maxScrollPercent: bestScrollPercent,
        minRequiredSeconds,
        materialsTotalCount: matSummary.materialsTotalCount,
        materialsCompletedCount: matSummary.materialsCompletedCount,
        materialActiveSeconds: matSummary.materialActiveSeconds,
        materialRatio: matSummary.materialRatio,
      });

      const payload = {
        id: logId,
        classId,
        className: classItem?.name || base?.className || '',
        sessionIndex,
        sessionDate: lessonPrep?.date || base?.sessionDate || '',
        lessonTitle: lessonPrep?.lessonTitle || base?.lessonTitle || '',
        sessionStartMs: sessionStartMs || null,
        studentId,
        studentName: studentUser?.name || base?.studentName || '',
        studentCode: studentUser?.code || studentId,
        teacherId: classItem?.teacherId || base?.teacherId || '',
        teacherName: classItem?.teacherName || base?.teacherName || '',
        objectivesCount,
        minRequiredSeconds,
        totalActiveSeconds,
        preClassActiveSeconds,
        postClassActiveSeconds,
        maxScrollPercent: bestScrollPercent,
        materialLogs: existingMaterialLogs,
        materialActiveSeconds: matSummary.materialActiveSeconds,
        materialsOpenedCount: matSummary.materialsOpenedCount,
        materialsCompletedCount: matSummary.materialsCompletedCount,
        materialsTotalCount: matSummary.materialsTotalCount,
        openCount: (Number(base?.openCount) || 0) + (incrementOpenCount ? 1 : 0),
        firstOpenedAt: base?.firstOpenedAt || nowIso,
        lastReadAt: nowIso,
        completedConfirmedAt: markCompleted
          ? nowIso
          : base?.completedConfirmedAt || null,
        prepStatus,
        prepScore,
        notesCount: Number(base?.notesCount) || 0,
        questionsCount: Number(base?.questionsCount) || 0,
        updatedAt: nowIso,
      };

      // 1. Cập nhật cache 0ms Optimistic UI ngay lập tức
      this.setLocalCacheItem(studentId, logId, payload);

      // 2. Đồng bộ Cloud Firestore tuần tự trong hàng đợi
      if (IS_FIREBASE_ENABLED && db) {
        try {
          await setDoc(doc(db, this.COLLECTION_NAME, logId), payload, { merge: true });
        } catch (err) {
          console.warn('[LessonReadingTrackerService] Lỗi lưu reading log lên Firestore:', err.message);
        }
      }

      return payload;
    });
  }

  /**
   * Lưu / cộng dồn tiến trình XEM TÀI LIỆU ĐÍNH KÈM vào ngay cùng bản ghi `lesson_reading_logs`
   * - Không cộng đúp vào `preClassActiveSeconds` của giáo án; lưu tách bạch trong `materialLogs[materialId]`
   *   và tổng hợp vào `materialActiveSeconds`, `materialsCompletedCount`, `materialsTotalCount`.
   */
  static async recordMaterialViewProgress({
    classItem,
    lessonPrep,
    studentUser,
    material,
    deltaSeconds = 0,
    mediaProgressPercent = 0,
    mediaDurationSeconds = 0,
    isDirectMedia = false,
    incrementOpenCount = false,
  }) {
    const classId = classItem?.id || classItem?.code;
    const sessionIndex = Number(lessonPrep?.sessionIndex) || 1;
    const studentId = studentUser?.id || studentUser?.code;
    const materialId = String(material?.id || '').trim();

    if (!classId || !studentId || !materialId) return null;

    const logId = this.buildLogId(classId, sessionIndex, studentId);

    return this._enqueueWrite(logId, async () => {
      const existing = await this.getReadingLog({ classId, sessionIndex, studentId });
      const latestLocal = this.getLocalCacheMap(studentId)[logId] || null;
      const base = this._mergeLogRecords(existing, latestLocal);

      const nowIso = new Date().toISOString();
      const explicitPlanStartMs = resolveLessonPlanSessionStartMs(classItem, lessonPrep, {
        explicitDateOnly: true,
      });
      const sessionStartMs =
        explicitPlanStartMs ||
        base?.sessionStartMs ||
        this.resolveEffectiveSessionStartMs(classItem, lessonPrep);

      const objectivesCount = Array.isArray(lessonPrep?.objectives) ? lessonPrep.objectives.length : 0;
      const minRequiredSeconds = computeMinRequiredSeconds(objectivesCount);

      const existingMaterialLogs =
        base?.materialLogs && typeof base.materialLogs === 'object'
          ? { ...base.materialLogs }
          : {};
      const prevMat = existingMaterialLogs[materialId] || {};

      const safeDelta = Math.max(0, Math.floor(Number(deltaSeconds) || 0));
      const nextMatSeconds = (Number(prevMat.activeSeconds) || 0) + safeDelta;
      const nextMediaProgress = Math.max(
        Number(prevMat.mediaProgressPercent) || 0,
        Math.min(100, Math.round(Number(mediaProgressPercent) || 0))
      );
      const nextMediaDuration = Math.max(
        Number(prevMat.mediaDurationSeconds) || 0,
        Math.round(Number(mediaDurationSeconds) || 0)
      );
      const effectiveDirectMedia = Boolean(isDirectMedia || prevMat.isDirectMedia);

      const matEval = evaluateMaterialCompletion({
        type: material?.type || prevMat.type || 'PDF',
        activeSeconds: nextMatSeconds,
        mediaProgressPercent: nextMediaProgress,
        mediaDurationSeconds: nextMediaDuration,
        isDirectMedia: effectiveDirectMedia,
      });

      existingMaterialLogs[materialId] = {
        materialId,
        title: String(material?.title || prevMat.title || 'Learning Material').trim(),
        type: String(material?.type || prevMat.type || 'PDF').trim(),
        pageLocation: String(material?.pageLocation || prevMat.pageLocation || '').trim(),
        activeSeconds: nextMatSeconds,
        openCount: (Number(prevMat.openCount) || 0) + (incrementOpenCount ? 1 : 0),
        mediaProgressPercent: nextMediaProgress,
        mediaDurationSeconds: nextMediaDuration,
        isDirectMedia: effectiveDirectMedia,
        completed: Boolean(prevMat.completed) || matEval.completed,
        lastViewedAt: nowIso,
      };

      const attachedMaterials = Array.isArray(lessonPrep?.attachedMaterials)
        ? lessonPrep.attachedMaterials
        : [];
      const matSummary = summarizeMaterialsProgress(attachedMaterials, existingMaterialLogs);

      const preClassActiveSeconds = Number(base?.preClassActiveSeconds) || 0;
      const postClassActiveSeconds = Number(base?.postClassActiveSeconds) || 0;
      const totalActiveSeconds = preClassActiveSeconds + postClassActiveSeconds;
      const maxScrollPercent = Number(base?.maxScrollPercent) || 0;

      const { prepStatus, prepScore } = evaluatePrepStatus({
        preClassActiveSeconds,
        postClassActiveSeconds,
        maxScrollPercent,
        minRequiredSeconds,
        materialsTotalCount: matSummary.materialsTotalCount,
        materialsCompletedCount: matSummary.materialsCompletedCount,
        materialActiveSeconds: matSummary.materialActiveSeconds,
        materialRatio: matSummary.materialRatio,
      });

      const payload = {
        id: logId,
        classId,
        className: classItem?.name || base?.className || '',
        sessionIndex,
        sessionDate: lessonPrep?.date || base?.sessionDate || '',
        lessonTitle: lessonPrep?.lessonTitle || base?.lessonTitle || '',
        sessionStartMs: sessionStartMs || null,
        studentId,
        studentName: studentUser?.name || base?.studentName || '',
        studentCode: studentUser?.code || studentId,
        teacherId: classItem?.teacherId || base?.teacherId || '',
        teacherName: classItem?.teacherName || base?.teacherName || '',
        objectivesCount,
        minRequiredSeconds,
        totalActiveSeconds,
        preClassActiveSeconds,
        postClassActiveSeconds,
        maxScrollPercent,
        materialLogs: existingMaterialLogs,
        materialActiveSeconds: matSummary.materialActiveSeconds,
        materialsOpenedCount: matSummary.materialsOpenedCount,
        materialsCompletedCount: matSummary.materialsCompletedCount,
        materialsTotalCount: matSummary.materialsTotalCount,
        openCount: Number(base?.openCount) || 0,
        firstOpenedAt: base?.firstOpenedAt || nowIso,
        lastReadAt: nowIso,
        completedConfirmedAt: base?.completedConfirmedAt || null,
        prepStatus,
        prepScore,
        notesCount: Number(base?.notesCount) || 0,
        questionsCount: Number(base?.questionsCount) || 0,
        updatedAt: nowIso,
      };

      // 1. Cập nhật cache 0ms Optimistic UI ngay lập tức
      this.setLocalCacheItem(studentId, logId, payload);

      // 2. Đồng bộ Cloud Firestore tuần tự trong hàng đợi (đảm bảo 100% đồng bộ trước khi đóng / chuyển trang)
      if (IS_FIREBASE_ENABLED && db) {
        try {
          await setDoc(doc(db, this.COLLECTION_NAME, logId), payload, { merge: true });
        } catch (err) {
          console.warn('[LessonReadingTrackerService] Lỗi lưu materialLogs lên Firestore:', err.message);
        }
      }

      return payload;
    });
  }

  /**
   * Đồng bộ nguyên tử số lượng Ghi chú (notesCount) & Câu hỏi Q&A (questionsCount)
   * vào cả LocalCache lẫn Cloud Firestore thông qua hàng đợi _enqueueWrite (chống race condition với timer 30s)
   */
  static async syncEngagementCount({
    classId,
    sessionIndex,
    studentId,
    notesCount = undefined,
    questionsCount = undefined,
    incrementQuestions = 0,
  }) {
    if (!classId || !studentId) return null;
    const cleanSession = Number(sessionIndex) || 1;
    const logId = this.buildLogId(classId, cleanSession, studentId);

    return this._enqueueWrite(logId, async () => {
      const existing = await this.getReadingLog({ classId, sessionIndex: cleanSession, studentId });
      const latestLocal = this.getLocalCacheMap(studentId)[logId] || null;
      const base = this._mergeLogRecords(existing, latestLocal) || {
        id: logId,
        classId: String(classId),
        sessionIndex: cleanSession,
        studentId: String(studentId),
      };

      const nowIso = new Date().toISOString();
      const nextNotesCount =
        notesCount !== undefined
          ? Math.max(0, Number(notesCount) || 0)
          : Number(base.notesCount) || 0;
      const nextQuestionsCount =
        questionsCount !== undefined
          ? Math.max(0, Number(questionsCount) || 0)
          : Math.max(0, (Number(base.questionsCount) || 0) + (Number(incrementQuestions) || 0));

      const mergedRecord = {
        ...base,
        id: logId,
        classId: String(classId),
        sessionIndex: cleanSession,
        studentId: String(studentId),
        notesCount: nextNotesCount,
        questionsCount: nextQuestionsCount,
        updatedAt: nowIso,
      };

      this.setLocalCacheItem(studentId, logId, mergedRecord);

      if (IS_FIREBASE_ENABLED && db) {
        try {
          await setDoc(
            doc(db, this.COLLECTION_NAME, logId),
            {
              id: logId,
              classId: String(classId),
              sessionIndex: cleanSession,
              studentId: String(studentId),
              notesCount: nextNotesCount,
              questionsCount: nextQuestionsCount,
              updatedAt: nowIso,
            },
            { merge: true }
          );
        } catch (err) {
          console.warn('[LessonReadingTrackerService] Lỗi đồng bộ engagement count:', err.message);
        }
      }

      return mergedRecord;
    });
  }

  /**
   * Xóa bản ghi đọc bài (dùng cho Zero-Residue Teardown / Admin cleanup)
   */
  static async deleteReadingLog({ classId, sessionIndex, studentId }) {
    const logId = this.buildLogId(classId, sessionIndex, studentId);
    this.removeLocalCacheItem(studentId, logId);
    if (IS_FIREBASE_ENABLED && db) {
      try {
        await deleteDoc(doc(db, this.COLLECTION_NAME, logId));
      } catch (err) {
        console.warn('[LessonReadingTrackerService] Lỗi xóa reading log:', err.message);
      }
    }
  }
}

export default LessonReadingTrackerService;
