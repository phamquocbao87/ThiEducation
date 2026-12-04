import React from 'react';
import { Row, Col, Button, Tabs, Space, Typography, Select, Input, Spin } from 'antd';
import {
  FileTextOutlined,
  DollarOutlined,
  PlusOutlined,
  TeamOutlined,
  CalendarOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import { useLanguage } from '../../core/context/LanguageContext';
import { useIsMobile } from '../../shared/hooks/useIsMobile';
import { useContractPayrollController } from './hooks/useContractPayrollController';
import { ContractStatsRow } from './components/ContractStatsRow';
import { TeacherContractTable } from './components/TeacherContractTable';
import { TeacherPayrollTable } from './components/TeacherPayrollTable';
import { StaffPayrollTable } from './components/StaffPayrollTable';
import { ContractFormModal } from './components/ContractFormModal';
import { PaySlipModal } from './components/PaySlipModal';
import { TeacherPayrollAdjustModal } from './components/TeacherPayrollAdjustModal';
import { TeacherPayrollAuditModal } from './components/TeacherPayrollAuditModal';

const { Title, Text } = Typography;

export const ContractPayrollPage = () => {
  const { isEnglish, t, translateLabel } = useLanguage();
  const isMobile = useIsMobile();
  const {
    currentUser,
    realTeachers,
    scopedContracts,
    scopedPayrolls,
    groupedTeacherPayrolls,
    staffPayrolls,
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
    handleLockTeacherPayroll,
    handleApproveTeacherPayroll,
    handleReturnTeacherPayroll,
    handleDisburseTeacherPayroll,
    handleLockStaffPayroll,
    handleApproveStaffPayroll,
    handleDisburseStaffPayroll,
    handlePrintPaySlip,
  } = useContractPayrollController();

  const monthOptions = [
    {
      value: 'ALL',
      label: isEnglish ? 'All Payroll Months' : 'Tất cả các tháng',
    },
    ...(availableMonths || []).map((m) => ({
      value: m,
      label: isEnglish ? `Month ${m}` : `Tháng ${m}`,
    })),
  ];

  const tabItems = [
    {
      key: 'teacher-payrolls',
      label: (
        <Space size={4}>
          <DollarOutlined />
          <span>
            {isMobile
              ? `${isEnglish ? 'Teachers' : 'Lương GV'} (${scopedPayrolls.length})`
              : `${t('contracts.tabs.teacherPayrolls')} (${scopedPayrolls.length})`}
          </span>
        </Space>
      ),
      children: (
        <TeacherPayrollTable
          payrolls={scopedPayrolls}
          groupedPayrolls={groupedTeacherPayrolls}
          selectedMonth={selectedMonth}
          statusFilter={statusFilter}
          statusCounts={teacherPayrollStatusCounts}
          onStatusFilterChange={setStatusFilter}
          canReviewAcademic={permissions.canReviewTeacherPayroll}
          canApprove={permissions.canApprovePayroll}
          canDisburse={permissions.canDisbursePayroll}
          onOpenAdjust={handleOpenAdjustModal}
          onOpenAuditLog={setAuditLogPayroll}
          onLockPayroll={handleLockTeacherPayroll}
          onApprove={handleApproveTeacherPayroll}
          onReturnToAcademic={handleReturnTeacherPayroll}
          onDisburse={handleDisburseTeacherPayroll}
          onShowPaySlip={setSelectedPaySlip}
        />
      ),
    },
    {
      key: 'teacher-contracts',
      label: (
        <Space size={4}>
          <FileTextOutlined />
          <span>
            {isMobile
              ? `${isEnglish ? 'Contracts' : 'HĐ GV'} (${scopedContracts.length})`
              : `${t('contracts.tabs.teacherContracts')} (${scopedContracts.length})`}
          </span>
        </Space>
      ),
      children: (
        <TeacherContractTable
          contracts={scopedContracts}
          canManage={permissions.canManageContracts}
          onCreateForTeacher={(tid) => handleOpenCreateContract(tid)}
        />
      ),
    },
  ];

  if (permissions.canViewStaffPayroll) {
    tabItems.push({
      key: 'staff-payrolls',
      label: (
        <Space size={4}>
          <TeamOutlined />
          <span>
            {isMobile
              ? `${isEnglish ? 'Staff' : 'Nhân sự'} (${staffPayrolls.length})`
              : `${t('contracts.tabs.staffPayrolls')} (${staffPayrolls.length})`}
          </span>
        </Space>
      ),
      children: (
        <StaffPayrollTable
          staffList={staffPayrolls}
          canManage={permissions.canManageContracts || permissions.canApprovePayroll}
          canApprove={permissions.canApprovePayroll}
          canDisburse={permissions.canDisbursePayroll}
          onLockStaff={handleLockStaffPayroll}
          onApproveStaff={handleApproveStaffPayroll}
          onDisburseStaff={handleDisburseStaffPayroll}
        />
      ),
    });
  }

  return (
    <div data-testid="contracts-payroll-page">
      <Row
        justify="space-between"
        align="middle"
        gutter={[12, 12]}
        style={{ marginBottom: 16 }}
      >
        <Col xs={24} md={16}>
          <Title level={isMobile ? 4 : 3} style={{ margin: 0 }}>
            {t('contracts.pageTitle')} ({translateLabel(currentUser.roleLabel)})
          </Title>
          <Text type="secondary">{t('pages.contractsSub')}</Text>
        </Col>
        {permissions.canManageContracts && (
          <Col xs={24} md={8} style={{ textAlign: isMobile ? 'left' : 'right' }}>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              block={isMobile}
              onClick={() => handleOpenCreateContract(null)}
              data-testid="btn-create-contract"
              style={{ borderRadius: 8, minHeight: 40 }}
            >
              {String(t('contracts.btnCreateContract') || '').replace(/^\+\s*/, '')}
            </Button>
          </Col>
        )}
      </Row>

      <ContractStatsRow
        contractsCount={scopedContracts.length}
        teacherPayrollTotal={teacherPayrollTotal}
        teacherSessionsTotal={teacherSessionsTotal}
        staffPayrollTotal={staffPayrollTotal}
        staffCount={staffPayrolls.length}
        showStaffPayroll={permissions.canViewStaffPayroll}
      />

      {/* Bộ lọc Kỳ lương & Tìm kiếm (Desktop gọn ngang, Mobile 100% width thẳng hàng) */}
      <Row gutter={[12, 12]} style={{ marginBottom: 16 }} data-testid="contracts-filter-bar">
        <Col xs={24} sm={12} md={8}>
          <Select
            value={selectedMonth}
            onChange={setSelectedMonth}
            options={monthOptions}
            suffixIcon={<CalendarOutlined />}
            data-testid="select-payroll-month"
            style={{ width: '100%', height: 40 }}
          />
        </Col>
        <Col xs={24} sm={12} md={10}>
          <Input
            allowClear
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
            placeholder={
              isEnglish
                ? 'Search teacher, staff, code, month...'
                : 'Tìm giáo viên, nhân sự, mã phiếu, tháng...'
            }
            data-testid="input-payroll-search"
            style={{ width: '100%', height: 40, borderRadius: 8 }}
          />
        </Col>
      </Row>

      <Spin spinning={loading}>
        <Tabs
          defaultActiveKey="teacher-payrolls"
          size={isMobile ? 'small' : 'middle'}
          tabBarGutter={isMobile ? 14 : undefined}
          items={tabItems}
        />
      </Spin>

      <ContractFormModal
        open={isContractModalOpen}
        initialTeacherId={prefillTeacherId}
        onCancel={() => {
          setIsContractModalOpen(false);
          setPrefillTeacherId(null);
        }}
        onSubmit={handleCreateContract}
        realTeachers={realTeachers}
      />

      <PaySlipModal
        open={Boolean(selectedPaySlip)}
        paySlip={selectedPaySlip}
        onClose={() => setSelectedPaySlip(null)}
        onPrint={handlePrintPaySlip}
      />

      <TeacherPayrollAdjustModal
        open={Boolean(adjustingPayroll)}
        payroll={adjustingPayroll}
        initialClassId={adjustingClassId}
        onAddSlip={handleAddAdjustmentSlip}
        onRemoveSlip={handleRemoveAdjustmentSlip}
        onCancel={() => {
          setAdjustingPayroll(null);
          setAdjustingClassId('');
        }}
      />

      <TeacherPayrollAuditModal
        open={Boolean(auditLogPayroll)}
        payroll={auditLogPayroll}
        onClose={() => setAuditLogPayroll(null)}
      />
    </div>
  );
};

export default ContractPayrollPage;
