import React from 'react';
import { Modal, Button, Space, Typography, Tag } from 'antd';
import { PrinterOutlined } from '@ant-design/icons';
import { formatCurrency } from '../../../shared/utils/formatter';
import { useLanguage } from '../../../core/context/LanguageContext';
import { useIsMobile } from '../../../shared/hooks/useIsMobile';

const { Title, Text, Paragraph } = Typography;

export const PaySlipModal = ({ open, paySlip, onClose, onPrint }) => {
  const { isEnglish } = useLanguage();
  const isMobile = useIsMobile();

  return (
    <Modal
      width={isMobile ? 'calc(100vw - 24px)' : 540}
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

          <Paragraph>
            <Text strong>{isEnglish ? 'Pay Slip Code:' : 'Mã phiếu lương:'}</Text>{' '}
            {paySlip.id}
          </Paragraph>
          <Paragraph>
            <Text strong>{isEnglish ? 'Teacher Full Name:' : 'Họ và tên Giáo viên:'}</Text>{' '}
            {paySlip.teacherName}
          </Paragraph>
          <Paragraph>
            <Text strong>{isEnglish ? 'Completed Sessions:' : 'Tổng số buổi đã dạy:'}</Text>{' '}
            {paySlip.totalSessions} {isEnglish ? 'sessions' : 'buổi'}
          </Paragraph>

          {Array.isArray(paySlip.classBreakdown) && paySlip.classBreakdown.length > 0 && (
            <div style={{ marginBottom: 12 }}>
              <Text strong style={{ display: 'block', marginBottom: 6 }}>
                {isEnglish ? 'Sessions by Class:' : 'Chi tiết buổi dạy theo lớp:'}
              </Text>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {paySlip.classBreakdown.map((cb) => (
                  <Tag key={cb.classId} color="geekblue" style={{ margin: 0 }}>
                    {cb.classId} — {cb.className}: {cb.sessionsCount}{' '}
                    {isEnglish ? 'sessions' : 'buổi'}
                  </Tag>
                ))}
              </div>
            </div>
          )}

          <Paragraph>
            <Text strong>{isEnglish ? 'Rate Per Session:' : 'Đơn giá 1 buổi:'}</Text>{' '}
            {formatCurrency(paySlip.ratePerSession)}
          </Paragraph>
          <Paragraph>
            <Text strong>{isEnglish ? 'Teaching Salary:' : 'Lương theo số buổi:'}</Text>{' '}
            {formatCurrency(paySlip.totalSessions * paySlip.ratePerSession)}
          </Paragraph>
          <Paragraph>
            <Text strong>
              {isEnglish ? 'Performance Bonus / Allowance:' : 'Thưởng hiệu quả / Chuyên cần:'}
            </Text>{' '}
            <Text type="success">+{formatCurrency(paySlip.bonus || 0)}</Text>
          </Paragraph>
          <Paragraph>
            <Text strong>{isEnglish ? 'Deductions:' : 'Khấu trừ:'}</Text>{' '}
            <Text type="danger">-{formatCurrency(paySlip.deduction || 0)}</Text>
          </Paragraph>
          {paySlip.adjustmentReason && (
            <Paragraph>
              <Text strong>{isEnglish ? 'Adjustment Reason:' : 'Lý do điều chỉnh:'}</Text>{' '}
              <Text type="secondary">{paySlip.adjustmentReason}</Text>
            </Paragraph>
          )}
          {(paySlip.academicReviewedByName || paySlip.directorApprovedByName || paySlip.disbursedByName) && (
            <div style={{ fontSize: 12, color: '#64748b', marginBottom: 8 }}>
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
            <Title level={4} style={{ margin: 0, color: '#722ed1' }}>
              {isEnglish ? 'TOTAL NET PAYOUT:' : 'TỔNG THỰC LĨNH:'}{' '}
              {formatCurrency(paySlip.totalSalary)}
            </Title>
          </div>
        </div>
      )}
    </Modal>
  );
};

export default PaySlipModal;
