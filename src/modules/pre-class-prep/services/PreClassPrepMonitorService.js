import { collection, getDocs, query, where } from 'firebase/firestore';
import { auth, db, IS_FIREBASE_ENABLED } from '../../../core/services/firebase';
import { BaseModuleService } from '../../../shared/services/BaseModuleService';
import { ClassService } from '../../courses/services/ClassService';
import { UserService } from '../../users/services/UserService';
import { PreClassPrepReportService, PREP_STATUS } from '../../lesson-reader';

/**
 * PreClassPrepMonitorService — Dedicated Sub-Feature Service (1 Sub-Feature = 1 Class)
 * - Nạp báo cáo chuẩn bị bài trước giờ học đã cô lập chặt chẽ theo 6 Roles RBAC:
 *   + academic / director / admin: Toàn trường, kèm SĐT Phụ huynh + quyền nhắc cá nhân & hàng loạt.
 *   + teacher: Chỉ các lớp GV phụ trách + quyền nhắc cá nhân & hàng loạt trong lớp dạy, TUYỆT ĐỐI ẨN 100% SĐT Phụ huynh, Zalo và Học phí.
 *   + student / accountant: Không có quyền truy cập (trả về dữ liệu rỗng).
 */
export class PreClassPrepMonitorService extends BaseModuleService {
  static async getScopedPrepDataset(currentUser, isEnglish = false) {
    if (!currentUser) {
      return this.buildEmptyDataset();
    }

    const role = String(currentUser.role || '').toLowerCase();
    const uid = String(currentUser.id || currentUser.code || '');

    if (!['academic', 'director', 'admin', 'teacher'].includes(role)) {
      return this.buildEmptyDataset();
    }

    if (IS_FIREBASE_ENABLED && auth && typeof auth.authStateReady === 'function') {
      try {
        await auth.authStateReady();
      } catch {
        // non-blocking fallback
      }
    }

    const fetchScopedUsers = async () => {
      if (role === 'teacher' && IS_FIREBASE_ENABLED && db) {
        try {
          const snap = await getDocs(
            query(collection(db, UserService.COLLECTION_NAME), where('role', '==', 'student'))
          );
          if (!snap.empty) {
            return snap.docs
              .map((d) => ({ ...d.data(), firestoreDocId: d.id }))
              .filter((u) => !u.isDeleted && !u.isMock);
          }
        } catch (err) {
          console.warn('[PreClassPrepMonitorService] Lỗi truy vấn student users cho GV:', err?.message);
        }
      }
      return UserService.getAllUsers().catch(() => []);
    };

    const [allClasses, allUsers] = await Promise.all([
      ClassService.getAllClasses(role === 'teacher' ? { teacherId: uid } : {}).catch(() => []),
      fetchScopedUsers(),
    ]);

    const activeClasses = (allClasses || []).filter(
      (c) => c && !c.isDeleted && c.status !== 'Deleted'
    );

    let scopedClasses = activeClasses;
    if (role === 'teacher') {
      scopedClasses = activeClasses.filter(
        (c) =>
          String(c.teacherId || '') === uid ||
          (currentUser.name && c.teacherName && String(c.teacherName) === String(currentUser.name))
      );
    }

    const report = await PreClassPrepReportService.buildPrepReport({
      classes: scopedClasses,
      users: allUsers || [],
      userRole: role,
      isEnglish,
    });

    const plannedClasses = (report?.classReports || []).filter(
      (c) => c.hasLessonPlan && c.totalStudents > 0
    );

    const studentRows = [];
    plannedClasses.forEach((cls) => {
      (cls.students || []).forEach((st) => {
        studentRows.push({
          ...st,
          rowKey: `${cls.classId}_${st.studentId}`,
          courseLevel: cls.courseLevel || 'Wonders ELA',
          schedule: cls.schedule || '',
        });
      });
    });

    // Sắp xếp ưu tiên: Chưa đọc -> Đọc lướt -> Đọc sau giờ -> Đã đọc tốt; cùng nhóm ưu tiên điểm rèn luyện thấp lên trước
    const statusPriority = {
      [PREP_STATUS.NOT_STARTED]: 0,
      [PREP_STATUS.SKIMMED]: 1,
      [PREP_STATUS.POST_READ]: 2,
      [PREP_STATUS.PREPARED]: 3,
    };
    studentRows.sort((a, b) => {
      const diff = (statusPriority[a.prepStatus] ?? 9) - (statusPriority[b.prepStatus] ?? 9);
      if (diff !== 0) return diff;
      return (a.conductScore || 0) - (b.conductScore || 0);
    });

    return {
      summary: report?.summary || this.buildEmptyDataset().summary,
      plannedClasses,
      allClassReports: report?.classReports || [],
      studentRows,
      needsAttentionStudents: report?.needsAttentionStudents || [],
    };
  }

  static buildEmptyDataset() {
    return {
      summary: {
        totalClassesMonitored: 0,
        totalActiveClasses: 0,
        totalStudentsMonitored: 0,
        totalPrepared: 0,
        totalSkimmed: 0,
        totalNotStarted: 0,
        overallReadinessRate: 0,
        overallEngagedRate: 0,
        avgConductScore: 0,
        totalOpenQuestions: 0,
      },
      plannedClasses: [],
      allClassReports: [],
      studentRows: [],
      needsAttentionStudents: [],
    };
  }

  static canUserRemindRow(studentRow, senderUser) {
    if (!studentRow?.studentId || !studentRow?.classId || !senderUser) return false;
    const role = String(senderUser.role || '').toLowerCase();
    if (['academic', 'director', 'admin'].includes(role)) return true;
    if (role === 'teacher') {
      const uid = String(senderUser.id || senderUser.code || '');
      if (!studentRow.teacherId && !studentRow.teacherName) return true;
      return (
        (Boolean(uid) && String(studentRow.teacherId || '') === uid) ||
        Boolean(
          senderUser.name &&
            studentRow.teacherName &&
            String(studentRow.teacherName) === String(senderUser.name)
        )
      );
    }
    return false;
  }

  static async sendSingleReminder({ studentRow, senderUser, isEnglish = false }) {
    if (!studentRow?.studentId || !studentRow?.classId) return null;
    if (senderUser && !this.canUserRemindRow(studentRow, senderUser)) {
      throw new Error(
        isEnglish
          ? 'You can only send reading reminders to students in your assigned classes.'
          : 'Bạn chỉ được phép gửi nhắc đọc bài cho học viên thuộc lớp mình phụ trách.'
      );
    }
    return PreClassPrepReportService.sendPreClassPrepReminder({
      studentId: studentRow.studentId,
      studentName: studentRow.studentName,
      classId: studentRow.classId,
      className: studentRow.className,
      sessionIndex: studentRow.sessionIndex,
      senderUser,
      isEnglish,
    });
  }

  /**
   * Gửi nhắc hàng loạt cho danh sách học viên chưa chuẩn bị bài (chạy theo batch an toàn)
   */
  static async sendBulkReminders({ studentRows = [], senderUser, isEnglish = false }) {
    const targets = (studentRows || []).filter(
      (r) => r && r.prepStatus !== PREP_STATUS.PREPARED && r.studentId && r.classId
    );
    if (targets.length === 0) return { sentCount: 0, failedCount: 0, sentKeys: [] };

    const results = await Promise.allSettled(
      targets.map((row) =>
        this.sendSingleReminder({
          studentRow: row,
          senderUser,
          isEnglish,
        }).then(() => `${row.classId}_${row.studentId}`)
      )
    );

    const sentKeys = [];
    let failedCount = 0;
    results.forEach((res) => {
      if (res.status === 'fulfilled' && res.value) {
        sentKeys.push(res.value);
      } else {
        failedCount += 1;
      }
    });

    return {
      sentCount: sentKeys.length,
      failedCount,
      sentKeys,
    };
  }
}

export default PreClassPrepMonitorService;
