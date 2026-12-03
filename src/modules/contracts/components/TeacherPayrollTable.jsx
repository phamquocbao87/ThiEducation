import React, { useMemo } from 'react';
import { Table, Tag, Button, Space, Typography, Empty, Card, Popconfirm, Segmented, Badge } from 'antd';
import {
  CheckOutlined,
  DollarOutlined,
  SendOutlined,
  PrinterOutlined,
  EditOutlined,
  HistoryOutlined,
  RollbackOutlined,
} from '@ant-design/icons';
import { formatCurrency } from '../../../shared/utils/formatter';
import { PAYROLL_STATUS, PAYROLL_STATUS_LABELS } from '../models/contracts.model';
import { useLanguage } from '../../../core/context/LanguageContext';
import { useIsMobile } from '../../../shared/hooks/useIsMobile';

const { Text } = Typography;

export const TeacherPayrollTable = ({
  payrolls,
  statusFilter = 'ALL',
  statusCounts = {},
  onStatusFilterChange,
  canReviewAcademic,
  canApprove,
  canDisburse,
  onOpenAdjust,
  onOpenAuditLog,
  onLockPayroll,
  onApprove,
  onReturnToAcademic,
  onDisburse,
  onShowPaySlip,
}) => {
  const { isEnglish, language, t } = useLanguage();
  const isMobile = useIsMobile();

  const renderStatusTag = (status) => {
    const meta = PAYROLL_STATUS_LABELS[status] || { text: status, textEn: status, color: 'default' };
    return (
      <Tag color={meta.color} style={{ margin: 0, whiteSpace: 'nowrap' }}>
        {isEnglish ? meta.textEn : meta.text}
      </Tag>
    );
  };

  const renderWorkflowSubtext = (record) => {
    if (record.status === PAYROLL_STATUS.DRAFT_AUTO) {
      return (
        <Text type="warning" style={{ fontSize: 11, display: 'block', marginTop: 2 }}>
          {isEnglish ? 'Not yet reviewed by Academic' : 'Chưa được Giáo vụ rà soát'}
        </Text>
      );
    }
    if (record.status === PAYROLL_STATUS.REVIEWING) {
      return (
        <Text style={{ fontSize: 11, color: '#08979c', display: 'block', marginTop: 2 }}>
          {isEnglish
            ? 'Academic adjusting • Not sent to Director'
            : 'GV đang cập nhật • Chưa gửi GĐ'}
        </Text>
      );
    }
    if (record.status === PAYROLL_STATUS.PENDING && record.academicReviewedByName) {
      return (
        <Text type="secondary" style={{ fontSize: 11, display: 'block', marginTop: 2 }}>
          {isEnglish
            ? `Reviewed by ${record.academicReviewedByName}`
            : `GV rà soát: ${record.academicReviewedByName}`}
        </Text>
      );
    }
    if (record.status === PAYROLL_STATUS.APPROVED && record.directorApprovedByName) {
      return (
        <Text type="secondary" style={{ fontSize: 11, display: 'block', marginTop: 2 }}>
          {isEnglish
            ? `Approved by ${record.directorApprovedByName}`
            : `GĐ duyệt: ${record.directorApprovedByName}`}
        </Text>
      );
    }
    if (record.status === PAYROLL_STATUS.PAID && record.disbursedByName) {
      return (
        <Text type="success" style={{ fontSize: 11, display: 'block', marginTop: 2 }}>
          {isEnglish
            ? `Paid by ${record.disbursedByName}`
            : `KT chi: ${record.disbursedByName}`}
        </Text>
      );
    }
    return null;
  };

  const renderActions = (record, fullWidth = false) => {
    const canEditAdjustment =
      canReviewAcademic &&
      [PAYROLL_STATUS.DRAFT_AUTO, PAYROLL_STATUS.REVIEWING, PAYROLL_STATUS.PENDING].includes(
        record.status
      );
    const canSubmitToDirector =
      canReviewAcademic &&
      [PAYROLL_STATUS.DRAFT_AUTO, PAYROLL_STATUS.REVIEWING].includes(record.status);
    const logCount = Array.isArray(record.auditLogs) ? record.auditLogs.length : 0;

    return (
      <Space wrap size={[6, 6]} style={fullWidth ? { width: '100%' } : { maxWidth: 260 }}>
        {canEditAdjustment && (
          <Button
            size={fullWidth ? 'middle' : 'small'}
            icon={<EditOutlined />}
            onClick={() => onOpenAdjust?.(record)}
            style={{ minHeight: fullWidth ? 40 : undefined, borderRadius: 6 }}
            data-testid={`btn-adjust-${record.id}`}
          >
            {isEnglish ? 'Bonus / Deduct' : 'Thưởng / Trừ'}
          </Button>
        )}

        {canSubmitToDirector && (
          <Button
            size={fullWidth ? 'middle' : 'small'}
            type="primary"
            icon={<SendOutlined />}
            onClick={() => onLockPayroll?.(record)}
            style={{
              background: '#722ed1',
              borderColor: '#722ed1',
              minHeight: fullWidth ? 40 : undefined,
              borderRadius: 6,
            }}
            data-testid={`btn-submit-review-${record.id}`}
          >
            {isEnglish ? 'Submit to Director' : 'Chốt gửi GĐ'}
          </Button>
        )}

        {canApprove && record.status === PAYROLL_STATUS.PENDING && (
          <>
            <Button
              size={fullWidth ? 'middle' : 'small'}
              type="primary"
              icon={<CheckOutlined />}
              onClick={() => onApprove?.(record)}
              style={{ minHeight: fullWidth ? 40 : undefined, borderRadius: 6 }}
              data-testid={`btn-director-approve-${record.id}`}
            >
              {isEnglish ? 'Director Approve' : 'GĐ Duyệt'}
            </Button>
            <Popconfirm
              title={
                isEnglish
                  ? 'Return this payroll to Academic for re-review?'
                  : 'Trả phiếu lương về Giáo vụ rà soát lại?'
              }
              onConfirm={() => onReturnToAcademic?.(record)}
              okText={isEnglish ? 'Return' : 'Trả lại'}
              cancelText={isEnglish ? 'Cancel' : 'Hủy'}
            >
              <Button
                size={fullWidth ? 'middle' : 'small'}
                danger
                icon={<RollbackOutlined />}
                style={{ minHeight: fullWidth ? 40 : undefined, borderRadius: 6 }}
                data-testid={`btn-director-return-${record.id}`}
              >
                {isEnglish ? 'Return' : 'Trả lại GV'}
              </Button>
            </Popconfirm>
          </>
        )}

        {canDisburse && record.status === PAYROLL_STATUS.APPROVED && (
          <Popconfirm
            title={
              isEnglish
                ? `Confirm final salary disbursement for ${record.teacherName}?`
                : `Xác nhận Kế toán đã chi lương cho ${record.teacherName}?`
            }
            onConfirm={() => onDisburse?.(record)}
            okText={isEnglish ? 'Confirm Paid' : 'Xác nhận đã chi'}
            cancelText={isEnglish ? 'Cancel' : 'Hủy'}
          >
            <Button
              size={fullWidth ? 'middle' : 'small'}
              type="primary"
              style={{
                background: '#52c41a',
                borderColor: '#52c41a',
                minHeight: fullWidth ? 40 : undefined,
                borderRadius: 6,
              }}
              icon={<DollarOutlined />}
              data-testid={`btn-accountant-disburse-${record.id}`}
            >
              {isEnglish ? 'Mark Paid' : 'Tick Chi lương'}
            </Button>
          </Popconfirm>
        )}

        <Badge count={logCount} size="small" offset={[-4, 2]}>
          <Button
            size={fullWidth ? 'middle' : 'small'}
            icon={<HistoryOutlined />}
            onClick={() => onOpenAuditLog?.(record)}
            style={{ minHeight: fullWidth ? 40 : undefined, borderRadius: 6 }}
            data-testid={`btn-audit-log-${record.id}`}
          >
            {isEnglish ? 'Log' : 'Lịch sử'}
          </Button>
        </Badge>

        <Button
          size={fullWidth ? 'middle' : 'small'}
          icon={<PrinterOutlined />}
          onClick={() => onShowPaySlip(record)}
          style={{ minHeight: fullWidth ? 40 : undefined, borderRadius: 6 }}
        >
          {t('contracts.table.btnPaySlip')}
        </Button>
      </Space>
    );
  };

  const filterBar = onStatusFilterChange && (
    <div style={{ marginBottom: 12, overflowX: 'auto' }}>
      <Segmented
        value={statusFilter}
        onChange={onStatusFilterChange}
        options={[
          {
            value: 'ALL',
            label: `${isEnglish ? 'All' : 'Tất cả'} (${statusCounts.ALL ?? payrolls.length})`,
          },
          {
            value: PAYROLL_STATUS.DRAFT_AUTO,
            label: `${isEnglish ? 'Unreviewed' : 'Chưa GV rà soát'} (${statusCounts[PAYROLL_STATUS.DRAFT_AUTO] ?? 0})`,
          },
          {
            value: PAYROLL_STATUS.REVIEWING,
            label: `${isEnglish ? 'Reviewing' : 'GV đang rà soát'} (${statusCounts[PAYROLL_STATUS.REVIEWING] ?? 0})`,
          },
          {
            value: PAYROLL_STATUS.PENDING,
            label: `${isEnglish ? 'Pending Director' : 'Chờ GĐ duyệt'} (${statusCounts[PAYROLL_STATUS.PENDING] ?? 0})`,
          },
          {
            value: PAYROLL_STATUS.APPROVED,
            label: `${isEnglish ? 'Pending Payment' : 'Chờ KT chi'} (${statusCounts[PAYROLL_STATUS.APPROVED] ?? 0})`,
          },
          {
            value: PAYROLL_STATUS.PAID,
            label: `${isEnglish ? 'Paid' : 'Đã chi'} (${statusCounts[PAYROLL_STATUS.PAID] ?? 0})`,
          },
        ]}
      />
    </div>
  );

  const columns = useMemo(
    () => [
      {
        title: isEnglish ? 'Teacher & Classes' : 'Giáo viên & Lớp dạy',
        dataIndex: 'teacherName',
        key: 'teacherName',
        render: (v, r) => (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <Text strong style={{ fontSize: 14 }}>{v}</Text>
              <Tag color="blue" style={{ margin: 0 }}>{r.month}</Tag>
            </div>
            <Text type="secondary" style={{ fontSize: 11, display: 'block', marginTop: 2 }}>
              {r.id}
              {r.isComputedPreview
                ? ` • ${isEnglish ? 'Live from evaluations' : 'Tổng hợp từ buổi dạy'}`
                : ''}
            </Text>
            {Array.isArray(r.classBreakdown) && r.classBreakdown.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
                {r.classBreakdown.map((cb) => (
                  <Tag key={cb.classId} style={{ margin: 0, fontSize: 11 }}>
                    {cb.classId}: {cb.sessionsCount} {isEnglish ? 'sess.' : 'buổi'}
                  </Tag>
                ))}
              </div>
            )}
          </div>
        ),
      },
      {
        title: isEnglish ? 'Sessions & Rate' : 'Số buổi & Đơn giá',
        dataIndex: 'totalSessions',
        key: 'totalSessions',
        render: (v, r) => (
          <div>
            <Tag color="geekblue" style={{ whiteSpace: 'nowrap', margin: 0 }}>
              {v} {t('contracts.table.unitSessions')}
            </Tag>
            <div style={{ fontSize: 12, color: '#64748b', marginTop: 4, whiteSpace: 'nowrap' }}>
              × {formatCurrency(r.ratePerSession)}
            </div>
          </div>
        ),
      },
      {
        title: isEnglish ? 'Bonus / Deduct & Net' : 'Thưởng / Trừ & Thực lĩnh',
        dataIndex: 'totalSalary',
        key: 'totalSalary',
        render: (v, r) => (
          <div>
            <Text style={{ fontSize: 15, fontWeight: 'bold', color: '#722ed1', whiteSpace: 'nowrap' }}>
              {formatCurrency(v)}
            </Text>
            {(Number(r.bonus) > 0 || Number(r.deduction) > 0 || (Array.isArray(r.adjustmentSlips) && r.adjustmentSlips.length > 0)) && (
              <div style={{ fontSize: 11, marginTop: 2 }}>
                {Array.isArray(r.adjustmentSlips) && r.adjustmentSlips.length > 0 && (
                  <Tag color="purple" style={{ margin: '0 6px 2px 0', fontSize: 10 }}>
                    {r.adjustmentSlips.length} {isEnglish ? 'slips' : 'phiếu'}
                  </Tag>
                )}
                {Number(r.bonus) > 0 && (
                  <Text type="success" style={{ marginRight: 6 }}>
                    +{formatCurrency(r.bonus)}
                  </Text>
                )}
                {Number(r.deduction) > 0 && (
                  <Text type="danger">-{formatCurrency(r.deduction)}</Text>
                )}
              </div>
            )}
            {r.adjustmentReason && (
              <Text
                type="secondary"
                style={{ fontSize: 11, display: 'block', maxWidth: 190 }}
                ellipsis={{ tooltip: r.adjustmentReason }}
              >
                {r.adjustmentReason}
              </Text>
            )}
          </div>
        ),
      },
      {
        title: t('contracts.table.colStatus'),
        dataIndex: 'status',
        key: 'status',
        render: (status, r) => (
          <div>
            {renderStatusTag(status)}
            {renderWorkflowSubtext(r)}
          </div>
        ),
      },
      {
        title: t('contracts.table.colActions'),
        key: 'action',
        render: (_, record) => renderActions(record, false),
      },
    ],
    [isEnglish, language, t, canReviewAcademic, canApprove, canDisburse]
  );

  if (isMobile) {
    return (
      <div>
        {filterBar}
        {!payrolls || payrolls.length === 0 ? (
          <Empty
            description={t('contracts.table.emptyPayrolls')}
            image={Empty.PRESENTED_IMAGE_SIMPLE}
          />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }} data-testid="teacher-payroll-mobile-list">
            {payrolls.map((record) => (
              <Card
                key={record.id}
                size="small"
                style={{ borderRadius: 10, border: '1px solid #e2e8f0' }}
                styles={{ body: { padding: 14 } }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, marginBottom: 8 }}>
                  <div style={{ minWidth: 0 }}>
                    <Text strong style={{ fontSize: 15, display: 'block' }}>{record.teacherName}</Text>
                    <Text type="secondary" style={{ fontSize: 12 }}>{record.id} • {record.month}</Text>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    {renderStatusTag(record.status)}
                    {renderWorkflowSubtext(record)}
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <Tag color="geekblue" style={{ margin: 0 }}>
                    {record.totalSessions} {t('contracts.table.unitSessions')} × {formatCurrency(record.ratePerSession)}
                  </Tag>
                  <div style={{ textAlign: 'right' }}>
                    <Text strong style={{ fontSize: 16, color: '#722ed1', whiteSpace: 'nowrap', display: 'block' }}>
                      {formatCurrency(record.totalSalary)}
                    </Text>
                    {(Number(record.bonus) > 0 || Number(record.deduction) > 0) && (
                      <div style={{ fontSize: 11 }}>
                        {Number(record.bonus) > 0 && (
                          <Text type="success" style={{ marginRight: 6 }}>+{formatCurrency(record.bonus)}</Text>
                        )}
                        {Number(record.deduction) > 0 && (
                          <Text type="danger">-{formatCurrency(record.deduction)}</Text>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {record.adjustmentReason && (
                  <Text type="secondary" style={{ fontSize: 11, display: 'block', marginBottom: 8 }}>
                    {isEnglish ? 'Reason:' : 'Lý do:'} {record.adjustmentReason}
                  </Text>
                )}

                {Array.isArray(record.classBreakdown) && record.classBreakdown.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 10 }}>
                    {record.classBreakdown.map((cb) => (
                      <Tag key={cb.classId} style={{ margin: 0, fontSize: 11 }}>
                        {cb.classId}: {cb.sessionsCount} {isEnglish ? 'sess.' : 'buổi'}
                      </Tag>
                    ))}
                  </div>
                )}

                {renderActions(record, true)}
              </Card>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      {filterBar}
      <Table
        size="middle"
        columns={columns}
        dataSource={payrolls}
        rowKey="id"
        scroll={{ x: 'max-content' }}
        pagination={{ pageSize: 8 }}
        locale={{
          emptyText: (
            <Empty
              description={t('contracts.table.emptyPayrolls')}
              image={Empty.PRESENTED_IMAGE_SIMPLE}
            />
          ),
        }}
      />
    </div>
  );
};

export default TeacherPayrollTable;
