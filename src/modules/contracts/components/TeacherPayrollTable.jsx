import React, { useMemo } from 'react';
import { Table, Tag, Button, Space, Typography, Empty, Card } from 'antd';
import { CheckOutlined, DollarOutlined, LockOutlined, PrinterOutlined } from '@ant-design/icons';
import { formatCurrency } from '../../../shared/utils/formatter';
import { PAYROLL_STATUS, PAYROLL_STATUS_LABELS } from '../models/contracts.model';
import { useLanguage } from '../../../core/context/LanguageContext';
import { useIsMobile } from '../../../shared/hooks/useIsMobile';

const { Text } = Typography;

export const TeacherPayrollTable = ({
  payrolls,
  canManage,
  canApprove,
  canDisburse,
  onLockPayroll,
  onApprove,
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

  const renderActions = (record, fullWidth = false) => (
    <Space wrap style={fullWidth ? { width: '100%' } : undefined}>
      {canManage && record.status === PAYROLL_STATUS.DRAFT_AUTO && (
        <Button
          size={fullWidth ? 'middle' : 'small'}
          type="primary"
          icon={<LockOutlined />}
          onClick={() => onLockPayroll?.(record)}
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
      {canApprove && record.status === PAYROLL_STATUS.PENDING && (
        <Button
          size={fullWidth ? 'middle' : 'small'}
          type="primary"
          icon={<CheckOutlined />}
          onClick={() => onApprove(record.id)}
          style={{ minHeight: fullWidth ? 40 : undefined, borderRadius: 6 }}
        >
          {t('contracts.table.btnApprove')}
        </Button>
      )}
      {canDisburse && record.status === PAYROLL_STATUS.APPROVED && (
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
          onClick={() => onDisburse(record.id)}
        >
          {t('contracts.table.btnDisburse')}
        </Button>
      )}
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

  const columns = useMemo(
    () => [
      {
        title: t('contracts.table.colContractCode'),
        dataIndex: 'id',
        key: 'id',
        render: (id, r) => (
          <div>
            <Text strong>{id}</Text>
            {r.isComputedPreview && (
              <div>
                <Text type="secondary" style={{ fontSize: 11 }}>
                  {isEnglish ? 'Live from evaluations' : 'Tổng hợp từ buổi dạy'}
                </Text>
              </div>
            )}
          </div>
        ),
      },
      {
        title: t('contracts.table.colTeacherName'),
        dataIndex: 'teacherName',
        key: 'teacherName',
        render: (v, r) => (
          <div>
            <Text strong>{v}</Text>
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
        title: t('contracts.table.colPayrollMonth'),
        dataIndex: 'month',
        key: 'month',
        render: (m) => <Tag color="blue">{m}</Tag>,
      },
      {
        title: t('contracts.table.colTotalSessions'),
        dataIndex: 'totalSessions',
        key: 'totalSessions',
        render: (v) => (
          <Tag color="geekblue" style={{ whiteSpace: 'nowrap' }}>
            {v} {t('contracts.table.unitSessions')}
          </Tag>
        ),
      },
      {
        title: t('contracts.table.colRatePerSession'),
        dataIndex: 'ratePerSession',
        key: 'ratePerSession',
        render: (v) => <span style={{ whiteSpace: 'nowrap' }}>{formatCurrency(v)}</span>,
      },
      {
        title: t('contracts.table.colNetSalary'),
        dataIndex: 'totalSalary',
        key: 'totalSalary',
        render: (v) => (
          <Text style={{ fontSize: 15, fontWeight: 'bold', color: '#722ed1', whiteSpace: 'nowrap' }}>
            {formatCurrency(v)}
          </Text>
        ),
      },
      {
        title: t('contracts.table.colStatus'),
        dataIndex: 'status',
        key: 'status',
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
    if (!payrolls || payrolls.length === 0) {
      return (
        <Empty
          description={t('contracts.table.emptyPayrolls')}
          image={Empty.PRESENTED_IMAGE_SIMPLE}
        />
      );
    }
    return (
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
              {renderStatusTag(record.status)}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <Tag color="geekblue" style={{ margin: 0 }}>
                {record.totalSessions} {t('contracts.table.unitSessions')} × {formatCurrency(record.ratePerSession)}
              </Tag>
              <Text strong style={{ fontSize: 16, color: '#722ed1', whiteSpace: 'nowrap' }}>
                {formatCurrency(record.totalSalary)}
              </Text>
            </div>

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
    );
  }

  return (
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
  );
};

export default TeacherPayrollTable;
