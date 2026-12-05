import React, { useState } from 'react';
import {
  Card,
  Tag,
  Button,
  Space,
  Typography,
  Empty,
  Modal,
  Input,
  Popconfirm,
} from 'antd';
import {
  CheckCircleOutlined,
  UndoOutlined,
  PlusOutlined,
  SwapOutlined,
  PaperClipOutlined,
  BellOutlined,
  DownOutlined,
  UpOutlined,
  PhoneOutlined,
  DeleteOutlined,
  EyeOutlined,
} from '@ant-design/icons';
import {
  ADJUSTMENT_TYPES,
  TOPUP_REQUEST_STATUS,
  TUITION_STATUS,
  getTuitionStatusMeta,
} from '../models/tuition.model';
import { formatCurrency } from '../../../shared/utils/formatter';
import { useLanguage } from '../../../core/context/LanguageContext';
import { useIsMobile } from '../../../shared/hooks/useIsMobile';

const { Text } = Typography;

export const StudentTuitionCardList = ({
  students = [],
  loading = false,
  canManage = false,
  isAccountantReadOnly = false,
  onSelectMonth = null,
  onTogglePaid,
  onOpenAdjustModal,
  onRemoveAdjustment,
  onOpenAssignTopUp,
  onRemoveTopUp,
  onResolveTopUpRequest,
  onOpenEvidenceModal,
  onSendReminder,
}) => {
  const { isEnglish } = useLanguage();
  const isMobile = useIsMobile();

  const [expandedIds, setExpandedIds] = useState({});
  const [revertingBill, setRevertingBill] = useState(null);
  const [revertReason, setRevertReason] = useState('');

  const toggleExpand = (billId) => {
    setExpandedIds((prev) => ({ ...prev, [billId]: !prev[billId] }));
  };

  if (!loading && (!students || students.length === 0)) {
    return (
      <Card bordered={false} style={{ borderRadius: 12 }}>
        <Empty
          description={
            isEnglish
              ? 'No student tuition records match the selected filters.'
              : 'Không có học viên nào khớp với bộ lọc hiện tại.'
          }
        />
      </Card>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }} data-testid="student-tuition-card-list">
      {(students || []).map((row) => {
        const sid = row.studentCode || row.studentId;
        const isExpanded = Boolean(expandedIds[row.id]);
        const isPaid = row.tuitionStatus === TUITION_STATUS.PAID;
        const statusMeta = getTuitionStatusMeta(row.tuitionStatus, isEnglish);
        const pendingReqs = (row.pendingTopupRequests || []).filter(
          (r) => r.status === TOPUP_REQUEST_STATUS.PENDING
        );

        return (
          <Card
            key={row.id}
            loading={loading}
            bordered={false}
            data-testid={`tuition-student-card-${sid}`}
            style={{
              borderRadius: 12,
              border: `1.5px solid ${
                row.tuitionStatus === TUITION_STATUS.PENDING_VERIFICATION || pendingReqs.length > 0
                  ? '#38bdf8'
                  : isPaid
                  ? '#bbf7d0'
                  : '#e2e8f0'
              }`,
              boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
            }}
            styles={{ body: { padding: isMobile ? '12px 14px' : '14px 18px' } }}
          >
            {/* MẶT NGOÀI CARD: THÔNG TIN HỌC VIÊN + CÁC LỚP + SỐ TỔNG PHẢI ĐÓNG / CÒN NỢ + NÚT TICK */}
            <div
              style={{
                display: 'flex',
                flexDirection: isMobile ? 'column' : 'row',
                flexWrap: isMobile ? 'nowrap' : 'wrap',
                justifyContent: 'space-between',
                alignItems: isMobile ? 'stretch' : 'center',
                gap: 14,
              }}
            >
              {/* Khối 1: Định danh Học viên & Lớp tham gia */}
              <div style={{ flex: isMobile ? '1 1 auto' : '1 1 320px', minWidth: isMobile ? 0 : 280 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 4 }}>
                  <Tag color="purple" style={{ margin: 0, fontWeight: 800 }}>
                    {sid}
                  </Tag>
                  <Text strong style={{ fontSize: 15, color: '#0f172a' }}>
                    {row.name}
                  </Text>
                  {row.englishName && (
                    <Tag color="gold" style={{ margin: 0, fontSize: 11 }}>
                      {row.englishName}
                    </Tag>
                  )}
                  <Tag color={statusMeta.color} style={{ margin: 0, fontWeight: 700 }}>
                    {statusMeta.text}
                  </Tag>
                  {isAccountantReadOnly && (
                    <Tag color="default" style={{ margin: 0, fontSize: 10 }}>
                      👁️ {isEnglish ? 'Audit View' : 'Đối soát Read-Only'}
                    </Tag>
                  )}
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 4 }}>
                  {(row.classFeeItems || []).map((c) => (
                    <Tag
                      key={c.classId}
                      color={c.isAccrued === false ? 'default' : 'blue'}
                      style={{ margin: 0, fontSize: 11, whiteSpace: 'nowrap' }}
                    >
                      🏫 {c.classId}: {formatCurrency(c.feePerMonth)}
                      {c.isAccrued === false
                        ? isEnglish
                          ? ` (Accrues ${c.accrualDate})`
                          : ` (Tính nợ ${c.accrualDate})`
                        : ''}
                    </Tag>
                  ))}
                  {row.isBeforeClassStartPeriod && (
                    <Tag color="default" style={{ margin: 0, fontSize: 11, whiteSpace: 'nowrap' }}>
                      ⏳{' '}
                      {isEnglish
                        ? `Before class start (${row.earliestClassStartDate})`
                        : `Trước ngày mở lớp (${row.earliestClassStartDate})`}
                    </Tag>
                  )}
                  {row.priorUnpaidDebt > 0 && (
                    <Tag
                      color="error"
                      data-testid={`tag-prior-debt-${sid}`}
                      onClick={() => {
                        const firstPrior = row.otherUnpaidPeriods?.[0]?.month;
                        if (firstPrior && onSelectMonth) onSelectMonth(firstPrior);
                      }}
                      style={{
                        margin: 0,
                        fontSize: 11,
                        fontWeight: 700,
                        whiteSpace: 'nowrap',
                        cursor: onSelectMonth ? 'pointer' : 'default',
                      }}
                    >
                      ⚠️ {isEnglish ? 'Prior Debt' : 'Nợ kỳ trước'} (
                      {(row.otherUnpaidPeriods || []).map((p) => p.month).join(', ')}): +
                      {formatCurrency(row.priorUnpaidDebt)}
                    </Tag>
                  )}
                  {row.adjustmentNetTotal !== 0 && (
                    <Tag
                      color={row.adjustmentNetTotal > 0 ? 'volcano' : 'green'}
                      style={{ margin: 0, fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap' }}
                    >
                      {row.adjustmentNetTotal > 0 ? '+' : ''}
                      {formatCurrency(row.adjustmentNetTotal)}{' '}
                      {isEnglish ? 'Adj' : 'Điều chỉnh'}
                    </Tag>
                  )}
                  {(row.topupItems || []).length > 0 && (
                    <Tag color="magenta" style={{ margin: 0, fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap' }}>
                      🛒 {row.topupItems.length} Top-Up (+{formatCurrency(row.topupTotal)})
                    </Tag>
                  )}
                  {pendingReqs.length > 0 && (
                    <Tag color="processing" style={{ margin: 0, fontSize: 11, fontWeight: 700 }}>
                      🔔 {pendingReqs.length} {isEnglish ? 'Top-Up Req' : 'Yêu cầu mua mới'}
                    </Tag>
                  )}
                  {(row.paymentEvidences || []).length > 0 && (
                    <Tag color="cyan" style={{ margin: 0, fontSize: 11, fontWeight: 700 }}>
                      📎 {row.paymentEvidences.length} {isEnglish ? 'Receipt(s)' : 'Minh chứng CK'}
                    </Tag>
                  )}
                </div>

                <div style={{ fontSize: 12, color: '#64748b' }}>
                  <span>{row.parentName || (isEnglish ? 'Parent' : 'Phụ huynh')}: </span>
                  <PhoneOutlined style={{ marginRight: 3 }} />
                  <Text style={{ fontSize: 12 }}>{row.phone || '—'}</Text>
                  {row.receiptCode && (
                    <span style={{ marginLeft: 10, color: '#15803d', fontWeight: 600 }}>
                      • {row.receiptCode}
                    </span>
                  )}
                </div>
              </div>

              {/* Khối 2: Hộp Số Tổng Nổi Bật Bên Ngoài Card (Tổng Phải Đóng • Đã Đóng • Còn Nợ) */}
              <div
                data-testid={`tuition-card-summary-${sid}`}
                style={{
                  display: 'flex',
                  gap: isMobile ? 10 : 16,
                  padding: '8px 12px',
                  borderRadius: 10,
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <Text type="secondary" style={{ fontSize: 11, display: 'block' }}>
                    {isEnglish ? 'Total Due' : 'Tổng Phải Đóng'}
                  </Text>
                  <Text strong style={{ fontSize: 14, color: '#7e22ce', whiteSpace: 'nowrap' }}>
                    {formatCurrency(row.amountDue)}
                  </Text>
                </div>
                <div>
                  <Text type="secondary" style={{ fontSize: 11, display: 'block' }}>
                    {isEnglish ? 'Paid' : 'Đã Đóng'}
                  </Text>
                  <Text strong style={{ fontSize: 14, color: '#16a34a', whiteSpace: 'nowrap' }}>
                    {formatCurrency(row.amountPaid)}
                  </Text>
                </div>
                <div>
                  <Text type="secondary" style={{ fontSize: 11, display: 'block' }}>
                    {isEnglish ? 'Remaining Debt' : 'Còn Nợ'}
                  </Text>
                  <Text
                    strong
                    data-testid={`tuition-card-debt-${sid}`}
                    style={{
                      fontSize: 15,
                      color: row.totalOutstandingDebt > 0 ? '#dc2626' : '#16a34a',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {formatCurrency(row.totalOutstandingDebt)}
                  </Text>
                </div>
              </div>

              {/* Khối 3: Các Nút Hành Động & Sổ Chi Tiết */}
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 6,
                  maxWidth: isMobile ? '100%' : canManage ? 340 : undefined,
                  justifyContent: isMobile ? 'stretch' : 'flex-end',
                }}
              >
                {canManage && (
                  <>
                    {!isPaid ? (
                      row.tuitionStatus !== 'NOT_DUE_YET' && (
                        <Button
                          type="primary"
                          icon={<CheckCircleOutlined />}
                          onClick={() => onTogglePaid(row, true, 'Tick xác nhận đã đóng đủ học phí')}
                          data-testid={`btn-tick-paid-${sid}`}
                          style={{
                            backgroundColor: '#16a34a',
                            borderColor: '#16a34a',
                            borderRadius: 8,
                            minHeight: isMobile ? 40 : 34,
                            fontWeight: 700,
                            flex: isMobile ? '1 1 48%' : undefined,
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {isEnglish ? 'Mark Paid' : 'Tick Đã Đóng'}
                        </Button>
                      )
                    ) : (
                      <Button
                        icon={<UndoOutlined />}
                        onClick={() => {
                          setRevertingBill(row);
                          setRevertReason('');
                        }}
                        data-testid={`btn-untick-paid-${sid}`}
                        style={{
                          borderRadius: 8,
                          minHeight: isMobile ? 40 : 34,
                          borderColor: '#86efac',
                          backgroundColor: '#f0fdf4',
                          color: '#15803d',
                          fontWeight: 700,
                          flex: isMobile ? '1 1 48%' : undefined,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {isEnglish ? 'Paid (Undo)' : 'Đã Đóng (Bỏ tick)'}
                      </Button>
                    )}

                    <Button
                      icon={<SwapOutlined />}
                      onClick={() => onOpenAdjustModal(row)}
                      data-testid={`btn-open-adjust-${sid}`}
                      style={{
                        borderRadius: 8,
                        minHeight: isMobile ? 40 : 34,
                        flex: isMobile ? '1 1 48%' : undefined,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {isEnglish ? '+/- Adjust' : '+/- Điều Chỉnh'}
                    </Button>

                    <Button
                      icon={<PlusOutlined />}
                      onClick={() => onOpenAssignTopUp(row)}
                      data-testid={`btn-open-topup-${sid}`}
                      style={{
                        borderRadius: 8,
                        minHeight: isMobile ? 40 : 34,
                        borderColor: '#7e22ce',
                        color: '#7e22ce',
                        fontWeight: 600,
                        flex: isMobile ? '1 1 48%' : undefined,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {isEnglish ? 'Top-Up' : 'Gán Top-Up'}
                    </Button>
                  </>
                )}

                <Button
                  icon={isAccountantReadOnly ? <EyeOutlined /> : <PaperClipOutlined />}
                  onClick={() => onOpenEvidenceModal(row)}
                  data-testid={`btn-open-evidence-${sid}`}
                  style={{
                    borderRadius: 8,
                    minHeight: isMobile ? 40 : 34,
                    flex: isMobile ? '1 1 48%' : undefined,
                    whiteSpace: 'nowrap',
                  }}
                >
                  {isAccountantReadOnly
                    ? isEnglish
                      ? `Receipts (${(row.paymentEvidences || []).length})`
                      : `Chứng từ (${(row.paymentEvidences || []).length})`
                    : isEnglish
                    ? 'QR / Evidence'
                    : 'VietQR / Bill'}
                </Button>

                {canManage && !isPaid && (
                  <Button
                    icon={<BellOutlined />}
                    onClick={() => onSendReminder(row)}
                    title={isEnglish ? 'Send Reminder' : 'Gửi thông báo nhắc học phí'}
                    style={{ borderRadius: 8, minHeight: isMobile ? 40 : 34 }}
                  />
                )}

                <Button
                  type="dashed"
                  icon={isExpanded ? <UpOutlined /> : <DownOutlined />}
                  onClick={() => toggleExpand(row.id)}
                  data-testid={`btn-expand-tuition-${sid}`}
                  style={{
                    borderRadius: 8,
                    minHeight: isMobile ? 40 : 34,
                    fontWeight: 600,
                    width: isMobile ? '100%' : 'auto',
                  }}
                >
                  {isEnglish ? 'Details' : 'Chi Tiết'}
                </Button>
              </div>
            </div>

            {/* MẶT TRONG SỔ XUỐNG: BẢNG KÊ CHI TIẾT TỪNG KHOẢN HỌC PHÍ, ĐIỀU CHỈNH, TOP-UP & AUDIT LOG */}
            {isExpanded && (
              <div
                data-testid={`tuition-card-details-${sid}`}
                style={{
                  marginTop: 14,
                  paddingTop: 12,
                  borderTop: '1px dashed #cbd5e1',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <Text strong style={{ fontSize: 13, color: '#334155' }}>
                  📋{' '}
                  {isEnglish
                    ? `Itemized Tuition Breakdown (${row.month})`
                    : `Bảng Kê Chi Tiết Các Khoản Học Phí & Mua Kèm (Kỳ ${row.month})`}
                </Text>

                {/* 1. Các khoản Học phí Lớp */}
                {(row.classFeeItems || []).map((c) => (
                  <div
                    key={c.classId}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '6px 10px',
                      borderRadius: 8,
                      backgroundColor: '#f8fafc',
                      fontSize: 13,
                      flexWrap: 'wrap',
                      gap: 8,
                    }}
                  >
                    <span>
                      🏫 <strong>{c.classId}</strong> • {c.className}{' '}
                      <Tag color="geekblue" style={{ marginLeft: 4, fontSize: 10 }}>
                        {c.accrualType === 'CLASS_START'
                          ? isEnglish
                            ? `Class Start: ${c.accrualDate}`
                            : `Đầu lớp: ${c.accrualDate}`
                          : isEnglish
                          ? `Month Start: ${c.accrualDate}`
                          : `Đầu tháng: ${c.accrualDate}`}
                      </Tag>
                    </span>
                    <Text strong style={{ whiteSpace: 'nowrap' }}>
                      {formatCurrency(c.feePerMonth)}
                    </Text>
                  </div>
                ))}

                {/* 2. Các phiếu Điều chỉnh Tăng / Giảm */}
                {(row.adjustmentSlips || []).map((adj) => (
                  <div
                    key={adj.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '6px 10px',
                      borderRadius: 8,
                      backgroundColor:
                        adj.type === ADJUSTMENT_TYPES.SURCHARGE ? '#fff7ed' : '#f0fdf4',
                      fontSize: 13,
                      gap: 8,
                    }}
                  >
                    <span>
                      🏷️{' '}
                      <strong>
                        {adj.type === ADJUSTMENT_TYPES.SURCHARGE
                          ? isEnglish
                            ? 'Surcharge'
                            : 'Phụ thu'
                          : isEnglish
                          ? 'Discount'
                          : 'Giảm học phí'}
                      </strong>
                      {adj.classId ? ` (${adj.classId})` : ''}: {adj.reason}
                    </span>
                    <Space size={6}>
                      <Text
                        strong
                        style={{
                          color: adj.type === ADJUSTMENT_TYPES.SURCHARGE ? '#ea580c' : '#16a34a',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {adj.type === ADJUSTMENT_TYPES.SURCHARGE ? '+' : '−'}
                        {formatCurrency(adj.computedAmount)}
                      </Text>
                      {canManage && (
                        <Popconfirm
                          title={isEnglish ? 'Remove this adjustment?' : 'Gỡ khoản điều chỉnh này?'}
                          onConfirm={() => onRemoveAdjustment(row, adj.id)}
                        >
                          <Button size="small" type="text" danger icon={<DeleteOutlined />} />
                        </Popconfirm>
                      )}
                    </Space>
                  </div>
                ))}

                {/* 3. Các gói Top-Up đã gán */}
                {(row.topupItems || []).map((tp) => (
                  <div
                    key={tp.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '6px 10px',
                      borderRadius: 8,
                      backgroundColor: '#faf5ff',
                      fontSize: 13,
                      gap: 8,
                    }}
                  >
                    <span>
                      🛒{' '}
                      <strong>{isEnglish ? tp.titleEn || tp.titleVi : tp.titleVi}</strong> ×{' '}
                      {tp.quantity}
                    </span>
                    <Space size={6}>
                      <Text strong style={{ color: '#7e22ce', whiteSpace: 'nowrap' }}>
                        +{formatCurrency(tp.subtotal)}
                      </Text>
                      {canManage && (
                        <Popconfirm
                          title={isEnglish ? 'Remove this Top-Up item?' : 'Gỡ gói Top-Up này?'}
                          onConfirm={() => onRemoveTopUp(row, tp.id)}
                        >
                          <Button size="small" type="text" danger icon={<DeleteOutlined />} />
                        </Popconfirm>
                      )}
                    </Space>
                  </div>
                ))}

                {/* 4. Yêu cầu Top-Up đang chờ duyệt ngay trong Card */}
                {pendingReqs.map((req) => (
                  <div
                    key={req.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '8px 10px',
                      borderRadius: 8,
                      backgroundColor: '#eff6ff',
                      border: '1px solid #bfdbfe',
                      flexWrap: 'wrap',
                      gap: 8,
                    }}
                  >
                    <span style={{ fontSize: 13 }}>
                      🔔 {isEnglish ? 'Student Requested:' : 'HV đăng ký mua:'}{' '}
                      <strong>{isEnglish ? req.titleEn || req.titleVi : req.titleVi}</strong> (
                      {formatCurrency(req.unitPrice)})
                    </span>
                    {canManage && (
                      <Space size={6}>
                        <Button
                          size="small"
                          type="primary"
                          onClick={() => onResolveTopUpRequest(row, req.id, true)}
                          style={{ backgroundColor: '#16a34a', borderColor: '#16a34a' }}
                        >
                          {isEnglish ? 'Approve' : 'Duyệt cộng phí'}
                        </Button>
                        <Button
                          size="small"
                          danger
                          onClick={() => onResolveTopUpRequest(row, req.id, false)}
                        >
                          {isEnglish ? 'Decline' : 'Từ chối'}
                        </Button>
                      </Space>
                    )}
                  </div>
                ))}

                {/* 5. Tóm tắt chi tiết từng kỳ nợ trước nếu có */}
                {row.priorUnpaidDebt > 0 && (
                  <div
                    style={{
                      padding: '8px 10px',
                      borderRadius: 8,
                      backgroundColor: '#fef2f2',
                      border: '1px solid #fecaca',
                      color: '#b91c1c',
                      fontSize: 12,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 6,
                    }}
                  >
                    <div style={{ fontWeight: 700 }}>
                      ⚠️{' '}
                      {isEnglish
                        ? `Cumulative Prior Unpaid Debt: ${formatCurrency(row.priorUnpaidDebt)}`
                        : `Công nợ các kỳ trước cộng dồn chưa đóng: ${formatCurrency(row.priorUnpaidDebt)}`}
                    </div>
                    {(row.otherUnpaidPeriods || []).map((p) => (
                      <div
                        key={p.month}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: 6,
                        }}
                      >
                        <span>
                          • {isEnglish ? `Period ${p.month}` : `Kỳ ${p.month}`} (
                          {p.accrualType === 'CLASS_START'
                            ? isEnglish
                              ? `Class Start ${p.dueDate}`
                              : `Đầu lớp ${p.dueDate}`
                            : isEnglish
                            ? `Month Start ${p.dueDate}`
                            : `Đầu tháng ${p.dueDate}`}
                          ): <strong>{formatCurrency(p.remainingAmount)}</strong>
                        </span>
                        {onSelectMonth && (
                          <Button
                            size="small"
                            onClick={() => onSelectMonth(p.month)}
                            data-testid={`btn-jump-prior-month-${sid}-${p.month}`}
                          >
                            {isEnglish ? `Open ${p.month}` : `Mở kỳ ${p.month}`}
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* 6. Lịch sử kiểm toán gần nhất */}
                {(row.auditLogs || []).length > 0 && (
                  <div style={{ fontSize: 11, color: '#64748b', marginTop: 4 }}>
                    <Text strong style={{ fontSize: 11 }}>
                      🕒 {isEnglish ? 'Recent Audit Log:' : 'Lịch sử thao tác gần nhất:'}
                    </Text>
                    {(row.auditLogs || []).slice(0, 3).map((lg) => (
                      <div key={lg.id}>
                        • [{String(lg.timestamp || '').slice(0, 16).replace('T', ' ')}]{' '}
                        <strong>{lg.actorName}</strong>: {lg.reason}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </Card>
        );
      })}

      {/* Modal xác nhận lý do khi hoàn tác Đã Đóng -> Chưa Đóng */}
      <Modal
        open={Boolean(revertingBill)}
        onCancel={() => setRevertingBill(null)}
        onOk={() => {
          if (!revertReason.trim()) return;
          onTogglePaid(revertingBill, false, revertReason.trim());
          setRevertingBill(null);
        }}
        okButtonProps={{ danger: true, disabled: !revertReason.trim() }}
        title={
          isEnglish
            ? `Revert Tuition to Unpaid — ${revertingBill?.name || ''}`
            : `Chuyển Trạng Thái Về Chưa Đóng — ${revertingBill?.name || ''}`
        }
        okText={isEnglish ? 'Confirm Revert to Unpaid' : 'Xác Nhận Chuyển Về Chưa Đóng'}
        cancelText={isEnglish ? 'Cancel' : 'Hủy'}
      >
        <Text style={{ display: 'block', marginBottom: 8 }}>
          {isEnglish
            ? 'Please enter the reason for reverting this paid record (logged in Audit Trail):'
            : 'Vui lòng nhập lý do hoàn tác trạng thái đóng học phí (lưu vào Lịch sử kiểm toán):'}
        </Text>
        <Input.TextArea
          rows={2}
          value={revertReason}
          onChange={(e) => setRevertReason(e.target.value)}
          data-testid="input-revert-unpaid-reason"
          placeholder={
            isEnglish
              ? 'e.g. Accidental click on wrong student...'
              : 'VD: Tick nhầm học viên cùng tên, cần kiểm tra lại biên lai...'
          }
        />
      </Modal>
    </div>
  );
};
