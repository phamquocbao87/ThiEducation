import { BaseModuleService } from '../../../shared/services/BaseModuleService';
import { PermissionService } from '../../../core/services/PermissionService';
import {
  ADJUSTMENT_MODES,
  ADJUSTMENT_TYPES,
  calculateBillTotals,
  computeAdjustmentSlipAmount,
} from '../models/tuition.model';
import { TuitionBillingService } from './TuitionBillingService';

/**
 * Sub-Feature Class 2 (Tuition Module): Per-Student Tuition Fee Adjustment (+/-) & Immutable Audit Trail
 * Strictly restricted to Academic (`academic`), Director (`director`), and Admin (`admin`).
 */
export class TuitionAdjustmentService extends BaseModuleService {
  static assertManagerPermission(actorUser) {
    if (!PermissionService.canManageTuition(actorUser?.role)) {
      throw new Error('Bạn không có quyền điều chỉnh học phí học viên.');
    }
  }

  /**
   * Thêm phiếu điều chỉnh Tăng (+) hoặc Giảm (-) học phí cho từng học viên
   */
  static async addAdjustmentSlip({ billRecord, slipInput = {}, actorUser }) {
    this.assertManagerPermission(actorUser);
    if (!billRecord?.id) throw new Error('Thiếu thông tin kỳ học phí của học viên.');

    const cleanReason = String(slipInput.reason || '').trim();
    if (!cleanReason) {
      throw new Error('Vui lòng nhập lý do điều chỉnh học phí.');
    }

    const rawValue = Math.max(0, Number(slipInput.rawValue) || 0);
    if (rawValue <= 0) {
      throw new Error('Giá trị điều chỉnh phải lớn hơn 0.');
    }

    const nowIso = new Date().toISOString();
    const slipId = `ADJ-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const type =
      slipInput.type === ADJUSTMENT_TYPES.SURCHARGE
        ? ADJUSTMENT_TYPES.SURCHARGE
        : ADJUSTMENT_TYPES.DISCOUNT;
    const mode =
      slipInput.mode === ADJUSTMENT_MODES.PERCENT
        ? ADJUSTMENT_MODES.PERCENT
        : ADJUSTMENT_MODES.AMOUNT;
    const targetClassId = slipInput.classId || null;

    const targetClass = (billRecord.classFeeItems || []).find(
      (c) => String(c.classId) === String(targetClassId)
    );
    const baseRef = targetClass
      ? Number(targetClass.feePerMonth) || 0
      : Number(billRecord.classFeeTotal) || 0;
    const computedAmount = computeAdjustmentSlipAmount({ mode, rawValue }, baseRef);

    const newSlip = {
      id: slipId,
      type,
      mode,
      rawValue,
      computedAmount,
      classId: targetClassId,
      className: targetClass?.className || '',
      reason: cleanReason,
      createdBy: actorUser?.id || 'academic',
      createdByName: actorUser?.name || 'Giáo Vụ',
      createdByRole: actorUser?.role || 'academic',
      createdAt: nowIso,
    };

    const nextSlips = [...(billRecord.adjustmentSlips || []), newSlip];
    const recalculated = calculateBillTotals({
      classFeeItems: billRecord.classFeeItems || [],
      adjustmentSlips: nextSlips,
      topupItems: billRecord.topupItems || [],
      amountPaid: billRecord.amountPaid || 0,
      existingStatus: billRecord.tuitionStatus,
      paymentEvidences: billRecord.paymentEvidences || [],
    });

    const auditEntry = {
      id: `LOG-${Date.now()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
      timestamp: nowIso,
      action: type === ADJUSTMENT_TYPES.SURCHARGE ? 'ADD_SURCHARGE' : 'ADD_DISCOUNT',
      actorId: actorUser?.id || 'academic',
      actorName: actorUser?.name || 'Giáo Vụ',
      actorRole: actorUser?.role || 'academic',
      previousAmountDue: Number(billRecord.amountDue) || 0,
      newAmountDue: recalculated.amountDue,
      deltaAmount: type === ADJUSTMENT_TYPES.SURCHARGE ? computedAmount : -computedAmount,
      reason: cleanReason,
    };

    const nextPayload = {
      ...billRecord,
      ...recalculated,
      auditLogs: [auditEntry, ...(billRecord.auditLogs || [])],
    };

    return TuitionBillingService.saveTuitionBill(nextPayload);
  }

  /**
   * Gỡ bỏ 1 phiếu điều chỉnh học phí và lưu vết vào Audit Log
   */
  static async removeAdjustmentSlip({ billRecord, slipId, reason = '', actorUser }) {
    this.assertManagerPermission(actorUser);
    if (!billRecord?.id || !slipId) throw new Error('Thiếu mã phiếu điều chỉnh.');

    const removed = (billRecord.adjustmentSlips || []).find((s) => s.id === slipId);
    if (!removed) return billRecord;

    const nowIso = new Date().toISOString();
    const nextSlips = (billRecord.adjustmentSlips || []).filter((s) => s.id !== slipId);
    const recalculated = calculateBillTotals({
      classFeeItems: billRecord.classFeeItems || [],
      adjustmentSlips: nextSlips,
      topupItems: billRecord.topupItems || [],
      amountPaid: billRecord.amountPaid || 0,
      existingStatus: billRecord.tuitionStatus,
      paymentEvidences: billRecord.paymentEvidences || [],
    });

    const auditEntry = {
      id: `LOG-${Date.now()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
      timestamp: nowIso,
      action: 'REMOVE_ADJUSTMENT',
      actorId: actorUser?.id || 'academic',
      actorName: actorUser?.name || 'Giáo Vụ',
      actorRole: actorUser?.role || 'academic',
      previousAmountDue: Number(billRecord.amountDue) || 0,
      newAmountDue: recalculated.amountDue,
      reason: reason?.trim() || `Gỡ điều chỉnh: ${removed.reason}`,
    };

    const nextPayload = {
      ...billRecord,
      ...recalculated,
      auditLogs: [auditEntry, ...(billRecord.auditLogs || [])],
    };

    return TuitionBillingService.saveTuitionBill(nextPayload);
  }
}
