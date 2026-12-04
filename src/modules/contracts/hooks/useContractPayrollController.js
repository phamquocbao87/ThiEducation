import { useState, useMemo, useEffect } from 'react';
import { message } from 'antd';
import { useAuth } from '../../../core/context/AuthContext';
import { useLanguage } from '../../../core/context/LanguageContext';
import { PermissionService } from '../../../core/services/PermissionService';
import { TeacherContractService } from '../services/TeacherContractService';
import { TeacherPayrollService } from '../services/TeacherPayrollService';
import { StaffPayrollService } from '../services/StaffPayrollService';
import { PayrollAggregationService } from '../services/PayrollAggregationService';
import { ClassService } from '../../courses/services/ClassService';
import { PAYROLL_STATUS } from '../models/contracts.model';

export const useContractPayrollController = () => {
  const { currentUser, allSystemUsers } = useAuth();
  const { isEnglish, t } = useLanguage();
  const role = currentUser?.role;

  const [contracts, setContracts] = useState([]);
  const [payrolls, setPayrolls] = useState([]);
  const [staffPayrolls, setStaffPayrolls] = useState([]);
  const [classes, setClasses] = useState([]);
  const [evaluations, setEvaluations] = useState([]);
  const [loading, setLoading] = useState(true);

  const [selectedMonth, setSelectedMonth] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchText, setSearchText] = useState('');
  const [isContractModalOpen, setIsContractModalOpen] = useState(false);
  const [prefillTeacherId, setPrefillTeacherId] = useState(null);
  const [selectedPaySlip, setSelectedPaySlip] = useState(null);
  const [adjustingPayroll, setAdjustingPayroll] = useState(null);
  const [adjustingClassId, setAdjustingClassId] = useState('');
  const [auditLogPayroll, setAuditLogPayroll] = useState(null);

  // Danh sách Giáo viên bản xứ thực tế từ Firestore
  const realTeachers = useMemo(() => {
    return (allSystemUsers || [])
      .filter(
        (u) =>
          (u.role || '').toLowerCase() === 'teacher' &&
          !u.isDeleted &&
          u.status !== 'deleted'
      )
      .map((u) => ({
        id: u.id || u.code,
        code: u.code || u.id,
        name: u.name,
        englishName: u.englishName || u.name,
        nationality: u.nationality || 'Foreign Native',
        email: u.email,
        phone: u.phoneNumber || u.phone,
        hourlyRate: u.hourlyRate || 450000,
      }));
  }, [allSystemUsers]);

  // Tải dữ liệu thực tế từ Cloud Firestore (100% cô lập trong module contracts)
  useEffect(() => {
    let isMounted = true;
    const fetchContractsData = async () => {
      setLoading(true);
      try {
        const teacherOnlyId =
          currentUser?.role === 'teacher' ? currentUser.id || currentUser.code : null;
        const canViewStaffPayrolls = ['admin', 'director', 'accountant'].includes(
          currentUser?.role
        );
        const [contractsList, payrollsList, staffPayrollsList, classesList, evalList] =
          await Promise.all([
            TeacherContractService.getAllContracts({ teacherId: teacherOnlyId }),
            TeacherPayrollService.getAllPayrolls({ teacherId: teacherOnlyId }),
            canViewStaffPayrolls
              ? StaffPayrollService.getAllStaffPayrolls()
              : Promise.resolve([]),
            ClassService.getAllClasses({ teacherId: teacherOnlyId }),
            PayrollAggregationService.fetchSessionEvaluations({ teacherOnlyId }),
          ]);
        if (isMounted) {
          setContracts(contractsList || []);
          setPayrolls(payrollsList || []);
          setStaffPayrolls(staffPayrollsList || []);
          setClasses(classesList || []);
          setEvaluations(evalList || []);
        }
      } catch (err) {
        console.error('Error fetching contracts/payrolls from Firestore:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchContractsData();
    return () => {
      isMounted = false;
    };
  }, [currentUser?.id, currentUser?.code, currentUser?.role]);

  const availableMonths = useMemo(
    () =>
      PayrollAggregationService.extractAvailableMonths(
        evaluations,
        payrolls,
        staffPayrolls
      ),
    [evaluations, payrolls, staffPayrolls]
  );

  // Tổng hợp Hợp đồng + Hồ sơ định mức Giáo viên
  const scopedContracts = useMemo(() => {
    const merged = PayrollAggregationService.buildTeacherContracts({
      teachers: realTeachers,
      classes,
      storedContracts: contracts,
    });
    const roleScoped = TeacherContractService.getScopedContracts(merged, currentUser);
    const q = searchText.trim().toLowerCase();
    if (!q) return roleScoped;
    return roleScoped.filter(
      (c) =>
        String(c.teacherName || '').toLowerCase().includes(q) ||
        String(c.id || '').toLowerCase().includes(q) ||
        String(c.type || '').toLowerCase().includes(q)
    );
  }, [realTeachers, classes, contracts, currentUser, searchText]);

  // Tổng hợp Bảng lương Giáo viên từ buổi dạy thực tế + phiếu lương đã lưu
  const allMergedTeacherPayrolls = useMemo(() => {
    const merged = PayrollAggregationService.buildTeacherPayrolls({
      teachers: realTeachers,
      classes,
      evaluations,
      contracts,
      storedPayrolls: payrolls,
      selectedMonth,
    });
    return TeacherPayrollService.getScopedPayrolls(merged, currentUser);
  }, [realTeachers, classes, evaluations, contracts, payrolls, selectedMonth, currentUser]);

  const teacherPayrollStatusCounts = useMemo(() => {
    const counts = {
      ALL: allMergedTeacherPayrolls.length,
      [PAYROLL_STATUS.DRAFT_AUTO]: 0,
      [PAYROLL_STATUS.REVIEWING]: 0,
      [PAYROLL_STATUS.PENDING]: 0,
      [PAYROLL_STATUS.APPROVED]: 0,
      [PAYROLL_STATUS.PAID]: 0,
    };
    allMergedTeacherPayrolls.forEach((p) => {
      if (counts[p.status] !== undefined) counts[p.status] += 1;
    });
    return counts;
  }, [allMergedTeacherPayrolls]);

  const scopedPayrolls = useMemo(() => {
    let list = allMergedTeacherPayrolls;
    if (statusFilter && statusFilter !== 'ALL') {
      list = list.filter((p) => p.status === statusFilter);
    }
    const q = searchText.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (p) =>
        String(p.teacherName || '').toLowerCase().includes(q) ||
        String(p.teacherId || '').toLowerCase().includes(q) ||
        String(p.id || '').toLowerCase().includes(q) ||
        String(p.month || '').toLowerCase().includes(q) ||
        (Array.isArray(p.classBreakdown) &&
          p.classBreakdown.some(
            (cb) =>
              String(cb?.classId || '').toLowerCase().includes(q) ||
              String(cb?.className || '').toLowerCase().includes(q)
          ))
    );
  }, [allMergedTeacherPayrolls, statusFilter, searchText]);

  // Nhóm bảng lương theo từng Giáo viên (giữ nguyên danh sách lớp đang dạy trên dòng cha)
  const groupedTeacherPayrolls = useMemo(
    () =>
      PayrollAggregationService.groupTeacherPayrollsByTeacher({
        payrolls: scopedPayrolls,
        classes,
        teachers: realTeachers,
      }),
    [scopedPayrolls, classes, realTeachers]
  );

  // Tổng hợp Bảng lương Nhân sự nội bộ
  const scopedStaffPayrolls = useMemo(() => {
    if (!['admin', 'director', 'accountant'].includes(role)) return [];
    const merged = PayrollAggregationService.buildStaffPayrolls({
      allSystemUsers,
      classes,
      storedStaffPayrolls: staffPayrolls,
      selectedMonth,
    });
    const q = searchText.trim().toLowerCase();
    if (!q) return merged;
    return merged.filter(
      (s) =>
        String(s.name || '').toLowerCase().includes(q) ||
        String(s.staffId || '').toLowerCase().includes(q) ||
        String(s.position || '').toLowerCase().includes(q)
    );
  }, [role, allSystemUsers, classes, staffPayrolls, selectedMonth, searchText]);

  const teacherPayrollTotal = useMemo(
    () => TeacherPayrollService.calculateTotalBudget(scopedPayrolls),
    [scopedPayrolls]
  );

  const teacherSessionsTotal = useMemo(
    () => scopedPayrolls.reduce((sum, p) => sum + (Number(p.totalSessions) || 0), 0),
    [scopedPayrolls]
  );

  const staffPayrollTotal = useMemo(
    () => StaffPayrollService.calculateStaffPayrollTotal(scopedStaffPayrolls),
    [scopedStaffPayrolls]
  );

  const permissions = {
    canManageContracts: PermissionService.canManageContracts(role),
    canReviewTeacherPayroll: PermissionService.canReviewTeacherPayroll(role),
    canApprovePayroll: PermissionService.canApprovePayroll(role),
    canDisbursePayroll: PermissionService.canDisbursePayroll(role),
    canViewStaffPayroll: PermissionService.canViewStaffPayroll(role),
  };

  const handleOpenCreateContract = (teacherId = null) => {
    setPrefillTeacherId(teacherId);
    setIsContractModalOpen(true);
  };

  const handleCreateContract = async (values) => {
    const matchedTeacher = realTeachers.find(
      (t) => t.id === values.teacherId || t.name === values.teacherId
    );
    const updated = TeacherContractService.createContract(contracts, values, matchedTeacher);
    const newContractRecord = updated[0];
    setContracts(updated);
    setIsContractModalOpen(false);
    setPrefillTeacherId(null);

    try {
      await TeacherContractService.saveContract(newContractRecord);
      message.success(t('contracts.modal.success'));
    } catch (err) {
      message.error(
        isEnglish ? 'Failed to save contract: ' + err.message : 'Lỗi lưu hợp đồng: ' + err.message
      );
    }
  };

  const handleOpenAdjustModal = (payrollRow, targetClassId = '') => {
    setAdjustingPayroll(payrollRow);
    setAdjustingClassId(targetClassId || '');
  };

  // Giáo vụ: Thêm 1 phiếu điều chỉnh Tăng (+) / Giảm (-) lương theo lớp có lý do & ghi Audit Log
  const handleAddAdjustmentSlip = async ({
    payrollRow,
    classId = '',
    className = '',
    type,
    amount,
    reason,
  }) => {
    try {
      const saved = await TeacherPayrollService.addAdjustmentSlip({
        payrollRow,
        classId,
        className,
        type,
        amount,
        reason,
        actor: currentUser,
      });
      setPayrolls((prev) => [saved, ...prev.filter((p) => p.id !== saved.id)]);
      setAdjustingPayroll({
        ...saved,
        availableClasses: payrollRow?.availableClasses || [],
      });
      message.success(
        isEnglish
          ? `Added adjustment slip${classId ? ` for class ${classId}` : ''} (${saved.teacherName}).`
          : `Đã thêm phiếu điều chỉnh${classId ? ` cho lớp ${classId}` : ''} (${saved.teacherName})!`
      );
      return saved;
    } catch (err) {
      message.error(err?.message || 'Error adding adjustment slip');
      return null;
    }
  };

  // Giáo vụ: Xóa 1 phiếu điều chỉnh lương & ghi Audit Log
  const handleRemoveAdjustmentSlip = async ({ payrollRow, slipId }) => {
    try {
      const saved = await TeacherPayrollService.removeAdjustmentSlip({
        payrollRow,
        slipId,
        actor: currentUser,
      });
      setPayrolls((prev) => [saved, ...prev.filter((p) => p.id !== saved.id)]);
      setAdjustingPayroll({
        ...saved,
        availableClasses: payrollRow?.availableClasses || [],
      });
      message.success(
        isEnglish
          ? `Removed adjustment slip and recorded audit log.`
          : `Đã xóa phiếu điều chỉnh và ghi nhận Audit Log!`
      );
      return saved;
    } catch (err) {
      message.error(err?.message || 'Error removing adjustment slip');
      return null;
    }
  };

  // Giáo vụ: Cập nhật Thưởng / Trừ lương có lý do & ghi Audit Log
  const handleAdjustTeacherPayroll = async ({ payrollRow, bonus, deduction, reason }) => {
    try {
      const saved = await TeacherPayrollService.adjustSalaryWithReason({
        payrollRow,
        bonus,
        deduction,
        reason,
        actor: currentUser,
      });
      setPayrolls((prev) => [saved, ...prev.filter((p) => p.id !== saved.id)]);
      setAdjustingPayroll(null);
      message.success(
        isEnglish
          ? `Updated bonus/deduction for ${saved.teacherName} and recorded audit log.`
          : `Đã cập nhật thưởng/khấu trừ cho ${saved.teacherName} và ghi nhận lịch sử thay đổi!`
      );
    } catch (err) {
      message.error(err?.message || 'Error adjusting payroll');
    }
  };

  // Giáo vụ: Chốt rà soát & gửi Giám đốc duyệt (PENDING)
  const handleLockTeacherPayroll = async (computedRow) => {
    if (!computedRow) return;
    try {
      const saved = await TeacherPayrollService.submitAcademicReview({
        payrollRow: computedRow,
        actor: currentUser,
      });
      setPayrolls((prev) => [saved, ...prev.filter((p) => p.id !== saved.id)]);
      message.success(
        isEnglish
          ? `Submitted ${saved.id} to Director for approval!`
          : `Giáo vụ đã chốt rà soát ${saved.id} và gửi Giám đốc duyệt!`
      );
    } catch (err) {
      message.error(err?.message || 'Error submitting payroll for review');
    }
  };

  // Giám đốc: Duyệt bảng lương sau khi Giáo vụ rà soát (PENDING -> APPROVED)
  const handleApproveTeacherPayroll = async (recordOrId) => {
    const targetId = typeof recordOrId === 'string' ? recordOrId : recordOrId?.id;
    const targetRow = typeof recordOrId === 'object' ? recordOrId : null;
    try {
      const { updated } = await TeacherPayrollService.approvePayroll(
        payrolls,
        targetId,
        currentUser,
        targetRow
      );
      setPayrolls(updated);
      message.success(
        isEnglish
          ? 'Director approved teacher payroll! Ready for Accountant disbursement.'
          : 'Giám đốc đã duyệt bảng lương! Đã chuyển Kế toán chờ chi lương.'
      );
    } catch (err) {
      message.error(err?.message || 'Error approving payroll');
    }
  };

  // Giám đốc: Trả lại Giáo vụ rà soát lại (PENDING -> REVIEWING)
  const handleReturnTeacherPayroll = async (recordOrId, reason = '') => {
    const targetId = typeof recordOrId === 'string' ? recordOrId : recordOrId?.id;
    const targetRow = typeof recordOrId === 'object' ? recordOrId : null;
    try {
      const { updated } = await TeacherPayrollService.returnToAcademic(
        payrolls,
        targetId,
        currentUser,
        reason,
        targetRow
      );
      setPayrolls(updated);
      message.info(
        isEnglish
          ? 'Returned payroll to Academic Affairs for re-review.'
          : 'Đã trả phiếu lương về Giáo vụ để rà soát lại.'
      );
    } catch (err) {
      message.error(err?.message || 'Error returning payroll');
    }
  };

  // Kế toán: Chốt cuối & tick xác nhận chi lương (APPROVED -> PAID)
  const handleDisburseTeacherPayroll = async (recordOrId) => {
    const targetId = typeof recordOrId === 'string' ? recordOrId : recordOrId?.id;
    const targetRow = typeof recordOrId === 'object' ? recordOrId : null;
    try {
      const { updated } = await TeacherPayrollService.disbursePayroll(
        payrolls,
        targetId,
        currentUser,
        targetRow
      );
      setPayrolls(updated);
      message.success(
        isEnglish
          ? 'Payroll disbursement confirmed by Accountant!'
          : 'Kế toán đã chốt cuối & xác nhận chi lương giáo viên!'
      );
    } catch (err) {
      message.error(err?.message || 'Error disbursing payroll');
    }
  };

  // Chốt phiếu lương nhân sự từ bản tạm tính sang `payrolls` (`recipientType: 'STAFF'`)
  const handleLockStaffPayroll = async (computedRow) => {
    if (!computedRow) return;
    const payload = {
      id: computedRow.id,
      staffId: computedRow.staffId,
      name: computedRow.name,
      role: computedRow.role,
      position: computedRow.position,
      month: computedRow.month,
      managedClasses: computedRow.managedClasses,
      managedStudents: computedRow.managedStudents,
      completedTasks: computedRow.completedTasks,
      baseSalary: computedRow.baseSalary,
      kpiBonus: computedRow.kpiBonus,
      totalSalary: computedRow.totalSalary,
      payrollStatus: PAYROLL_STATUS.PENDING,
      recipientType: 'STAFF',
      isDeleted: false,
      createdAt: new Date().toISOString(),
    };
    try {
      await StaffPayrollService.saveStaffPayroll(payload);
      setStaffPayrolls((prev) => [payload, ...prev.filter((s) => s.id !== payload.id)]);
      message.success(
        isEnglish
          ? `Locked staff payroll ${payload.id} for approval!`
          : `Đã chốt phiếu lương ${payload.name} sang Chờ duyệt!`
      );
    } catch (err) {
      message.error(err?.message || 'Error saving staff payroll');
    }
  };

  const handleApproveStaffPayroll = async (id) => {
    const updated = await StaffPayrollService.approveStaffPayroll(staffPayrolls, id);
    setStaffPayrolls(updated);
    message.success(
      isEnglish
        ? 'Approved academic staff payroll!'
        : 'Đã duyệt bảng lương nhân viên!'
    );
  };

  const handleDisburseStaffPayroll = async (id) => {
    const updated = await StaffPayrollService.disburseStaffPayroll(staffPayrolls, id);
    setStaffPayrolls(updated);
    message.success(
      isEnglish
        ? 'Staff payroll disbursement confirmed!'
        : 'Kế toán đã xác nhận chi lương cho nhân viên!'
    );
  };

  const handlePrintPaySlip = () => {
    message.info(
      isEnglish ? 'Exporting Pay Slip PDF...' : 'Đang kết xuất Phiếu Lương PDF...'
    );
    setSelectedPaySlip(null);
  };

  return {
    currentUser,
    realTeachers,
    scopedContracts,
    scopedPayrolls,
    groupedTeacherPayrolls,
    staffPayrolls: scopedStaffPayrolls,
    teacherPayrollTotal,
    teacherSessionsTotal,
    staffPayrollTotal,
    availableMonths,
    selectedMonth,
    setSelectedMonth,
    statusFilter,
    setStatusFilter,
    teacherPayrollStatusCounts,
    searchText,
    setSearchText,
    permissions,
    isContractModalOpen,
    setIsContractModalOpen,
    prefillTeacherId,
    setPrefillTeacherId,
    selectedPaySlip,
    setSelectedPaySlip,
    adjustingPayroll,
    setAdjustingPayroll,
    adjustingClassId,
    setAdjustingClassId,
    handleOpenAdjustModal,
    auditLogPayroll,
    setAuditLogPayroll,
    loading,
    handleOpenCreateContract,
    handleCreateContract,
    handleAddAdjustmentSlip,
    handleRemoveAdjustmentSlip,
    handleAdjustTeacherPayroll,
    handleLockTeacherPayroll,
    handleApproveTeacherPayroll,
    handleReturnTeacherPayroll,
    handleDisburseTeacherPayroll,
    handleLockStaffPayroll,
    handleApproveStaffPayroll,
    handleDisburseStaffPayroll,
    handlePrintPaySlip,
  };
};

export default useContractPayrollController;
