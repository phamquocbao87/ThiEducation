import React, { useMemo } from 'react';
import { Table, Tag, Button, Space, Typography, Progress, Empty, Card } from 'antd';
import { CheckOutlined, DollarOutlined, LockOutlined } from '@ant-design/icons';
import { formatCurrency } from '../../../shared/utils/formatter';
import { PAYROLL_STATUS, PAYROLL_STATUS_LABELS } from '../models/contracts.model';
import { useLanguage } from '../../../core/context/LanguageContext';
import { useIsMobile } from '../../../shared/hooks/useIsMobile';

const { Text } = Typography;

export const StaffPayrollTable = ({
  staffList,
  canManage,
  canApprove,
  canDisburse,
  onLockStaff,
  onApproveStaff,
  onDisburseStaff,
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

  const renderActions = (record, fullWidth = false) => (
    <Space wrap style={fullWidth ? { width: '100%' } : undefined}>
      {canManage && record.payrollStatus === PAYROLL_STATUS.DRAFT_AUTO && (
        <Button
          size={fullWidth ? 'middle' : 'small'}
          type="primary"
          icon={<LockOutlined />}
          onClick={() => onLockStaff?.(record)}
          style={{
            background: '#722ed1',
            borderColor: '#722ed1',
            minHeight: fullWidth ? 40 : undefined,
            borderRadius: 6,
          }}
        >
          {isEnglish ? 'Lock Payroll' : 'Chốt phiếu'}
        </Button>
      )}
      {canApprove && record.payrollStatus === PAYROLL_STATUS.PENDING && (
        <Button
          size={fullWidth ? 'middle' : 'small'}
          type="primary"
          icon={<CheckOutlined />}
          onClick={() => onApproveStaff(record.id)}
          style={{ minHeight: fullWidth ? 40 : undefined, borderRadius: 6 }}
        >
          {t('contracts.table.btnStaffApprove')}
        </Button>
      )}
      {canDisburse && record.payrollStatus === PAYROLL_STATUS.APPROVED && (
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
          onClick={() => onDisburseStaff(record.id)}
        >
          {t('contracts.table.btnStaffDisburse')}
        </Button>
      )}
    </Space>
  );

  const columns = useMemo(
    () => [
      {
        title: t('contracts.table.colStaffCode'),
        dataIndex: 'staffId',
        key: 'staffId',
        render: (v, r) => <Text strong style={{ whiteSpace: 'nowrap' }}>{v || r.id}</Text>,
      },
      {
        title: t('contracts.table.colStaffName'),
        dataIndex: 'name',
        key: 'name',
        render: (v) => <Text strong>{v}</Text>,
      },
      {
        title: t('contracts.table.colStaffPosition'),
        dataIndex: 'position',
        key: 'position',
        render: (v, r) => (isEnglish ? r.positionEn || v : v),
      },
      {
        title: t('contracts.table.colWorkload'),
        key: 'workload',
        render: (_, r) =>
          `${r.managedClasses} ${t('contracts.table.unitClasses')} (${r.managedStudents} ${t('contracts.table.unitStudents')})`,
      },
      {
        title: t('contracts.table.colKpiRate'),
        dataIndex: 'completedTasks',
        key: 'completedTasks',
        render: (v) => <Progress percent={v} size="small" style={{ minWidth: 90 }} />,
      },
      {
        title: t('contracts.table.colBaseSalary'),
        dataIndex: 'baseSalary',
        key: 'baseSalary',
        render: (v) => <span style={{ whiteSpace: 'nowrap' }}>{formatCurrency(v)}</span>,
      },
      {
        title: t('contracts.table.colTotalSalary'),
        dataIndex: 'totalSalary',
        key: 'totalSalary',
        render: (v) => (
          <Text strong style={{ color: '#722ed1', whiteSpace: 'nowrap' }}>
            {formatCurrency(v)}
          </Text>
        ),
      },
      {
        title: t('contracts.table.colPaymentStatus'),
        dataIndex: 'payrollStatus',
        key: 'payrollStatus',
        render: (status) => renderStatusTag(status),
      },
      {
        title: t('contracts.table.colActions'),
        key: 'action',
        render: (_, record) => renderActions(record, false),
      },
    ],
    [isEnglish, language, t, canManage, canApprove, canDisburse]
  );

  if (isMobile) {
    if (!staffList || staffList.length === 0) {
      return (
        <Empty
          description={t('contracts.table.emptyStaff')}
          image={Empty.PRESENTED_IMAGE_SIMPLE}
        />
      );
    }
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }} data-testid="staff-payroll-mobile-list">
        {staffList.map((record) => (
          <Card
            key={record.id}
            size="small"
            style={{ borderRadius: 10, border: '1px solid #e2e8f0' }}
            styles={{ body: { padding: 14 } }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, marginBottom: 6 }}>
              <div style={{ minWidth: 0 }}>
                <Text strong style={{ fontSize: 15, display: 'block' }}>{record.name}</Text>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  {record.staffId || record.id} • {isEnglish ? record.positionEn || record.position : record.position}
                </Text>
              </div>
              {renderStatusTag(record.payrollStatus)}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {record.managedClasses} {t('contracts.table.unitClasses')} ({record.managedStudents} {t('contracts.table.unitStudents')})
              </Text>
              <Text strong style={{ fontSize: 15, color: '#722ed1', whiteSpace: 'nowrap' }}>
                {formatCurrency(record.totalSalary)}
              </Text>
            </div>
            {renderActions(record, true)}
          </Card>
        ))}
      </div>
    );
  }

  return (
    <Table
      size="small"
      columns={columns}
      dataSource={staffList}
      rowKey="id"
      pagination={{ pageSize: 8, hideOnSinglePage: true }}
      locale={{
        emptyText: (
          <Empty
            description={t('contracts.table.emptyStaff')}
            image={Empty.PRESENTED_IMAGE_SIMPLE}
          />
        ),
      }}
    />
  );
};

export default StaffPayrollTable;
