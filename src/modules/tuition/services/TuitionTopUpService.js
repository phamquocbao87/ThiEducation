import { BaseModuleService } from '../../../shared/services/BaseModuleService';
import { auth, db, IS_FIREBASE_ENABLED } from '../../../core/services/firebase';
import { collection, deleteDoc, doc, getDocs, setDoc } from 'firebase/firestore';
import { PermissionService } from '../../../core/services/PermissionService';
import {
  NotificationService,
  NOTIFICATION_TYPES,
} from '../../../core/services/NotificationService';
import {
  DEFAULT_TOPUP_CATALOG,
  TOPUP_CATEGORIES,
  TOPUP_REQUEST_STATUS,
  calculateBillTotals,
  sanitizeFirestorePayload,
} from '../models/tuition.model';
import { TuitionBillingService } from './TuitionBillingService';

/**
 * Sub-Feature Class 3 (Tuition Module): Add-on / Top-Up Catalog (IXL, Raz-Kids, Textbooks...)
 * & Two-Way Student Purchase Cart (Student Request <-> Manager Direct Assign)
 */
export class TuitionTopUpService extends BaseModuleService {
  static COLLECTION_NAME = 'tuition_addons_catalog';

  static assertManagerPermission(actorUser) {
    if (!PermissionService.canManageTuition(actorUser?.role)) {
      throw new Error('Bạn không có quyền quản lý gói Top-Up.');
    }
  }

  /**
   * Đọc danh mục các gói Top-Up từ Firestore; nếu chưa khởi tạo trên DB thì dùng bộ chuẩn mặc định
   */
  static async getCatalogItems({ includeInactive = false } = {}) {
    let rawDocs = [];
    if (IS_FIREBASE_ENABLED && db) {
      try {
        if (auth && typeof auth.authStateReady === 'function') {
          await auth.authStateReady().catch(() => {});
        }
        const snap = await getDocs(collection(db, this.COLLECTION_NAME));
        if (!snap.empty) {
          rawDocs = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
        }
      } catch (err) {
        console.warn('[TuitionTopUpService] Lỗi tải tuition_addons_catalog:', err.message);
      }
    }

    const byId = new Map();
    DEFAULT_TOPUP_CATALOG.forEach((def) => {
      byId.set(def.id, { ...def });
    });
    rawDocs.forEach((docItem) => {
      if (docItem.isDeleted) {
        byId.delete(docItem.id);
      } else {
        byId.set(docItem.id, { ...(byId.get(docItem.id) || {}), ...docItem });
      }
    });

    const merged = Array.from(byId.values());
    const filtered = includeInactive ? merged : merged.filter((x) => x.isActive !== false);
    return filtered.sort((a, b) => (Number(a.sortOrder) || 99) - (Number(b.sortOrder) || 99));
  }

  /**
   * Tạo mới hoặc cập nhật 1 gói Top-Up trong danh mục chuẩn (`academic`, `director`, `admin`)
   */
  static async saveCatalogItem(itemData, actorUser) {
    this.assertManagerPermission(actorUser);
    const nowIso = new Date().toISOString();
    const id =
      itemData?.id ||
      `TOP_${Date.now()}_${Math.random().toString(36).slice(2, 5).toUpperCase()}`;

    const payload = sanitizeFirestorePayload({
      id,
      code: String(itemData.code || id).trim().toUpperCase(),
      titleVi: String(itemData.titleVi || '').trim(),
      titleEn: String(itemData.titleEn || itemData.titleVi || '').trim(),
      category: itemData.category || TOPUP_CATEGORIES.DIGITAL_ACCOUNT,
      unitPrice: Math.max(0, Number(itemData.unitPrice) || 0),
      unitLabelVi: String(itemData.unitLabelVi || '1 gói').trim(),
      unitLabelEn: String(itemData.unitLabelEn || '1 item').trim(),
      descriptionVi: String(itemData.descriptionVi || '').trim(),
      descriptionEn: String(itemData.descriptionEn || itemData.descriptionVi || '').trim(),
      isActive: itemData.isActive !== false,
      sortOrder: Number(itemData.sortOrder) || 10,
      isDeleted: false,
      updatedBy: actorUser?.id || 'academic',
      updatedByName: actorUser?.name || 'Giáo Vụ',
      updatedAt: nowIso,
    });

    if (!payload.titleVi) {
      throw new Error('Vui lòng nhập tên gói Top-Up.');
    }

    if (IS_FIREBASE_ENABLED && db) {
      await setDoc(doc(db, this.COLLECTION_NAME, id), payload, { merge: true });
    }
    return payload;
  }

  /**
   * Xóa gói Top-Up khỏi danh mục
   */
  static async deleteCatalogItem(addonId, actorUser, { hardDelete = false } = {}) {
    this.assertManagerPermission(actorUser);
    if (!addonId) return false;
    if (IS_FIREBASE_ENABLED && db) {
      const ref = doc(db, this.COLLECTION_NAME, addonId);
      if (hardDelete) {
        await deleteDoc(ref);
      } else {
        await setDoc(
          ref,
          { isDeleted: true, isActive: false, updatedAt: new Date().toISOString() },
          { merge: true }
        );
      }
    }
    return true;
  }

  /**
   * Giáo vụ / Giám đốc / Admin gán 1 hoặc nhiều khoản mua Top-Up trực tiếp vào hóa đơn học viên
   */
  static async assignTopUpsToStudentBill({ billRecord, items = [], actorUser, isEnglish = false }) {
    this.assertManagerPermission(actorUser);
    if (!billRecord?.id || !Array.isArray(items) || items.length === 0) {
      throw new Error('Vui lòng chọn ít nhất 1 gói Top-Up để thêm vào học viên.');
    }

    const nowIso = new Date().toISOString();
    const addedEntries = items.map((raw, idx) => {
      const unitPrice = Math.max(0, Number(raw.unitPrice) || 0);
      const quantity = Math.max(1, Number(raw.quantity) || 1);
      const discount = Math.max(0, Number(raw.discount) || 0);
      const subtotal = Math.max(0, unitPrice * quantity - discount);
      return {
        id: `TUP-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
        addonId: raw.addonId || raw.id || 'CUSTOM',
        code: raw.code || 'ADDON',
        titleVi: raw.titleVi || raw.title || 'Khoản mua Top-Up',
        titleEn: raw.titleEn || raw.titleVi || raw.title || 'Top-Up Item',
        category: raw.category || TOPUP_CATEGORIES.OTHER,
        unitPrice,
        quantity,
        discount,
        subtotal,
        note: String(raw.note || '').trim(),
        assignedBy: actorUser?.id || 'academic',
        assignedByName: actorUser?.name || 'Giáo Vụ',
        assignedAt: nowIso,
      };
    });

    const nextTopups = [...(billRecord.topupItems || []), ...addedEntries];
    const recalculated = calculateBillTotals({
      classFeeItems: billRecord.classFeeItems || [],
      adjustmentSlips: billRecord.adjustmentSlips || [],
      topupItems: nextTopups,
      amountPaid: billRecord.amountPaid || 0,
      existingStatus: billRecord.tuitionStatus,
      paymentEvidences: billRecord.paymentEvidences || [],
    });

    const summaryTitles = addedEntries.map((x) => x.titleVi).join(', ');
    const auditEntry = {
      id: `LOG-${Date.now()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
      timestamp: nowIso,
      action: 'ASSIGN_TOPUP',
      actorId: actorUser?.id || 'academic',
      actorName: actorUser?.name || 'Giáo Vụ',
      actorRole: actorUser?.role || 'academic',
      previousAmountDue: Number(billRecord.amountDue) || 0,
      newAmountDue: recalculated.amountDue,
      reason: `Thêm Top-Up: ${summaryTitles}`,
    };

    const saved = await TuitionBillingService.saveTuitionBill({
      ...billRecord,
      ...recalculated,
      auditLogs: [auditEntry, ...(billRecord.auditLogs || [])],
    });

    // Thông báo Realtime tới Học viên
    NotificationService.sendNotification({
      recipientId: billRecord.studentId,
      recipientRole: 'student',
      type: NOTIFICATION_TYPES.TUITION_DUE_REMINDER,
      title: isEnglish
        ? `🛒 Add-on / Top-Up added to your tuition (${billRecord.month})`
        : `🛒 Đã thêm gói mua kèm vào học phí kỳ ${billRecord.month}`,
      message: isEnglish
        ? `${addedEntries.map((x) => x.titleEn).join(', ')} has been added to your tuition statement.`
        : `Gói "${summaryTitles}" đã được cập nhật vào bảng kê học phí của con.`,
      actionUrl: '/tuition-fees',
      createdBy: actorUser?.id || 'academic',
      createdByName: actorUser?.name || 'Giáo Vụ',
      createdByRole: actorUser?.role || 'academic',
    }).catch(() => {});

    return saved;
  }

  /**
   * Gỡ 1 khoản Top-Up khỏi hóa đơn học viên
   */
  static async removeTopUpItemFromBill({ billRecord, topupItemId, reason = '', actorUser }) {
    this.assertManagerPermission(actorUser);
    const target = (billRecord.topupItems || []).find((t) => t.id === topupItemId);
    if (!target) return billRecord;

    const nowIso = new Date().toISOString();
    const nextTopups = (billRecord.topupItems || []).filter((t) => t.id !== topupItemId);
    const recalculated = calculateBillTotals({
      classFeeItems: billRecord.classFeeItems || [],
      adjustmentSlips: billRecord.adjustmentSlips || [],
      topupItems: nextTopups,
      amountPaid: billRecord.amountPaid || 0,
      existingStatus: billRecord.tuitionStatus,
      paymentEvidences: billRecord.paymentEvidences || [],
    });

    const auditEntry = {
      id: `LOG-${Date.now()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
      timestamp: nowIso,
      action: 'REMOVE_TOPUP',
      actorId: actorUser?.id || 'academic',
      actorName: actorUser?.name || 'Giáo Vụ',
      actorRole: actorUser?.role || 'academic',
      previousAmountDue: Number(billRecord.amountDue) || 0,
      newAmountDue: recalculated.amountDue,
      reason: reason?.trim() || `Gỡ Top-Up: ${target.titleVi}`,
    };

    return TuitionBillingService.saveTuitionBill({
      ...billRecord,
      ...recalculated,
      auditLogs: [auditEntry, ...(billRecord.auditLogs || [])],
    });
  }

  /**
   * Học viên bấm "Đăng ký mua" gói Top-Up (IXL / Sách...) -> Gửi yêu cầu chờ Giáo vụ duyệt cộng vào hóa đơn
   */
  static async submitStudentTopUpRequest({
    billRecord,
    addonItem,
    quantity = 1,
    studentNote = '',
    studentUser,
    isEnglish = false,
  }) {
    if (!billRecord?.id || !addonItem) {
      throw new Error('Thiếu thông tin gói đăng ký.');
    }
    const nowIso = new Date().toISOString();
    const reqEntry = {
      id: `REQ-${Date.now()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
      addonId: addonItem.id,
      code: addonItem.code || addonItem.id,
      titleVi: addonItem.titleVi,
      titleEn: addonItem.titleEn || addonItem.titleVi,
      category: addonItem.category || TOPUP_CATEGORIES.DIGITAL_ACCOUNT,
      unitPrice: Math.max(0, Number(addonItem.unitPrice) || 0),
      quantity: Math.max(1, Number(quantity) || 1),
      studentNote: String(studentNote || '').trim(),
      status: TOPUP_REQUEST_STATUS.PENDING,
      requestedAt: nowIso,
    };

    const nextRequests = [reqEntry, ...(billRecord.pendingTopupRequests || [])];
    const saved = await TuitionBillingService.saveStudentSafeUpdate(billRecord, {
      pendingTopupRequests: nextRequests,
    });

    NotificationService.sendNotification({
      recipientRole: 'academic',
      type: NOTIFICATION_TYPES.GENERAL,
      title: isEnglish
        ? `🛒 Top-Up Request: ${billRecord.name} (${addonItem.titleEn})`
        : `🛒 Yêu cầu mua Top-Up: ${billRecord.name} đăng ký ${addonItem.titleVi}`,
      message: isEnglish
        ? `Student ${billRecord.name} (${billRecord.studentCode}) requested "${addonItem.titleEn}". Click to approve & add to tuition.`
        : `Học viên ${billRecord.name} (${billRecord.studentCode}) vừa đăng ký mua "${addonItem.titleVi}". Bấm để duyệt vào hóa đơn học phí.`,
      actionUrl: '/tuition-fees',
      createdBy: studentUser?.id || billRecord.studentId,
      createdByName: studentUser?.name || billRecord.name,
      createdByRole: 'student',
    }).catch(() => {});

    return saved;
  }

  /**
   * Giáo vụ / Giám đốc / Admin duyệt (hoặc từ chối) yêu cầu mua Top-Up từ Học viên
   */
  static async resolveStudentTopUpRequest({
    billRecord,
    requestId,
    approve = true,
    actorUser,
    isEnglish = false,
  }) {
    this.assertManagerPermission(actorUser);
    const targetReq = (billRecord.pendingTopupRequests || []).find((r) => r.id === requestId);
    if (!targetReq) return billRecord;

    const nowIso = new Date().toISOString();
    const updatedReqs = (billRecord.pendingTopupRequests || []).map((r) =>
      r.id === requestId
        ? {
            ...r,
            status: approve ? TOPUP_REQUEST_STATUS.APPROVED : TOPUP_REQUEST_STATUS.REJECTED,
            resolvedBy: actorUser?.id || 'academic',
            resolvedByName: actorUser?.name || 'Giáo Vụ',
            resolvedAt: nowIso,
          }
        : r
    );

    let nextTopups = [...(billRecord.topupItems || [])];
    if (approve) {
      const unitPrice = Math.max(0, Number(targetReq.unitPrice) || 0);
      const quantity = Math.max(1, Number(targetReq.quantity) || 1);
      nextTopups.push({
        id: `TUP-${Date.now()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
        addonId: targetReq.addonId,
        code: targetReq.code || 'ADDON',
        titleVi: targetReq.titleVi,
        titleEn: targetReq.titleEn || targetReq.titleVi,
        category: targetReq.category || TOPUP_CATEGORIES.DIGITAL_ACCOUNT,
        unitPrice,
        quantity,
        discount: 0,
        subtotal: unitPrice * quantity,
        note: targetReq.studentNote || '',
        assignedBy: actorUser?.id || 'academic',
        assignedByName: actorUser?.name || 'Giáo Vụ',
        assignedAt: nowIso,
      });
    }

    const recalculated = calculateBillTotals({
      classFeeItems: billRecord.classFeeItems || [],
      adjustmentSlips: billRecord.adjustmentSlips || [],
      topupItems: nextTopups,
      amountPaid: billRecord.amountPaid || 0,
      existingStatus: billRecord.tuitionStatus,
      paymentEvidences: billRecord.paymentEvidences || [],
    });

    const auditEntry = {
      id: `LOG-${Date.now()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
      timestamp: nowIso,
      action: approve ? 'APPROVE_TOPUP_REQUEST' : 'REJECT_TOPUP_REQUEST',
      actorId: actorUser?.id || 'academic',
      actorName: actorUser?.name || 'Giáo Vụ',
      actorRole: actorUser?.role || 'academic',
      previousAmountDue: Number(billRecord.amountDue) || 0,
      newAmountDue: recalculated.amountDue,
      reason: `${approve ? 'Duyệt' : 'Từ chối'} yêu cầu Top-Up: ${targetReq.titleVi}`,
    };

    const saved = await TuitionBillingService.saveTuitionBill({
      ...billRecord,
      ...recalculated,
      pendingTopupRequests: updatedReqs,
      pendingTopupCount: updatedReqs.filter((r) => r.status === TOPUP_REQUEST_STATUS.PENDING).length,
      auditLogs: [auditEntry, ...(billRecord.auditLogs || [])],
    });

    NotificationService.sendNotification({
      recipientId: billRecord.studentId,
      recipientRole: 'student',
      type: NOTIFICATION_TYPES.TUITION_DUE_REMINDER,
      title: approve
        ? isEnglish
          ? `✅ Approved: ${targetReq.titleEn}`
          : `✅ Đã duyệt đăng ký: ${targetReq.titleVi}`
        : isEnglish
        ? `ℹ️ Update on Top-Up request: ${targetReq.titleEn}`
        : `ℹ️ Cập nhật yêu cầu mua gói: ${targetReq.titleVi}`,
      message: approve
        ? isEnglish
          ? `Your request for "${targetReq.titleEn}" has been approved and added to your tuition bill.`
          : `Yêu cầu mua "${targetReq.titleVi}" đã được Giáo vụ duyệt và cập nhật vào bảng kê học phí.`
        : isEnglish
        ? `Your request for "${targetReq.titleEn}" was declined by Academic Affairs.`
        : `Yêu cầu mua "${targetReq.titleVi}" đã được Giáo vụ phản hồi chưa áp dụng.`,
      actionUrl: '/tuition-fees',
      createdBy: actorUser?.id || 'academic',
      createdByName: actorUser?.name || 'Giáo Vụ',
      createdByRole: actorUser?.role || 'academic',
    }).catch(() => {});

    return saved;
  }
}
