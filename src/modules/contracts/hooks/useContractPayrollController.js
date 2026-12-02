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
  const [searchText, setSearchText] = useState('');
  const [isContractModalOpen, setIsContractModalOpen] = useState(false);
  const [prefillTeacherId, setPrefillTeacherId] = useState(null);
  const [selectedPaySlip, setSelectedPaySlip] = useState(null);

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
            ClassService.getAllClasses(),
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
  const scopedPayrolls = useMemo(() => {
    const merged = PayrollAggregationService.buildTeacherPayrolls({
      teachers: realTeachers,
      classes,
      evaluations,
      contracts,
      storedPayrolls: payrolls,
      selectedMonth,
    });
    const roleScoped = TeacherPayrollService.getScopedPayrolls(merged, currentUser);
    const q = searchText.trim().toLowerCase();
    if (!q) return roleScoped;
    return roleScoped.filter(
      (p) =>
        String(p.teacherName || '').toLowerCase().includes(q) ||
        String(p.id || '').toLowerCase().includes(q) ||
        String(p.month || '').toLowerCase().includes(q)
    );
  }, [realTeachers, classes, evaluations, contracts, payrolls, selectedMonth, currentUser, searchText]);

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

  // Chốt phiếu lương giáo viên từ bản tạm tính sang `payrolls` trên Firestore
  const handleLockTeacherPayroll = async (computedRow) => {
    if (!computedRow) return;
    const payload = {
      id: computedRow.id,
      recipientType: 'TEACHER',
      teacherId: computedRow.teacherId,
      teacherName: computedRow.teacherName,
      contractId: computedRow.contractId,
      month: computedRow.month,
      totalSessions: computedRow.totalSessions,
      ratePerSession: computedRow.ratePerSession,
      bonus: computedRow.bonus || 0,
      deduction: computedRow.deduction || 0,
      totalSalary: computedRow.totalSalary,
      classBreakdown: computedRow.classBreakdown || [],
      status: PAYROLL_STATUS.PENDING,
      isDeleted: false,
      createdAt: new Date().toISOString(),
    };
    try {
      await TeacherPayrollService.savePayroll(payload);
      setPayrolls((prev) => [payload, ...prev.filter((p) => p.id !== payload.id)]);
      message.success(
        isEnglish
          ? `Locked payroll ${payload.id} for approval!`
          : `Đã chốt phiếu lương ${payload.id} sang trạng thái Chờ duyệt!`
      );
    } catch (err) {
      message.error(err?.message || 'Error saving payroll');
    }
  };

  const handleApproveTeacherPayroll = async (id) => {
    const updated = await TeacherPayrollService.approvePayroll(payrolls, id);
    setPayrolls(updated);
    message.success(
      isEnglish
        ? 'Approved teacher payroll successfully!'
        : 'Đã phê duyệt bảng lương giáo viên thành công!'
    );
  };

  const handleDisburseTeacherPayroll = async (id) => {
    const updated = await TeacherPayrollService.disbursePayroll(payrolls, id);
    setPayrolls(updated);
    message.success(
      isEnglish
        ? 'Payroll disbursement confirmed by Accountant!'
        : 'Kế toán đã xác nhận chuyển khoản chi lương giáo viên!'
    );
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
    staffPayrolls: scopedStaffPayrolls,
    teacherPayrollTotal,
    teacherSessionsTotal,
    staffPayrollTotal,
    availableMonths,
    selectedMonth,
    setSelectedMonth,
    searchText,
    setSearchText,
    permissions,
    isContractModalOpen,
    setIsContractModalOpen,
    prefillTeacherId,
    setPrefillTeacherId,
    selectedPaySlip,
    setSelectedPaySlip,
    loading,
    handleOpenCreateContract,
    handleCreateContract,
    handleLockTeacherPayroll,
    handleApproveTeacherPayroll,
    handleDisburseTeacherPayroll,
    handleLockStaffPayroll,
    handleApproveStaffPayroll,
    handleDisburseStaffPayroll,
    handlePrintPaySlip,
  };
};

export default useContractPayrollController;
