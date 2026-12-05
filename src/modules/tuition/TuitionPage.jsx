import React from 'react';
import { Typography, Tabs, Alert, Badge } from 'antd';
import { WalletOutlined, ShoppingOutlined } from '@ant-design/icons';
import { useLanguage } from '../../core/context/LanguageContext';
import { useIsMobile } from '../../shared/hooks/useIsMobile';
import { useTuitionController } from './hooks/useTuitionController';
import { TuitionStatsRow } from './components/TuitionStatsRow';
import { TuitionFilterBar } from './components/TuitionFilterBar';
import { StudentTuitionCardList } from './components/StudentTuitionCardList';
import { TopUpCatalogTab } from './components/TopUpCatalogTab';
import { StudentPersonalTuitionPortal } from './components/StudentPersonalTuitionPortal';
import { TuitionAdjustmentModal } from './components/TuitionAdjustmentModal';
import { AssignTopUpModal } from './components/AssignTopUpModal';
import { PaymentEvidenceModal } from './components/PaymentEvidenceModal';
import { BankQrSettingsModal } from './components/BankQrSettingsModal';

const { Title, Text } = Typography;

export const TuitionPage = () => {
  const { isEnglish, translateLabel } = useLanguage();
  const isMobile = useIsMobile();

  const {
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
    adjustModalBill,
    setAdjustModalBill,
    assignTopUpBill,
    setAssignTopUpBill,
    activeEvidenceBill,
    openEvidenceModal,
    closeEvidenceModal,
    bankSettingsOpen,
    setBankSettingsOpen,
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
    refreshTuitions,
  } = useTuitionController();

  const totalPendingTopupReqs = (ledgerRows || []).reduce(
    (sum, r) => sum + (Number(r.pendingTopupCount) || 0),
    0
  );

  // 1. GIAO DIỆN HỌC VIÊN & PHỤ HUYNH (CỔNG HỌC PHÍ CÁ NHÂN, VIETQR, TẢI BILL & CỬA HÀNG TOP-UP)
  if (permissions.isStudent) {
    return (
      <div>
        <div style={{ marginBottom: 16 }}>
          <Title level={isMobile ? 4 : 3} style={{ margin: 0 }}>
            {isEnglish
              ? `My Tuition, Class Fees & Top-Up Store (${currentUser?.name || ''})`
              : `Học Phí Theo Lớp, Công Nợ & Đăng Ký Top-Up (${currentUser?.name || ''})`}
          </Title>
          <Text type="secondary">
            {isEnglish
              ? 'View your monthly class tuition, itemized adjustments, Top-Up packages (IXL / Textbooks), and upload transfer receipts.'
              : 'Theo dõi chi tiết mức đóng học phí từng lớp, ưu đãi cá nhân, đăng ký gói Top-Up (IXL / Học liệu) và tải lên biên lai chuyển khoản.'}
          </Text>
        </div>

        <StudentPersonalTuitionPortal
          currentUser={currentUser}
          selectedMonth={selectedMonth}
          onChangeMonth={setSelectedMonth}
          studentBill={studentPersonalBill}
          catalogItems={catalogItems}
          saving={savingAction}
          onOpenEvidenceModal={openEvidenceModal}
          onRequestTopUp={handleStudentRequestTopUp}
        />

        <PaymentEvidenceModal
          open={Boolean(activeEvidenceBill)}
          billRecord={activeEvidenceBill}
          bankConfig={bankConfig}
          canUploadEvidence={permissions.canUploadEvidence}
          canConfirmPayment={false}
          saving={savingAction}
          onCancel={closeEvidenceModal}
          onUploadEvidence={handleUploadEvidence}
          onRecordPayment={handleRecordPayment}
          onTogglePaid={handleTogglePaid}
        />
      </div>
    );
  }

  // 2. GIAO DIỆN QUẢN TRỊ & ĐỐI SOÁT (GIÁO VỤ, GIÁM ĐỐC, ADMIN — FULL QUYỀN | KẾ TOÁN — READ-ONLY)
  const tabItems = [
    {
      key: 'ledger',
      label: (
        <span>
          <WalletOutlined style={{ marginRight: 6 }} />
          {isMobile
            ? isEnglish
              ? `Tuition (${scopedStudents.length})`
              : `Sổ Học Phí (${scopedStudents.length})`
            : isEnglish
              ? `Student Tuition & Debt (${scopedStudents.length})`
              : `Quản Lý Học Phí & Công Nợ Học Viên (${scopedStudents.length})`}
        </span>
      ),
      children: (
        <>
          <TuitionFilterBar
            selectedMonth={selectedMonth}
            onChangeMonth={setSelectedMonth}
            classFilter={classFilter}
            onChangeClass={setClassFilter}
            classes={classes}
            searchText={searchText}
            onChangeSearch={setSearchText}
            statusFilter={statusFilter}
            onChangeStatus={setStatusFilter}
            canManage={permissions.canManageTuition}
            onOpenBankSettings={() => setBankSettingsOpen(true)}
            onRefresh={refreshTuitions}
            loading={loading}
          />

          <StudentTuitionCardList
            students={scopedStudents}
            loading={loading}
            canManage={permissions.canManageTuition}
            isAccountantReadOnly={permissions.isAccountantReadOnly}
            onSelectMonth={setSelectedMonth}
            onTogglePaid={handleTogglePaid}
            onOpenAdjustModal={setAdjustModalBill}
            onRemoveAdjustment={handleRemoveAdjustment}
            onOpenAssignTopUp={setAssignTopUpBill}
            onRemoveTopUp={handleRemoveTopUp}
            onResolveTopUpRequest={handleResolveTopUpRequest}
            onOpenEvidenceModal={openEvidenceModal}
            onSendReminder={handleSendReminder}
          />
        </>
      ),
    },
    {
      key: 'catalog',
      label: (
        <span>
          <ShoppingOutlined style={{ marginRight: 6 }} />
          {isMobile
            ? isEnglish
              ? 'Top-Ups'
              : 'Gói Top-Up'
            : isEnglish
              ? `Top-Up Catalog & Requests (${catalogItems.length})`
              : `Danh Mục Top-Up (IXL / Học Liệu) (${catalogItems.length})`}
          {totalPendingTopupReqs > 0 && (
            <Badge
              count={totalPendingTopupReqs}
              style={{ backgroundColor: '#0284c7', marginLeft: 6 }}
            />
          )}
        </span>
      ),
      children: (
        <TopUpCatalogTab
          catalogItems={catalogItems}
          ledgerRows={ledgerRows}
          canManage={permissions.canManageTuition}
          saving={savingAction}
          onSaveCatalogItem={handleSaveCatalogItem}
          onDeleteCatalogItem={handleDeleteCatalogItem}
          onResolveStudentRequest={handleResolveTopUpRequest}
        />
      ),
    },
  ];

  return (
    <div>
      <div style={{ marginBottom: 14 }}>
        <Title level={isMobile ? 4 : 3} style={{ margin: 0 }}>
          {isEnglish
            ? `Student Tuition, Adjustments & Top-Up Management (${translateLabel(
              currentUser?.roleLabel || ''
            )})`
            : `Quản Lý Học Phí Học Viên, Điều Chỉnh & Top-Up (${translateLabel(
              currentUser?.roleLabel || ''
            )})`}
        </Title>
        <Text type="secondary">
          {isEnglish
            ? 'Manage per-class monthly fees, individual adjustments (+/-), Top-Up packages (IXL / Books), transfer evidences & payment status.'
            : 'Quản lý mức đóng học phí theo lớp, điều chỉnh tăng/giảm từng học viên, gói mua kèm Top-Up (IXL / Sách), minh chứng CK và tick thu phí.'}
        </Text>
      </div>

      {permissions.isAccountantReadOnly && (
        <Alert
          type="info"
          showIcon
          data-testid="accountant-readonly-banner"
          style={{ marginBottom: 14, borderRadius: 10 }}
          message={
            isEnglish
              ? 'Read-Only Reconciliation Mode (Accountant): You can inspect all tuition cards, itemized fees, and transfer receipts. Fee adjustments and payment confirmation belong to Academic Affairs, Director, and Admin.'
              : 'Chế độ Đối soát Chỉ xem (Kế toán): Bạn được xem toàn bộ công nợ, bảng kê chi tiết và chứng từ chuyển khoản. Quyền điều chỉnh học phí, gán Top-Up và tick thu phí thuộc Giáo vụ, Giám đốc và Admin.'
          }
        />
      )}

      <TuitionStatsRow summary={summary} onFilterPendingReview={handleFilterPendingReview} />

      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        items={tabItems}
        data-testid="tuition-management-tabs"
      />

      {/* Modals dành cho Quản lý (Giáo vụ, Giám đốc, Admin) & Xem Minh chứng */}
      <TuitionAdjustmentModal
        open={Boolean(adjustModalBill)}
        billRecord={adjustModalBill}
        saving={savingAction}
        onCancel={() => setAdjustModalBill(null)}
        onSubmit={handleAddAdjustment}
      />

      <AssignTopUpModal
        open={Boolean(assignTopUpBill)}
        billRecord={assignTopUpBill}
        catalogItems={catalogItems}
        saving={savingAction}
        onCancel={() => setAssignTopUpBill(null)}
        onAssign={handleAssignTopUps}
      />

      <PaymentEvidenceModal
        open={Boolean(activeEvidenceBill)}
        billRecord={activeEvidenceBill}
        bankConfig={bankConfig}
        canUploadEvidence={permissions.canUploadEvidence}
        canConfirmPayment={permissions.canConfirmPayment}
        saving={savingAction}
        onCancel={closeEvidenceModal}
        onUploadEvidence={handleUploadEvidence}
        onRecordPayment={handleRecordPayment}
        onTogglePaid={handleTogglePaid}
      />

      <BankQrSettingsModal
        open={bankSettingsOpen}
        bankConfig={bankConfig}
        saving={savingAction}
        onCancel={() => setBankSettingsOpen(false)}
        onSave={handleSaveBankConfig}
      />
    </div>
  );
};
