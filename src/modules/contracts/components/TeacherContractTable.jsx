import React, { useMemo } from 'react';
import { Table, Tag, Typography, Empty, Card, Button } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { formatCurrency } from '../../../shared/utils/formatter';
import { useLanguage } from '../../../core/context/LanguageContext';
import { useIsMobile } from '../../../shared/hooks/useIsMobile';
import { CONTRACT_SOURCE } from '../models/contracts.model';

const { Text } = Typography;

export const TeacherContractTable = ({
  contracts,
  canManage = false,
  onCreateForTeacher = null,
}) => {
  const { isEnglish, language, t } = useLanguage();
  const isMobile = useIsMobile();

  const renderStatus = (record) => {
    if (record.source === CONTRACT_SOURCE.PROFILE_SYNCED) {
      return (
        <Tag color="purple" style={{ margin: 0, whiteSpace: 'nowrap' }}>
          {isEnglish ? 'Profile Rate Synced' : 'Định mức từ Hồ sơ'}
        </Tag>
      );
    }
    return <Tag color="green" style={{ margin: 0 }}>{record.status || 'Active'}</Tag>;
  };

  const columns = useMemo(
    () => [
      {
        title: t('contracts.table.colContractCode'),
        dataIndex: 'id',
        key: 'id',
        render: (text) => <Text strong style={{ whiteSpace: 'nowrap' }}>{text}</Text>,
      },
      {
        title: t('contracts.table.colTeacherName'),
        dataIndex: 'teacherName',
        key: 'teacherName',
        render: (text, record) => (
          <div>
            <Text strong style={{ color: '#1890ff' }}>{text}</Text>
            {Array.isArray(record.assignedClassCodes) && record.assignedClassCodes.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
                {record.assignedClassCodes.map((cid) => (
                  <Tag key={cid} color="cyan" style={{ margin: 0, fontSize: 11 }}>{cid}</Tag>
                ))}
                {record.activeStudentCount > 0 && (
                  <Text type="secondary" style={{ fontSize: 11 }}>
                    ({record.activeStudentCount} {isEnglish ? 'students' : 'HV'})
                  </Text>
                )}
              </div>
            )}
          </div>
        ),
      },
      {
        title: t('contracts.table.colContractType'),
        dataIndex: 'type',
        key: 'type',
        render: (type) => (
          <Tag
            color={
              (type || '').includes('Full-time')
                ? 'blue'
                : (type || '').includes('Part-time')
                  ? 'cyan'
                  : 'orange'
            }
          >
            {type}
          </Tag>
        ),
      },
      {
        title: t('contracts.table.colRatePerSession'),
        dataIndex: 'ratePerSession',
        key: 'ratePerSession',
        render: (val) => (
          <Text style={{ color: '#52c41a', fontWeight: 'bold', whiteSpace: 'nowrap' }}>
            {formatCurrency(val)}
          </Text>
        ),
      },
      {
        title: t('contracts.table.colMinSessions'),
        dataIndex: 'minSessionsPerMonth',
        key: 'minSessionsPerMonth',
        render: (val) => `${val} ${t('contracts.table.unitSessions')}`,
      },
      {
        title: t('contracts.table.colStartDate'),
        dataIndex: 'startDate',
        key: 'startDate',
      },
      {
        title: t('contracts.table.colStatus'),
        key: 'status',
        render: (_, record) => renderStatus(record),
      },
      ...(canManage
        ? [
          {
            title: t('contracts.table.colActions'),
            key: 'actions',
            render: (_, record) =>
              record.source === CONTRACT_SOURCE.PROFILE_SYNCED && onCreateForTeacher ? (
                <Button
                  size="small"
                  type="primary"
                  icon={<PlusOutlined />}
                  onClick={() => onCreateForTeacher(record.teacherId)}
                >
                  {isEnglish ? 'Issue Contract' : 'Tạo HĐ chính thức'}
                </Button>
              ) : null,
          },
        ]
        : []),
    ],
    [isEnglish, language, t, canManage, onCreateForTeacher]
  );

  if (isMobile) {
    if (!contracts || contracts.length === 0) {
      return (
        <Empty
          description={t('contracts.table.emptyContracts')}
          image={Empty.PRESENTED_IMAGE_SIMPLE}
        />
      );
    }
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }} data-testid="teacher-contract-mobile-list">
        {contracts.map((record) => (
          <Card
            key={record.id}
            size="small"
            style={{ borderRadius: 10, border: '1px solid #e2e8f0' }}
            styles={{ body: { padding: 14 } }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, marginBottom: 8 }}>
              <div style={{ minWidth: 0 }}>
                <Text strong style={{ fontSize: 15, color: '#1890ff', display: 'block' }}>{record.teacherName}</Text>
                <Text type="secondary" style={{ fontSize: 12 }}>{record.id} • {record.type}</Text>
              </div>
              {renderStatus(record)}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {t('contracts.table.colMinSessions')}: {record.minSessionsPerMonth} {t('contracts.table.unitSessions')}
              </Text>
              <Text strong style={{ fontSize: 15, color: '#52c41a', whiteSpace: 'nowrap' }}>
                {formatCurrency(record.ratePerSession)}
              </Text>
            </div>
            {canManage && record.source === CONTRACT_SOURCE.PROFILE_SYNCED && onCreateForTeacher && (
              <Button
                type="primary"
                block
                icon={<PlusOutlined />}
                onClick={() => onCreateForTeacher(record.teacherId)}
                style={{ minHeight: 40, borderRadius: 8 }}
              >
                {isEnglish ? 'Issue Official Contract' : 'Tạo Hợp Đồng Chính Thức'}
              </Button>
            )}
          </Card>
        ))}
      </div>
    );
  }

  return (
    <Table
      size="middle"
      columns={columns}
      dataSource={contracts}
      rowKey="id"
      pagination={{ pageSize: 8, hideOnSinglePage: true }}
      locale={{
        emptyText: (
          <Empty
            description={t('contracts.table.emptyContracts')}
            image={Empty.PRESENTED_IMAGE_SIMPLE}
          />
        ),
      }}
    />
  );
};

export default TeacherContractTable;
