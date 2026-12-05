import { BaseModuleService } from '../../../shared/services/BaseModuleService';
import { auth, db, IS_FIREBASE_ENABLED } from '../../../core/services/firebase';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { DriveStorageService } from '../../../core/services/DriveStorageService';
import { PermissionService } from '../../../core/services/PermissionService';
import {
  NotificationService,
  NOTIFICATION_TYPES,
} from '../../../core/services/NotificationService';
import {
  DEFAULT_BANK_CONFIG,
  TUITION_STATUS,
  calculateBillTotals,
  sanitizeFirestorePayload,
} from '../models/tuition.model';
import { TuitionBillingService } from './TuitionBillingService';

/**
 * Sub-Feature Class 4 (Tuition Module): Bank VietQR Config, Google Drive Evidence Upload
 * (`05_TUITION_BILLS_INVOICES/2026`), Partial Payment & 1-Click Paid/Unpaid Tick
 */
export class TuitionPaymentService extends BaseModuleService {
  static COLLECTION_NAME = 'tuitions';
  static SETTINGS_COLLECTION = 'tuition_settings';
  static BANK_DOC_ID = 'BANK_CONFIG';

  static generateReceiptCode() {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const rand = Math.floor(1000 + Math.random() * 9000);
    return `BL-${yyyy}${mm}${dd}-${rand}`;
  }

  /**
   * Đọc thông tin tài khoản nhận học phí & VietQR
   */
  static async getBankConfig() {
    if (IS_FIREBASE_ENABLED && db) {
      try {
        if (auth && typeof auth.authStateReady === 'function') {
          await auth.authStateReady().catch(() => { });
        }
        const snap = await getDoc(doc(db, this.SETTINGS_COLLECTION, this.BANK_DOC_ID));
        if (snap.exists()) {
          return { ...DEFAULT_BANK_CONFIG, ...snap.data() };
        }
      } catch (err) {
        console.warn('[TuitionPaymentService] Lỗi tải BANK_CONFIG:', err.message);
      }
    }
    return { ...DEFAULT_BANK_CONFIG };
  }

  /**
   * Lưu cấu hình tài khoản ngân hàng & mã VietQR (`admin`, `director`, `academic`)
   */
  static async saveBankConfig(configData = {}, actorUser = null) {
    if (!PermissionService.canManageTuition(actorUser?.role)) {
      throw new Error('Bạn không có quyền chỉnh sửa tài khoản ngân hàng nhận học phí.');
    }
    const payload = sanitizeFirestorePayload({
      ...DEFAULT_BANK_CONFIG,
      ...configData,
      id: this.BANK_DOC_ID,
      updatedBy: actorUser?.id || 'admin',
      updatedByName: actorUser?.name || 'Admin',
      updatedAt: new Date().toISOString(),
    });
    if (IS_FIREBASE_ENABLED && db) {
      await setDoc(doc(db, this.SETTINGS_COLLECTION, this.BANK_DOC_ID), payload, { merge: true });
    }
    return payload;
  }

  /**
   * Đồng bộ trạng thái học phí vào hồ sơ `users/{studentId}` (dành cho Manager)
   */
  static async _syncUserTuitionStatus(studentId, statusCode) {
    if (!IS_FIREBASE_ENABLED || !db || !studentId) return;
    try {
      const userRef = doc(db, 'users', String(studentId));
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        await setDoc(
          userRef,
          {
            tuitionStatus: statusCode,
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        );
      }
    } catch (err) {
      console.warn('[TuitionPaymentService] Không thể đồng bộ user tuitionStatus:', err.message);
    }
  }

  /**
   * Upload tệp minh chứng chuyển khoản nhị phân thật (.png, .jpg, .webp, .pdf) lên Google Drive
   * Cho phép: Học viên (`student`), Giáo vụ (`academic`), Giám đốc (`director`), Admin (`admin`)
   */
  static async uploadPaymentEvidence({
    billRecord,
    file,
    transferAmount = 0,
    transferNote = '',
    actorUser,
    onProgress = null,
    isEnglish = false,
  }) {
    if (!PermissionService.canUploadTuitionEvidence(actorUser?.role)) {
      throw new Error('Vai trò hiện tại không có quyền tải lên minh chứng chuyển khoản.');
    }
    if (!billRecord?.id || !file) {
      throw new Error('Vui lòng chọn tệp ảnh hoặc PDF chứng từ chuyển khoản.');
    }

    const isStudentActor = String(actorUser?.role || '').toLowerCase() === 'student';
    if (
      isStudentActor &&
      String(actorUser.id || actorUser.code).toUpperCase() !==
      String(billRecord.studentId || billRecord.studentCode).toUpperCase()
    ) {
      throw new Error('Bạn chỉ được phép tải lên minh chứng cho hóa đơn của chính mình.');
    }

    const yearStr = String(billRecord.month || '2026').slice(0, 4) || '2026';
    const uploaded = await DriveStorageService.uploadFile(file, {
      folderPath: DriveStorageService.FOLDERS.TUITION_BILLS(yearStr),
      tag: 'tuition_payment_evidence',
      title: `UNC_${billRecord.studentCode || billRecord.studentId}_${billRecord.month}_${file.name}`,
      notes: transferNote || `Minh chứng học phí ${billRecord.studentCode} kỳ ${billRecord.month}`,
      purpose: 'tuition_evidence',
      key: `${billRecord.id}_${Date.now()}`,
      onProgress,
    });

    const nowIso = new Date().toISOString();
    const fileId = uploaded?.fileId || uploaded?.id || '';
    const isImage = String(file.type || '').startsWith('image/');
    const viewUrl =
      uploaded?.cdnUrl ||
      (isImage && fileId ? DriveStorageService.getImageCdnUrl(fileId, 1200) : '') ||
      (fileId ? `https://drive.google.com/file/d/${fileId}/preview` : '');
    const downloadUrl =
      uploaded?.downloadUrl || (fileId ? DriveStorageService.getDirectDownloadUrl(fileId) : '');

    const evidenceEntry = {
      id: `EVI-${Date.now()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
      fileId,
      fileName: file.name,
      mimeType: file.type || 'image/png',
      fileSize: Number(file.size) || 0,
      viewUrl,
      downloadUrl,
      transferAmount: Math.max(0, Number(transferAmount) || Number(billRecord.remainingAmount) || 0),
      transferNote: String(transferNote || '').trim(),
      uploadedBy: actorUser?.id || billRecord.studentId,
      uploadedByName: actorUser?.name || billRecord.name,
      uploadedByRole: actorUser?.role || 'student',
      uploadedAt: nowIso,
    };

    const nextEvidences = [evidenceEntry, ...(billRecord.paymentEvidences || [])];

    // Nếu người tải lên là Học viên -> lưu an toàn qua `saveStudentSafeUpdate` & chuyển sang PENDING_VERIFICATION
    if (isStudentActor) {
      const nextStudentStatus =
        billRecord.tuitionStatus === TUITION_STATUS.PAID ||
          billRecord.tuitionStatus === TUITION_STATUS.PARTIAL
          ? billRecord.tuitionStatus
          : TUITION_STATUS.PENDING_VERIFICATION;

      const saved = await TuitionBillingService.saveStudentSafeUpdate(billRecord, {
        paymentEvidences: nextEvidences,
        tuitionStatus: nextStudentStatus,
      });

      NotificationService.sendNotification({
        recipientRole: 'academic',
        type: NOTIFICATION_TYPES.TUITION_PAYMENT_CONFIRMED,
        title: isEnglish
          ? `📎 Payment Receipt Uploaded: ${billRecord.name} (${billRecord.studentCode})`
          : `📎 Minh chứng học phí mới: ${billRecord.name} (${billRecord.studentCode})`,
        message: isEnglish
          ? `${billRecord.name} uploaded a transfer receipt for ${billRecord.month}. Please review and mark as Paid.`
          : `Học viên ${billRecord.name} vừa tải lên ảnh chuyển khoản kỳ ${billRecord.month}. Vui lòng kiểm tra và tick xác nhận.`,
        actionUrl: '/tuition-fees',
        createdBy: actorUser?.id || billRecord.studentId,
        createdByName: actorUser?.name || billRecord.name,
        createdByRole: 'student',
      }).catch(() => { });

      return saved;
    }

    // Nếu người tải lên là Giáo vụ / Giám đốc / Admin -> ghi kèm Audit Log
    const auditEntry = {
      id: `LOG-${Date.now()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
      timestamp: nowIso,
      action: 'UPLOAD_EVIDENCE',
      actorId: actorUser?.id || 'academic',
      actorName: actorUser?.name || 'Giáo Vụ',
      actorRole: actorUser?.role || 'academic',
      reason: `Tải lên minh chứng chuyển khoản: ${file.name}`,
    };

    return TuitionBillingService.saveTuitionBill({
      ...billRecord,
      paymentEvidences: nextEvidences,
      evidenceCount: nextEvidences.length,
      auditLogs: [auditEntry, ...(billRecord.auditLogs || [])],
    });
  }

  /**
   * Tick nhanh 1 chạm: Đã Đóng Học Phí (`PAID`) <-> Chưa Đóng Học Phí (`UNPAID`)
   * Dành cho Giáo vụ (`academic`), Giám đốc (`director`), Admin (`admin`)
   */
  static async togglePaidStatus({
    billRecord,
    markAsPaid = true,
    reason = '',
    receiptCode = '',
    paymentMethod = 'BANK_TRANSFER',
    actorUser,
    isEnglish = false,
  }) {
    if (!PermissionService.canConfirmTuitionPayment(actorUser?.role)) {
      throw new Error('Chỉ Giáo vụ, Giám đốc và Admin mới có quyền cập nhật trạng thái đóng học phí.');
    }
    if (!billRecord?.id) throw new Error('Thiếu thông tin kỳ học phí.');
    if (!markAsPaid && !String(reason || '').trim()) {
      throw new Error('Vui lòng nhập lý do chuyển trạng thái về Chưa đóng học phí.');
    }

    const nowIso = new Date().toISOString();
    const finalReceipt = markAsPaid
      ? String(receiptCode || billRecord.receiptCode || '').trim() || this.generateReceiptCode()
      : '';

    const recalculated = calculateBillTotals({
      classFeeItems: billRecord.classFeeItems || [],
      adjustmentSlips: billRecord.adjustmentSlips || [],
      topupItems: billRecord.topupItems || [],
      amountPaid: markAsPaid ? billRecord.amountDue : 0,
      existingStatus: markAsPaid ? TUITION_STATUS.PAID : TUITION_STATUS.UNPAID,
      paymentEvidences: billRecord.paymentEvidences || [],
      forcePaid: markAsPaid,
      forceUnpaid: !markAsPaid,
    });

    const auditEntry = {
      id: `LOG-${Date.now()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
      timestamp: nowIso,
      action: markAsPaid ? 'MARK_PAID' : 'REVERT_UNPAID',
      actorId: actorUser?.id || 'academic',
      actorName: actorUser?.name || 'Giáo Vụ',
      actorRole: actorUser?.role || 'academic',
      previousAmountPaid: Number(billRecord.amountPaid) || 0,
      newAmountPaid: recalculated.amountPaid,
      reason: markAsPaid
        ? String(reason || '').trim() || `Xác nhận đã thu đủ học phí (${finalReceipt})`
        : String(reason).trim(),
    };

    const saved = await TuitionBillingService.saveTuitionBill({
      ...billRecord,
      ...recalculated,
      receiptCode: finalReceipt,
      paymentMethod,
      paidAt: markAsPaid ? nowIso : null,
      confirmedBy: markAsPaid ? actorUser?.id || 'academic' : null,
      confirmedByName: markAsPaid ? actorUser?.name || 'Giáo Vụ' : null,
      auditLogs: [auditEntry, ...(billRecord.auditLogs || [])],
    });

    await this._syncUserTuitionStatus(
      billRecord.studentId,
      markAsPaid ? TUITION_STATUS.PAID : TUITION_STATUS.UNPAID
    );

    if (markAsPaid) {
      NotificationService.sendNotification({
        recipientId: billRecord.studentId,
        recipientRole: 'student',
        type: NOTIFICATION_TYPES.TUITION_PAYMENT_CONFIRMED,
        title: isEnglish
          ? `✅ Tuition Confirmed — Receipt ${finalReceipt}`
          : `✅ Xác nhận đã đóng học phí kỳ ${billRecord.month} (${finalReceipt})`,
        message: isEnglish
          ? `Thank you! Your tuition payment for period ${billRecord.month} has been verified.`
          : `Cảm ơn Quý phụ huynh & con! Học phí kỳ ${billRecord.month} đã được trung tâm xác nhận hoàn tất.`,
        actionUrl: '/tuition-fees',
        createdBy: actorUser?.id || 'academic',
        createdByName: actorUser?.name || 'Giáo Vụ',
        createdByRole: actorUser?.role || 'academic',
      }).catch(() => { });
    }

    return saved;
  }

  /**
   * Ghi nhận số tiền thực đóng (hỗ trợ Đóng 1 phần `PARTIAL` hoặc Đóng đủ `PAID`)
   */
  static async recordPaymentAmount({
    billRecord,
    paidAmount,
    paymentMethod = 'BANK_TRANSFER',
    receiptCode = '',
    note = '',
    actorUser,
    isEnglish = false,
  }) {
    if (!PermissionService.canConfirmTuitionPayment(actorUser?.role)) {
      throw new Error('Chỉ Giáo vụ, Giám đốc và Admin mới có quyền ghi nhận số tiền thu.');
    }
    const cleanPaid = Math.max(0, Math.round(Number(paidAmount) || 0));
    if (cleanPaid >= Number(billRecord.amountDue || 0) && Number(billRecord.amountDue || 0) > 0) {
      return this.togglePaidStatus({
        billRecord,
        markAsPaid: true,
        reason: note || 'Ghi nhận thanh toán đủ 100%',
        receiptCode,
        paymentMethod,
        actorUser,
        isEnglish,
      });
    }

    const nowIso = new Date().toISOString();
    const partialReceipt =
      cleanPaid > 0
        ? String(receiptCode || billRecord.receiptCode || '').trim() || this.generateReceiptCode()
        : '';

    const recalculated = calculateBillTotals({
      classFeeItems: billRecord.classFeeItems || [],
      adjustmentSlips: billRecord.adjustmentSlips || [],
      topupItems: billRecord.topupItems || [],
      amountPaid: cleanPaid,
      existingStatus: cleanPaid > 0 ? TUITION_STATUS.PARTIAL : TUITION_STATUS.UNPAID,
      paymentEvidences: billRecord.paymentEvidences || [],
      forceUnpaid: cleanPaid === 0,
    });

    const auditEntry = {
      id: `LOG-${Date.now()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
      timestamp: nowIso,
      action: cleanPaid > 0 ? 'RECORD_PARTIAL_PAYMENT' : 'REVERT_UNPAID',
      actorId: actorUser?.id || 'academic',
      actorName: actorUser?.name || 'Giáo Vụ',
      actorRole: actorUser?.role || 'academic',
      previousAmountPaid: Number(billRecord.amountPaid) || 0,
      newAmountPaid: cleanPaid,
      reason:
        String(note || '').trim() ||
        `Ghi nhận đã đóng ${cleanPaid.toLocaleString('vi-VN')} đ (Còn nợ ${recalculated.remainingAmount.toLocaleString('vi-VN')} đ)`,
    };

    const saved = await TuitionBillingService.saveTuitionBill({
      ...billRecord,
      ...recalculated,
      receiptCode: partialReceipt,
      paymentMethod,
      paidAt: cleanPaid > 0 ? nowIso : null,
      auditLogs: [auditEntry, ...(billRecord.auditLogs || [])],
    });

    await this._syncUserTuitionStatus(billRecord.studentId, recalculated.tuitionStatus);
    return saved;
  }

  /**
   * Tương thích ngược với lời gọi cũ `confirmPayment(billId, details)`
   */
  static async confirmPayment(billId, paymentDetails = {}) {
    const receiptCode = paymentDetails.receiptCode?.trim() || this.generateReceiptCode();
    const nowIso = new Date().toISOString();
    const updatePayload = {
      tuitionStatus: TUITION_STATUS.PAID,
      paidAt: nowIso,
      paymentMethod: paymentDetails.paymentMethod || 'BANK_TRANSFER',
      receiptCode,
      notes: paymentDetails.notes || 'Đã đối soát và xác nhận thanh toán học phí thành công.',
      updatedAt: nowIso,
    };
    if (IS_FIREBASE_ENABLED && db) {
      await setDoc(doc(db, this.COLLECTION_NAME, billId), updatePayload, { merge: true });
      await this._syncUserTuitionStatus(
        paymentDetails.studentId || paymentDetails.studentCode,
        TUITION_STATUS.PAID
      );
    }
    return { id: billId, ...updatePayload };
  }
}
