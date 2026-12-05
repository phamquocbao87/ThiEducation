import { useState, useEffect, useMemo, useCallback } from 'react';
import { message } from 'antd';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../../../core/services/firebase';
import { useAuth } from '../../../core/context/AuthContext';
import { useLanguage } from '../../../core/context/LanguageContext';
import { PermissionService } from '../../../core/services/PermissionService';
import { CourseService } from '../../courses/services/CourseService';
import { ClassService } from '../../courses/services/ClassService';
import {
  DEFAULT_BANK_CONFIG,
  DEFAULT_TOPUP_CATALOG,
  TUITION_STATUS,
  getCurrentBillingMonth,
} from '../models/tuition.model';
import { TuitionBillingService } from '../services/TuitionBillingService';
import { TuitionAdjustmentService } from '../services/TuitionAdjustmentService';
import { TuitionTopUpService } from '../services/TuitionTopUpService';
import { TuitionPaymentService } from '../services/TuitionPaymentService';
import { TuitionReminderService } from '../services/TuitionReminderService';

export const useTuitionController = () => {
  const { currentUser, allSystemUsers } = useAuth();
  const { isEnglish } = useLanguage();
  const role = currentUser?.role;
  const isStudent = role === PermissionService.ROLES.STUDENT;

  const [bills, setBills] = useState([]);
  const [courses, setCourses] = useState([]);
  const [classes, setClasses] = useState([]);
  const [catalogItems, setCatalogItems] = useState(DEFAULT_TOPUP_CATALOG);
  const [bankConfig, setBankConfig] = useState(DEFAULT_BANK_CONFIG);

  const [loading, setLoading] = useState(true);
  const [savingAction, setSavingAction] = useState(false);

  const [selectedMonth, setSelectedMonth] = useState(() => getCurrentBillingMonth());
  const [classFilter, setClassFilter] = useState('ALL');
  const [searchText, setSearchText] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [activeTab, setActiveTab] = useState('ledger');

  // Modal states
  const [adjustModalBill, setAdjustModalBill] = useState(null);
  const [assignTopUpBill, setAssignTopUpBill] = useState(null);
  const [evidenceModalBillId, setEvidenceModalBillId] = useState(null);
  const [evidenceModalFallback, setEvidenceModalFallback] = useState(null);
  const [bankSettingsOpen, setBankSettingsOpen] = useState(false);

  const permissions = useMemo(
    () => ({
      canManageTuition: PermissionService.canManageTuition(role),
      canConfirmPayment: PermissionService.canConfirmTuitionPayment(role),
      canSendReminder: PermissionService.canSendTuitionReminder(role),
      canUploadEvidence: PermissionService.canUploadTuitionEvidence(role),
      isAccountantReadOnly: role === PermissionService.ROLES.ACCOUNTANT,
      isStudent,
    }),
    [role, isStudent]
  );

  /**
   * Tải đồng bộ Khóa học + Lớp học + Hóa đơn học phí + Danh mục Top-Up + Cấu hình VietQR
   */
  const loadTuitionWorkspace = useCallback(async () => {
    if (!currentUser) return;
    setLoading(true);
    try {
      if (auth && typeof auth.authStateReady === 'function') {
        await auth.authStateReady().catch(() => { });
      }
      const studentIdFilter = isStudent ? currentUser.id || currentUser.code : null;
      const [courseList, classList, billRecords, addonCatalog, bankCfg] = await Promise.all([
        CourseService.getAllCourses(),
        ClassService.getAllClasses(),
        TuitionBillingService.getAllTuitionBills({ studentId: studentIdFilter }),
        TuitionTopUpService.getCatalogItems(),
        TuitionPaymentService.getBankConfig(),
      ]);

      setCourses(courseList || []);
      setClasses(classList || []);
      setBills(billRecords || []);
      setCatalogItems(addonCatalog || DEFAULT_TOPUP_CATALOG);
      setBankConfig(bankCfg || DEFAULT_BANK_CONFIG);
    } catch (err) {
      console.error('[useTuitionController] Lỗi tải dữ liệu học phí:', err);
      message.error(
        isEnglish ? 'Failed to load tuition ledger!' : 'Lỗi khi tải dữ liệu học phí!'
      );
    } finally {
      setLoading(false);
    }
  }, [currentUser, isStudent, isEnglish]);

  useEffect(() => {
    loadTuitionWorkspace();
  }, [loadTuitionWorkspace]);

  // Tự động đồng bộ lại khi Firebase Auth khôi phục token sau F5
  useEffect(() => {
    if (!auth || !currentUser) return undefined;
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      if (fbUser) {
        loadTuitionWorkspace();
      }
    });
    return () => unsub();
  }, [currentUser?.id, loadTuitionWorkspace]);

  /**
   * Cập nhật tức thì 0ms vào state `bills` ngay sau mọi thao tác lưu
   */
  const upsertLocalBill = useCallback((savedBill) => {
    if (!savedBill?.id) return;
    setBills((prev) => {
      const exists = prev.some((b) => b.id === savedBill.id);
      if (exists) {
        return prev.map((b) => (b.id === savedBill.id ? { ...b, ...savedBill } : b));
      }
      return [savedBill, ...prev];
    });
  }, []);

  /**
   * Tổng hợp Sổ cái Học phí theo Kỳ tháng (kết hợp Học phí Lớp + Điều chỉnh + Top-Up + Công nợ)
   */
  const ledgerRows = useMemo(
    () =>
      TuitionBillingService.buildMonthlyTuitionLedger({
        month: selectedMonth,
        students: allSystemUsers || [],
        classes,
        courses,
        rawBills: bills,
        currentUser,
      }),
    [selectedMonth, allSystemUsers, classes, courses, bills, currentUser]
  );

  const scopedStudents = useMemo(
    () =>
      TuitionBillingService.getScopedTuitionRecords(ledgerRows, currentUser, {
        searchText,
        statusFilter,
        classFilter,
      }),
    [ledgerRows, currentUser, searchText, statusFilter, classFilter]
  );

  const summary = useMemo(
    () => TuitionBillingService.calculateTuitionSummary(scopedStudents),
    [scopedStudents]
  );

  const studentPersonalBill = useMemo(() => {
    if (!isStudent) return null;
    return scopedStudents[0] || ledgerRows[0] || null;
  }, [isStudent, scopedStudents, ledgerRows]);

  const activeEvidenceBill = useMemo(() => {
    if (!evidenceModalBillId) return null;
    return (
      ledgerRows.find((r) => r.id === evidenceModalBillId) ||
      (studentPersonalBill?.id === evidenceModalBillId ? studentPersonalBill : null) ||
      (evidenceModalFallback?.id === evidenceModalBillId ? evidenceModalFallback : null)
    );
  }, [evidenceModalBillId, ledgerRows, studentPersonalBill, evidenceModalFallback]);

  /**
   * 1. Tick Đã Đóng Học Phí <-> Bỏ Tick Về Chưa Đóng
   */
  const handleTogglePaid = async (billRecord, markAsPaid = true, reason = '', receiptCode = '') => {
    setSavingAction(true);
    try {
      const saved = await TuitionPaymentService.togglePaidStatus({
        billRecord,
        markAsPaid,
        reason,
        receiptCode,
        actorUser: currentUser,
        isEnglish,
      });
      upsertLocalBill(saved);
      message.success(
        markAsPaid
          ? isEnglish
            ? `Confirmed full tuition payment for ${billRecord.name}!`
            : `Đã xác nhận đóng đủ học phí cho ${billRecord.name}!`
          : isEnglish
            ? `Reverted ${billRecord.name} to Unpaid.`
            : `Đã chuyển trạng thái học phí của ${billRecord.name} về Chưa đóng.`
      );
    } catch (err) {
      message.error(err.message || 'Lỗi cập nhật trạng thái đóng học phí!');
    } finally {
      setSavingAction(false);
    }
  };

  /**
   * 2. Ghi nhận số tiền thực đóng (Đóng 1 phần PARTIAL hoặc Đóng đủ PAID)
   */
  const handleRecordPayment = async (billRecord, { paidAmount = 0, receiptCode = '', note = '' } = {}) => {
    setSavingAction(true);
    try {
      const saved = await TuitionPaymentService.recordPaymentAmount({
        billRecord,
        paidAmount,
        receiptCode,
        note,
        actorUser: currentUser,
        isEnglish,
      });
      upsertLocalBill(saved);
      message.success(
        isEnglish
          ? 'Updated student payment balance!'
          : 'Đã cập nhật số tiền thu & công nợ còn lại!'
      );
    } catch (err) {
      message.error(err.message || 'Lỗi ghi nhận số tiền thu!');
    } finally {
      setSavingAction(false);
    }
  };

  /**
   * 3. Thêm / Gỡ Điều chỉnh Học phí Cá nhân (+/-)
   */
  const handleAddAdjustment = async (billRecord, slipValues) => {
    setSavingAction(true);
    try {
      const saved = await TuitionAdjustmentService.addAdjustmentSlip({
        billRecord,
        slipInput: slipValues,
        actorUser: currentUser,
      });
      upsertLocalBill(saved);
      setAdjustModalBill(null);
      message.success(
        isEnglish
          ? 'Applied student tuition adjustment!'
          : 'Đã áp dụng điều chỉnh học phí cho học viên!'
      );
    } catch (err) {
      message.error(err.message || 'Không thể điều chỉnh học phí!');
    } finally {
      setSavingAction(false);
    }
  };

  const handleRemoveAdjustment = async (billRecord, slipId) => {
    setSavingAction(true);
    try {
      const saved = await TuitionAdjustmentService.removeAdjustmentSlip({
        billRecord,
        slipId,
        actorUser: currentUser,
      });
      upsertLocalBill(saved);
      message.success(isEnglish ? 'Removed adjustment.' : 'Đã gỡ khoản điều chỉnh học phí.');
    } catch (err) {
      message.error(err.message || 'Lỗi gỡ điều chỉnh!');
    } finally {
      setSavingAction(false);
    }
  };

  /**
   * 4. Gán / Gỡ Gói Top-Up (IXL / Học liệu / Khác) & Duyệt Yêu cầu từ Học viên
   */
  const handleAssignTopUps = async (billRecord, cartItems) => {
    setSavingAction(true);
    try {
      const saved = await TuitionTopUpService.assignTopUpsToStudentBill({
        billRecord,
        items: cartItems,
        actorUser: currentUser,
        isEnglish,
      });
      upsertLocalBill(saved);
      setAssignTopUpBill(null);
      message.success(
        isEnglish
          ? 'Added Top-Up package(s) to student bill!'
          : 'Đã cộng gói Top-Up vào bảng kê học phí của học viên!'
      );
    } catch (err) {
      message.error(err.message || 'Không thể thêm gói Top-Up!');
    } finally {
      setSavingAction(false);
    }
  };

  const handleRemoveTopUp = async (billRecord, topupItemId) => {
    setSavingAction(true);
    try {
      const saved = await TuitionTopUpService.removeTopUpItemFromBill({
        billRecord,
        topupItemId,
        actorUser: currentUser,
      });
      upsertLocalBill(saved);
      message.success(isEnglish ? 'Removed Top-Up item.' : 'Đã gỡ gói Top-Up khỏi hóa đơn.');
    } catch (err) {
      message.error(err.message || 'Lỗi gỡ gói Top-Up!');
    } finally {
      setSavingAction(false);
    }
  };

  const handleStudentRequestTopUp = async (billRecord, addonItem, quantity = 1, note = '') => {
    setSavingAction(true);
    try {
      const saved = await TuitionTopUpService.submitStudentTopUpRequest({
        billRecord,
        addonItem,
        quantity,
        studentNote: note,
        studentUser: currentUser,
        isEnglish,
      });
      upsertLocalBill(saved);
      message.success(
        isEnglish
          ? 'Purchase request sent! Academic Affairs will review & activate your account.'
          : 'Đã gửi yêu cầu đăng ký mua! Giáo vụ sẽ xác nhận và cộng vào bảng kê học phí.'
      );
    } catch (err) {
      message.error(err.message || 'Không thể gửi yêu cầu đăng ký gói!');
    } finally {
      setSavingAction(false);
    }
  };

  const handleResolveTopUpRequest = async (billRecord, requestId, approve = true) => {
    setSavingAction(true);
    try {
      const saved = await TuitionTopUpService.resolveStudentTopUpRequest({
        billRecord,
        requestId,
        approve,
        actorUser: currentUser,
        isEnglish,
      });
      upsertLocalBill(saved);
      message.success(
        approve
          ? isEnglish
            ? 'Approved Top-Up request & added to student tuition!'
            : 'Đã duyệt yêu cầu mua và cộng vào học phí học viên!'
          : isEnglish
            ? 'Declined Top-Up request.'
            : 'Đã từ chối yêu cầu mua gói Top-Up.'
      );
    } catch (err) {
      message.error(err.message || 'Lỗi xử lý yêu cầu Top-Up!');
    } finally {
      setSavingAction(false);
    }
  };

  /**
   * 5. Quản lý Danh mục Gói Top-Up Chuẩn (`tuition_addons_catalog`)
   */
  const handleSaveCatalogItem = async (itemData) => {
    setSavingAction(true);
    try {
      const saved = await TuitionTopUpService.saveCatalogItem(itemData, currentUser);
      setCatalogItems((prev) => {
        const exists = prev.some((x) => x.id === saved.id);
        const next = exists
          ? prev.map((x) => (x.id === saved.id ? saved : x))
          : [...prev, saved];
        return next.sort((a, b) => (Number(a.sortOrder) || 99) - (Number(b.sortOrder) || 99));
      });
      message.success(isEnglish ? 'Saved Top-Up package!' : 'Đã lưu gói Top-Up vào danh mục!');
    } catch (err) {
      message.error(err.message || 'Không thể lưu gói Top-Up!');
    } finally {
      setSavingAction(false);
    }
  };

  const handleDeleteCatalogItem = async (addonId) => {
    setSavingAction(true);
    try {
      await TuitionTopUpService.deleteCatalogItem(addonId, currentUser);
      setCatalogItems((prev) => prev.filter((x) => x.id !== addonId));
      message.success(isEnglish ? 'Deleted Top-Up package.' : 'Đã xóa gói Top-Up khỏi danh mục.');
    } catch (err) {
      message.error(err.message || 'Không thể xóa gói Top-Up!');
    } finally {
      setSavingAction(false);
    }
  };

  /**
   * 6. Upload Minh Chứng Chuyển Khoản Lên Google Drive (`05_TUITION_BILLS_INVOICES/2026`)
   */
  const handleUploadEvidence = async (
    billRecord,
    file,
    transferAmount = 0,
    transferNote = '',
    onProgress = null
  ) => {
    const saved = await TuitionPaymentService.uploadPaymentEvidence({
      billRecord,
      file,
      transferAmount,
      transferNote,
      actorUser: currentUser,
      onProgress,
      isEnglish,
    });
    upsertLocalBill(saved);
    message.success(
      isEnglish
        ? 'Transfer receipt uploaded successfully!'
        : 'Đã tải lên minh chứng chuyển khoản thành công!'
    );
    return saved;
  };

  /**
   * 7. Lưu Cấu hình Ngân hàng & Mã VietQR
   */
  const handleSaveBankConfig = async (cfgValues) => {
    setSavingAction(true);
    try {
      const saved = await TuitionPaymentService.saveBankConfig(cfgValues, currentUser);
      setBankConfig(saved);
      setBankSettingsOpen(false);
      message.success(
        isEnglish
          ? 'Saved bank & VietQR configuration!'
          : 'Đã lưu cấu hình tài khoản ngân hàng & mã VietQR!'
      );
    } catch (err) {
      message.error(err.message || 'Lỗi lưu cấu hình ngân hàng!');
    } finally {
      setSavingAction(false);
    }
  };

  /**
   * 8. Gửi thông báo nhắc đóng học phí Realtime
   */
  const handleSendReminder = async (billRecord) => {
    try {
      const msg = await TuitionReminderService.sendTuitionReminder(
        billRecord,
        currentUser,
        isEnglish
      );
      if (msg) message.success(msg);
    } catch {
      message.error(isEnglish ? 'Failed to send reminder.' : 'Lỗi gửi thông báo nhắc học phí.');
    }
  };

  const handleFilterPendingReview = useCallback(() => {
    const hasPendingTopups = ledgerRows.some((r) => r.pendingTopupCount > 0);
    const hasPendingBills = ledgerRows.some(
      (r) => r.tuitionStatus === TUITION_STATUS.PENDING_VERIFICATION
    );
    if (hasPendingBills) {
      setActiveTab('ledger');
      setStatusFilter(TUITION_STATUS.PENDING_VERIFICATION);
    } else if (hasPendingTopups) {
      setActiveTab('catalog');
    }
  }, [ledgerRows]);

  return {
    currentUser,
    loading,
    savingAction,
    selectedMonth,
    setSelectedMonth,
    classFilter,
    setClassFilter,
    classes,
    searchText,
    setSearchText,
    statusFilter,
    setStatusFilter,
    activeTab,
    setActiveTab,
    ledgerRows,
    scopedStudents,
    studentPersonalBill,
    catalogItems,
    bankConfig,
    summary,
    permissions,
    // Modals
    adjustModalBill,
    setAdjustModalBill,
    assignTopUpBill,
    setAssignTopUpBill,
    activeEvidenceBill,
    openEvidenceModal: (bill) => {
      setEvidenceModalFallback(bill || null);
      setEvidenceModalBillId(bill?.id || null);
    },
    closeEvidenceModal: () => {
      setEvidenceModalBillId(null);
      setEvidenceModalFallback(null);
    },
    bankSettingsOpen,
    setBankSettingsOpen,
    // Actions
    handleTogglePaid,
    handleRecordPayment,
    handleAddAdjustment,
    handleRemoveAdjustment,
    handleAssignTopUps,
    handleRemoveTopUp,
    handleStudentRequestTopUp,
    handleResolveTopUpRequest,
    handleSaveCatalogItem,
    handleDeleteCatalogItem,
    handleUploadEvidence,
    handleSaveBankConfig,
    handleSendReminder,
    handleFilterPendingReview,
    refreshTuitions: loadTuitionWorkspace,
  };
};
