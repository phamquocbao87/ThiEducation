import React, { useState, useEffect, useRef } from 'react';
import {
  Modal,
  Button,
  Input,
  InputNumber,
  Progress,
  Typography,
  Space,
  Tag,
  Divider,
  Empty,
  message,
} from 'antd';
import {
  UploadOutlined,
  CheckCircleOutlined,
  EyeOutlined,
  QrcodeOutlined,
  PaperClipOutlined,
} from '@ant-design/icons';
import {
  DEFAULT_BANK_CONFIG,
  TUITION_STATUS,
  buildTransferMemo,
  buildVietQrImageUrl,
  getTuitionStatusMeta,
} from '../models/tuition.model';
import { formatCurrency } from '../../../shared/utils/formatter';
import { useLanguage } from '../../../core/context/LanguageContext';
import { useIsMobile } from '../../../shared/hooks/useIsMobile';

const { Text } = Typography;

export const PaymentEvidenceModal = ({
  open = false,
  billRecord = null,
  bankConfig = DEFAULT_BANK_CONFIG,
  canUploadEvidence = false,
  canConfirmPayment = false,
  saving = false,
  onCancel,
  onUploadEvidence,
  onRecordPayment,
  onTogglePaid,
}) => {
  const { isEnglish } = useLanguage();
  const isMobile = useIsMobile();
  const fileInputRef = useRef(null);

  const [selectedFile, setSelectedFile] = useState(null);
  const [transferAmount, setTransferAmount] = useState(0);
  const [transferNote, setTransferNote] = useState('');
  const [uploadPercent, setUploadPercent] = useState(0);
  const [uploading, setUploading] = useState(false);

  const [paidAmountInput, setPaidAmountInput] = useState(0);
  const [receiptInput, setReceiptInput] = useState('');
  const [reconcileNote, setReconcileNote] = useState('');
  const [previewEvidence, setPreviewEvidence] = useState(null);

  useEffect(() => {
    if (open && billRecord) {
      setSelectedFile(null);
      setUploadPercent(0);
      const defaultPay =
        Number(billRecord.totalOutstandingDebt) ||
        Number(billRecord.remainingAmount) ||
        Number(billRecord.amountDue) ||
        0;
      setTransferAmount(defaultPay);
      setTransferNote('');
      setPaidAmountInput(
        Number(billRecord.amountPaid) > 0
          ? Number(billRecord.amountPaid)
          : Number(billRecord.amountDue) || 0
      );
      setReceiptInput(billRecord.receiptCode || '');
      setReconcileNote('');
    }
  }, [open, billRecord]);

  if (!billRecord) return null;

  const statusMeta = getTuitionStatusMeta(billRecord.tuitionStatus, isEnglish);
  const qrAmount =
    Number(billRecord.totalOutstandingDebt) > 0
      ? Number(billRecord.totalOutstandingDebt)
      : billRecord.remainingAmount > 0
      ? billRecord.remainingAmount
      : billRecord.amountDue;
  const qrUrl = buildVietQrImageUrl(bankConfig, {
    amount: qrAmount,
    studentId: billRecord.studentCode || billRecord.studentId,
    month: billRecord.month,
  });
  const memoText = buildTransferMemo(bankConfig, {
    studentId: billRecord.studentCode || billRecord.studentId,
    month: billRecord.month,
  });

  const handleUploadSubmit = async () => {
    if (!selectedFile) {
      message.warning(
        isEnglish
          ? 'Please select an image or PDF receipt file first.'
          : 'Vui lòng chọn ảnh chụp hoặc PDF biên lai chuyển khoản.'
      );
      return;
    }
    setUploading(true);
    setUploadPercent(10);
    try {
      await onUploadEvidence(
        billRecord,
        selectedFile,
        transferAmount,
        transferNote,
        (pct) => setUploadPercent(pct)
      );
      setSelectedFile(null);
      setTransferNote('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    } finally {
      setUploading(false);
      setTimeout(() => setUploadPercent(0), 600);
    }
  };

  const evidences = Array.isArray(billRecord.paymentEvidences)
    ? billRecord.paymentEvidences
    : [];

  return (
    <>
      <Modal
        open={open}
        onCancel={onCancel}
        footer={null}
        width={isMobile ? 'calc(100vw - 24px)' : 680}
        title={
          <Space wrap>
            <PaperClipOutlined style={{ color: '#7e22ce' }} />
            <span>
              {isEnglish
                ? `Payment & Transfer Evidence — ${billRecord.name} (${billRecord.month})`
                : `Thanh Toán VietQR & Minh Chứng Chuyển Khoản — ${billRecord.name} (${billRecord.month})`}
            </span>
            <Tag color={statusMeta.color} style={{ margin: 0, fontWeight: 700 }}>
              {statusMeta.text}
            </Tag>
          </Space>
        }
      >
        {/* 1. Tóm tắt số tiền phải đóng - đã đóng - còn nợ */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)',
            gap: 10,
            padding: 12,
            borderRadius: 10,
            backgroundColor: '#f8fafc',
            border: '1px solid #e2e8f0',
            marginBottom: 14,
          }}
        >
          <div>
            <Text type="secondary" style={{ fontSize: 11, display: 'block' }}>
              {isEnglish ? 'Total Due (This Period)' : 'Tổng Phải Đóng Kỳ Này'}
            </Text>
            <Text strong style={{ fontSize: 15, color: '#0f172a', whiteSpace: 'nowrap' }}>
              {formatCurrency(billRecord.amountDue)}
            </Text>
          </div>
          <div>
            <Text type="secondary" style={{ fontSize: 11, display: 'block' }}>
              {isEnglish ? 'Amount Paid' : 'Số Tiền Đã Đóng'}
            </Text>
            <Text strong style={{ fontSize: 15, color: '#16a34a', whiteSpace: 'nowrap' }}>
              {formatCurrency(billRecord.amountPaid)}
            </Text>
          </div>
          <div>
            <Text type="secondary" style={{ fontSize: 11, display: 'block' }}>
              {isEnglish ? 'Cumulative Debt Due' : 'Tổng Tiền Còn Nợ'}
            </Text>
            <Text
              strong
              data-testid="modal-remaining-debt"
              style={{
                fontSize: 16,
                color:
                  (billRecord.totalOutstandingDebt ?? billRecord.remainingAmount) > 0
                    ? '#dc2626'
                    : '#16a34a',
                whiteSpace: 'nowrap',
              }}
            >
              {formatCurrency(billRecord.totalOutstandingDebt ?? billRecord.remainingAmount)}
            </Text>
          </div>
        </div>

        {/* 2. Khung Mã VietQR Tự Động Điền Số Tiền & Nội Dung Chuyển Khoản */}
        {billRecord.tuitionStatus !== TUITION_STATUS.PAID && qrUrl && (
          <div
            data-testid="tuition-vietqr-box"
            style={{
              display: 'flex',
              flexDirection: isMobile ? 'column' : 'row',
              alignItems: 'center',
              gap: 14,
              padding: 14,
              borderRadius: 12,
              backgroundColor: '#faf5ff',
              border: '1px solid #e9d5ff',
              marginBottom: 14,
            }}
          >
            <img
              src={qrUrl}
              alt="VietQR Payment"
              data-testid="tuition-vietqr-image"
              style={{
                width: 150,
                height: 'auto',
                borderRadius: 8,
                border: '1px solid #d8b4fe',
                backgroundColor: '#ffffff',
              }}
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              <Space size={6} style={{ marginBottom: 4 }}>
                <QrcodeOutlined style={{ color: '#7e22ce' }} />
                <Text strong style={{ color: '#581c87', fontSize: 14 }}>
                  {isEnglish ? 'Instant Napas VietQR Transfer' : 'Quét Mã VietQR Chuyển Khoản Nhanh'}
                </Text>
              </Space>
              <div style={{ fontSize: 13, color: '#334155', lineHeight: 1.65 }}>
                <div>
                  {isEnglish ? 'Bank:' : 'Ngân hàng:'}{' '}
                  <Text strong>
                    {bankConfig?.bankShortName || bankConfig?.bankId} — {bankConfig?.accountNo}
                  </Text>
                </div>
                <div>
                  {isEnglish ? 'Beneficiary:' : 'Chủ tài khoản:'}{' '}
                  <Text strong>{bankConfig?.accountName}</Text>
                </div>
                <div>
                  {isEnglish ? 'Transfer Memo:' : 'Nội dung CK:'}{' '}
                  <Tag color="purple" style={{ fontWeight: 700 }}>
                    {memoText}
                  </Tag>
                </div>
              </div>
              <Text type="secondary" style={{ fontSize: 11, display: 'block', marginTop: 4 }}>
                {isEnglish ? bankConfig?.paymentGuideEn : bankConfig?.paymentGuideVi}
              </Text>
            </div>
          </div>
        )}

        {/* 3. Khu vực Upload Minh Chứng Chuyển Khoản (HV, Giáo vụ, Giám đốc, Admin) */}
        {canUploadEvidence && (
          <div
            style={{
              padding: 14,
              borderRadius: 10,
              border: '1.5px dashed #c084fc',
              backgroundColor: '#ffffff',
              marginBottom: 14,
            }}
          >
            <Text strong style={{ display: 'block', marginBottom: 8, color: '#3b0764' }}>
              📤{' '}
              {isEnglish
                ? 'Upload Bank Transfer Receipt / Evidence (Image or PDF)'
                : 'Tải Lên Minh Chứng Chuyển Khoản (Ảnh chụp UNC / PDF)'}
            </Text>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,application/pdf"
              data-testid="input-upload-tuition-evidence"
              onChange={(e) => {
                const f = e.target.files?.[0] || null;
                setSelectedFile(f);
              }}
              style={{ display: 'block', marginBottom: 10, width: '100%' }}
            />

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: isMobile ? '1fr' : '1fr 2fr auto',
                gap: 8,
                alignItems: 'center',
              }}
            >
              <InputNumber
                min={0}
                step={100000}
                value={transferAmount}
                onChange={(v) => setTransferAmount(Number(v) || 0)}
                formatter={(v) => `${v || ''}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
                parser={(v) => String(v || '').replace(/[^\d]/g, '')}
                placeholder={isEnglish ? 'Transferred amount' : 'Số tiền chuyển'}
                style={{ width: '100%', height: 40, borderRadius: 8, display: 'flex', alignItems: 'center' }}
              />
              <Input
                value={transferNote}
                onChange={(e) => setTransferNote(e.target.value)}
                placeholder={
                  isEnglish
                    ? 'Note (e.g. Paid via Vietcombank at 14:30)...'
                    : 'Ghi chú (VD: Đã CK qua VCB lúc 14:30)...'
                }
                data-testid="input-evidence-transfer-note"
                style={{ height: 40, borderRadius: 8 }}
              />
              <Button
                type="primary"
                icon={<UploadOutlined />}
                loading={uploading}
                disabled={!selectedFile}
                onClick={handleUploadSubmit}
                data-testid="btn-submit-tuition-evidence"
                style={{
                  backgroundColor: '#7e22ce',
                  borderColor: '#7e22ce',
                  borderRadius: 8,
                  minHeight: 40,
                  fontWeight: 700,
                }}
              >
                {isEnglish ? 'Upload Receipt' : 'Tải Minh Chứng'}
              </Button>
            </div>

            {uploadPercent > 0 && (
              <Progress
                percent={uploadPercent}
                size="small"
                strokeColor="#7e22ce"
                style={{ marginTop: 8 }}
              />
            )}
          </div>
        )}

        {/* 4. Danh sách Minh chứng đã tải lên */}
        <div style={{ marginBottom: canConfirmPayment ? 14 : 4 }}>
          <Text strong style={{ fontSize: 13, display: 'block', marginBottom: 8 }}>
            📎{' '}
            {isEnglish
              ? `Uploaded Transfer Evidences (${evidences.length})`
              : `Danh Sách Minh Chứng Đã Tải Lên (${evidences.length})`}
          </Text>

          {evidences.length === 0 ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={
                isEnglish
                  ? 'No transfer receipts uploaded yet.'
                  : 'Chưa có minh chứng chuyển khoản nào được tải lên.'
              }
            />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {evidences.map((ev) => (
                <div
                  key={ev.id}
                  data-testid={`evidence-item-${ev.id}`}
                  style={{
                    padding: '8px 12px',
                    borderRadius: 8,
                    backgroundColor: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 8,
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <Text strong style={{ fontSize: 13, display: 'block' }}>
                      {ev.fileName}
                    </Text>
                    <Text type="secondary" style={{ fontSize: 11 }}>
                      {ev.uploadedByName} ({ev.uploadedByRole}) •{' '}
                      {ev.transferAmount > 0 ? `${formatCurrency(ev.transferAmount)} • ` : ''}
                      {ev.transferNote || ''}
                    </Text>
                  </div>
                  <Button
                    size="small"
                    icon={<EyeOutlined />}
                    onClick={() => setPreviewEvidence(ev)}
                    data-testid={`btn-preview-evidence-${ev.id}`}
                  >
                    {isEnglish ? 'View' : 'Xem ảnh/PDF'}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 5. Khu vực Đối Soát & Ghi Nhận Đóng 1 Phần / Đóng Đủ (Chỉ Giáo vụ, Giám đốc, Admin) */}
        {canConfirmPayment && (
          <>
            <Divider style={{ margin: '12px 0' }} />
            <div
              style={{
                padding: 14,
                borderRadius: 10,
                backgroundColor: '#f0fdf4',
                border: '1px solid #bbf7d0',
              }}
            >
              <Text strong style={{ display: 'block', marginBottom: 8, color: '#166534' }}>
                ✅{' '}
                {isEnglish
                  ? 'Academic / Admin Payment Reconciliation (Partial or Full)'
                  : 'Giáo Vụ / Admin Xác Nhận Đã Thu (Hỗ Trợ Đóng 1 Phần Hoặc Đóng Đủ)'}
              </Text>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr',
                  gap: 10,
                  marginBottom: 10,
                }}
              >
                <div>
                  <Text style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>
                    {isEnglish
                      ? 'Total Cumulative Paid Amount (VND)'
                      : 'Tổng Số Tiền Học Viên Đã Đóng (VNĐ)'}
                  </Text>
                  <InputNumber
                    min={0}
                    max={Math.max(100000000, Number(billRecord.amountDue) || 0)}
                    step={100000}
                    value={paidAmountInput}
                    onChange={(v) => setPaidAmountInput(Number(v) || 0)}
                    formatter={(v) => `${v || ''}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
                    parser={(v) => String(v || '').replace(/[^\d]/g, '')}
                    data-testid="input-reconcile-paid-amount"
                    style={{
                      width: '100%',
                      height: 40,
                      borderRadius: 8,
                      display: 'flex',
                      alignItems: 'center',
                    }}
                  />
                </div>
                <div>
                  <Text style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>
                    {isEnglish ? 'Receipt Code (Auto if blank)' : 'Mã Biên Lai (Tự sinh nếu để trống)'}
                  </Text>
                  <Input
                    value={receiptInput}
                    onChange={(e) => setReceiptInput(e.target.value)}
                    placeholder="BL-20261205-XXXX"
                    style={{ height: 40, borderRadius: 8 }}
                  />
                </div>
              </div>

              <Input
                value={reconcileNote}
                onChange={(e) => setReconcileNote(e.target.value)}
                placeholder={
                  isEnglish
                    ? 'Reconciliation note (e.g. Paid class fee first, IXL due next week)...'
                    : 'Ghi chú thu phí (VD: Phụ huynh đóng trước tiền lớp, hẹn tuần sau đóng IXL)...'
                }
                data-testid="input-reconcile-note"
                style={{ height: 38, borderRadius: 8, marginBottom: 10 }}
              />

              <div
                style={{
                  display: 'flex',
                  flexDirection: isMobile ? 'column' : 'row',
                  justifyContent: 'flex-end',
                  gap: 8,
                }}
              >
                <Button
                  loading={saving}
                  onClick={() =>
                    onRecordPayment(billRecord, {
                      paidAmount: paidAmountInput,
                      receiptCode: receiptInput,
                      note: reconcileNote,
                    })
                  }
                  data-testid="btn-save-partial-or-custom-paid"
                  style={{ height: 40, borderRadius: 8, fontWeight: 600 }}
                >
                  {isEnglish ? 'Save Paid Amount' : 'Lưu Số Tiền Đã Thu'}
                </Button>

                <Button
                  type="primary"
                  icon={<CheckCircleOutlined />}
                  loading={saving}
                  onClick={() => onTogglePaid(billRecord, true, reconcileNote, receiptInput)}
                  data-testid="btn-modal-confirm-full-paid"
                  style={{
                    backgroundColor: '#16a34a',
                    borderColor: '#16a34a',
                    height: 40,
                    borderRadius: 8,
                    fontWeight: 700,
                  }}
                >
                  {isEnglish
                    ? `Mark Paid in Full (${formatCurrency(billRecord.amountDue)})`
                    : `Tick Đã Đóng Đủ (${formatCurrency(billRecord.amountDue)})`}
                </Button>
              </div>
            </div>
          </>
        )}
      </Modal>

      {/* Lightbox Xem Trực Tiếp Ảnh / PDF Minh Chứng */}
      <Modal
        open={Boolean(previewEvidence)}
        onCancel={() => setPreviewEvidence(null)}
        footer={null}
        width={isMobile ? 'calc(100vw - 24px)' : 720}
        title={previewEvidence?.fileName || 'Receipt Preview'}
      >
        {previewEvidence && (
          <div style={{ textAlign: 'center' }} data-testid="evidence-lightbox-viewer">
            {String(previewEvidence.mimeType || '').includes('pdf') ? (
              <iframe
                title={previewEvidence.fileName}
                src={`https://drive.google.com/file/d/${previewEvidence.fileId}/preview`}
                style={{ width: '100%', height: 500, border: 'none', borderRadius: 8 }}
              />
            ) : (
              <img
                src={previewEvidence.viewUrl || previewEvidence.downloadUrl}
                alt={previewEvidence.fileName}
                style={{ maxWidth: '100%', maxHeight: 540, borderRadius: 8 }}
              />
            )}
          </div>
        )}
      </Modal>
    </>
  );
};
