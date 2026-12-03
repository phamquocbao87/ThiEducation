import { BaseModuleService } from '../../../shared/services/BaseModuleService.js';
import { db, IS_FIREBASE_ENABLED } from '../../../core/services/firebase.js';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { CONTRACT_SOURCE, PAYROLL_STATUS } from '../models/contracts.model.js';

/**
 * PayrollAggregationService — Dedicated Sub-Feature Service (1 Sub-Feature = 1 Class)
 * Cô lập hoàn toàn trong `src/modules/contracts/`, tự tổng hợp dữ liệu vận hành thực tế
 * (`session_evaluations`, `classes`, `users`) kết hợp với dữ liệu đã chốt (`contracts`, `payrolls`).
 */
export class PayrollAggregationService extends BaseModuleService {
  /**
   * Chuẩn hóa ngày dạy (`YYYY-MM-DD` hoặc `DD/MM/YYYY`) sang khóa tháng `YYYY-MM`
   */
  static normalizeMonthKey(dateStr = '') {
    const raw = String(dateStr || '').trim();
    if (!raw) return '';
    const ymd = raw.match(/^(\d{4})-(\d{1,2})/);
    if (ymd) return `${ymd[1]}-${String(ymd[2]).padStart(2, '0')}`;
    const dmy = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (dmy) return `${dmy[3]}-${String(dmy[2]).padStart(2, '0')}`;
    const parsed = Date.parse(raw);
    if (!Number.isNaN(parsed)) {
      const d = new Date(parsed);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    }
    return '';
  }

  /**
   * Đọc danh sách đánh giá/buổi dạy thực tế từ `session_evaluations`
   * - Nếu là Giáo viên (`teacherOnlyId`), lọc `where('teacherId', '==', teacherOnlyId)` để tuân thủ Firestore Rules.
   */
  static async fetchSessionEvaluations({ teacherOnlyId = null } = {}) {
    if (!IS_FIREBASE_ENABLED || !db) return [];
    try {
      const colRef = collection(db, 'session_evaluations');
      const source = teacherOnlyId
        ? query(colRef, where('teacherId', '==', String(teacherOnlyId)))
        : colRef;
      const snap = await getDocs(source);
      return snap.docs.map((d) => ({ ...d.data(), id: d.id }));
    } catch (err) {
      console.warn('[PayrollAggregationService] Lỗi đọc session_evaluations:', err.message);
      return [];
    }
  }

  /**
   * Trích xuất danh sách các tháng có dữ liệu (sắp xếp mới nhất lên đầu)
   */
  static extractAvailableMonths(evaluations = [], storedPayrolls = [], storedStaffPayrolls = []) {
    const set = new Set();
    const nowMonth = new Date().toISOString().slice(0, 7);
    set.add(nowMonth);

    (evaluations || []).forEach((ev) => {
      const mk = this.normalizeMonthKey(ev?.date || ev?.sessionDate || ev?.createdAt);
      if (mk) set.add(mk);
    });
    [...(storedPayrolls || []), ...(storedStaffPayrolls || [])].forEach((p) => {
      if (p?.month && /^\d{4}-\d{2}$/.test(String(p.month))) {
        set.add(String(p.month));
      }
    });

    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }

  /**
   * Tổng hợp Bảng Lương Giáo Viên từ buổi dạy thực tế (`session_evaluations`), lớp học (`classes`),
   * định mức (`contracts` hoặc `users.hourlyRate`) và phiếu lương đã lưu (`payrolls`).
   */
  static buildTeacherPayrolls({
    teachers = [],
    classes = [],
    evaluations = [],
    contracts = [],
    storedPayrolls = [],
    selectedMonth = 'ALL',
  }) {
    const teacherById = new Map();
    (teachers || []).forEach((t) => {
      const tid = String(t.id || t.code || '').trim();
      if (tid) teacherById.set(tid, t);
    });

    const classById = new Map();
    (classes || []).forEach((c) => {
      const cid = String(c.id || c.code || '').trim();
      if (cid) classById.set(cid, c);
    });

    const contractByTeacher = new Map();
    (contracts || []).forEach((c) => {
      const tid = String(c.teacherId || '').trim();
      if (tid && !contractByTeacher.has(tid)) {
        contractByTeacher.set(tid, c);
      }
    });

    // Gom nhóm buổi dạy theo key `${teacherId}__${monthKey}`
    const grouped = new Map();
    (evaluations || []).forEach((ev) => {
      const tid = String(ev?.teacherId || '').trim();
      if (!tid || !teacherById.has(tid)) return;
      const monthKey = this.normalizeMonthKey(ev?.date || ev?.sessionDate || ev?.createdAt);
      if (!monthKey) return;
      if (selectedMonth && selectedMonth !== 'ALL' && monthKey !== selectedMonth) return;

      const key = `${tid}__${monthKey}`;
      if (!grouped.has(key)) {
        grouped.set(key, {
          teacherId: tid,
          month: monthKey,
          sessionsCount: 0,
          byClass: new Map(),
        });
      }
      const bucket = grouped.get(key);
      bucket.sessionsCount += 1;

      const cid = String(ev?.classId || 'UNKNOWN').trim();
      const clsObj = classById.get(cid);
      const clsName = clsObj?.name || ev?.className || cid;
      if (!bucket.byClass.has(cid)) {
        bucket.byClass.set(cid, { classId: cid, className: clsName, sessionsCount: 0 });
      }
      bucket.byClass.get(cid).sessionsCount += 1;
    });

    // Map các phiếu lương đã lưu trong `payrolls`
    const storedMap = new Map();
    (storedPayrolls || []).forEach((p) => {
      const tid = String(p.teacherId || '').trim();
      const m = String(p.month || '').trim();
      if (!tid || !m) return;
      if (selectedMonth && selectedMonth !== 'ALL' && m !== selectedMonth) return;
      storedMap.set(`${tid}__${m}`, p);
    });

    const allKeys = new Set([...grouped.keys(), ...storedMap.keys()]);
    const result = [];

    allKeys.forEach((key) => {
      const [tid, month] = key.split('__');
      const teacher = teacherById.get(tid);
      if (!teacher) return;
      const agg = grouped.get(key);
      const stored = storedMap.get(key);
      const contract = contractByTeacher.get(tid);

      const ratePerSession = Number(
        stored?.ratePerSession || contract?.ratePerSession || teacher?.hourlyRate || 450000
      );
      const totalSessions = stored ? Number(stored.totalSessions) || 0 : agg?.sessionsCount || 0;
      const bonus = Number(stored?.bonus) || 0;
      const deduction = Number(stored?.deduction) || 0;
      const totalSalary =
        stored && stored.totalSalary != null
          ? Number(stored.totalSalary)
          : totalSessions * ratePerSession + bonus - deduction;

      const classBreakdown = agg
        ? Array.from(agg.byClass.values()).sort((a, b) => a.classId.localeCompare(b.classId))
        : Array.isArray(stored?.classBreakdown)
        ? stored.classBreakdown
        : [];

      const safeMonthCode = month.replace('-', '');
      result.push({
        id: stored?.id || `PAY-${tid}-${safeMonthCode}`,
        teacherId: tid,
        teacherName: stored?.teacherName || teacher.name || tid,
        teacherEmail: teacher.email || '',
        contractId: stored?.contractId || contract?.id || `HS-${tid}`,
        month,
        totalSessions,
        computedSessions: agg?.sessionsCount || totalSessions,
        ratePerSession,
        bonus,
        deduction,
        totalSalary,
        classBreakdown,
        status: stored?.status || PAYROLL_STATUS.DRAFT_AUTO,
        isComputedPreview: !stored,
        adjustmentSlips: Array.isArray(stored?.adjustmentSlips) ? stored.adjustmentSlips : [],
        adjustmentReason: stored?.adjustmentReason || '',
        auditLogs: Array.isArray(stored?.auditLogs) ? stored.auditLogs : [],
        academicReviewedById: stored?.academicReviewedById || null,
        academicReviewedByName: stored?.academicReviewedByName || null,
        academicReviewedAt: stored?.academicReviewedAt || null,
        directorApprovedById: stored?.directorApprovedById || null,
        directorApprovedByName: stored?.directorApprovedByName || null,
        directorApprovedAt: stored?.directorApprovedAt || null,
        disbursedById: stored?.disbursedById || null,
        disbursedByName: stored?.disbursedByName || null,
        disbursedAt: stored?.disbursedAt || null,
        approvedAt: stored?.approvedAt || null,
        disbursedAtLegacy: stored?.disbursedAt || null,
      });
    });

    // Sắp xếp tháng mới nhất lên đầu, sau đó theo tên GV
    return result.sort(
      (a, b) => b.month.localeCompare(a.month) || a.teacherName.localeCompare(b.teacherName)
    );
  }

  /**
   * Tổng hợp Hợp Đồng & Hồ Sơ Định Mức Giáo Viên (kết hợp `contracts` + `users` + `classes`)
   */
  static buildTeacherContracts({ teachers = [], classes = [], storedContracts = [] }) {
    const activeTeachers = Array.isArray(teachers) ? teachers : [];
    const activeTeacherIds = new Set(activeTeachers.map((t) => String(t.id || t.code)));

    const validStored = (storedContracts || [])
      .filter((c) => activeTeacherIds.has(String(c.teacherId || '')))
      .map((c) => ({
        ...c,
        source: CONTRACT_SOURCE.STORED,
        isComputedPreview: false,
      }));

    const teachersWithStored = new Set(validStored.map((c) => String(c.teacherId || '')));
    const synthesized = [];

    activeTeachers.forEach((t) => {
      const tid = String(t.id || t.code || '').trim();
      if (!tid || teachersWithStored.has(tid)) return;

      const assignedClasses = (classes || []).filter(
        (c) => String(c.teacherId || '') === tid && !c.isDeleted
      );
      const activeStudentCount = assignedClasses.reduce(
        (sum, c) => sum + (Array.isArray(c.studentIds) ? c.studentIds.length : 0),
        0
      );

      synthesized.push({
        id: `HS-${tid}`,
        teacherId: tid,
        teacherName: t.name || tid,
        teacherEmail: t.email || '',
        type: 'Full-time Native',
        ratePerSession: Number(t.hourlyRate || 450000),
        minSessionsPerMonth: 24,
        startDate: '2026-11-01',
        endDate: '2027-10-31',
        status: 'Profile Synced',
        source: CONTRACT_SOURCE.PROFILE_SYNCED,
        isComputedPreview: true,
        assignedClassesCount: assignedClasses.length,
        assignedClassCodes: assignedClasses.map((c) => c.id || c.code).filter(Boolean),
        activeStudentCount,
      });
    });

    return [...validStored, ...synthesized];
  }

  /**
   * Tổng hợp Bảng Lương Nhân Sự Nội Bộ (`academic`, `lesson_planner`, `accountant`, `director`)
   * kết hợp với phiếu lương đã chốt trong `payrolls` (`recipientType === 'STAFF'`).
   */
  static buildStaffPayrolls({
    allSystemUsers = [],
    classes = [],
    storedStaffPayrolls = [],
    selectedMonth = 'ALL',
  }) {
    const targetRoles = new Set(['academic', 'lesson_planner', 'accountant', 'director']);
    const staffUsers = (allSystemUsers || []).filter(
      (u) =>
        targetRoles.has(String(u.role || '').toLowerCase()) &&
        !u.isDeleted &&
        u.status !== 'deleted' &&
        u.status !== 'locked'
    );

    const activeClasses = (classes || []).filter((c) => !c.isDeleted);
    const totalStudents = activeClasses.reduce(
      (sum, c) => sum + (Array.isArray(c.studentIds) ? c.studentIds.length : 0),
      0
    );

    const monthKey =
      selectedMonth && selectedMonth !== 'ALL'
        ? selectedMonth
        : new Date().toISOString().slice(0, 7);

    const storedByStaffId = new Map();
    (storedStaffPayrolls || []).forEach((st) => {
      const sid = String(st.staffId || st.id || '').trim();
      const stMonth = String(st.month || '').trim();
      if (!sid) return;
      if (selectedMonth && selectedMonth !== 'ALL' && stMonth && stMonth !== selectedMonth) return;
      storedByStaffId.set(sid, st);
    });

    const roleTitles = {
      director: 'Giám đốc Điều hành',
      accountant: 'Kế toán Trưởng',
      academic: 'Chuyên viên Giáo vụ',
      lesson_planner: 'Chuyên viên Soạn Giáo Án',
    };

    return staffUsers.map((u) => {
      const uid = String(u.id || u.code || '').trim();
      const stored = storedByStaffId.get(uid);
      const roleKey = String(u.role || '').toLowerCase();

      const baseSalary = Number(stored?.baseSalary ?? u.baseSalary ?? 0);
      const kpiBonus = Number(stored?.kpiBonus ?? 0);
      const totalSalary =
        stored && stored.totalSalary != null ? Number(stored.totalSalary) : baseSalary + kpiBonus;

      return {
        id: stored?.id || `STAFF-${uid}-${monthKey.replace('-', '')}`,
        staffId: uid,
        name: stored?.name || u.name || uid,
        role: roleKey,
        position: stored?.position || roleTitles[roleKey] || roleKey,
        month: stored?.month || monthKey,
        managedClasses: stored?.managedClasses ?? activeClasses.length,
        managedStudents: stored?.managedStudents ?? totalStudents,
        completedTasks: stored?.completedTasks ?? 100,
        baseSalary,
        kpiBonus,
        totalSalary,
        payrollStatus: stored?.payrollStatus || PAYROLL_STATUS.DRAFT_AUTO,
        isComputedPreview: !stored,
        approvedAt: stored?.approvedAt || null,
        disbursedAt: stored?.disbursedAt || null,
      };
    });
  }
}

export default PayrollAggregationService;
