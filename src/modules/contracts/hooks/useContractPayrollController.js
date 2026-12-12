import { useState, useMemo, useEffect } from 'react';
import { message } from 'antd';
import { useAuth } from '../../../core/context/AuthContext';
import { useLanguage } from '../../../core/context/LanguageContext';
import { PermissionService } from '../../../core/services/PermissionService';
import { matchLikeSearch } from '../../../shared/utils/searchUtils';
import { formatCurrency } from '../../../shared/utils/formatter';
import { TeacherContractService } from '../services/TeacherContractService';
import { TeacherPayrollService } from '../services/TeacherPayrollService';
import { StaffPayrollService } from '../services/StaffPayrollService';
import { PayrollAggregationService } from '../services/PayrollAggregationService';
import { ClassService } from '../../courses/services/ClassService';
import { CONTRACT_LIFECYCLE_STATUS, PAYROLL_STATUS } from '../models/contracts.model';
import { useContractDocumentWorkflow } from './useContractDocumentWorkflow';

export const useContractPayrollController = () => {
  const { currentUser, allSystemUsers, firebaseAuthReady, firebaseAuthUser } = useAuth();
  const { isEnglish } = useLanguage();
  const role = currentUser?.role;

  const [contracts, setContracts] = useState([]);
  const [payrolls, setPayrolls] = useState([]);
  const [staffPayrolls, setStaffPayrolls] = useState([]);
  const [classes, setClasses] = useState([]);
  const [evaluations, setEvaluations] = useState([]);
  const [loading, setLoading] = useState(true);

  const [selectedMonth, setSelectedMonth] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [contractStatusFilter, setContractStatusFilter] = useState('ALL');
  const [searchText, setSearchText] = useState('');
  const [selectedPaySlip, setSelectedPaySlip] = useState(null);
  const [adjustingPayroll, setAdjustingPayroll] = useState(null);
  const [adjustingClassId, setAdjustingClassId] = useState('');
  const [auditLogPayroll, setAuditLogPayroll] = useState(null);

  // Danh sách Giáo viên bản xứ thực tế từ Firestore
  // - Khi người đăng nhập là `teacher`, hợp nhất `currentUser` lên trên `staff_directory` để không bị mất `hourlyRate`!
  const realTeachers = useMemo(() => {
    const byId = new Map();
    (allSystemUsers || []).forEach((u) => {
      const uid = String(u?.id || u?.code || '').trim();
      if (uid) byId.set(uid, u);
    });
    if (currentUser && String(currentUser.role || '').toLowerCase() === 'teacher') {
      const myId = String(currentUser.id || currentUser.code || '').trim();
      if (myId) {
        byId.set(myId, { ...(byId.get(myId) || {}), ...currentUser });
      }
    }

    return Array.from(byId.values())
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
        nationality: u.nationality || 'Philippines',
        email: u.email || '',
        phone: u.phoneNumber || u.phone || '',
        hourlyRate: Number(u.hourlyRate) || 450000,
        hourlyRateVnd: u.hourlyRateVnd ? Number(u.hourlyRateVnd) : undefined,
        idCardNumber: u.idCardNumber || u.passportNo || '',
        passportIssueDate: u.passportIssueDate || '',
        address: u.address || '',
        city: u.city || '',
        certificate: u.certificate || '',
        bankAccountHolder: u.bankAccountHolder || '',
        bankAccountNo: u.bankAccountNo || '',
        bankName: u.bankName || '',
        bankSwiftCode: u.bankSwiftCode || '',
        hasBir2303: Boolean(u.hasBir2303),
        birForm2303No: u.birForm2303No || '',
      }));
  }, [allSystemUsers, currentUser]);

  useEffect(() => {
    if (!firebaseAuthReady || !currentUser) return undefined;
    let isMounted = true;

    const fetchContractsData = async () => {
      setLoading(true);
      try {
        const teacherOnlyId =
          currentUser?.role === 'teacher' ? currentUser.id || currentUser.code : null;
        const canViewStaffPayrolls = ['admin', 'director', 'accountant'].includes(
          currentUser?.role
        );
        const results = await Promise.allSettled([
          TeacherContractService.getAllContracts({
            teacherId: teacherOnlyId,
            viewerRole: currentUser?.role,
          }),
          TeacherPayrollService.getAllPayrolls({ teacherId: teacherOnlyId }),
          canViewStaffPayrolls
            ? StaffPayrollService.getAllStaffPayrolls()
            : Promise.resolve([]),
          ClassService.getAllClasses({ teacherId: teacherOnlyId }),
          PayrollAggregationService.fetchSessionEvaluations({ teacherOnlyId }),
        ]);

        const valOf = (res) =>
          res.status === 'fulfilled' && Array.isArray(res.value) ? res.value : [];

        if (isMounted) {
          setContracts(valOf(results[0]));
          setPayrolls(valOf(results[1]));
          setStaffPayrolls(valOf(results[2]));
          setClasses(valOf(results[3]));
          setEvaluations(valOf(results[4]));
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
  }, [
    firebaseAuthReady,
    firebaseAuthUser?.uid,
    currentUser?.id,
    currentUser?.code,
    currentUser?.role,
  ]);

  const docWorkflow = useContractDocumentWorkflow({
    currentUser,
    isEnglish,
    realTeachers,
    contracts,
    setContracts,
    firebaseAuthReady,
    firebaseAuthUser,
  });

  const availableMonths = useMemo(
    () =>
      PayrollAggregationService.extractAvailableMonths(
        evaluations,
        payrolls,
        staffPayrolls
      ),
    [evaluations, payrolls, staffPayrolls]
  );

  const allRoleScopedContracts = useMemo(() => {
    const merged = PayrollAggregationService.buildTeacherContracts({
      teachers: realTeachers,
      classes,
      storedContracts: contracts,
      viewerRole: role,
    });
    return TeacherContractService.getScopedContracts(merged, currentUser);
  }, [realTeachers, classes, contracts, currentUser, role]);

  const activeContractsCount = useMemo(() => {
    return allRoleScopedContracts.filter((c) =>
      [
        CONTRACT_LIFECYCLE_STATUS.FULLY_SIGNED,
        CONTRACT_LIFECYCLE_STATUS.LEGACY_ACTIVE,
        'Profile Synced',
      ].includes(String(c.status || ''))
    ).length;
  }, [allRoleScopedContracts]);

  const scopedContracts = useMemo(() => {
    let list = allRoleScopedContracts;
    if (contractStatusFilter && contractStatusFilter !== 'ALL') {
      list = list.filter((c) => c.status === contractStatusFilter);
    }
    const q = searchText.trim();
    if (!q) return list;
    return list.filter((c) => {
      const target = [
        c.contractNo,
        c.id,
        c.teacherFullName,
        c.teacherName,
        c.teacherId,
        c.type,
        c.status,
        c.signDate,
        c.startDate,
        c.bankSwiftCode,
        c.bankAccountNo,
        c.bankName,
      ]
        .filter(Boolean)
        .join(' ');
      return matchLikeSearch(target, q);
    });
  }, [allRoleScopedContracts, contractStatusFilter, searchText]);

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
    const q = searchText.trim();
    if (!q) return list;
    return list.filter((p) => {
      const classTokens = Array.isArray(p.classBreakdown)
        ? p.classBreakdown.map((cb) => `${cb?.classId || ''} ${cb?.className || ''}`).join(' ')
        : '';
      const target = `${p.teacherName || ''} ${p.teacherId || ''} ${p.id || ''} ${p.month || ''} ${classTokens}`;
      return matchLikeSearch(target, q);
    });
  }, [allMergedTeacherPayrolls, statusFilter, searchText]);

  const groupedTeacherPayrolls = useMemo(
    () =>
      PayrollAggregationService.groupTeacherPayrollsByTeacher({
        payrolls: scopedPayrolls,
        classes,
        teachers: realTeachers,
      }),
    [scopedPayrolls, classes, realTeachers]
  );

  const scopedStaffPayrolls = useMemo(() => {
    if (!['admin', 'director', 'accountant'].includes(role)) return [];
    const merged = PayrollAggregationService.buildStaffPayrolls({
      allSystemUsers,
      classes,
      storedStaffPayrolls: staffPayrolls,
      selectedMonth,
    });
    const q = searchText.trim();
    if (!q) return merged;
    return merged.filter((s) =>
      matchLikeSearch(`${s.name || ''} ${s.staffId || ''} ${s.position || ''}`, q)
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
    canManageContractTemplates: PermissionService.canManageContractTemplates(role),
    canApproveAndSignContract: PermissionService.canApproveAndSignContract(role),
    canReviewTeacherPayroll: PermissionService.canReviewTeacherPayroll(role),
    canApprovePayroll: PermissionService.canApprovePayroll(role),
    canDisbursePayroll: PermissionService.canDisbursePayroll(role),
    canViewStaffPayroll: PermissionService.canViewStaffPayroll(role),
  };

  const handleOpenAdjustModal = (payrollRow, targetClassId = '') => {
    setAdjustingPayroll(payrollRow);
    setAdjustingClassId(targetClassId || '');
  };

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
    if (!selectedPaySlip || typeof window === 'undefined') return;
    const ps = selectedPaySlip;
    const pitHtml = ps.withholdingTaxRate
      ? `<p><strong>${isEnglish ? 'Gross Payout:' : 'Tổng Gross:'}</strong> ${formatCurrency(ps.totalSalary)}</p>
         <p style="color:#dc2626"><strong>${isEnglish ? `PIT Withholding (${ps.withholdingTaxRate}%):` : `Thuế TNCN (${ps.withholdingTaxRate}%):`}</strong> -${formatCurrency(ps.withholdingTaxAmount || 0)}</p>`
      : '';
    const netAmount = ps.withholdingTaxRate
      ? formatCurrency(ps.netAfterTaxPayout ?? ps.totalSalary)
      : formatCurrency(ps.totalSalary);
    const printWin = window.open('', '_blank', 'width=800,height=700');
    if (printWin) {
      printWin.document.write(
        `<!DOCTYPE html><html><head><title>Pay Slip ${ps.id}</title>
         <style>body{font-family:Arial,sans-serif;padding:32px;color:#1e293b}h2{color:#1d4ed8;margin-bottom:4px}.box{border:1px solid #cbd5e1;border-radius:8px;padding:20px;margin-top:16px}</style>
         </head><body>
         <h2>LAK EDUCATION JOINT STOCK COMPANY</h2>
         <div>${isEnglish ? 'TEACHER SALARY PAY SLIP' : 'PHIẾU LƯƠNG GIẢNG DẠY'} — ${ps.month}</div>
         <div class="box">
           <p><strong>${isEnglish ? 'Code:' : 'Mã phiếu:'}</strong> ${ps.id}</p>
           <p><strong>${isEnglish ? 'Teacher:' : 'Giáo viên:'}</strong> ${ps.teacherName}</p>
           <p><strong>${isEnglish ? 'Sessions:' : 'Số buổi:'}</strong> ${ps.totalSessions} × ${formatCurrency(ps.ratePerSession)}</p>
           <p><strong>${isEnglish ? 'Bonus / Deduction:' : 'Thưởng / Trừ:'}</strong> +${formatCurrency(ps.bonus || 0)} / -${formatCurrency(ps.deduction || 0)}</p>
           ${pitHtml}
           <hr/>
           <h3 style="color:#722ed1">${isEnglish ? 'TOTAL NET PAYOUT:' : 'TỔNG THỰC LĨNH:'} ${netAmount}</h3>
         </div></body></html>`
      );
      printWin.document.close();
      printWin.focus();
      printWin.print();
    } else {
      window.print();
    }
  };

  return {
    currentUser,
    realTeachers,
    contracts,
    allRoleScopedContracts,
    activeContractsCount,
    scopedContracts,
    contractStatusFilter,
    setContractStatusFilter,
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
    ...docWorkflow,
  };
};

export default useContractPayrollController;
