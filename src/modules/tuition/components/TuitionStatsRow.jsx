import React from 'react';
import { Row, Col, Card, Statistic, Typography } from 'antd';
import {
  CheckCircleOutlined,
  DollarOutlined,
  ClockCircleOutlined,
  WalletOutlined,
} from '@ant-design/icons';
import { formatCurrency } from '../../../shared/utils/formatter';
import { useLanguage } from '../../../core/context/LanguageContext';
import { useIsMobile } from '../../../shared/hooks/useIsMobile';

const { Text } = Typography;

export const TuitionStatsRow = ({ summary = {}, onFilterPendingReview = null }) => {
  const { isEnglish } = useLanguage();
  const isMobile = useIsMobile();

  return (
    <Row gutter={[isMobile ? 10 : 16, isMobile ? 10 : 16]} style={{ marginBottom: 16 }}>
      <Col xs={12} lg={6}>
        <Card
          bordered={false}
          style={{ borderRadius: 12, borderTop: '3px solid #7e22ce', height: '100%' }}
          styles={{ body: { padding: isMobile ? '12px 10px' : '14px 18px' } }}
        >
          <Statistic
            title={
              <Text strong style={{ fontSize: isMobile ? 11 : 13 }}>
                {isEnglish ? 'Total Expected' : 'Tổng Phải Thu Kỳ'}
              </Text>
            }
            value={summary.totalExpected || 0}
            formatter={(val) => <span style={{ whiteSpace: 'nowrap' }}>{formatCurrency(val)}</span>}
            prefix={<WalletOutlined style={{ color: '#7e22ce', fontSize: isMobile ? 14 : 18 }} />}
            styles={{
              content: {
                color: '#7e22ce',
                fontWeight: 800,
                fontSize: isMobile ? 14 : 'clamp(15px, 1.35vw, 20px)',
              },
            }}
          />
        </Card>
      </Col>

      <Col xs={12} lg={6}>
        <Card
          bordered={false}
          style={{ borderRadius: 12, borderTop: '3px solid #16a34a', height: '100%' }}
          styles={{ body: { padding: isMobile ? '12px 10px' : '14px 18px' } }}
        >
          <Statistic
            title={
              <Text strong style={{ fontSize: isMobile ? 11 : 13 }}>
                {isEnglish ? 'Collected' : 'Đã Thu Thực Tế'} ({summary.completionRate || 0}%)
              </Text>
            }
            value={summary.collected || 0}
            formatter={(val) => <span style={{ whiteSpace: 'nowrap' }}>{formatCurrency(val)}</span>}
            prefix={<CheckCircleOutlined style={{ color: '#16a34a', fontSize: isMobile ? 14 : 18 }} />}
            styles={{
              content: {
                color: '#16a34a',
                fontWeight: 800,
                fontSize: isMobile ? 14 : 'clamp(15px, 1.35vw, 20px)',
              },
            }}
          />
        </Card>
      </Col>

      <Col xs={12} lg={6}>
        <Card
          bordered={false}
          style={{ borderRadius: 12, borderTop: '3px solid #ea580c', height: '100%' }}
          styles={{ body: { padding: isMobile ? '12px 10px' : '14px 18px' } }}
        >
          <Statistic
            title={
              <Text strong style={{ fontSize: isMobile ? 11 : 13 }}>
                {isEnglish ? 'Cumulative Debt' : 'Tổng Công Nợ Lũy Kế'} ({summary.unpaidStudentCount || 0})
              </Text>
            }
            value={summary.cumulativePending ?? summary.pending ?? 0}
            formatter={(val) => <span style={{ whiteSpace: 'nowrap' }}>{formatCurrency(val)}</span>}
            prefix={<DollarOutlined style={{ color: '#ea580c', fontSize: isMobile ? 14 : 18 }} />}
            styles={{
              content: {
                color: '#ea580c',
                fontWeight: 800,
                fontSize: isMobile ? 14 : 'clamp(15px, 1.35vw, 20px)',
              },
            }}
          />
          {(summary.priorPending || 0) > 0 && (
            <div style={{ fontSize: 11, color: '#9a3412', marginTop: 2, lineHeight: 1.35 }}>
              {isEnglish ? 'Period:' : 'Kỳ này:'}{' '}
              <span style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>
                {formatCurrency(summary.pending || 0)}
              </span>{' '}
              • {isEnglish ? 'Prior:' : 'Kỳ trước:'}{' '}
              <span style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>
                {formatCurrency(summary.priorPending || 0)}
              </span>
            </div>
          )}
        </Card>
      </Col>

      <Col xs={12} lg={6}>
        <Card
          hoverable={Boolean(onFilterPendingReview)}
          onClick={() => onFilterPendingReview && onFilterPendingReview()}
          bordered={false}
          data-testid="kpi-tuition-pending-review"
          style={{ borderRadius: 12, borderTop: '3px solid #0284c7', height: '100%' }}
          styles={{ body: { padding: isMobile ? '12px 10px' : '14px 18px' } }}
        >
          <Statistic
            title={
              <Text strong style={{ fontSize: isMobile ? 11 : 13 }}>
                {isEnglish ? 'Receipts / Top-Up Pending' : 'Chờ Duyệt Bill / Top-Up'}
              </Text>
            }
            value={summary.pendingReviewCount || 0}
            suffix={<span style={{ fontSize: 12 }}>{isEnglish ? 'items' : 'hồ sơ'}</span>}
            prefix={<ClockCircleOutlined style={{ color: '#0284c7', fontSize: isMobile ? 14 : 18 }} />}
            styles={{
              content: {
                color: '#0284c7',
                fontWeight: 800,
                fontSize: isMobile ? 18 : 22,
              },
            }}
          />
        </Card>
      </Col>
    </Row>
  );
};
