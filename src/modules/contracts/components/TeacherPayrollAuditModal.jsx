import React from 'react';
import { Modal, Timeline, Tag, Typography, Space, Empty, Button } from 'antd';
import { HistoryOutlined, UserOutlined } from '@ant-design/icons';
import { formatCurrency } from '../../../shared/utils/formatter';
import { PAYROLL_AUDIT_ACTIONS, PAYROLL_STATUS_LABELS } from '../models/contracts.model';
import { useLanguage } from '../../../core/context/LanguageContext';
import { useIsMobile } from '../../../shared/hooks/useIsMobile';

const { Text } = Typography;

const ACTION_META = {
  [PAYROLL_AUDIT_ACTIONS.ADJUST_SLIP_ADD]: {
    vi: 'Thêm phiếu Tăng / Giảm lương',
    en: 'Added Adjustment Slip',
    color: 'purple',
  },
  [PAYROLL_AUDIT_ACTIONS.ADJUST_SLIP_REMOVE]: {
    vi: 'Xóa phiếu điều chỉnh lương',
    en: 'Removed Adjustment Slip',
    color: 'magenta',
  },
  [PAYROLL_AUDIT_ACTIONS.ADJUST_SALARY]: {
    vi: 'Điều chỉnh Thưởng / Khấu trừ',
    en: 'Salary Bonus / Deduction Adjusted',
    color: 'purple',
  },
  [PAYROLL_AUDIT_ACTIONS.ACADEMIC_REVIEW_SUBMIT]: {
    vi: 'Giáo vụ chốt rà soát & gửi Giám đốc',
    en: 'Academic Submitted to Director',
    color: 'gold',
  },
  [PAYROLL_AUDIT_ACTIONS.DIRECTOR_APPROVE]: {
    vi: 'Giám đốc phê duyệt',
    en: 'Director Approved',
    color: 'blue',
  },
  [PAYROLL_AUDIT_ACTIONS.DIRECTOR_RETURN]: {
    vi: 'Giám đốc trả lại Giáo vụ',
    en: 'Director Returned to Academic',
    color: 'red',
  },
  [PAYROLL_AUDIT_ACTIONS.ACCOUNTANT_DISBURSE]: {
    vi: 'Kế toán chốt chi lương',
    en: 'Accountant Disbursed',
    color: 'green',
  },
};

export const TeacherPayrollAuditModal = ({ open, payroll, onClose }) => {
  const { isEnglish } = useLanguage();
  const isMobile = useIsMobile();

  const logs = Array.isArray(payroll?.auditLogs) ? payroll.auditLogs : [];

  return (
    <Modal
      centered
      destroyOnClose
      width={isMobile ? 'calc(100vw - 24px)' : 620}
      open={open}
      onCancel={onClose}
      footer={[
        <Button key="close" type="primary" onClick={onClose}>
          {isEnglish ? 'Close' : 'Đóng'}
        </Button>,
      ]}
      title={
        <Space>
          <HistoryOutlined style={{ color: '#1890ff' }} />
          <span>
            {isEnglish
              ? `Payroll Audit Log — ${payroll?.teacherName || ''}`
              : `Lịch sử Thay đổi & Phê duyệt Lương — ${payroll?.teacherName || ''}`}
          </span>
        </Space>
      }
    >
      {payroll && (
        <div style={{ marginBottom: 14 }}>
          <Space wrap>
            <Tag color="blue">{payroll.id}</Tag>
            <Tag>{payroll.month}</Tag>
            <Tag color={PAYROLL_STATUS_LABELS[payroll.status]?.color || 'default'}>
              {isEnglish
                ? PAYROLL_STATUS_LABELS[payroll.status]?.textEn || payroll.status
                : PAYROLL_STATUS_LABELS[payroll.status]?.text || payroll.status}
            </Tag>
          </Space>
        </div>
      )}

      {logs.length === 0 ? (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={
            isEnglish
              ? 'No adjustments or approval logs recorded yet.'
              : 'Chưa có lịch sử điều chỉnh hoặc phê duyệt nào được ghi nhận.'
          }
        />
      ) : (
        <Timeline
          items={logs.map((entry) => {
            const meta = ACTION_META[entry.action] || {
              vi: entry.action,
              en: entry.action,
              color: 'gray',
            };
            const timeText = entry.timestamp
              ? new Date(entry.timestamp).toLocaleString('vi-VN')
              : '';
            const bonusChanged =
              Number(entry.previousBonus) !== Number(entry.newBonus);
            const deductionChanged =
              Number(entry.previousDeduction) !== Number(entry.newDeduction);

            return {
              key: entry.id,
              color: meta.color,
              children: (
                <div
                  style={{
                    background: '#fafafa',
                    border: '1px solid #f0f0f0',
                    borderRadius: 8,
                    padding: '8px 12px',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: 6,
                      marginBottom: 4,
                    }}
                  >
                    <Tag color={meta.color} style={{ margin: 0 }}>
                      {isEnglish ? meta.en : meta.vi}
                    </Tag>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      {timeText}
                    </Text>
                  </div>

                  <div style={{ fontSize: 13, marginBottom: 4 }}>
                    <Space size={6}>
                      <UserOutlined />
                      <Text strong>{entry.actorName}</Text>
                      <Tag style={{ margin: 0, fontSize: 11 }}>{entry.actorRole}</Tag>
                    </Space>
                  </div>

                  {(bonusChanged || deductionChanged) && (
                    <div style={{ fontSize: 12, marginBottom: 4 }}>
                      {bonusChanged && (
                        <div>
                          {isEnglish ? 'Bonus:' : 'Thưởng:'}{' '}
                          <Text delete type="secondary">
                            {formatCurrency(entry.previousBonus)}
                          </Text>{' '}
                          →{' '}
                          <Text strong type="success">
                            {formatCurrency(entry.newBonus)}
                          </Text>
                        </div>
                      )}
                      {deductionChanged && (
                        <div>
                          {isEnglish ? 'Deduction:' : 'Khấu trừ:'}{' '}
                          <Text delete type="secondary">
                            {formatCurrency(entry.previousDeduction)}
                          </Text>{' '}
                          →{' '}
                          <Text strong type="danger">
                            {formatCurrency(entry.newDeduction)}
                          </Text>
                        </div>
                      )}
                      <div>
                        {isEnglish ? 'Net Salary:' : 'Thực lĩnh:'}{' '}
                        <Text type="secondary">
                          {formatCurrency(entry.previousTotalSalary)}
                        </Text>{' '}
                        →{' '}
                        <Text strong style={{ color: '#722ed1' }}>
                          {formatCurrency(entry.newTotalSalary)}
                        </Text>
                      </div>
                    </div>
                  )}

                  {entry.reason && (
                    <div style={{ fontSize: 12, color: '#475569' }}>
                      <Text strong>{isEnglish ? 'Reason:' : 'Lý do:'}</Text> {entry.reason}
                    </div>
                  )}
                </div>
              ),
            };
          })}
        />
      )}
    </Modal>
  );
};

export default TeacherPayrollAuditModal;
