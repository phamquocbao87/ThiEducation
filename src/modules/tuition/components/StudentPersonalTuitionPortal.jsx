import React, { useState } from 'react';
import {
  Card,
  Row,
  Col,
  Tag,
  Button,
  Typography,
  Space,
  Select,
  Modal,
  Input,
  InputNumber,
  Empty,
} from 'antd';
import {
  QrcodeOutlined,
  UploadOutlined,
  ShoppingCartOutlined,
  CheckCircleOutlined,
  PaperClipOutlined,
  ClockCircleOutlined,
} from '@ant-design/icons';
import {
  ADJUSTMENT_TYPES,
  TOPUP_REQUEST_STATUS,
  TUITION_STATUS,
  buildRecentMonthOptions,
  buildStandardBillId,
  getTopUpCategoryMeta,
  getTuitionStatusMeta,
} from '../models/tuition.model';
import { formatCurrency } from '../../../shared/utils/formatter';
import { useLanguage } from '../../../core/context/LanguageContext';
import { useIsMobile } from '../../../shared/hooks/useIsMobile';

const { Text, Title } = Typography;

export const StudentPersonalTuitionPortal = ({
  currentUser,
  selectedMonth,
  onChangeMonth,
  studentBill = null,
  catalogItems = [],
  saving = false,
  onOpenEvidenceModal,
  onRequestTopUp,
}) => {
  const { isEnglish } = useLanguage();
  const isMobile = useIsMobile();

  const [requestingItem, setRequestingItem] = useState(null);
  const [reqQty, setReqQty] = useState(1);
  const [reqNote, setReqNote] = useState('');

  const sid = currentUser?.code || currentUser?.id || 'STUDENT';
  const effectiveBill = studentBill || {
    id: buildStandardBillId(sid, selectedMonth),
    _isPersisted: false,
    studentId: currentUser?.id || sid,
    studentCode: sid,
    name: currentUser?.name || '',
    englishName: currentUser?.englishName || '',
    parentName: currentUser?.parentName || '',
    phone: currentUser?.parentPhone || currentUser?.phoneNumber || '',
    month: selectedMonth,
    dueDate: `${selectedMonth}-01`,
    classFeeItems: [],
    adjustmentSlips: [],
    topupItems: [],
    pendingTopupRequests: [],
    paymentEvidences: [],
    amountDue: 0,
    amountPaid: 0,
    remainingAmount: 0,
    priorUnpaidDebt: 0,
    totalOutstandingDebt: 0,
    tuitionStatus: TUITION_STATUS.UNPAID,
  };

  const statusMeta = getTuitionStatusMeta(effectiveBill.tuitionStatus, isEnglish);
  const monthOptions = buildRecentMonthOptions(selectedMonth, isEnglish);
  const pendingReqs = (effectiveBill.pendingTopupRequests || []).filter(
    (r) => r && r.status === TOPUP_REQUEST_STATUS.PENDING
  );

  const handleConfirmRequest = async () => {
    if (!requestingItem) return;
    await onRequestTopUp(effectiveBill, requestingItem, reqQty, reqNote);
    setRequestingItem(null);
    setReqQty(1);
    setReqNote('');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }} data-testid="student-tuition-portal">
      {/* Thanh chọn kỳ tháng */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: isMobile ? 'stretch' : 'center',
          flexDirection: isMobile ? 'column' : 'row',
          gap: 10,
        }}
      >
        <Space wrap size={8}>
          <Tag color="purple" style={{ margin: 0, fontWeight: 800, fontSize: 13 }}>
            {effectiveBill.studentCode}
          </Tag>
          <Text strong style={{ fontSize: 15 }}>
            {effectiveBill.name}
          </Text>
          <Tag color={statusMeta.color} style={{ margin: 0, fontWeight: 700 }}>
            {statusMeta.text}
          </Tag>
          {effectiveBill.receiptCode && (
            <Tag color="success" style={{ margin: 0, fontWeight: 600 }}>
              🧾 {effectiveBill.receiptCode}
            </Tag>
          )}
        </Space>

        <Select
          value={selectedMonth}
          onChange={onChangeMonth}
          options={monthOptions}
          data-testid="select-student-tuition-month"
          style={{ width: isMobile ? '100%' : 220, height: 40 }}
        />
      </div>

      {/* 1. HERO BANNER CÔNG NỢ CÁ NHÂN & NÚT THANH TOÁN VIETQR / TẢI MINH CHỨNG */}
      <Card
        bordered={false}
        data-testid="student-personal-debt-banner"
        style={{
          borderRadius: 14,
          background:
            effectiveBill.totalOutstandingDebt > 0
              ? 'linear-gradient(135deg, #fff7ed 0%, #faf5ff 100%)'
              : 'linear-gradient(135deg, #f0fdf4 0%, #ecfeff 100%)',
          border:
            effectiveBill.totalOutstandingDebt > 0
              ? '1.5px solid #fed7aa'
              : '1.5px solid #bbf7d0',
          boxShadow: '0 4px 14px rgba(15, 23, 42, 0.05)',
        }}
        styles={{ body: { padding: isMobile ? '14px' : '18px 22px' } }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: isMobile ? 'column' : 'row',
            justifyContent: 'space-between',
            alignItems: isMobile ? 'stretch' : 'center',
            gap: 16,
          }}
        >
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, minmax(150px, 1fr))',
              gap: 12,
              flex: 1,
            }}
          >
            <div
              style={{
                background: '#ffffff',
                borderRadius: 10,
                padding: '10px 14px',
                border: '1px solid #e2e8f0',
              }}
            >
              <Text type="secondary" style={{ fontSize: 12, display: 'block' }}>
                {isEnglish ? `Period ${effectiveBill.month} Due` : `Tổng Học Phí Kỳ ${effectiveBill.month}`}
              </Text>
              <Text strong style={{ fontSize: 18, color: '#7e22ce', whiteSpace: 'nowrap' }}>
                {formatCurrency(effectiveBill.amountDue)}
              </Text>
            </div>

            <div
              style={{
                background: '#ffffff',
                borderRadius: 10,
                padding: '10px 14px',
                border: '1px solid #e2e8f0',
              }}
            >
              <Text type="secondary" style={{ fontSize: 12, display: 'block' }}>
                {isEnglish ? 'Paid Amount' : 'Đã Đóng Xác Nhận'}
              </Text>
              <Text strong style={{ fontSize: 18, color: '#16a34a', whiteSpace: 'nowrap' }}>
                {formatCurrency(effectiveBill.amountPaid)}
              </Text>
            </div>

            <div
              style={{
                background: '#ffffff',
                borderRadius: 10,
                padding: '10px 14px',
                border:
                  effectiveBill.totalOutstandingDebt > 0
                    ? '1.5px solid #fca5a5'
                    : '1px solid #bbf7d0',
              }}
            >
              <Text type="secondary" style={{ fontSize: 12, display: 'block' }}>
                {isEnglish ? 'Remaining Tuition Balance' : 'Số Tiền Học Phí Còn Nợ'}
              </Text>
              <Text
                strong
                data-testid="student-personal-remaining-debt"
                style={{
                  fontSize: 20,
                  color: effectiveBill.totalOutstandingDebt > 0 ? '#dc2626' : '#16a34a',
                  whiteSpace: 'nowrap',
                }}
              >
                {formatCurrency(effectiveBill.totalOutstandingDebt)}
              </Text>
              {effectiveBill.priorUnpaidDebt > 0 && (
                <div style={{ fontSize: 11, color: '#b91c1c', marginTop: 2 }}>
                  ({isEnglish ? 'Includes prior debt:' : 'Gồm nợ kỳ trước:'}{' '}
                  <span style={{ whiteSpace: 'nowrap' }}>
                    {formatCurrency(effectiveBill.priorUnpaidDebt)}
                  </span>
                  )
                </div>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <Button
              type="primary"
              size="large"
              icon={
                effectiveBill.tuitionStatus === TUITION_STATUS.PAID ? (
                  <PaperClipOutlined />
                ) : (
                  <QrcodeOutlined />
                )
              }
              onClick={() => onOpenEvidenceModal(effectiveBill)}
              data-testid="btn-student-upload-evidence"
              style={{
                backgroundColor: '#7e22ce',
                borderColor: '#7e22ce',
                borderRadius: 10,
                minHeight: 44,
                fontWeight: 700,
                width: isMobile ? '100%' : 'auto',
                whiteSpace: 'nowrap',
              }}
            >
              {effectiveBill.tuitionStatus === TUITION_STATUS.PAID
                ? isEnglish
                  ? `View Receipts (${(effectiveBill.paymentEvidences || []).length})`
                  : `Xem Biên Lai CK (${(effectiveBill.paymentEvidences || []).length})`
                : isEnglish
                ? 'Pay via VietQR & Upload Receipt'
                : 'Quét VietQR & Tải Minh Chứng CK'}
            </Button>

            {effectiveBill.dueDate && (
              <Text type="secondary" style={{ fontSize: 11, textAlign: isMobile ? 'left' : 'right' }}>
                🗓️{' '}
                {effectiveBill.primaryAccrualType === 'CLASS_START'
                  ? isEnglish
                    ? 'Accrued at Class Start:'
                    : 'Tính nợ đầu lớp học:'
                  : isEnglish
                  ? 'Accrued on Month Start:'
                  : 'Tính nợ đầu tháng:'}{' '}
                <strong>{effectiveBill.dueDate}</strong>
              </Text>
            )}
          </div>
        </div>
      </Card>

      {/* 2. BẢNG KÊ CHI TIẾT TỪNG LỚP THAM GIA, ĐIỀU CHỈNH CÁ NHÂN (+/-) & TOP-UP ĐÃ GÁN */}
      <Card
        bordered={false}
        data-testid="student-itemized-breakdown"
        style={{ borderRadius: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}
        styles={{ body: { padding: isMobile ? '14px' : '16px 20px' } }}
      >
        <Title level={5} style={{ margin: '0 0 12px', color: '#0f172a' }}>
          📋{' '}
          {isEnglish
            ? `Itemized Tuition & Add-ons Statement (${effectiveBill.month})`
            : `Chi Tiết Các Khoản Học Phí Theo Lớp & Mua Kèm (Kỳ ${effectiveBill.month})`}
        </Title>

        {(effectiveBill.classFeeItems || []).length === 0 &&
        (effectiveBill.adjustmentSlips || []).length === 0 &&
        (effectiveBill.topupItems || []).length === 0 &&
        effectiveBill.priorUnpaidDebt === 0 &&
        pendingReqs.length === 0 ? (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={
              effectiveBill.isBeforeClassStartPeriod
                ? isEnglish
                  ? `No tuition accrued in ${effectiveBill.month} (Before class start date ${effectiveBill.earliestClassStartDate}).`
                  : `Kỳ ${effectiveBill.month} bằng 0 đ do trước ngày mở lớp học (${effectiveBill.earliestClassStartDate}).`
                : isEnglish
                ? 'No enrolled class fees or Top-Up charges in this period yet.'
                : 'Chưa phát sinh khoản học phí lớp hoặc gói mua kèm trong kỳ này.'
            }
          />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {/* Học phí theo từng Lớp học đang tham gia */}
            {(effectiveBill.classFeeItems || []).map((cls) => (
              <div
                key={cls.classId}
                data-testid={`student-bill-class-item-${cls.classId}`}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '10px 12px',
                  borderRadius: 10,
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  flexWrap: 'wrap',
                  gap: 8,
                }}
              >
                <div>
                  <Space size={6} wrap>
                    <Tag color="blue" style={{ margin: 0, fontWeight: 700 }}>
                      🏫 {cls.classId}
                    </Tag>
                    <Text strong>{cls.className}</Text>
                    <Tag color={cls.isAccrued === false ? 'default' : 'geekblue'} style={{ margin: 0, fontSize: 11 }}>
                      {cls.isAccrued === false
                        ? isEnglish
                          ? `⏳ Accrues on ${cls.accrualDate}`
                          : `⏳ Tính nợ ngày ${cls.accrualDate}`
                        : cls.accrualType === 'CLASS_START'
                        ? isEnglish
                          ? `Class Start: ${cls.accrualDate}`
                          : `Đầu lớp học: ${cls.accrualDate}`
                        : isEnglish
                        ? `Month Start: ${cls.accrualDate}`
                        : `Đầu tháng: ${cls.accrualDate}`}
                    </Tag>
                  </Space>
                  {cls.schedule && (
                    <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                      🗓️ {cls.schedule}
                      {cls.feeNote ? ` • ${cls.feeNote}` : ''}
                    </div>
                  )}
                </div>
                <Text strong style={{ fontSize: 15, color: '#0f172a', whiteSpace: 'nowrap' }}>
                  {formatCurrency(cls.feePerMonth)}
                  <span style={{ fontSize: 11, color: '#64748b', fontWeight: 400 }}>
                    {isEnglish ? '/mo' : '/tháng'}
                  </span>
                </Text>
              </div>
            ))}

            {/* Nợ tồn lũy kế từ các kỳ trước chưa đóng (nếu có) */}
            {(effectiveBill.otherUnpaidPeriods || []).map((p) => (
              <div
                key={p.month}
                data-testid={`student-prior-period-${p.month}`}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '10px 12px',
                  borderRadius: 10,
                  backgroundColor: '#fef2f2',
                  border: '1px solid #fecaca',
                  flexWrap: 'wrap',
                  gap: 8,
                }}
              >
                <Space size={6} wrap>
                  <Tag color="error" style={{ margin: 0, fontWeight: 700 }}>
                    ⚠️ {isEnglish ? `Unpaid Period ${p.month}` : `Nợ kỳ trước ${p.month}`}
                  </Tag>
                  <Text style={{ fontSize: 13 }}>
                    {p.accrualType === 'CLASS_START'
                      ? isEnglish
                        ? `Accrued at Class Start (${p.dueDate})`
                        : `Phát sinh đầu lớp học (${p.dueDate})`
                      : isEnglish
                      ? `Accrued on Month Start (${p.dueDate})`
                      : `Phát sinh đầu tháng (${p.dueDate})`}
                  </Text>
                </Space>
                <Space size={8}>
                  <Text strong style={{ fontSize: 15, color: '#dc2626', whiteSpace: 'nowrap' }}>
                    {formatCurrency(p.remainingAmount)}
                  </Text>
                  <Button size="small" onClick={() => onChangeMonth(p.month)}>
                    {isEnglish ? `View ${p.month}` : `Xem kỳ ${p.month}`}
                  </Button>
                </Space>
              </div>
            ))}

            {/* Các khoản Điều chỉnh Học phí Cá nhân (+/-) do Giáo vụ áp dụng */}
            {(effectiveBill.adjustmentSlips || []).map((adj) => (
              <div
                key={adj.id}
                data-testid={`student-bill-adjustment-${adj.id}`}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '10px 12px',
                  borderRadius: 10,
                  backgroundColor:
                    adj.type === ADJUSTMENT_TYPES.SURCHARGE ? '#fff7ed' : '#f0fdf4',
                  border: `1px solid ${
                    adj.type === ADJUSTMENT_TYPES.SURCHARGE ? '#fed7aa' : '#bbf7d0'
                  }`,
                  flexWrap: 'wrap',
                  gap: 8,
                }}
              >
                <div>
                  <Tag
                    color={adj.type === ADJUSTMENT_TYPES.SURCHARGE ? 'volcano' : 'green'}
                    style={{ fontWeight: 700 }}
                  >
                    {adj.type === ADJUSTMENT_TYPES.SURCHARGE
                      ? isEnglish
                        ? '+ Surcharge'
                        : '+ Phụ thu'
                      : isEnglish
                      ? '− Tuition Discount'
                      : '− Ưu đãi / Giảm học phí'}
                  </Tag>
                  <Text strong>{adj.reason}</Text>
                </div>
                <Text
                  strong
                  style={{
                    fontSize: 15,
                    color: adj.type === ADJUSTMENT_TYPES.SURCHARGE ? '#ea580c' : '#16a34a',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {adj.type === ADJUSTMENT_TYPES.SURCHARGE ? '+' : '−'}
                  {formatCurrency(adj.computedAmount)}
                </Text>
              </div>
            ))}

            {/* Các khoản Mua Gói Top-Up (IXL / Sách / Khác) đã cộng vào hóa đơn */}
            {(effectiveBill.topupItems || []).map((tp) => (
              <div
                key={tp.id}
                data-testid={`student-bill-topup-${tp.id}`}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '10px 12px',
                  borderRadius: 10,
                  backgroundColor: '#faf5ff',
                  border: '1px solid #e9d5ff',
                  flexWrap: 'wrap',
                  gap: 8,
                }}
              >
                <div>
                  <Tag color="purple" style={{ fontWeight: 700 }}>
                    🛒 Top-Up
                  </Tag>
                  <Text strong>
                    {isEnglish ? tp.titleEn || tp.titleVi : tp.titleVi} × {tp.quantity}
                  </Text>
                </div>
                <Text strong style={{ fontSize: 15, color: '#7e22ce', whiteSpace: 'nowrap' }}>
                  +{formatCurrency(tp.subtotal)}
                </Text>
              </div>
            ))}

            {/* Các yêu cầu mua Top-Up đang chờ Giáo vụ duyệt */}
            {pendingReqs.map((req) => (
              <div
                key={req.id}
                data-testid={`student-pending-topup-${req.id}`}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '10px 12px',
                  borderRadius: 10,
                  backgroundColor: '#eff6ff',
                  border: '1px dashed #93c5fd',
                  flexWrap: 'wrap',
                  gap: 8,
                }}
              >
                <Space size={6} wrap>
                  <Tag color="processing" icon={<ClockCircleOutlined />} style={{ margin: 0 }}>
                    {isEnglish ? 'Pending Academic Approval' : 'Chờ Giáo Vụ Duyệt'}
                  </Tag>
                  <Text strong>
                    {isEnglish ? req.titleEn || req.titleVi : req.titleVi} × {req.quantity || 1}
                  </Text>
                </Space>
                <Text type="secondary" style={{ whiteSpace: 'nowrap' }}>
                  ({formatCurrency((Number(req.unitPrice) || 0) * (Number(req.quantity) || 1))})
                </Text>
              </div>
            ))}

            {/* Minh chứng chuyển khoản đã tải lên */}
            {(effectiveBill.paymentEvidences || []).length > 0 && (
              <div
                style={{
                  marginTop: 4,
                  padding: '10px 12px',
                  borderRadius: 10,
                  backgroundColor: '#ecfeff',
                  border: '1px solid #a5f3fc',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 8,
                }}
              >
                <Text strong style={{ color: '#0e7490', fontSize: 13 }}>
                  📎{' '}
                  {isEnglish
                    ? `You have uploaded ${effectiveBill.paymentEvidences.length} transfer receipt(s).`
                    : `Đã tải lên ${effectiveBill.paymentEvidences.length} minh chứng chuyển khoản.`}
                </Text>
                <Button
                  size="small"
                  icon={<UploadOutlined />}
                  onClick={() => onOpenEvidenceModal(effectiveBill)}
                >
                  {isEnglish ? 'View / Upload More' : 'Xem / Tải thêm ảnh CK'}
                </Button>
              </div>
            )}
          </div>
        )}
      </Card>

      {/* 3. CỬA HÀNG ĐĂNG KÝ MUA TÀI KHOẢN IXL, RAZ-KIDS, SÁCH IN & DỊCH VỤ TOP-UP */}
      <Card
        bordered={false}
        data-testid="student-topup-store"
        style={{ borderRadius: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}
        styles={{ body: { padding: isMobile ? '14px' : '16px 20px' } }}
      >
        <div style={{ marginBottom: 14 }}>
          <Title level={5} style={{ margin: 0, color: '#3b0764' }}>
            🛒{' '}
            {isEnglish
              ? 'Learning Accounts & Top-Up Store (IXL, Raz-Kids, Wonders Books...)'
              : 'Đăng Ký Mua Tài Khoản Học Tập & Học Liệu (IXL, Raz-Kids, Sách Wonders...)'}
          </Title>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {isEnglish
              ? 'Select any learning account or textbook below. Once approved by Academic Affairs, it will be included in your tuition bill.'
              : 'Chọn gói tài khoản hoặc học liệu con cần mua thêm. Giáo vụ sẽ xác nhận cấp tài khoản và cộng gộp vào học phí kỳ này.'}
          </Text>
        </div>

        <Row gutter={[16, 16]}>
          {(catalogItems || []).map((item) => {
            const catMeta = getTopUpCategoryMeta(item.category, isEnglish);
            const alreadyPending = pendingReqs.some((r) => r.addonId === item.id);
            const alreadyPurchased = (effectiveBill.topupItems || []).some(
              (t) => t.addonId === item.id
            );

            return (
              <Col xs={24} sm={12} lg={8} key={item.id}>
                <Card
                  bordered={false}
                  data-testid={`student-store-item-${item.id}`}
                  style={{
                    borderRadius: 12,
                    border: '1px solid #e9d5ff',
                    height: '100%',
                    backgroundColor: '#ffffff',
                  }}
                  styles={{
                    body: {
                      padding: 16,
                      display: 'flex',
                      flexDirection: 'column',
                      height: '100%',
                      gap: 8,
                    },
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                    <Tag color={catMeta.color} style={{ margin: 0, fontWeight: 700 }}>
                      {catMeta.icon} {catMeta.label}
                    </Tag>
                    {alreadyPurchased && (
                      <Tag color="success" icon={<CheckCircleOutlined />} style={{ margin: 0 }}>
                        {isEnglish ? 'Added' : 'Đã mua'}
                      </Tag>
                    )}
                  </div>

                  <Text strong style={{ fontSize: 15, color: '#0f172a' }}>
                    {isEnglish ? item.titleEn || item.titleVi : item.titleVi}
                  </Text>

                  <Text type="secondary" style={{ fontSize: 12, flex: 1 }}>
                    {isEnglish
                      ? item.descriptionEn || item.descriptionVi || ''
                      : item.descriptionVi || ''}
                  </Text>

                  <div
                    style={{
                      marginTop: 'auto',
                      paddingTop: 10,
                      borderTop: '1px dashed #e2e8f0',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <div style={{ whiteSpace: 'nowrap' }}>
                      <Text strong style={{ fontSize: 16, color: '#7e22ce', whiteSpace: 'nowrap' }}>
                        {formatCurrency(item.unitPrice)}
                      </Text>
                      <Text type="secondary" style={{ fontSize: 11, marginLeft: 4, whiteSpace: 'nowrap' }}>
                        / {isEnglish ? item.unitLabelEn || 'pkg' : item.unitLabelVi || 'gói'}
                      </Text>
                    </div>

                    <Button
                      type={alreadyPending ? 'default' : 'primary'}
                      disabled={alreadyPending}
                      icon={<ShoppingCartOutlined />}
                      onClick={() => {
                        setRequestingItem(item);
                        setReqQty(1);
                        setReqNote('');
                      }}
                      data-testid={`btn-student-request-topup-${item.id}`}
                      style={{
                        borderRadius: 8,
                        minHeight: 40,
                        backgroundColor: alreadyPending ? undefined : '#7e22ce',
                        borderColor: alreadyPending ? undefined : '#7e22ce',
                        fontWeight: 700,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {alreadyPending
                        ? isEnglish
                          ? 'Pending Approval'
                          : 'Đang Chờ Duyệt'
                        : isEnglish
                        ? 'Request to Buy'
                        : 'Đăng Ký Mua'}
                    </Button>
                  </div>
                </Card>
              </Col>
            );
          })}
        </Row>
      </Card>

      {/* Modal xác nhận gửi yêu cầu mua gói Top-Up */}
      <Modal
        open={Boolean(requestingItem)}
        onCancel={() => setRequestingItem(null)}
        onOk={handleConfirmRequest}
        confirmLoading={saving}
        width={isMobile ? 'calc(100vw - 24px)' : 480}
        title={
          isEnglish
            ? `Request Top-Up: ${requestingItem?.titleEn || requestingItem?.titleVi || ''}`
            : `Đăng Ký Mua Gói: ${requestingItem?.titleVi || ''}`
        }
        okText={isEnglish ? 'Submit Purchase Request' : 'Gửi Yêu Cầu Mua'}
        cancelText={isEnglish ? 'Cancel' : 'Hủy'}
        okButtonProps={{ style: { backgroundColor: '#7e22ce', borderColor: '#7e22ce' } }}
      >
        {requestingItem && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 10 }}>
            <div
              style={{
                padding: '10px 12px',
                borderRadius: 8,
                backgroundColor: '#faf5ff',
                border: '1px solid #e9d5ff',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <Text strong>
                {isEnglish ? 'Unit Price:' : 'Đơn giá niêm yết:'}{' '}
                <span style={{ color: '#7e22ce', whiteSpace: 'nowrap' }}>
                  {formatCurrency(requestingItem.unitPrice)}
                </span>
              </Text>
              <Space>
                <Text style={{ fontSize: 12 }}>{isEnglish ? 'Qty:' : 'Số lượng:'}</Text>
                <InputNumber
                  min={1}
                  max={10}
                  value={reqQty}
                  onChange={(v) => setReqQty(Math.max(1, Number(v) || 1))}
                  style={{ width: 68 }}
                />
              </Space>
            </div>

            <Input.TextArea
              rows={2}
              value={reqNote}
              onChange={(e) => setReqNote(e.target.value)}
              data-testid="input-student-topup-note"
              placeholder={
                isEnglish
                  ? 'Optional note for Academic Affairs (e.g. Grade 3 IXL account)...'
                  : 'Ghi chú thêm cho Giáo vụ (VD: Đăng ký IXL cấp độ Grade 3 cho bé)...'
              }
            />
          </div>
        )}
      </Modal>
    </div>
  );
};
