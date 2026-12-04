import { BaseModuleService } from '../../../shared/services/BaseModuleService.js';
import { db, IS_FIREBASE_ENABLED } from '../../../core/services/firebase.js';
import { collection, doc, getDocs, query, setDoc, where } from 'firebase/firestore';
import {
  ADJUSTMENT_SLIP_TYPES,
  PAYROLL_AUDIT_ACTIONS,
  PAYROLL_STATUS,
} from '../models/contracts.model.js';

/**
 * Sub-Feature Class 2 (Contracts Module): Foreign Teacher Payroll Calculation,
 * Academic Adjustment + Audit Log, Director Approval & Accountant Disbursement.
 * Backed 100% by Cloud Firestore (`payrolls` collection in `lakeducationdb`).
 */
export class TeacherPayrollService extends BaseModuleService {
  static COLLECTION_NAME = 'payrolls';

  /**
   * Đọc danh sách phiếu lương giáo viên từ Cloud Firestore (lọc theo teacherId nếu là GV)
   */
  static async getAllPayrolls({ teacherId = null } = {}) {
    if (IS_FIREBASE_ENABLED && db) {
      try {
        const colRef = collection(db, this.COLLECTION_NAME);
        const source = teacherId ? query(colRef, where('teacherId', '==', String(teacherId))) : colRef;
        const snap = await getDocs(source);
        if (!snap.empty) {
          const list = snap.docs
            .map((d) => ({ ...d.data(), id: d.id }))
            .filter(
              (p) =>
                !p.isDeleted &&
                p.status !== 'Deleted' &&
                (!p.recipientType || p.recipientType === 'TEACHER')
            );
          return list;
        }
      } catch (err) {
        console.warn('[TeacherPayrollService] Lỗi đọc Firestore payrolls:', err.message);
      }
    }
    return [];
  }

  /**
   * Lưu hoặc cập nhật phiếu lương vào Cloud Firestore
   */
  static async savePayroll(payrollData) {
    if (IS_FIREBASE_ENABLED && db && payrollData?.id) {
      try {
        const docRef = doc(db, this.COLLECTION_NAME, payrollData.id);
        await setDoc(docRef, payrollData, { merge: true });
      } catch (err) {
        console.error('[TeacherPayrollService] Lỗi lưu payroll vào Firestore:', err.message);
        throw err;
      }
    }
    return payrollData;
  }

  static getScopedPayrolls(payrolls, currentUser) {
    return this.scopeByRole(payrolls, currentUser, {
      teacherIdField: 'teacherId',
      teacherNameField: 'teacherName',
    });
  }

  static calculateSessionSalary({ totalSessions, ratePerSession, bonus = 0, deduction = 0 }) {
    return Number(totalSessions) * Number(ratePerSession) + Number(bonus) - Number(deduction);
  }

  static buildAuditLogEntry({
    action,
    actor,
    previousBonus = 0,
    newBonus = 0,
    previousDeduction = 0,
    newDeduction = 0,
    previousTotalSalary = 0,
    newTotalSalary = 0,
    previousStatus = '',
    newStatus = '',
    reason = '',
  }) {
    const timestamp = new Date().toISOString();
    return {
      id: `LOG-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp,
      action,
      actorId: String(actor?.id || actor?.code || 'SYSTEM'),
      actorName: String(actor?.name || actor?.email || 'System'),
      actorRole: String(actor?.role || 'system'),
      previousBonus: Number(previousBonus) || 0,
      newBonus: Number(newBonus) || 0,
      previousDeduction: Number(previousDeduction) || 0,
      newDeduction: Number(newDeduction) || 0,
      previousTotalSalary: Number(previousTotalSalary) || 0,
      newTotalSalary: Number(newTotalSalary) || 0,
      previousStatus,
      newStatus,
      reason: String(reason || '').trim(),
    };
  }

  static _toPersistablePayroll(row) {
    return {
      id: row.id,
      recipientType: 'TEACHER',
      teacherId: row.teacherId,
      teacherName: row.teacherName,
      contractId: row.contractId,
      month: row.month,
      totalSessions: Number(row.totalSessions) || 0,
      ratePerSession: Number(row.ratePerSession) || 0,
      bonus: Number(row.bonus) || 0,
      deduction: Number(row.deduction) || 0,
      totalSalary: Number(row.totalSalary) || 0,
      classBreakdown: Array.isArray(row.classBreakdown) ? row.classBreakdown : [],
      adjustmentSlips: Array.isArray(row.adjustmentSlips) ? row.adjustmentSlips : [],
      adjustmentReason: row.adjustmentReason || '',
      auditLogs: Array.isArray(row.auditLogs) ? row.auditLogs : [],
      academicReviewedById: row.academicReviewedById || null,
      academicReviewedByName: row.academicReviewedByName || null,
      academicReviewedAt: row.academicReviewedAt || null,
      directorApprovedById: row.directorApprovedById || null,
      directorApprovedByName: row.directorApprovedByName || null,
      directorApprovedAt: row.directorApprovedAt || null,
      disbursedById: row.disbursedById || null,
      disbursedByName: row.disbursedByName || null,
      disbursedAt: row.disbursedAt || null,
      approvedAt: row.approvedAt || null,
      status: row.status || PAYROLL_STATUS.DRAFT_AUTO,
      isDeleted: false,
      createdAt: row.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  static summarizeAdjustmentSlips(slips = []) {
    const list = Array.isArray(slips) ? slips : [];
    const bonus = list
      .filter((s) => s.type === ADJUSTMENT_SLIP_TYPES.INCREASE)
      .reduce((sum, s) => sum + (Number(s.amount) || 0), 0);
    const deduction = list
      .filter((s) => s.type === ADJUSTMENT_SLIP_TYPES.DECREASE)
      .reduce((sum, s) => sum + (Number(s.amount) || 0), 0);
    const adjustmentReason =
      list.length > 0
        ? list
            .map((s) => {
              const clsTag = s.classId && s.classId !== 'GENERAL' ? `[${s.classId}] ` : '';
              return `${clsTag}${s.type === ADJUSTMENT_SLIP_TYPES.INCREASE ? '+' : '-'}${Number(s.amount).toLocaleString('vi-VN')}đ: ${s.reason}`;
            })
            .join(' | ')
        : '';
    return { bonus, deduction, adjustmentReason };
  }

  /**
   * Bước 1A (Giáo vụ): Thêm 1 phiếu điều chỉnh Tăng (+) hoặc Giảm (-) lương theo từng lớp có lý do & ghi Audit Log
   */
  static async addAdjustmentSlip({
    payrollRow,
    classId = '',
    className = '',
    type,
    amount,
    reason = '',
    actor,
  }) {
    if (!payrollRow) throw new Error('Thiếu thông tin phiếu lương.');
    if ([PAYROLL_STATUS.APPROVED, PAYROLL_STATUS.PAID].includes(payrollRow.status)) {
      throw new Error('Phiếu lương đã được Giám đốc duyệt hoặc đã chi, không thể chỉnh sửa.');
    }

    const slipType =
      type === ADJUSTMENT_SLIP_TYPES.DECREASE
        ? ADJUSTMENT_SLIP_TYPES.DECREASE
        : ADJUSTMENT_SLIP_TYPES.INCREASE;
    const cleanAmount = Math.max(0, Number(amount) || 0);
    if (cleanAmount <= 0) {
      throw new Error('Số tiền điều chỉnh phải lớn hơn 0.');
    }
    const cleanReason = String(reason || '').trim();
    if (cleanReason.length < 3) {
      throw new Error('Vui lòng nhập lý do điều chỉnh lương (tối thiểu 3 ký tự).');
    }

    const prevBonus = Number(payrollRow.bonus) || 0;
    const prevDeduction = Number(payrollRow.deduction) || 0;
    const prevTotal = Number(payrollRow.totalSalary) || 0;

    const cleanClassId = String(classId || '').trim();
    const cleanClassName = String(className || '').trim();

    const newSlip = {
      id: `ADJ-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      classId: cleanClassId && cleanClassId !== 'GENERAL' ? cleanClassId : '',
      className: cleanClassName,
      type: slipType,
      amount: cleanAmount,
      reason: cleanReason,
      createdById: String(actor?.id || actor?.code || 'SYSTEM'),
      createdByName: String(actor?.name || actor?.email || 'Giáo vụ'),
      createdByRole: String(actor?.role || 'academic'),
      createdAt: new Date().toISOString(),
    };

    const existingSlips = Array.isArray(payrollRow.adjustmentSlips) ? payrollRow.adjustmentSlips : [];
    const nextSlips = [newSlip, ...existingSlips];
    const { bonus: nextBonus, deduction: nextDeduction, adjustmentReason } =
      this.summarizeAdjustmentSlips(nextSlips);

    const nextTotal = this.calculateSessionSalary({
      totalSessions: payrollRow.totalSessions,
      ratePerSession: payrollRow.ratePerSession,
      bonus: nextBonus,
      deduction: nextDeduction,
    });

    const nextStatus =
      payrollRow.status === PAYROLL_STATUS.PENDING
        ? PAYROLL_STATUS.PENDING
        : PAYROLL_STATUS.REVIEWING;

    const logEntry = this.buildAuditLogEntry({
      action: PAYROLL_AUDIT_ACTIONS.ADJUST_SLIP_ADD,
      actor,
      previousBonus: prevBonus,
      newBonus: nextBonus,
      previousDeduction: prevDeduction,
      newDeduction: nextDeduction,
      previousTotalSalary: prevTotal,
      newTotalSalary: nextTotal,
      previousStatus: payrollRow.status || PAYROLL_STATUS.DRAFT_AUTO,
      newStatus: nextStatus,
      reason: `[${newSlip.classId ? `Lớp ${newSlip.classId} • ` : ''}${slipType === ADJUSTMENT_SLIP_TYPES.INCREASE ? 'Tăng +' : 'Giảm -'}${cleanAmount.toLocaleString('vi-VN')}đ] ${cleanReason}`,
    });

    const existingLogs = Array.isArray(payrollRow.auditLogs) ? payrollRow.auditLogs : [];
    const payload = this._toPersistablePayroll({
      ...payrollRow,
      adjustmentSlips: nextSlips,
      bonus: nextBonus,
      deduction: nextDeduction,
      totalSalary: nextTotal,
      adjustmentReason,
      status: nextStatus,
      auditLogs: [logEntry, ...existingLogs],
    });

    await this.savePayroll(payload);
    return payload;
  }

  /**
   * Bước 1B (Giáo vụ): Xóa 1 phiếu điều chỉnh đã tạo & ghi Audit Log
   */
  static async removeAdjustmentSlip({ payrollRow, slipId, actor }) {
    if (!payrollRow) throw new Error('Thiếu thông tin phiếu lương.');
    if ([PAYROLL_STATUS.APPROVED, PAYROLL_STATUS.PAID].includes(payrollRow.status)) {
      throw new Error('Phiếu lương đã được Giám đốc duyệt hoặc đã chi, không thể xóa phiếu điều chỉnh.');
    }

    const existingSlips = Array.isArray(payrollRow.adjustmentSlips) ? payrollRow.adjustmentSlips : [];
    const targetSlip = existingSlips.find((s) => s.id === slipId);
    if (!targetSlip) throw new Error('Không tìm thấy phiếu điều chỉnh cần xóa.');

    const prevBonus = Number(payrollRow.bonus) || 0;
    const prevDeduction = Number(payrollRow.deduction) || 0;
    const prevTotal = Number(payrollRow.totalSalary) || 0;

    const nextSlips = existingSlips.filter((s) => s.id !== slipId);
    const { bonus: nextBonus, deduction: nextDeduction, adjustmentReason } =
      this.summarizeAdjustmentSlips(nextSlips);

    const nextTotal = this.calculateSessionSalary({
      totalSessions: payrollRow.totalSessions,
      ratePerSession: payrollRow.ratePerSession,
      bonus: nextBonus,
      deduction: nextDeduction,
    });

    const nextStatus =
      payrollRow.status === PAYROLL_STATUS.PENDING
        ? PAYROLL_STATUS.PENDING
        : PAYROLL_STATUS.REVIEWING;

    const logEntry = this.buildAuditLogEntry({
      action: PAYROLL_AUDIT_ACTIONS.ADJUST_SLIP_REMOVE,
      actor,
      previousBonus: prevBonus,
      newBonus: nextBonus,
      previousDeduction: prevDeduction,
      newDeduction: nextDeduction,
      previousTotalSalary: prevTotal,
      newTotalSalary: nextTotal,
      previousStatus: payrollRow.status || PAYROLL_STATUS.DRAFT_AUTO,
      newStatus: nextStatus,
      reason: `Xóa phiếu [${targetSlip.classId ? `Lớp ${targetSlip.classId} • ` : ''}${targetSlip.type === ADJUSTMENT_SLIP_TYPES.INCREASE ? '+' : '-'}${Number(targetSlip.amount).toLocaleString('vi-VN')}đ]: ${targetSlip.reason}`,
    });

    const existingLogs = Array.isArray(payrollRow.auditLogs) ? payrollRow.auditLogs : [];
    const payload = this._toPersistablePayroll({
      ...payrollRow,
      adjustmentSlips: nextSlips,
      bonus: nextBonus,
      deduction: nextDeduction,
      totalSalary: nextTotal,
      adjustmentReason,
      status: nextStatus,
      auditLogs: [logEntry, ...existingLogs],
    });

    await this.savePayroll(payload);
    return payload;
  }

  /**
   * Bước 1C (Legacy/Quick): Cập nhật thưởng / khấu trừ trực tiếp có lý do bắt buộc & ghi Audit Log
   */
  static async adjustSalaryWithReason({ payrollRow, bonus = 0, deduction = 0, reason = '', actor }) {
    if (!payrollRow) throw new Error('Thiếu thông tin phiếu lương.');
    if ([PAYROLL_STATUS.APPROVED, PAYROLL_STATUS.PAID].includes(payrollRow.status)) {
      throw new Error('Phiếu lương đã được Giám đốc duyệt hoặc đã chi, không thể chỉnh sửa.');
    }

    const cleanBonus = Math.max(0, Number(bonus) || 0);
    const cleanDeduction = Math.max(0, Number(deduction) || 0);
    const cleanReason = String(reason || '').trim();
    if (cleanReason.length < 3) {
      throw new Error('Vui lòng nhập lý do điều chỉnh lương (tối thiểu 3 ký tự).');
    }

    const prevBonus = Number(payrollRow.bonus) || 0;
    const prevDeduction = Number(payrollRow.deduction) || 0;
    const prevTotal = Number(payrollRow.totalSalary) || 0;
    const nextTotal = this.calculateSessionSalary({
      totalSessions: payrollRow.totalSessions,
      ratePerSession: payrollRow.ratePerSession,
      bonus: cleanBonus,
      deduction: cleanDeduction,
    });

    const nextStatus =
      payrollRow.status === PAYROLL_STATUS.PENDING
        ? PAYROLL_STATUS.PENDING
        : PAYROLL_STATUS.REVIEWING;

    const logEntry = this.buildAuditLogEntry({
      action: PAYROLL_AUDIT_ACTIONS.ADJUST_SALARY,
      actor,
      previousBonus: prevBonus,
      newBonus: cleanBonus,
      previousDeduction: prevDeduction,
      newDeduction: cleanDeduction,
      previousTotalSalary: prevTotal,
      newTotalSalary: nextTotal,
      previousStatus: payrollRow.status || PAYROLL_STATUS.DRAFT_AUTO,
      newStatus: nextStatus,
      reason: cleanReason,
    });

    const existingLogs = Array.isArray(payrollRow.auditLogs) ? payrollRow.auditLogs : [];
    const payload = this._toPersistablePayroll({
      ...payrollRow,
      bonus: cleanBonus,
      deduction: cleanDeduction,
      totalSalary: nextTotal,
      adjustmentReason: cleanReason,
      status: nextStatus,
      auditLogs: [logEntry, ...existingLogs],
    });

    await this.savePayroll(payload);
    return payload;
  }

  /**
   * Bước 2 (Giáo vụ): Chốt rà soát & gửi Giám đốc duyệt (PENDING)
   */
  static async submitAcademicReview({ payrollRow, actor, note = '' }) {
    if (!payrollRow) throw new Error('Thiếu thông tin phiếu lương.');
    if (![PAYROLL_STATUS.DRAFT_AUTO, PAYROLL_STATUS.REVIEWING].includes(payrollRow.status)) {
      throw new Error('Chỉ có thể chốt gửi Giám đốc từ trạng thái Tạm tính hoặc Đang rà soát.');
    }

    const now = new Date().toISOString();
    const logEntry = this.buildAuditLogEntry({
      action: PAYROLL_AUDIT_ACTIONS.ACADEMIC_REVIEW_SUBMIT,
      actor,
      previousBonus: payrollRow.bonus,
      newBonus: payrollRow.bonus,
      previousDeduction: payrollRow.deduction,
      newDeduction: payrollRow.deduction,
      previousTotalSalary: payrollRow.totalSalary,
      newTotalSalary: payrollRow.totalSalary,
      previousStatus: payrollRow.status,
      newStatus: PAYROLL_STATUS.PENDING,
      reason: String(note || '').trim() || 'Giáo vụ hoàn tất rà soát, gửi Giám đốc duyệt',
    });

    const existingLogs = Array.isArray(payrollRow.auditLogs) ? payrollRow.auditLogs : [];
    const payload = this._toPersistablePayroll({
      ...payrollRow,
      status: PAYROLL_STATUS.PENDING,
      academicReviewedById: String(actor?.id || actor?.code || ''),
      academicReviewedByName: String(actor?.name || 'Giáo vụ'),
      academicReviewedAt: now,
      auditLogs: [logEntry, ...existingLogs],
    });

    await this.savePayroll(payload);
    return payload;
  }

  /**
   * Bước 3 (Giám đốc): Duyệt phiếu lương sau khi Giáo vụ đã rà soát (PENDING -> APPROVED)
   */
  static async approvePayroll(payrolls, payrollId, actor = null, targetRow = null) {
    const existing = targetRow || (payrolls || []).find((item) => item.id === payrollId);
    if (!existing) throw new Error('Không tìm thấy phiếu lương để duyệt.');
    if (existing.status !== PAYROLL_STATUS.PENDING) {
      throw new Error('Phiếu lương phải được Giáo vụ rà soát và gửi duyệt trước khi Giám đốc phê duyệt.');
    }

    const now = new Date().toISOString();
    const logEntry = this.buildAuditLogEntry({
      action: PAYROLL_AUDIT_ACTIONS.DIRECTOR_APPROVE,
      actor,
      previousBonus: existing.bonus,
      newBonus: existing.bonus,
      previousDeduction: existing.deduction,
      newDeduction: existing.deduction,
      previousTotalSalary: existing.totalSalary,
      newTotalSalary: existing.totalSalary,
      previousStatus: existing.status,
      newStatus: PAYROLL_STATUS.APPROVED,
      reason: 'Giám đốc phê duyệt bảng lương giáo viên',
    });

    const existingLogs = Array.isArray(existing.auditLogs) ? existing.auditLogs : [];
    const savedTarget = this._toPersistablePayroll({
      ...existing,
      status: PAYROLL_STATUS.APPROVED,
      approvedAt: now,
      directorApprovedById: String(actor?.id || actor?.code || ''),
      directorApprovedByName: String(actor?.name || 'Giám đốc'),
      directorApprovedAt: now,
      auditLogs: [logEntry, ...existingLogs],
    });

    await this.savePayroll(savedTarget);
    const updated = [savedTarget, ...(payrolls || []).filter((item) => item.id !== payrollId)];
    return { updated, savedTarget };
  }

  /**
   * Bước 3B (Giám đốc): Trả lại Giáo vụ rà soát lại (PENDING -> REVIEWING)
   */
  static async returnToAcademic(payrolls, payrollId, actor = null, reason = '', targetRow = null) {
    const existing = targetRow || (payrolls || []).find((item) => item.id === payrollId);
    if (!existing) throw new Error('Không tìm thấy phiếu lương.');
    if (existing.status !== PAYROLL_STATUS.PENDING) {
      throw new Error('Chỉ có thể trả lại phiếu lương đang chờ Giám đốc duyệt.');
    }

    const cleanReason = String(reason || '').trim() || 'Giám đốc yêu cầu Giáo vụ rà soát lại';
    const logEntry = this.buildAuditLogEntry({
      action: PAYROLL_AUDIT_ACTIONS.DIRECTOR_RETURN,
      actor,
      previousBonus: existing.bonus,
      newBonus: existing.bonus,
      previousDeduction: existing.deduction,
      newDeduction: existing.deduction,
      previousTotalSalary: existing.totalSalary,
      newTotalSalary: existing.totalSalary,
      previousStatus: existing.status,
      newStatus: PAYROLL_STATUS.REVIEWING,
      reason: cleanReason,
    });

    const existingLogs = Array.isArray(existing.auditLogs) ? existing.auditLogs : [];
    const savedTarget = this._toPersistablePayroll({
      ...existing,
      status: PAYROLL_STATUS.REVIEWING,
      adjustmentReason: cleanReason,
      auditLogs: [logEntry, ...existingLogs],
    });

    await this.savePayroll(savedTarget);
    const updated = [savedTarget, ...(payrolls || []).filter((item) => item.id !== payrollId)];
    return { updated, savedTarget };
  }

  /**
   * Bước 4 (Kế toán): Chốt cuối & tick xác nhận chi lương (APPROVED -> PAID)
   */
  static async disbursePayroll(payrolls, payrollId, actor = null, targetRow = null) {
    const existing = targetRow || (payrolls || []).find((item) => item.id === payrollId);
    if (!existing) throw new Error('Không tìm thấy phiếu lương để chi.');
    if (existing.status !== PAYROLL_STATUS.APPROVED) {
      throw new Error('Chỉ Kế toán mới được chi lương sau khi Giám đốc đã phê duyệt.');
    }

    const now = new Date().toISOString();
    const logEntry = this.buildAuditLogEntry({
      action: PAYROLL_AUDIT_ACTIONS.ACCOUNTANT_DISBURSE,
      actor,
      previousBonus: existing.bonus,
      newBonus: existing.bonus,
      previousDeduction: existing.deduction,
      newDeduction: existing.deduction,
      previousTotalSalary: existing.totalSalary,
      newTotalSalary: existing.totalSalary,
      previousStatus: existing.status,
      newStatus: PAYROLL_STATUS.PAID,
      reason: 'Kế toán xác nhận đã chi trả lương giáo viên',
    });

    const existingLogs = Array.isArray(existing.auditLogs) ? existing.auditLogs : [];
    const savedTarget = this._toPersistablePayroll({
      ...existing,
      status: PAYROLL_STATUS.PAID,
      disbursedAt: now,
      disbursedById: String(actor?.id || actor?.code || ''),
      disbursedByName: String(actor?.name || 'Kế toán'),
      auditLogs: [logEntry, ...existingLogs],
    });

    await this.savePayroll(savedTarget);
    const updated = [savedTarget, ...(payrolls || []).filter((item) => item.id !== payrollId)];
    return { updated, savedTarget };
  }

  static calculateTotalBudget(payrolls) {
    return (payrolls || []).reduce((acc, curr) => acc + (curr.totalSalary || 0), 0);
  }
}
