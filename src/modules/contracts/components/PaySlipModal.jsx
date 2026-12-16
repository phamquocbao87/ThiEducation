import React, { useMemo } from 'react';
import { Modal, Button, Space, Typography, Tag } from 'antd';
import { PrinterOutlined } from '@ant-design/icons';
import { formatCurrency } from '../../../shared/utils/formatter';
import { PayrollAggregationService } from '../services/PayrollAggregationService';
import { useLanguage } from '../../../core/context/LanguageContext';
import { useIsMobile } from '../../../shared/hooks/useIsMobile';

const { Title, Text, Paragraph } = Typography;

export const PaySlipModal = ({ open, paySlip, onClose, onPrint }) => {
  const { isEnglish } = useLanguage();
  const isMobile = useIsMobile();

  const classBreakdownData = useMemo(() => {
    if (!paySlip) return { classRows: [], generalAdjustments: null };
    if (Array.isArray(paySlip.classRows)) {
      return {
        classRows: paySlip.classRows,
        generalAdjustments: paySlip.generalAdjustments || null,
      };
    }
    return PayrollAggregationService.buildClassRowsForPayroll(
      paySlip,
      paySlip.availableClasses || []
    );
  }, [paySlip]);

  return (
    <Modal
      width={isMobile ? 'calc(100vw - 24px)' : 600}
      title={
        <Space>
          <PrinterOutlined />
          <Text strong>
            {isEnglish ? 'Detailed Native Teacher Pay Slip' : 'Phiếu Lương Chi Tiết Giáo Viên'}
          </Text>
        </Space>
      }
      open={open}
      onCancel={onClose}
      footer={[
        <Button key="print" type="primary" icon={<PrinterOutlined />} onClick={onPrint}>
          {isEnglish ? 'Print Pay Slip PDF' : 'In Phiếu Lương PDF'}
        </Button>,
        <Button key="close" onClick={onClose}>
          {isEnglish ? 'Close' : 'Đóng'}
        </Button>,
      ]}
    >
      {paySlip && (
        <div
          style={{
            background: '#fafafa',
            padding: isMobile ? 14 : 20,
            borderRadius: 8,
            border: '1px dashed #d9d9d9',
          }}
        >
          <Title level={4} style={{ textAlign: 'center', margin: 0, color: '#1890ff' }}>
            LAK EDUCATION SYSTEM (LAKEDUCATION.COM)
          </Title>
          <Text
            type="secondary"
            style={{ display: 'block', textAlign: 'center', marginBottom: 16 }}
          >
            {isEnglish
              ? `TEACHER SALARY PAY SLIP — ${paySlip.month}`
              : `PHIẾU LƯƠNG GIẢNG DẠY — THÁNG ${paySlip.month}`}
          </Text>

          <Paragraph style={{ marginBottom: 6 }}>
            <Text strong>{isEnglish ? 'Pay Slip Code:' : 'Mã phiếu lương:'}</Text> {paySlip.id}
          </Paragraph>
          <Paragraph style={{ marginBottom: 6 }}>
            <Text strong>{isEnglish ? 'Teacher Full Name:' : 'Họ và tên Giáo viên:'}</Text>{' '}
            {paySlip.teacherName}
          </Paragraph>
          <Paragraph style={{ marginBottom: 12 }}>
            <Text strong>{isEnglish ? 'Rate Per Session:' : 'Đơn giá 1 buổi:'}</Text>{' '}
            {formatCurrency(paySlip.ratePerSession)} •{' '}
            <Text strong>{isEnglish ? 'Total Sessions:' : 'Tổng số buổi:'}</Text>{' '}
            {paySlip.totalSessions} {isEnglish ? 'sessions' : 'buổi'}
          </Paragraph>

          {/* Bảng kê chi tiết theo từng lớp học (Buổi dạy + Thưởng chuyên cần + Khấu trừ từng lớp) */}
          {classBreakdownData.classRows.length > 0 && (
            <div
              style={{
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: 8,
                padding: 10,
                marginBottom: 12,
              }}
            >
              <Text strong style={{ display: 'block', marginBottom: 8, fontSize: 13 }}>
                {isEnglish
                  ? 'Breakdown by Class (Attendance Bonus & Deductions per Class):'
                  : 'Bảng kê chi tiết theo từng Lớp học (Thưởng chuyên cần & Trừ theo lớp):'}
              </Text>
              {classBreakdownData.classRows.map((cr, idx) => (
                <div
                  key={cr.key}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 6,
                    padding: '6px 0',
                    borderBottom:
                      idx < classBreakdownData.classRows.length - 1
                        ? '1px dashed #e2e8f0'
                        : 'none',
                  }}
                >
                  <div>
                    <Tag color="cyan" style={{ margin: '0 6px 0 0', fontWeight: 700 }}>
                      {cr.classId}
                    </Tag>
                    <Text style={{ fontSize: 12 }}>
                      {cr.sessionsCount} {isEnglish ? 'sess.' : 'buổi'} (
                      {formatCurrency(cr.teachingSalary)})
                    </Text>
                    {cr.classBonus > 0 && (
                      <Text type="success" style={{ fontSize: 12, marginLeft: 8 }}>
                        +{formatCurrency(cr.classBonus)}
                      </Text>
                    )}
                    {cr.classDeduction > 0 && (
                      <Text type="danger" style={{ fontSize: 12, marginLeft: 8 }}>
                        -{formatCurrency(cr.classDeduction)}
                      </Text>
                    )}
                  </div>
                  <Text strong style={{ color: '#722ed1', whiteSpace: 'nowrap' }}>
                    {formatCurrency(cr.classNetSalary)}
                  </Text>
                </div>
              ))}
            </div>
          )}

          <Paragraph style={{ marginBottom: 6 }}>
            <Text strong>{isEnglish ? 'Teaching Salary:' : 'Tổng lương buổi dạy:'}</Text>{' '}
            {formatCurrency(paySlip.totalSessions * paySlip.ratePerSession)}
          </Paragraph>
          <Paragraph style={{ marginBottom: 6 }}>
            <Text strong>
              {isEnglish ? 'Attendance Bonus / Allowance:' : 'Tổng thưởng chuyên cần / Cộng:'}
            </Text>{' '}
            <Text type="success">+{formatCurrency(paySlip.bonus || 0)}</Text>
          </Paragraph>
          <Paragraph style={{ marginBottom: 6 }}>
            <Text strong>{isEnglish ? 'Total Deductions:' : 'Tổng khấu trừ:'}</Text>{' '}
            <Text type="danger">-{formatCurrency(paySlip.deduction || 0)}</Text>
          </Paragraph>

          {(paySlip.academicReviewedByName ||
            paySlip.directorApprovedByName ||
            paySlip.disbursedByName) && (
            <div style={{ fontSize: 12, color: '#64748b', marginTop: 8, marginBottom: 8 }}>
              {paySlip.academicReviewedByName && (
                <div>
                  {isEnglish ? 'Academic Reviewed:' : 'Giáo vụ rà soát:'}{' '}
                  <Text strong>{paySlip.academicReviewedByName}</Text>
                </div>
              )}
              {paySlip.directorApprovedByName && (
                <div>
                  {isEnglish ? 'Director Approved:' : 'Giám đốc duyệt:'}{' '}
                  <Text strong>{paySlip.directorApprovedByName}</Text>
                </div>
              )}
              {paySlip.disbursedByName && (
                <div>
                  {isEnglish ? 'Accountant Disbursed:' : 'Kế toán chi lương:'}{' '}
                  <Text strong>{paySlip.disbursedByName}</Text>
                </div>
              )}
            </div>
          )}
          <div style={{ borderTop: '2px solid #1890ff', paddingTop: 12, marginTop: 12 }}>
            {paySlip.withholdingTaxRate ? (
              <>
                <Paragraph style={{ marginBottom: 6 }}>
                  <Text strong>
                    {paySlip.feeBasis === 'NET'
                      ? isEnglish
                        ? 'Grossed-Up Taxable Income (LAK Bears PIT):'
                        : 'Thu nhập tính thuế quy đổi Gross-up (LAK nộp thuế thay):'
                      : isEnglish
                        ? 'Gross Payout (Before PIT):'
                        : 'Tổng thù lao Gross (Trước thuế):'}
                  </Text>{' '}
                  {formatCurrency(paySlip.grossTaxableIncome ?? paySlip.totalSalary)}
                </Paragraph>
                <Paragraph style={{ marginBottom: 8 }}>
                  <Text strong>
                    {paySlip.feeBasis === 'NET'
                      ? isEnglish
                        ? `PIT Remitted by LAK (${paySlip.withholdingTaxRate}% • NET Basis):`
                        : `Thuế TNCN do LAK nộp thay (${paySlip.withholdingTaxRate}% • Cơ chế NET):`
                      : isEnglish
                        ? `PIT Withholding (${paySlip.withholdingTaxRate}% • GROSS Basis):`
                        : `Khấu trừ Thuế TNCN tại nguồn (${paySlip.withholdingTaxRate}% • Cơ chế GROSS):`}
                  </Text>{' '}
                  <Text type={paySlip.feeBasis === 'NET' ? 'warning' : 'danger'}>
                    {paySlip.feeBasis === 'NET' ? '+' : '-'}
                    {formatCurrency(paySlip.withholdingTaxAmount || 0)}
                  </Text>
                </Paragraph>
                <Title level={4} style={{ margin: 0, color: '#722ed1' }}>
                  {isEnglish ? 'TEACHER PAYOUT (BEFORE FOREIGN BANK FEES):' : 'THỰC LĨNH GIÁO VIÊN (TRƯỚC PHÍ NH NƯỚC NGOÀI):'}{' '}
                  {formatCurrency(paySlip.netAfterTaxPayout ?? paySlip.totalSalary)}
                </Title>
              </>
            ) : (
              <Title level={4} style={{ margin: 0, color: '#722ed1' }}>
                {isEnglish ? 'TOTAL PAYOUT (0% PIT / DTA):' : 'TỔNG THỰC LĨNH (0% TNCN / DTA):'}{' '}
                {formatCurrency(paySlip.netAfterTaxPayout ?? paySlip.totalSalary)}
              </Title>
            )}

            {(paySlip.bankSwiftCode || paySlip.bankAccountNo) && (
              <div
                style={{
                  marginTop: 10,
                  padding: '8px 10px',
                  background: '#eff6ff',
                  border: '1px solid #bfdbfe',
                  borderRadius: 6,
                  fontSize: 12,
                }}
              >
                <div style={{ fontWeight: 700, color: '#1d4ed8' }}>
                  {isEnglish
                    ? 'International Wire Transfer (SWIFT) Beneficiary:'
                    : 'Thông tin tài khoản nhận lương chuyển khoản quốc tế (SWIFT):'}
                </div>
                <div>
                  {paySlip.bankName || '—'} • SWIFT: <strong>{paySlip.bankSwiftCode || '—'}</strong>
                </div>
                <div>
                  {isEnglish ? 'Account:' : 'Số TK:'}{' '}
                  <strong>{paySlip.bankAccountNo || '—'}</strong> ({paySlip.bankAccountHolder || '—'})
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
};

export default PaySlipModal;
