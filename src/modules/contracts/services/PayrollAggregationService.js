import { BaseModuleService } from '../../../shared/services/BaseModuleService.js';
import { db, IS_FIREBASE_ENABLED } from '../../../core/services/firebase.js';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { CONTRACT_SOURCE, PAYROLL_STATUS } from '../models/contracts.model.js';
import {
  computePayrollTaxAndPayout,
  CONTRACT_FEE_BASIS,
} from '../models/contractTemplate.model.js';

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

    const contractsByTeacher = new Map();
    const effectiveStatuses = new Set(['FULLY_SIGNED', 'Active']);
    (contracts || []).forEach((c) => {
      if (!c || c.isDeleted) return;
      const tid = String(c.teacherId || '').trim();
      if (!tid || !effectiveStatuses.has(String(c.status || ''))) return;
      if (!contractsByTeacher.has(tid)) {
        contractsByTeacher.set(tid, []);
      }
      contractsByTeacher.get(tid).push(c);
    });
    contractsByTeacher.forEach((list) => {
      list.sort((a, b) => {
        const prioA = a.status === 'FULLY_SIGNED' ? 1 : 0;
        const prioB = b.status === 'FULLY_SIGNED' ? 1 : 0;
        if (prioA !== prioB) return prioB - prioA;
        const startCmp = String(b.startDate || b.signDate || '').localeCompare(
          String(a.startDate || a.signDate || '')
        );
        if (startCmp !== 0) return startCmp;
        return String(b.updatedAt || b.createdAt || '').localeCompare(
          String(a.updatedAt || a.createdAt || '')
        );
      });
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
      const teacherContracts = contractsByTeacher.get(tid) || [];
      const contract =
        teacherContracts.find((c) => {
          const sm = this.normalizeMonthKey(c.startDate || c.signDate);
          const em = this.normalizeMonthKey(c.endDate);
          if (sm && month < sm) return false;
          if (em && month > em) return false;
          return true;
        }) || null;

      const ratePerSession = Number(
        stored?.ratePerSession || contract?.ratePerSession || teacher?.hourlyRate || 450000
      );
      const isEditableStage =
        !stored ||
        [PAYROLL_STATUS.DRAFT_AUTO, PAYROLL_STATUS.REVIEWING].includes(stored.status);
      const liveSessions = agg?.sessionsCount || 0;
      const storedSessions = Number(stored?.totalSessions) || 0;
      const totalSessions = stored
        ? isEditableStage
          ? Math.max(storedSessions, liveSessions)
          : storedSessions
        : liveSessions;
      const bonus = Number(stored?.bonus) || 0;
      const deduction = Number(stored?.deduction) || 0;
      const totalSalary =
        stored && !isEditableStage && stored.totalSalary != null
          ? Number(stored.totalSalary)
          : totalSessions * ratePerSession + bonus - deduction;

      const classBreakdown = agg
        ? Array.from(agg.byClass.values()).sort((a, b) => a.classId.localeCompare(b.classId))
        : Array.isArray(stored?.classBreakdown)
        ? stored.classBreakdown
        : [];

      const safeMonthCode = month.replace('-', '');
      const pitRate =
        stored?.withholdingTaxRate ??
        contract?.withholdingTaxRate ??
        null;
      const feeBasis =
        stored?.feeBasis || contract?.feeBasis || CONTRACT_FEE_BASIS.GROSS;
      const taxCalc = computePayrollTaxAndPayout({
        baseAmount: totalSalary,
        pitRate,
        feeBasis,
      });

      result.push({
        id: stored?.id || `PAY-${tid}-${safeMonthCode}`,
        teacherId: tid,
        teacherName: stored?.teacherName || teacher.name || tid,
        teacherEmail: teacher.email || '',
        contractId: stored?.contractId || contract?.id || `HS-${tid}`,
        contractNo: stored?.contractNo || contract?.contractNo || contract?.id || '',
        month,
        totalSessions,
        computedSessions: agg?.sessionsCount || totalSessions,
        ratePerSession,
        bonus,
        deduction,
        totalSalary,
        feeBasis: taxCalc.feeBasis,
        grossTaxableIncome: taxCalc.grossTaxableIncome,
        companyTotalOutlayBeforeVat: taxCalc.companyTotalOutlayBeforeVat,
        withholdingTaxRate: taxCalc.pitRate,
        withholdingTaxAmount: taxCalc.pitAmount,
        netAfterTaxPayout: taxCalc.netAfterTaxPayout,
        hasBir2303: Boolean(stored?.hasBir2303 ?? contract?.hasBir2303 ?? teacher?.hasBir2303),
        birForm2303No: stored?.birForm2303No || contract?.birForm2303No || teacher?.birForm2303No || '',
        bankName: stored?.bankName || contract?.bankName || teacher?.bankName || '',
        bankAccountHolder:
          stored?.bankAccountHolder || contract?.bankAccountHolder || teacher?.bankAccountHolder || '',
        bankAccountNo: stored?.bankAccountNo || contract?.bankAccountNo || teacher?.bankAccountNo || '',
        bankSwiftCode: stored?.bankSwiftCode || contract?.bankSwiftCode || teacher?.bankSwiftCode || '',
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
   * Tách chi tiết từng lớp học của một kỳ lương thành từng hàng độc lập:
   * - Giáo viên có bao nhiêu lớp đang dạy (`activeClasses`) hoặc có ca dạy/phiếu điều chỉnh trong kỳ
   *   thì sinh ra bấy nhiêu hàng lớp học riêng biệt.
   * - Tính riêng: Số buổi lớp đó, Lương buổi dạy lớp đó, Thưởng chuyên cần/Cộng lớp đó (`classBonus`),
   *   Khấu trừ lớp đó (`classDeduction`) và Thành tiền lớp đó (`classNetSalary`).
   */
  static buildClassRowsForPayroll(record = {}, activeClasses = []) {
    const rate = Number(record?.ratePerSession) || 0;
    const breakdownList = Array.isArray(record?.classBreakdown) ? record.classBreakdown : [];
    const slips = Array.isArray(record?.adjustmentSlips) ? record.adjustmentSlips : [];

    const classMetaMap = new Map();
    (activeClasses || []).forEach((c) => {
      const cid = String(c?.classId || c?.id || '').trim();
      if (!cid || cid === 'GENERAL') return;
      classMetaMap.set(cid, {
        classId: cid,
        className: c.className || c.name || cid,
        studentCount: Number(c.studentCount) || 0,
      });
    });

    const sessionsMap = new Map();
    breakdownList.forEach((cb) => {
      const cid = String(cb?.classId || '').trim();
      if (!cid || cid === 'UNKNOWN') return;
      sessionsMap.set(cid, (sessionsMap.get(cid) || 0) + (Number(cb.sessionsCount) || 0));
      if (!classMetaMap.has(cid)) {
        classMetaMap.set(cid, {
          classId: cid,
          className: cb.className || cid,
          studentCount: 0,
        });
      }
    });

    slips.forEach((s) => {
      const cid = String(s?.classId || '').trim();
      if (!cid || cid === 'GENERAL') return;
      if (!classMetaMap.has(cid)) {
        classMetaMap.set(cid, {
          classId: cid,
          className: s.className || cid,
          studentCount: 0,
        });
      }
    });

    const sortedClassIds = Array.from(classMetaMap.keys()).sort((a, b) => a.localeCompare(b));

    const classRows = sortedClassIds.map((cid) => {
      const meta = classMetaMap.get(cid);
      const sessionsCount = sessionsMap.get(cid) || 0;
      const teachingSalary = sessionsCount * rate;
      const classSlips = slips.filter((s) => String(s?.classId || '').trim() === cid);

      const classBonus = classSlips
        .filter((s) => s.type === 'INCREASE')
        .reduce((sum, s) => sum + (Number(s.amount) || 0), 0);
      const classDeduction = classSlips
        .filter((s) => s.type === 'DECREASE')
        .reduce((sum, s) => sum + (Number(s.amount) || 0), 0);
      const classReasonText = classSlips
        .map(
          (s) =>
            `${s.type === 'INCREASE' ? '+' : '-'}${Number(s.amount).toLocaleString('vi-VN')}đ: ${s.reason}`
        )
        .join(' | ');

      return {
        key: `${record.id}__${cid}`,
        classId: cid,
        className: meta.className || cid,
        studentCount: meta.studentCount || 0,
        sessionsCount,
        ratePerSession: rate,
        teachingSalary,
        classSlips,
        classBonus,
        classDeduction,
        classReasonText,
        classNetSalary: teachingSalary + classBonus - classDeduction,
      };
    });

    // Tính phần buổi dạy hoặc điều chỉnh chung chưa gắn mã lớp (tương thích ngược dữ liệu cũ)
    const sumClassSessions = classRows.reduce((sum, r) => sum + r.sessionsCount, 0);
    const unassignedSessions = Math.max(0, (Number(record?.totalSessions) || 0) - sumClassSessions);
    const unassignedTeachingSalary = unassignedSessions * rate;

    const sumClassBonus = classRows.reduce((sum, r) => sum + r.classBonus, 0);
    const sumClassDeduction = classRows.reduce((sum, r) => sum + r.classDeduction, 0);
    const unassignedBonus = Math.max(0, (Number(record?.bonus) || 0) - sumClassBonus);
    const unassignedDeduction = Math.max(0, (Number(record?.deduction) || 0) - sumClassDeduction);
    const unassignedSlips = slips.filter((s) => {
      const cid = String(s?.classId || '').trim();
      return !cid || cid === 'GENERAL';
    });

    const hasGeneralRow =
      unassignedSessions > 0 || unassignedBonus > 0 || unassignedDeduction > 0 || classRows.length === 0;

    const generalAdjustments = hasGeneralRow
      ? {
          unassignedSessions,
          unassignedTeachingSalary,
          bonus: unassignedBonus,
          deduction: unassignedDeduction,
          slips: unassignedSlips,
          reasonText: unassignedSlips
            .map(
              (s) =>
                `${s.type === 'INCREASE' ? '+' : '-'}${Number(s.amount).toLocaleString('vi-VN')}đ: ${s.reason}`
            )
            .join(' | '),
          netAmount: unassignedTeachingSalary + unassignedBonus - unassignedDeduction,
        }
      : null;

    return { classRows, generalAdjustments };
  }

  /**
   * Nhóm danh sách Bảng Lương Giáo Viên theo từng Giáo Viên (`teacherId`),
   * đồng thời giữ nguyên danh sách các lớp giáo viên đang phụ trách (`activeClasses`)
   * hiển thị trực tiếp ngay trên dòng cha khi thu gọn và tách từng lớp thành từng hàng khi sổ xuống.
   */
  static groupTeacherPayrollsByTeacher({ payrolls = [], classes = [], teachers = [] } = {}) {
    const teacherById = new Map();
    (teachers || []).forEach((t) => {
      const tid = String(t.id || t.code || '').trim();
      if (tid) teacherById.set(tid, t);
    });

    const activeClassesByTeacher = new Map();
    (classes || []).forEach((cls) => {
      if (!cls || cls.isDeleted || cls.status === 'Deleted') return;
      const tid = String(cls.teacherId || '').trim();
      const cid = String(cls.id || cls.code || '').trim();
      if (!tid || !cid) return;
      if (!activeClassesByTeacher.has(tid)) {
        activeClassesByTeacher.set(tid, new Map());
      }
      activeClassesByTeacher.get(tid).set(cid, {
        classId: cid,
        className: cls.name || cid,
        studentCount: Array.isArray(cls.studentIds) ? cls.studentIds.length : 0,
        isAssignedActive: true,
      });
    });

    const groupsMap = new Map();
    (payrolls || []).forEach((row) => {
      if (!row) return;
      const tid = String(row.teacherId || row.id || '').trim();
      if (!tid) return;

      if (!groupsMap.has(tid)) {
        const teacherProfile = teacherById.get(tid);
        groupsMap.set(tid, {
          key: `GRP-${tid}`,
          teacherId: tid,
          teacherName: row.teacherName || teacherProfile?.name || tid,
          teacherEmail: row.teacherEmail || teacherProfile?.email || '',
          ratePerSession: Number(row.ratePerSession || teacherProfile?.hourlyRate || 0),
          classMap: new Map(activeClassesByTeacher.get(tid) || []),
          monthlyRecords: [],
        });
      }

      const grp = groupsMap.get(tid);
      grp.monthlyRecords.push(row);

      if (Array.isArray(row.classBreakdown)) {
        row.classBreakdown.forEach((cb) => {
          const cid = String(cb?.classId || '').trim();
          if (!cid) return;
          const existing = grp.classMap.get(cid);
          grp.classMap.set(cid, {
            classId: cid,
            className: existing?.className || cb.className || cid,
            studentCount: existing?.studentCount || 0,
            isAssignedActive: Boolean(existing?.isAssignedActive),
          });
        });
      }
    });

    const result = Array.from(groupsMap.values()).map((grp) => {
      const sortedRecords = [...grp.monthlyRecords].sort((a, b) =>
        String(b.month || '').localeCompare(String(a.month || ''))
      );

      const statusCounts = {
        [PAYROLL_STATUS.DRAFT_AUTO]: 0,
        [PAYROLL_STATUS.REVIEWING]: 0,
        [PAYROLL_STATUS.PENDING]: 0,
        [PAYROLL_STATUS.APPROVED]: 0,
        [PAYROLL_STATUS.PAID]: 0,
      };

      let totalSessions = 0;
      let totalBonus = 0;
      let totalDeduction = 0;
      let totalSalary = 0;
      let totalAdjustmentSlips = 0;
      let totalAuditLogs = 0;
      const sessionsByClass = new Map();

      sortedRecords.forEach((r) => {
        totalSessions += Number(r.totalSessions) || 0;
        totalBonus += Number(r.bonus) || 0;
        totalDeduction += Number(r.deduction) || 0;
        totalSalary += Number(r.totalSalary) || 0;
        totalAdjustmentSlips += Array.isArray(r.adjustmentSlips) ? r.adjustmentSlips.length : 0;
        totalAuditLogs += Array.isArray(r.auditLogs) ? r.auditLogs.length : 0;
        if (statusCounts[r.status] !== undefined) {
          statusCounts[r.status] += 1;
        }
        if (Array.isArray(r.classBreakdown)) {
          r.classBreakdown.forEach((cb) => {
            const cid = String(cb?.classId || '').trim();
            if (!cid) return;
            sessionsByClass.set(cid, (sessionsByClass.get(cid) || 0) + (Number(cb.sessionsCount) || 0));
          });
        }
      });

      const activeClasses = Array.from(grp.classMap.values())
        .map((c) => ({
          ...c,
          totalTaughtSessions: sessionsByClass.get(c.classId) || 0,
        }))
        .sort((a, b) => a.classId.localeCompare(b.classId));

      const enrichedMonthlyRecords = sortedRecords.map((rec) => {
        const { classRows, generalAdjustments } = this.buildClassRowsForPayroll(
          rec,
          activeClasses
        );
        return {
          ...rec,
          availableClasses: activeClasses,
          classRows,
          generalAdjustments,
        };
      });

      return {
        key: grp.key,
        teacherId: grp.teacherId,
        teacherName: grp.teacherName,
        teacherEmail: grp.teacherEmail,
        ratePerSession: sortedRecords[0]?.ratePerSession || grp.ratePerSession,
        activeClasses,
        monthsCount: enrichedMonthlyRecords.length,
        monthsList: enrichedMonthlyRecords.map((r) => r.month).filter(Boolean),
        latestMonth: enrichedMonthlyRecords[0]?.month || '',
        totalSessions,
        totalBonus,
        totalDeduction,
        totalSalary,
        totalAdjustmentSlips,
        totalAuditLogs,
        statusCounts,
        monthlyRecords: enrichedMonthlyRecords,
      };
    });

    return result.sort((a, b) => a.teacherName.localeCompare(b.teacherName));
  }

  /**
   * Tổng hợp Hợp Đồng & Hồ Sơ Định Mức Giáo Viên (kết hợp `contracts` + `users` + `classes`)
   */
  static buildTeacherContracts({
    teachers = [],
    classes = [],
    storedContracts = [],
    viewerRole = '',
  }) {
    const activeTeachers = Array.isArray(teachers) ? teachers : [];
    const activeTeacherIds = new Set(activeTeachers.map((t) => String(t.id || t.code)));

    const classStatsByTeacher = new Map();
    (classes || []).forEach((c) => {
      if (!c || c.isDeleted) return;
      const tid = String(c.teacherId || '').trim();
      if (!tid) return;
      if (!classStatsByTeacher.has(tid)) {
        classStatsByTeacher.set(tid, { codes: [], studentCount: 0 });
      }
      const st = classStatsByTeacher.get(tid);
      if (c.id || c.code) st.codes.push(c.id || c.code);
      st.studentCount += Array.isArray(c.studentIds) ? c.studentIds.length : 0;
    });

    const validStored = (storedContracts || [])
      .filter((c) => {
        if (!c || c.isDeleted || c.status === 'Deleted') return false;
        if (activeTeacherIds.size === 0) return true;
        return activeTeacherIds.has(String(c.teacherId || '')) || Boolean(c.teacherId);
      })
      .map((c) => {
        const st = classStatsByTeacher.get(String(c.teacherId || '').trim());
        return {
          ...c,
          source: CONTRACT_SOURCE.STORED,
          isComputedPreview: false,
          assignedClassesCount: st ? st.codes.length : c.assignedClassesCount || 0,
          assignedClassCodes: st ? st.codes : c.assignedClassCodes || [],
          activeStudentCount: st ? st.studentCount : c.activeStudentCount || 0,
        };
      });

    // Giáo viên chỉ thấy đúng hợp đồng đã được Giám đốc duyệt ký (không sinh dòng giả HS-GV...)
    if (String(viewerRole || '').toLowerCase() === 'teacher') {
      return validStored;
    }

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
    const roleTitlesEn = {
      director: 'Executive Director',
      accountant: 'Chief Accountant',
      academic: 'Academic Specialist',
      lesson_planner: 'Lesson Plan Specialist',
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
        positionEn: stored?.positionEn || roleTitlesEn[roleKey] || roleKey,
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
