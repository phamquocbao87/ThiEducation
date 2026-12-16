import React, { useState, useEffect } from 'react';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Divider,
  Drawer,
  Input,
  Popconfirm,
  Space,
  Tag,
  Timeline,
  Typography,
  message,
} from 'antd';
import {
  BankOutlined,
  CheckCircleOutlined,
  DeleteOutlined,
  DownloadOutlined,
  EditOutlined,
  LockOutlined,
  PrinterOutlined,
  RollbackOutlined,
  SafetyCertificateOutlined,
} from '@ant-design/icons';
import { useLanguage } from '../../../core/context/LanguageContext';
import { useIsMobile } from '../../../shared/hooks/useIsMobile';
import { PermissionService } from '../../../core/services/PermissionService';
import {
  CONTRACT_LIFECYCLE_LABELS,
  CONTRACT_LIFECYCLE_STATUS,
  isAcademicEditableContractStatus,
  isImmutableSignedContract,
} from '../models/contracts.model';
import { toUpperAsciiName } from '../models/contractTemplate.model';
import { ContractBilingualPreviewPane } from './ContractBilingualPreviewPane';
import { ContractSignaturePad } from './ContractSignaturePad';

const { Text, Title } = Typography;

export const ContractReviewSignDrawer = ({
  open,
  contract,
  templates = [],
  onClose,
  currentUser,
  permissions = {},
  actionLoading = false,
  onDownloadDocx,
  onEditDraft,
  onDeleteDraft,
  onDirectorReturn,
  onDirectorApproveSign,
  onTeacherCounterSign,
}) => {
  const { isEnglish } = useLanguage();
  const isMobile = useIsMobile();

  const [directorSigUrl, setDirectorSigUrl] = useState('');
  const [directorSignerName, setDirectorSignerName] = useState('PHẠM THỊ HIẾU THI');
  const [returnReason, setReturnReason] = useState('');
  const [showReturnBox, setShowReturnBox] = useState(false);

  const [teacherSigUrl, setTeacherSigUrl] = useState('');
  const [teacherSignerName, setTeacherSignerName] = useState('');
  const [teacherAgreed, setTeacherAgreed] = useState(false);
  const [showSensitiveBank, setShowSensitiveBank] = useState(false);

  useEffect(() => {
    if (!open || !contract) return;
    setDirectorSigUrl('');
    setDirectorSignerName(contract.partyARepSignName || 'PHẠM THỊ HIẾU THI');
    setReturnReason('');
    setShowReturnBox(false);
    setTeacherSigUrl('');
    setTeacherSignerName(
      toUpperAsciiName(contract.teacherFullName || contract.teacherName || '')
    );
    setTeacherAgreed(false);
    setShowSensitiveBank(false);
  }, [open, contract]);

  if (!contract) return null;

  const selectedTemplateObj =
    (templates || []).find((t) => t.id === contract.templateId) || null;
  const statusMeta =
    CONTRACT_LIFECYCLE_LABELS[contract.status] || CONTRACT_LIFECYCLE_LABELS.Active;
  const isImmutable = isImmutableSignedContract(contract);
  const canAcademicEditThis =
    permissions.canManageContracts &&
    !isImmutable &&
    isAcademicEditableContractStatus(contract.status);

  const canDirectorAct =
    permissions.canApproveAndSignContract &&
    !isImmutable &&
    contract.status === CONTRACT_LIFECYCLE_STATUS.PENDING_DIRECTOR;

  const canDirectorRecallBeforeTeacherSign =
    permissions.canApproveAndSignContract &&
    !isImmutable &&
    contract.status === CONTRACT_LIFECYCLE_STATUS.DIRECTOR_SIGNED;

  const myUserId = String(currentUser?.id || currentUser?.code || '').trim();
  const canTeacherAct =
    String(currentUser?.role || '').toLowerCase() === 'teacher' &&
    !isImmutable &&
    myUserId === String(contract.teacherId || '').trim() &&
    contract.status === CONTRACT_LIFECYCLE_STATUS.DIRECTOR_SIGNED;

  const handlePrintContract = () => {
    const el = document.getElementById('lak-printable-contract-document');
    if (el && typeof window !== 'undefined') {
      const printWin = window.open('', '_blank', 'width=960,height=800');
      if (printWin) {
        printWin.document.write(
          `<!DOCTYPE html><html><head><title>${contract.contractNo || contract.id}</title>
           <style>
             @page { size: A4; margin: 14mm; }
             body { font-family: Arial, "Times New Roman", sans-serif; color: #0f172a; margin: 0; padding: 8px; }
             .lak-no-print { display: none !important; }
             img { max-height: 62px; }
           </style>
           </head><body>${el.innerHTML}</body></html>`
        );
        printWin.document.close();
        printWin.focus();
        printWin.print();
        return;
      }
    }
    window.print();
  };

  const handleConfirmDirectorSign = async () => {
    if (!directorSigUrl) {
      message.warning(
        isEnglish
          ? 'Please draw or click Quick Sign for Party A signature first.'
          : 'Vui lòng ký hoặc bấm "Tạo chữ ký mẫu" cho Bên A trước khi duyệt ký.'
      );
      return;
    }
    await onDirectorApproveSign({
      contract,
      signatureDataUrl: directorSigUrl,
      signerName: directorSignerName,
    });
  };

  const handleConfirmDirectorReturn = async () => {
    if (!returnReason.trim()) {
      message.warning(
        isEnglish
          ? 'Please enter revision notes for Academic Affairs.'
          : 'Vui lòng nhập nội dung cần Giáo vụ chỉnh sửa.'
      );
      return;
    }
    await onDirectorReturn({
      contract,
      reason: returnReason.trim(),
    });
  };

  const handleConfirmTeacherSign = async () => {
    if (!teacherAgreed) {
      message.warning(
        isEnglish
          ? 'Please tick the agreement confirmation checkbox before signing.'
          : 'Vui lòng tích xác nhận đã đọc và đồng ý điều khoản hợp đồng.'
      );
      return;
    }
    if (!teacherSigUrl) {
      message.warning(
        isEnglish
          ? 'Please draw or generate your signature inside the box.'
          : 'Vui lòng ký chữ ký điện tử Bên B vào khung ký.'
      );
      return;
    }
    await onTeacherCounterSign({
      contract,
      signatureDataUrl: teacherSigUrl,
      signerFullName: teacherSignerName,
    });
  };

  const formatRoleBadge = (roleSlug = '') => {
    const meta = PermissionService.ROLE_METADATA[String(roleSlug).toLowerCase()];
    if (!meta) return roleSlug || 'SYSTEM';
    return isEnglish ? meta.shortLabelEn : meta.shortLabel;
  };

  return (
    <Drawer
      open={open}
      onClose={actionLoading ? undefined : onClose}
      closable={!actionLoading}
      maskClosable={!actionLoading}
      width={isMobile ? '100%' : 'min(920px, 100vw)'}
      title={
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <Space wrap size={6}>
            <Text strong>{contract.contractNo || contract.id}</Text>
            <Tag
              color={statusMeta.color}
              className="lak-nowrap-btn"
              data-testid="drawer-contract-status-tag"
            >
              {isEnglish ? statusMeta.textEn : statusMeta.textVi}
            </Tag>
            <Tag color="geekblue">
              {String(contract.feeBasis || 'GROSS').toUpperCase()}
            </Tag>
            <Tag color={Number(contract.withholdingTaxRate ?? 20) <= 5 ? 'green' : 'orange'}>
              {isEnglish
                ? `PIT at Signing: ${contract.withholdingTaxRate ?? 20}%`
                : `Thuế ngày ký: ${contract.withholdingTaxRate ?? 20}%`}
            </Tag>
          </Space>
        </div>
      }
    >
      <div data-testid="contract-review-sign-drawer">
        {/* Thanh công cụ Tải Word (.docx) / In PDF / Chỉnh sửa hoặc Xóa Nháp */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 8,
            marginBottom: 14,
          }}
        >
          <Space wrap size={8}>
            <Button
              type="primary"
              icon={<DownloadOutlined />}
              loading={actionLoading}
              onClick={() => onDownloadDocx(contract)}
              data-testid="btn-download-contract-docx"
              style={{ minHeight: 40, borderRadius: 8 }}
            >
              {isEnglish ? 'Download Word (.docx)' : 'Tải Hợp Đồng Word (.docx)'}
            </Button>
            <Button
              icon={<PrinterOutlined />}
              disabled={actionLoading}
              onClick={handlePrintContract}
              data-testid="btn-print-contract-pdf"
              style={{ minHeight: 40, borderRadius: 8 }}
            >
              {isEnglish ? 'Print / Save PDF' : 'In / Lưu PDF'}
            </Button>
          </Space>

          <Space wrap size={8}>
            {canAcademicEditThis && onEditDraft && (
              <Button
                icon={<EditOutlined />}
                disabled={actionLoading}
                onClick={() => {
                  onClose();
                  onEditDraft(contract);
                }}
                data-testid="btn-reopen-edit-draft"
                style={{ minHeight: 40, borderRadius: 8 }}
              >
                {isEnglish ? 'Edit Draft Form' : 'Sửa Form Hợp Đồng'}
              </Button>
            )}
            {canAcademicEditThis && onDeleteDraft && (
              <Popconfirm
                title={
                  isEnglish
                    ? 'Delete this contract draft?'
                    : 'Xóa bản nháp hợp đồng này?'
                }
                onConfirm={() => onDeleteDraft(contract)}
              >
                <Button
                  danger
                  icon={<DeleteOutlined />}
                  disabled={actionLoading}
                  data-testid="btn-drawer-delete-draft"
                  style={{ minHeight: 40, borderRadius: 8 }}
                >
                  {isEnglish ? 'Delete Draft' : 'Xóa Nháp'}
                </Button>
              </Popconfirm>
            )}
            {canDirectorRecallBeforeTeacherSign && (
              <Button
                danger
                icon={<RollbackOutlined />}
                disabled={actionLoading}
                onClick={() => setShowReturnBox((prev) => !prev)}
                data-testid="btn-director-recall-before-teacher"
                style={{ minHeight: 40, borderRadius: 8 }}
              >
                {isEnglish ? 'Recall Before Teacher Signs' : 'Thu Hồi Về Sửa (Trước Khi GV Ký)'}
              </Button>
            )}
          </Space>
        </div>

        {/* Tóm tắt nhanh Thanh toán Quốc tế SWIFT & BIR Form 2303 cho Kế toán / Giám đốc đối soát */}
        {(contract.bankSwiftCode || contract.bankAccountNo) && (
          <div
            data-testid="drawer-swift-wire-summary"
            style={{
              padding: '10px 14px',
              background: '#f8fafc',
              border: '1px solid #cbd5e1',
              borderRadius: 8,
              marginBottom: 14,
              fontSize: 12.5,
            }}
          >
            <Space wrap size={12}>
              <span>
                <BankOutlined style={{ color: '#1d4ed8', marginRight: 4 }} />
                <strong>{contract.bankName || '—'}</strong>
              </span>
              <span>
                SWIFT/BIC: <Tag color="blue" style={{ margin: 0 }}>{contract.bankSwiftCode || '—'}</Tag>
              </span>
              <span>
                {isEnglish ? 'Account:' : 'Số TK:'}{' '}
                <strong>
                  {showSensitiveBank || !contract.bankAccountNo
                    ? contract.bankAccountNo || '—'
                    : `${'*'.repeat(Math.max(4, String(contract.bankAccountNo).length - 4))}${String(contract.bankAccountNo).slice(-4)}`}
                </strong>{' '}
                ({contract.bankAccountHolder || '—'})
              </span>
              <span>
                {isEnglish ? 'Supporting Tax Ref.:' : 'Chứng cứ thuế:'}{' '}
                <strong>
                  {contract.corReferenceNo
                    ? (showSensitiveBank ? contract.corReferenceNo : `***${String(contract.corReferenceNo).slice(-4)}`)
                    : contract.birForm2303No
                      ? (showSensitiveBank ? contract.birForm2303No : `***${String(contract.birForm2303No).slice(-4)}`)
                      : isEnglish
                        ? 'None attached'
                        : 'Chưa đính kèm'}
                </strong>
              </span>
              <Button
                type="link"
                size="small"
                data-testid="btn-toggle-mask-bank"
                onClick={() => setShowSensitiveBank((prev) => !prev)}
                style={{ padding: 0, height: 'auto' }}
              >
                {showSensitiveBank
                  ? isEnglish
                    ? 'Mask'
                    : 'Ẩn bớt'
                  : isEnglish
                    ? 'Reveal'
                    : 'Hiện đủ'}
              </Button>
            </Space>
          </div>
        )}

        {isImmutable && (
          <Alert
            type="success"
            showIcon
            icon={<LockOutlined />}
            data-testid="contract-immutable-lock-banner"
            style={{ marginBottom: 14, borderRadius: 8 }}
            message={
              isEnglish
                ? 'Fully Executed & Immutably Locked Agreement'
                : 'Hợp Đồng Đã Được Hai Bên Ký Kết Hoàn Tất — Khóa Cứng Bất Biến 100%'
            }
            description={
              <div style={{ fontSize: 12 }}>
                <div>
                  {isEnglish
                    ? 'Both Party A (Director) and Party B (Teacher) have electronically executed this agreement via LAK ERP (Law on Electronic Transactions 20/2023/QH15). All snapshot terms, rates, and banking records are permanently locked at the database security rules layer.'
                    : 'Cả Đại diện Bên A (Giám đốc) và Bên B (Giáo viên) đã giao kết điện tử qua Hệ thống ERP định danh LAK (Luật GDĐT 20/2023/QH15). Toàn bộ bản chụp điều khoản, đơn giá và chữ ký đã bị khóa cứng vĩnh viễn ở tầng Firestore Security Rules.'}
                </div>
                {contract.contractContentHash && (
                  <div style={{ marginTop: 4, fontFamily: 'monospace', wordBreak: 'break-all' }}>
                    <SafetyCertificateOutlined /> Snapshot SHA-256: {contract.contractContentHash}
                  </div>
                )}
                {contract?.finalDocxMeta?.fileSha256 && (
                  <div style={{ marginTop: 2, fontFamily: 'monospace', wordBreak: 'break-all' }}>
                    <SafetyCertificateOutlined /> Issued DOCX Binary SHA-256:{' '}
                    {contract.finalDocxMeta.fileSha256}
                  </div>
                )}
              </div>
            }
          />
        )}

        {contract.status === CONTRACT_LIFECYCLE_STATUS.RETURNED && contract.directorReturnReason && (
          <Alert
            type="warning"
            showIcon
            data-testid="alert-director-return-reason"
            style={{ marginBottom: 14, borderRadius: 8 }}
            message={
              isEnglish ? 'Director Revision Request' : 'Yêu Cầu Chỉnh Sửa Từ Giám Đốc'
            }
            description={contract.directorReturnReason}
          />
        )}

        {/* Khung Giám Đốc Thu Hồi trước khi GV ký */}
        {canDirectorRecallBeforeTeacherSign && showReturnBox && (
          <div
            style={{
              marginBottom: 14,
              padding: 12,
              background: '#fff7ed',
              border: '1px solid #fdba74',
              borderRadius: 8,
            }}
          >
            <Input.TextArea
              rows={2}
              value={returnReason}
              onChange={(e) => setReturnReason(e.target.value)}
              data-testid="input-director-return-reason"
              placeholder={
                isEnglish
                  ? 'Enter reason for recalling agreement back to Academic Affairs...'
                  : 'Nhập lý do thu hồi hợp đồng về cho Giáo vụ chỉnh sửa...'
              }
            />
            <Button
              danger
              type="primary"
              loading={actionLoading}
              onClick={handleConfirmDirectorReturn}
              data-testid="btn-confirm-director-return"
              style={{ marginTop: 8, minHeight: 40, borderRadius: 8 }}
            >
              {isEnglish ? 'Confirm Recall & Clear Signature' : 'Xác Nhận Thu Hồi Về Giáo Vụ'}
            </Button>
          </div>
        )}

        {/* Khung Giám Đốc Duyệt Ký Bên A hoặc Trả Về Giáo Vụ */}
        {canDirectorAct && (
          <Card
            size="small"
            data-testid="director-review-sign-panel"
            style={{
              marginBottom: 16,
              borderRadius: 10,
              border: '1.5px solid #3b82f6',
              background: '#eff6ff',
            }}
          >
            <Title level={5} style={{ margin: '0 0 8px 0', color: '#1d4ed8' }}>
              {isEnglish
                ? 'Executive Director Review & Party A Signature'
                : 'Giám Đốc Review, Duyệt & Ký Đại Diện Bên A'}
            </Title>
            <Text type="secondary" style={{ display: 'block', marginBottom: 10, fontSize: 13 }}>
              {isEnglish
                ? 'Once you approve and sign below, this agreement will become visible to the Teacher for Party B counter-signature.'
                : 'Ngay khi Giám đốc duyệt và ký Bên A bên dưới, Giáo viên mới bắt đầu nhìn thấy hợp đồng này trên cổng cá nhân để vào ký Bên B.'}
            </Text>

            <div style={{ marginBottom: 10 }}>
              <Text strong style={{ display: 'block', marginBottom: 4 }}>
                {isEnglish ? 'Party A Signatory Full Name:' : 'Họ tên Người đại diện Bên A ký:'}
              </Text>
              <Input
                value={directorSignerName}
                onChange={(e) => setDirectorSignerName(e.target.value)}
                data-testid="input-director-signer-name"
                style={{ height: 40, borderRadius: 8 }}
              />
            </div>

            <ContractSignaturePad
              value={directorSigUrl}
              onChange={setDirectorSigUrl}
              signerDisplayName={directorSignerName}
              disabled={actionLoading}
              testIdPrefix="director-sig"
            />

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 8,
                marginTop: 12,
              }}
            >
              <Button
                danger
                icon={<RollbackOutlined />}
                onClick={() => setShowReturnBox((prev) => !prev)}
                data-testid="btn-toggle-director-return"
                style={{ minHeight: 40, borderRadius: 8 }}
              >
                {isEnglish ? 'Return to Academic for Revision' : 'Trả Về Giáo Vụ Chỉnh Sửa'}
              </Button>

              <Button
                type="primary"
                icon={<CheckCircleOutlined />}
                loading={actionLoading}
                onClick={handleConfirmDirectorSign}
                data-testid="btn-director-approve-sign"
                style={{ minHeight: 40, borderRadius: 8, background: '#16a34a' }}
              >
                {isEnglish
                  ? 'Approve & Sign as Party A'
                  : 'Duyệt & Ký Bên A (Gửi Giáo Viên Ký)'}
              </Button>
            </div>

            {showReturnBox && (
              <div
                style={{
                  marginTop: 12,
                  padding: 12,
                  background: '#fff7ed',
                  border: '1px solid #fdba74',
                  borderRadius: 8,
                }}
              >
                <Input.TextArea
                  rows={2}
                  value={returnReason}
                  onChange={(e) => setReturnReason(e.target.value)}
                  data-testid="input-director-return-reason"
                  placeholder={
                    isEnglish
                      ? 'Specify fields that Academic needs to correct...'
                      : 'Nhập rõ thông tin cần Giáo vụ kiểm tra / sửa lại (VD: kiểm tra lại SWIFT code, đơn giá giờ)...'
                  }
                />
                <Button
                  danger
                  type="primary"
                  loading={actionLoading}
                  onClick={handleConfirmDirectorReturn}
                  data-testid="btn-confirm-director-return"
                  style={{ marginTop: 8, minHeight: 40, borderRadius: 8 }}
                >
                  {isEnglish ? 'Confirm Return to Draft' : 'Xác Nhận Trả Về Cho Giáo Vụ'}
                </Button>
              </div>
            )}
          </Card>
        )}

        {/* Khung Giáo Viên Đọc & Ký Bên B */}
        {canTeacherAct && (
          <Card
            size="small"
            data-testid="teacher-counter-sign-panel"
            style={{
              marginBottom: 16,
              borderRadius: 10,
              border: '1.5px solid #16a34a',
              background: '#f0fdf4',
            }}
          >
            <Title level={5} style={{ margin: '0 0 8px 0', color: '#15803d' }}>
              {isEnglish
                ? 'Party B Review & Digital Counter-Signature'
                : 'Giáo Viên (Bên B) Xác Nhận & Ký Hợp Đồng'}
            </Title>

            <div style={{ marginBottom: 10 }}>
              <Checkbox
                checked={teacherAgreed}
                onChange={(e) => setTeacherAgreed(e.target.checked)}
                data-testid="chk-teacher-agree-terms"
              >
                <Text strong style={{ fontSize: 13 }}>
                  {isEnglish
                    ? 'I have carefully read and agreed to all bilingual terms, tax withholding obligations, and child privacy policies in this Agreement.'
                    : 'Tôi đã đọc kỹ và đồng ý toàn bộ điều khoản song ngữ, quy định khấu trừ thuế và bảo mật dữ liệu học viên trong Hợp đồng này.'}
                </Text>
              </Checkbox>
            </div>

            <div style={{ marginBottom: 10 }}>
              <Text strong style={{ display: 'block', marginBottom: 4 }}>
                {isEnglish ? 'Full Legal Name (Passport):' : 'Họ và tên đầy đủ trên Hộ chiếu:'}
              </Text>
              <Input
                value={teacherSignerName}
                onChange={(e) => setTeacherSignerName(e.target.value)}
                data-testid="input-teacher-signer-name"
                style={{ height: 40, borderRadius: 8 }}
              />
            </div>

            <ContractSignaturePad
              value={teacherSigUrl}
              onChange={setTeacherSigUrl}
              signerDisplayName={teacherSignerName}
              disabled={actionLoading}
              testIdPrefix="teacher-sig"
            />

            <Button
              type="primary"
              block
              icon={<CheckCircleOutlined />}
              loading={actionLoading}
              onClick={handleConfirmTeacherSign}
              data-testid="btn-teacher-sign-contract"
              style={{
                marginTop: 12,
                minHeight: 42,
                borderRadius: 8,
                background: '#15803d',
                fontWeight: 600,
              }}
            >
              {isEnglish
                ? 'Sign & Finalize Agreement (Locks Permanently)'
                : 'Ký Hoàn Tất Hợp Đồng (Khóa Cứng Hiệu Lực)'}
            </Button>
          </Card>
        )}

        {/* Toàn văn Hợp đồng Song ngữ 2 Cột */}
        <ContractBilingualPreviewPane
          contract={contract}
          selectedTemplate={selectedTemplateObj}
        />

        {/* Nhật ký Kiểm toán Phê duyệt & Ký kết (Song ngữ 100%) */}
        {Array.isArray(contract.auditLogs) && contract.auditLogs.length > 0 && (
          <>
            <Divider style={{ margin: '18px 0 12px' }} />
            <Title level={5} style={{ marginTop: 0 }}>
              {isEnglish ? 'Approval & Signing Audit Trail' : 'Nhật Ký Phê Duyệt & Ký Kết Hợp Đồng'}
            </Title>
            <Timeline
              items={contract.auditLogs.map((log) => ({
                key: log.id || log.timestamp,
                color:
                  log.action === 'TEACHER_COUNTER_SIGN'
                    ? 'green'
                    : log.action === 'DIRECTOR_RETURN'
                      ? 'red'
                      : 'blue',
                children: (
                  <div style={{ fontSize: 12 }}>
                    <Text strong>{log.actorName}</Text>{' '}
                    <Tag style={{ fontSize: 11 }}>{formatRoleBadge(log.actorRole)}</Tag> •{' '}
                    <Text type="secondary">
                      {log.timestamp ? new Date(log.timestamp).toLocaleString() : ''}
                    </Text>
                    <div>
                      {isEnglish
                        ? log.noteEn || log.note || log.action
                        : log.note || log.noteEn || log.action}
                    </div>
                  </div>
                ),
              }))}
            />
          </>
        )}
      </div>
    </Drawer>
  );
};

export default ContractReviewSignDrawer;
