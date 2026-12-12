import React, { useState, useEffect, useRef } from 'react';
import { Row, Col, Button, Tabs, Space, Typography, Select, Input, Spin } from 'antd';
import {
  FileTextOutlined,
  FileWordOutlined,
  DollarOutlined,
  PlusOutlined,
  TeamOutlined,
  CalendarOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import { useSearchParams } from 'react-router-dom';
import { useLanguage } from '../../core/context/LanguageContext';
import { useIsMobile } from '../../shared/hooks/useIsMobile';
import { useContractPayrollController } from './hooks/useContractPayrollController';
import { ContractStatsRow } from './components/ContractStatsRow';
import { TeacherContractTable } from './components/TeacherContractTable';
import { TeacherPayrollTable } from './components/TeacherPayrollTable';
import { StaffPayrollTable } from './components/StaffPayrollTable';
import { ContractFormModal } from './components/ContractFormModal';
import { ContractReviewSignDrawer } from './components/ContractReviewSignDrawer';
import { ContractTemplateManagerDrawer } from './components/ContractTemplateManagerDrawer';
import { PaySlipModal } from './components/PaySlipModal';
import { TeacherPayrollAdjustModal } from './components/TeacherPayrollAdjustModal';
import { TeacherPayrollAuditModal } from './components/TeacherPayrollAuditModal';

const { Title, Text } = Typography;

export const ContractPayrollPage = () => {
  const { isEnglish, t, translateLabel } = useLanguage();
  const isMobile = useIsMobile();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const requestedContractId = searchParams.get('contractId');
  const lastOpenedUrlContractRef = useRef('');
  const [activeTabKey, setActiveTabKey] = useState(
    requestedTab === 'teacher-contracts' ? 'teacher-contracts' : 'teacher-payrolls'
  );

  useEffect(() => {
    if (
      requestedTab === 'teacher-contracts' ||
      requestedTab === 'teacher-payrolls' ||
      requestedTab === 'staff-payrolls'
    ) {
      setActiveTabKey(requestedTab);
    }
  }, [requestedTab]);

  const ctrl = useContractPayrollController();
  const {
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
    templates,
    isTemplateDrawerOpen,
    setIsTemplateDrawerOpen,
    isContractModalOpen,
    prefillTeacherId,
    editingContract,
    reviewingContract,
    setReviewingContract,
    contractActionLoading,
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
    handleCloseContractModal,
    handleSaveContractDraft,
    handleDeleteContractDraft,
    handleSubmitContractToDirector,
    handleDirectorReturnContract,
    handleDirectorApproveAndSign,
    handleTeacherCounterSign,
    handleDownloadContractDocx,
    handleUploadTemplate,
    handleDeleteTemplate,
    handleDownloadTemplateBuffer,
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
  } = ctrl;

  // Deep-link support for Notification Bell clicks (?tab=teacher-contracts&contractId=HD-...)
  useEffect(() => {
    if (!requestedContractId || loading) return;
    if (lastOpenedUrlContractRef.current === requestedContractId) return;
    const found = (allRoleScopedContracts || []).find(
      (c) => c.id === requestedContractId || c.contractNo === requestedContractId
    );
    if (found) {
      lastOpenedUrlContractRef.current = requestedContractId;
      setActiveTabKey('teacher-contracts');
      setReviewingContract(found);
    }
  }, [requestedContractId, allRoleScopedContracts, loading, setReviewingContract]);

  const handleTabChange = (nextKey) => {
    setActiveTabKey(nextKey);
    const next = new URLSearchParams(searchParams);
    next.set('tab', nextKey);
    setSearchParams(next, { replace: true });
  };

  const handleCloseReviewDrawer = () => {
    setReviewingContract(null);
    if (searchParams.has('contractId')) {
      const next = new URLSearchParams(searchParams);
      next.delete('contractId');
      setSearchParams(next, { replace: true });
    }
  };

  const monthOptions = [
    { value: 'ALL', label: isEnglish ? 'All Payroll Months' : 'Tất cả các tháng' },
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
          allContracts={allRoleScopedContracts}
          statusFilter={contractStatusFilter}
          onStatusFilterChange={setContractStatusFilter}
          currentUser={currentUser}
          canManage={permissions.canManageContracts}
          canApproveSign={permissions.canApproveAndSignContract}
          onCreateForTeacher={(tid) => handleOpenCreateContract(tid, null)}
          onEditDraft={(tid, rec) => handleOpenCreateContract(tid, rec)}
          onDeleteDraft={handleDeleteContractDraft}
          onOpenReviewSign={setReviewingContract}
          onDownloadDocx={handleDownloadContractDocx}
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
      <Row justify="space-between" align="middle" gutter={[12, 12]} style={{ marginBottom: 16 }}>
        <Col xs={24} md={14}>
          <Title level={isMobile ? 4 : 3} style={{ margin: 0 }}>
            {t('contracts.pageTitle')} ({translateLabel(currentUser.roleLabel)})
          </Title>
          <Text type="secondary">{t('pages.contractsSub')}</Text>
        </Col>
        {permissions.canManageContracts && (
          <Col xs={24} md={10} style={{ textAlign: isMobile ? 'left' : 'right' }}>
            <Space
              wrap
              size={8}
              style={{
                width: isMobile ? '100%' : 'auto',
                justifyContent: isMobile ? 'stretch' : 'flex-end',
              }}
            >
              {permissions.canManageContractTemplates && (
                <Button
                  icon={<FileWordOutlined />}
                  onClick={() => setIsTemplateDrawerOpen(true)}
                  data-testid="btn-open-contract-templates"
                  style={{ borderRadius: 8, minHeight: 40 }}
                >
                  {isEnglish ? 'Word Templates' : 'Kho Mẫu Word'}
                </Button>
              )}
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={() => handleOpenCreateContract(null, null)}
                data-testid="btn-create-contract"
                style={{ borderRadius: 8, minHeight: 40 }}
              >
                {String(t('contracts.btnCreateContract') || '').replace(/^\+\s*/, '')}
              </Button>
            </Space>
          </Col>
        )}
      </Row>

      <ContractStatsRow
        contractsCount={activeContractsCount}
        teacherPayrollTotal={teacherPayrollTotal}
        teacherSessionsTotal={teacherSessionsTotal}
        staffPayrollTotal={staffPayrollTotal}
        staffCount={staffPayrolls.length}
        showStaffPayroll={permissions.canViewStaffPayroll}
        isTeacherRole={String(currentUser?.role || '').toLowerCase() === 'teacher'}
        selectedMonth={selectedMonth}
      />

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
          activeKey={activeTabKey}
          onChange={handleTabChange}
          size={isMobile ? 'small' : 'middle'}
          tabBarGutter={isMobile ? 14 : undefined}
          items={tabItems}
        />
      </Spin>

      <ContractFormModal
        open={isContractModalOpen}
        initialTeacherId={prefillTeacherId}
        editingContract={editingContract}
        existingContracts={contracts}
        templates={templates}
        submitting={contractActionLoading}
        onCancel={handleCloseContractModal}
        onSaveDraft={handleSaveContractDraft}
        onSubmitToDirector={handleSubmitContractToDirector}
        onPreviewDownloadDocx={handleDownloadContractDocx}
        realTeachers={realTeachers}
      />

      <ContractReviewSignDrawer
        open={Boolean(reviewingContract)}
        contract={reviewingContract}
        templates={templates}
        onClose={handleCloseReviewDrawer}
        currentUser={currentUser}
        permissions={permissions}
        actionLoading={contractActionLoading}
        onDownloadDocx={handleDownloadContractDocx}
        onEditDraft={(rec) => handleOpenCreateContract(rec?.teacherId, rec)}
        onDeleteDraft={handleDeleteContractDraft}
        onDirectorReturn={handleDirectorReturnContract}
        onDirectorApproveSign={handleDirectorApproveAndSign}
        onTeacherCounterSign={handleTeacherCounterSign}
      />

      <ContractTemplateManagerDrawer
        open={isTemplateDrawerOpen}
        onClose={() => setIsTemplateDrawerOpen(false)}
        templates={templates}
        canManageTemplates={permissions.canManageContractTemplates}
        onUploadTemplate={handleUploadTemplate}
        onDeleteTemplate={handleDeleteTemplate}
        onDownloadTemplateBuffer={handleDownloadTemplateBuffer}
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
