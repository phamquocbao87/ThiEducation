import React from 'react';
import { Row, Col, Card, Statistic, Typography } from 'antd';
import { formatCurrency } from '../../../shared/utils/formatter';
import { useLanguage } from '../../../core/context/LanguageContext';

const { Text } = Typography;

export const ContractStatsRow = ({
  contractsCount,
  teacherPayrollTotal,
  teacherSessionsTotal = 0,
  staffPayrollTotal,
  staffCount = 0,
  showStaffPayroll,
  isTeacherRole = false,
  selectedMonth = 'ALL',
}) => {
  const { isEnglish, t } = useLanguage();

  const payrollSubtitle =
    selectedMonth && selectedMonth !== 'ALL'
      ? isEnglish
        ? `Month ${selectedMonth} • ${teacherSessionsTotal} taught sessions`
        : `Tháng ${selectedMonth} • ${teacherSessionsTotal} buổi thực dạy`
      : isEnglish
        ? `Aggregated from ${teacherSessionsTotal} taught sessions`
        : `Tổng hợp từ ${teacherSessionsTotal} buổi thực dạy`;

  const contractSubtitle = isTeacherRole
    ? isEnglish
      ? 'Your official teaching agreements'
      : 'Hợp đồng giảng dạy chính thức của bạn'
    : isEnglish
      ? 'Official agreements & synced profile rates'
      : 'Hợp đồng chính thức & định mức hồ sơ GV';

  return (
    <Row gutter={[12, 12]} style={{ marginBottom: 16 }} data-testid="contracts-stats-row">
      <Col xs={24} sm={8}>
        <Card style={{ borderRadius: 10, height: '100%' }} styles={{ body: { padding: 16 } }}>
          <Statistic
            title={t('contracts.stats.activeContracts')}
            value={contractsCount}
            suffix={
              <span style={{ marginLeft: 4, fontSize: 16, fontWeight: 600 }}>
                {t('contracts.table.unitContracts')}
              </span>
            }
            styles={{ content: { color: '#1890ff', fontWeight: 'bold' } }}
          />
          <Text type="secondary" style={{ fontSize: 12 }}>
            {contractSubtitle}
          </Text>
        </Card>
      </Col>
      <Col xs={24} sm={8}>
        <Card style={{ borderRadius: 10, height: '100%' }} styles={{ body: { padding: 16 } }}>
          <Statistic
            title={t('contracts.stats.monthlyTeacherPayroll')}
            value={teacherPayrollTotal}
            formatter={(val) => formatCurrency(val)}
            styles={{ content: { color: '#722ed1', fontWeight: 'bold' } }}
          />
          <Text type="secondary" style={{ fontSize: 12 }}>
            {payrollSubtitle}
          </Text>
        </Card>
      </Col>
      <Col xs={24} sm={8}>
        <Card style={{ borderRadius: 10, height: '100%' }} styles={{ body: { padding: 16 } }}>
          <Statistic
            title={
              showStaffPayroll
                ? t('contracts.stats.monthlyStaffPayroll')
                : t('contracts.stats.disbursedRate')
            }
            value={showStaffPayroll ? staffPayrollTotal : t('contracts.stats.transparentStatus')}
            formatter={(val) => (typeof val === 'number' ? formatCurrency(val) : val)}
            styles={{ content: { color: '#52c41a', fontWeight: 'bold' } }}
          />
          {showStaffPayroll && (
            <Text type="secondary" style={{ fontSize: 12 }}>
              {isEnglish ? `${staffCount} active staff members` : `${staffCount} nhân sự nội bộ`}
            </Text>
          )}
        </Card>
      </Col>
    </Row>
  );
};

export default ContractStatsRow;
