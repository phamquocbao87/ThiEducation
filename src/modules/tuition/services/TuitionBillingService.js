import { BaseModuleService } from '../../../shared/services/BaseModuleService';
import { auth, db, IS_FIREBASE_ENABLED } from '../../../core/services/firebase';
import { collection, doc, getDocs, query, setDoc, where } from 'firebase/firestore';
import { ClassService } from '../../courses/services/ClassService';
import {
  TUITION_STATUS,
  computePriorUnpaidDebt,
  computeStudentBillingSnapshotForMonth,
  getCurrentBillingMonth,
  normalizeBillingMonth,
  parseFlexibleDateToYmd,
  sanitizeFirestorePayload,
} from '../models/tuition.model';

/**
 * Sub-Feature Class 1 (Tuition Module): Tuition Billing, Auto Class-Fee Sync, Data Scoping & Summary
 * Backed 100% by Cloud Firestore (`tuitions` collection in `lakeducationdb`).
 */
export class TuitionBillingService extends BaseModuleService {
  static COLLECTION_NAME = 'tuitions';

  /**
   * Đọc danh sách hóa đơn học phí từ Cloud Firestore (lọc `where studentId == ...` nếu là Học viên)
   */
  static async getAllTuitionBills({ studentId = null } = {}) {
    if (IS_FIREBASE_ENABLED && db) {
      try {
        if (auth && typeof auth.authStateReady === 'function') {
          await auth.authStateReady().catch(() => { });
        }
        const colRef = collection(db, this.COLLECTION_NAME);
        const source = studentId
          ? query(colRef, where('studentId', '==', String(studentId)))
          : colRef;
        const snap = await getDocs(source);
        if (!snap.empty) {
          return snap.docs
            .map((d) => ({ ...d.data(), id: d.id }))
            .filter((b) => !b.isDeleted);
        }
      } catch (err) {
        console.warn('[TuitionBillingService] Lỗi đọc Firestore tuitions:', err.message);
      }
    }
    return [];
  }

  /**
   * Lưu hoặc cập nhật hóa đơn học phí vào Cloud Firestore (loại bỏ sạch undefined)
   */
  static async saveTuitionBill(billData) {
    if (!billData?.id) throw new Error('Missing billData.id');
    const cleanPayload = sanitizeFirestorePayload({
      ...billData,
      isDeleted: Boolean(billData.isDeleted),
      updatedAt: new Date().toISOString(),
    });

    if (IS_FIREBASE_ENABLED && db) {
      const docRef = doc(db, this.COLLECTION_NAME, cleanPayload.id);
      await setDoc(docRef, cleanPayload, { merge: true });
    }
    return cleanPayload;
  }

  /**
   * Dành riêng cho Học viên (`student`): chỉ lưu/cập nhật các trường được phép trong `firestore.rules`
   * (`paymentEvidences`, `pendingTopupRequests`, `tuitionStatus`, `updatedAt`)
   */
  static async saveStudentSafeUpdate(billRecord, patchFields = {}) {
    if (!billRecord?.id || !billRecord?.studentId) {
      throw new Error('Missing billRecord.id or studentId');
    }
    const nowIso = new Date().toISOString();
    const nextStatus =
      patchFields.tuitionStatus || billRecord.tuitionStatus || TUITION_STATUS.UNPAID;

    if (!IS_FIREBASE_ENABLED || !db) {
      return { ...billRecord, ...patchFields, tuitionStatus: nextStatus, updatedAt: nowIso };
    }

    const docRef = doc(db, this.COLLECTION_NAME, billRecord.id);
    if (billRecord._isPersisted) {
      const safePatch = sanitizeFirestorePayload({
        paymentEvidences: patchFields.paymentEvidences ?? billRecord.paymentEvidences ?? [],
        pendingTopupRequests:
          patchFields.pendingTopupRequests ?? billRecord.pendingTopupRequests ?? [],
        tuitionStatus: nextStatus,
        updatedAt: nowIso,
      });
      await setDoc(docRef, safePatch, { merge: true });
      return { ...billRecord, ...safePatch, _isPersisted: true };
    }

    // Nếu hóa đơn tháng chưa từng lưu trên Firestore -> khởi tạo bản ghi chuẩn UNPAID / PENDING_VERIFICATION (amountPaid = 0, 0 adjustments, 0 topupItems)
    const initialDoc = sanitizeFirestorePayload({
      id: billRecord.id,
      studentId: billRecord.studentId,
      studentCode: billRecord.studentCode || billRecord.studentId,
      name: billRecord.name || '',
      englishName: billRecord.englishName || '',
      parentName: billRecord.parentName || '',
      phone: billRecord.phone || '',
      month: billRecord.month || getCurrentBillingMonth(),
      className: billRecord.className || '',
      classFeeItems: billRecord.classFeeItems || [],
      adjustmentSlips: [],
      topupItems: [],
      pendingTopupRequests: patchFields.pendingTopupRequests ?? [],
      paymentEvidences: patchFields.paymentEvidences ?? [],
      amountDue: Number(billRecord.amountDue) || 0,
      amountPaid: 0,
      remainingAmount: Number(billRecord.amountDue) || 0,
      tuitionStatus:
        nextStatus === TUITION_STATUS.PENDING_VERIFICATION
          ? TUITION_STATUS.PENDING_VERIFICATION
          : TUITION_STATUS.UNPAID,
      isDeleted: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    await setDoc(docRef, initialDoc);
    return { ...billRecord, ...initialDoc, _isPersisted: true };
  }

  /**
   * Xóa mềm hóa đơn học phí trên Cloud Firestore
   */
  static async deleteTuitionBill(billId) {
    if (IS_FIREBASE_ENABLED && db && billId) {
      const docRef = doc(db, this.COLLECTION_NAME, billId);
      await setDoc(
        docRef,
        { isDeleted: true, updatedAt: new Date().toISOString() },
        { merge: true }
      );
      return true;
    }
    return false;
  }

  /**
   * Hợp nhất tự động danh sách Học viên + Lớp đang học (`cls.feePerMonth`) + Hóa đơn Firestore theo Kỳ tháng
   * Tính cả `priorUnpaidDebt` (nợ các kỳ trước) và `totalOutstandingDebt` (tổng còn nợ lũy kế).
   */
  static buildMonthlyTuitionLedger({
    month = getCurrentBillingMonth(),
    students = [],
    classes = [],
    courses = [],
    rawBills = [],
    currentUser = null,
    now = new Date(),
  } = {}) {
    const cleanMonth = normalizeBillingMonth(month) || getCurrentBillingMonth(now);
    const activeClasses = (Array.isArray(classes) ? classes : []).filter(
      (c) => c && !c.isDeleted && c.status !== 'Deleted'
    );

    // Lập bản đồ lớp học của từng học viên
    const classesByStudent = new Map();
    const addClassForStudent = (sid, cls) => {
      const key = String(sid || '').trim().toUpperCase();
      if (!key) return;
      if (!classesByStudent.has(key)) classesByStudent.set(key, new Map());
      classesByStudent.get(key).set(String(cls.id), cls);
    };

    activeClasses.forEach((cls) => {
      (cls.studentIds || []).forEach((sid) => addClassForStudent(sid, cls));
    });

    const activeStudents = (Array.isArray(students) ? students : []).filter(
      (u) =>
        u &&
        String(u.role || '').toLowerCase() === 'student' &&
        !u.isDeleted &&
        u.status !== 'deleted' &&
        u.status !== 'disabled'
    );

    activeStudents.forEach((stu) => {
      const sid = stu.id || stu.code;
      (stu.enrolledClassIds || []).forEach((cid) => {
        const foundCls = activeClasses.find((c) => String(c.id) === String(cid));
        if (foundCls) addClassForStudent(sid, foundCls);
      });
    });

    // Nếu người đang đăng nhập là Học viên và danh bạ `students` bị giới hạn bởi RBAC -> đảm bảo luôn có hồ sơ của chính học viên đó
    if (
      currentUser &&
      String(currentUser.role || '').toLowerCase() === 'student' &&
      !activeStudents.some(
        (u) =>
          String(u.id || u.code).toUpperCase() ===
          String(currentUser.id || currentUser.code).toUpperCase()
      )
    ) {
      activeStudents.push(currentUser);
      (currentUser.enrolledClassIds || []).forEach((cid) => {
        const foundCls = activeClasses.find((c) => String(c.id) === String(cid));
        if (foundCls) addClassForStudent(currentUser.id || currentUser.code, foundCls);
      });
    }

    // Gom toàn bộ hóa đơn thực tế theo từng mã học viên
    const billsByStudent = new Map();
    (Array.isArray(rawBills) ? rawBills : []).forEach((b) => {
      if (!b || b.isDeleted) return;
      const sid = String(b.studentId || b.studentCode || '').trim().toUpperCase();
      if (!sid) return;
      if (!billsByStudent.has(sid)) billsByStudent.set(sid, []);
      billsByStudent.get(sid).push(b);
    });

    const ledgerRows = [];

    activeStudents.forEach((stu) => {
      const sid = String(stu.id || stu.code || '').trim().toUpperCase();
      if (!sid) return;

      const enrolledMap = classesByStudent.get(sid) || new Map();
      const enrolledList = Array.from(enrolledMap.values());
      const studentBills = billsByStudent.get(sid) || [];

      // Chỉ đưa học viên vào sổ học phí nếu đang tham gia ít nhất 1 lớp HOẶC đã có hóa đơn
      if (enrolledList.length === 0 && studentBills.length === 0) {
        return;
      }

      const snap = computeStudentBillingSnapshotForMonth({
        studentId: sid,
        targetMonth: cleanMonth,
        enrolledClasses: enrolledList,
        courses,
        studentBills,
        now,
      });

      const { priorUnpaidDebt, otherUnpaidPeriods } = computePriorUnpaidDebt(
        studentBills,
        cleanMonth,
        snap.exactBill?.id || null,
        {
          studentId: sid,
          enrolledClasses: enrolledList,
          courses,
          now,
        }
      );

      // Xác định xem kỳ đang xem có phải trước ngày khai giảng của toàn bộ các lớp đang theo học không
      const startDates = enrolledList
        .map((c) => parseFlexibleDateToYmd(c?.startDate))
        .filter(Boolean)
        .sort((a, b) => a.ymd.localeCompare(b.ymd));
      const earliestClassStart = startDates[0] || null;
      const isBeforeClassStartPeriod = Boolean(
        enrolledList.length > 0 &&
        snap.classFeeItems.length === 0 &&
        earliestClassStart &&
        cleanMonth < earliestClassStart.ym
      );

      const exactBill = snap.exactBill;
      const pendingTopupRequests = (exactBill?.pendingTopupRequests || []).filter(
        (r) => r && r.status === 'PENDING'
      );

      // Nếu kỳ đang xem bằng 0 đ (chưa mở lớp hoặc tháng tương lai chưa tới ngày 01) và chưa đóng gì -> trạng thái hiển thị không báo nợ sai
      const effectiveStatus =
        snap.amountDue === 0 &&
          priorUnpaidDebt === 0 &&
          (isBeforeClassStartPeriod || snap.isFutureUnaccruedPeriod) &&
          snap.tuitionStatus === TUITION_STATUS.UNPAID
          ? 'NOT_DUE_YET'
          : snap.tuitionStatus;

      ledgerRows.push({
        id: snap.billId,
        _isPersisted: snap.isPersisted,
        studentId: stu.id || sid,
        studentCode: stu.code || stu.id || sid,
        name: stu.name || exactBill?.name || sid,
        englishName: stu.englishName || exactBill?.englishName || '',
        avatar: stu.avatar || '',
        parentName: stu.parentName || exactBill?.parentName || '',
        phone: stu.parentPhone || stu.phoneNumber || exactBill?.phone || '',
        month: cleanMonth,
        dueDate: snap.dueDate,
        billingDueDay: snap.billingDueDay,
        primaryAccrualType: snap.primaryAccrualType,
        isBeforeClassStartPeriod,
        earliestClassStartDate: earliestClassStart?.ymd || '',
        isFutureUnaccruedPeriod: snap.isFutureUnaccruedPeriod,
        className:
          snap.classFeeItems.map((c) => `${c.classId} • ${c.className}`).join(', ') ||
          enrolledList.map((c) => `${c.id} • ${c.name}`).join(', ') ||
          exactBill?.className ||
          '',
        classFeeItems: snap.classFeeItems,
        adjustmentSlips: snap.adjustmentSlips,
        topupItems: snap.topupItems,
        classFeeTotal: snap.classFeeTotal,
        adjustmentNetTotal: snap.adjustmentNetTotal,
        topupTotal: snap.topupTotal,
        amountDue: snap.amountDue,
        amountPaid: snap.amountPaid,
        remainingAmount: snap.remainingAmount,
        evidenceCount: snap.evidenceCount,
        tuitionStatus: effectiveStatus,
        priorUnpaidDebt,
        otherUnpaidPeriods,
        totalOutstandingDebt: snap.remainingAmount + priorUnpaidDebt,
        pendingTopupRequests: exactBill?.pendingTopupRequests || [],
        pendingTopupCount: pendingTopupRequests.length,
        paymentEvidences: exactBill?.paymentEvidences || [],
        auditLogs: exactBill?.auditLogs || [],
        receiptCode: exactBill?.receiptCode || '',
        paidAt: exactBill?.paidAt || null,
        paymentMethod: exactBill?.paymentMethod || 'BANK_TRANSFER',
        notes: exactBill?.notes || '',
        updatedAt: exactBill?.updatedAt || null,
      });
    });

    // Sắp xếp ưu tiên: Có chờ duyệt Bill / Yêu cầu Top-Up lên đầu -> Còn nợ cao -> Đã đóng xuống dưới
    const statusWeight = {
      [TUITION_STATUS.PENDING_VERIFICATION]: 0,
      [TUITION_STATUS.OVERDUE]: 1,
      [TUITION_STATUS.PARTIAL]: 2,
      [TUITION_STATUS.UNPAID]: 3,
      [TUITION_STATUS.PAID]: 4,
      NOT_DUE_YET: 5,
    };

    ledgerRows.sort((a, b) => {
      if ((b.pendingTopupCount > 0) !== (a.pendingTopupCount > 0)) {
        return b.pendingTopupCount > 0 ? 1 : -1;
      }
      const wa = statusWeight[a.tuitionStatus] ?? 9;
      const wb = statusWeight[b.tuitionStatus] ?? 9;
      if (wa !== wb) return wa - wb;
      if (b.totalOutstandingDebt !== a.totalOutstandingDebt) {
        return b.totalOutstandingDebt - a.totalOutstandingDebt;
      }
      return String(a.studentCode).localeCompare(String(b.studentCode));
    });

    return ledgerRows;
  }

  /**
   * Lọc và phân quyền hiển thị hóa đơn học phí theo vai trò người dùng (Data Scoping)
   */
  static getScopedTuitionRecords(
    bills,
    currentUser,
    { searchText = '', statusFilter = 'ALL', classFilter = 'ALL' } = {}
  ) {
    if (!Array.isArray(bills)) return [];

    const roleScoped =
      currentUser?.role === 'student'
        ? bills.filter(
          (b) =>
            String(b.studentId || '').toUpperCase() ===
            String(currentUser.id || currentUser.code || '').toUpperCase() ||
            String(b.studentCode || '').toUpperCase() ===
            String(currentUser.code || currentUser.id || '').toUpperCase()
        )
        : bills;

    const classFiltered =
      !classFilter || classFilter === 'ALL'
        ? roleScoped
        : roleScoped.filter((b) =>
          (b.classFeeItems || []).some((c) => String(c.classId) === String(classFilter))
        );

    const searched = this.searchByKeyword(classFiltered, searchText, [
      'id',
      'studentCode',
      'name',
      'englishName',
      'className',
      'parentName',
      'phone',
    ]);

    if (!statusFilter || statusFilter === 'ALL') {
      return searched;
    }
    return searched.filter((b) => b.tuitionStatus === statusFilter);
  }

  /**
   * Tính toán động các chỉ số thống kê tài chính trực tiếp từ danh sách hóa đơn thực tế
   */
  static calculateTuitionSummary(bills = []) {
    if (!Array.isArray(bills) || bills.length === 0) {
      return {
        collected: 0,
        pending: 0,
        priorPending: 0,
        cumulativePending: 0,
        totalExpected: 0,
        completionRate: 0,
        pendingReviewCount: 0,
        paidStudentCount: 0,
        unpaidStudentCount: 0,
      };
    }

    let collected = 0;
    let pending = 0;
    let priorPending = 0;
    let totalExpected = 0;
    let pendingReviewCount = 0;
    let paidStudentCount = 0;
    let unpaidStudentCount = 0;

    bills.forEach((b) => {
      const due = Math.max(0, Number(b.amountDue) || 0);
      const paid =
        b.amountPaid !== undefined
          ? Math.max(0, Number(b.amountPaid) || 0)
          : b.tuitionStatus === TUITION_STATUS.PAID
            ? due
            : 0;
      const rem =
        b.remainingAmount !== undefined
          ? Math.max(0, Number(b.remainingAmount) || 0)
          : Math.max(0, due - paid);
      const priorRem = Math.max(0, Number(b.priorUnpaidDebt) || 0);

      totalExpected += due;
      collected += Math.min(due, paid);
      pending += rem;
      priorPending += priorRem;

      if (
        b.tuitionStatus === TUITION_STATUS.PENDING_VERIFICATION ||
        Number(b.pendingTopupCount) > 0
      ) {
        pendingReviewCount += 1;
      }
      if (b.tuitionStatus === TUITION_STATUS.PAID && priorRem === 0) {
        paidStudentCount += 1;
      } else if (rem + priorRem > 0) {
        unpaidStudentCount += 1;
      }
    });

    const completionRate =
      totalExpected > 0 ? Number(((collected / totalExpected) * 100).toFixed(1)) : 0;

    return {
      collected,
      pending,
      priorPending,
      cumulativePending: pending + priorPending,
      totalExpected,
      completionRate,
      pendingReviewCount,
      paidStudentCount,
      unpaidStudentCount,
    };
  }
}
