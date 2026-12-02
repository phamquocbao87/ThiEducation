import React, { useEffect, useState } from 'react';
import { Row, Col, Card, Statistic, Tag, Progress, Button, Space, Typography, Empty, Badge } from 'antd';
import {
  BookOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  LockOutlined,
  QuestionCircleOutlined,
  ArrowRightOutlined,
  EditOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../../core/context/AuthContext';
import { useLanguage } from '../../../core/context/LanguageContext';
import { useIsMobile } from '../../../shared/hooks/useIsMobile';
import { formatTimeRange12h } from '../../../shared/utils/scheduleUtils';
import { LessonQaManagementService } from '../../lesson-qa/services/LessonQaManagementService';
import { LessonPlanMaterialService } from '../../lesson-plans/services/LessonPlanMaterialService';
import { QUESTION_STATUS } from '../../lesson-reader';
import { DashboardNewQuestionsPreviewCard } from './DashboardNewQuestionsPreviewCard';

const { Text } = Typography;

/**
 * Bảng Tổng Quan Dành Riêng Cho Chuyên Viên Soạn Giáo Án (Lesson Planner Dashboard).
 * Chỉ sử dụng dữ liệu giáo án theo lớp, tài liệu tham khảo nội bộ và câu hỏi học viên.
 */
export const LessonPlannerOverviewPanel = ({ lessonPlannerData = {} }) => {
  const { currentUser } = useAuth();
  const { isEnglish } = useLanguage();
  const isMobile = useIsMobile();
  const navigate = useNavigate();

  const [questions, setQuestions] = useState([]);
  const [privateMaterialsCount, setPrivateMaterialsCount] = useState(0);

  const {
    totalClasses = 0,
    totalSessionsAll = 0,
    totalReadyAll = 0,
    overallCompletionPct = 0,
    urgentAlerts = [],
    pastMissingCount = 0,
    classProgressList = [],
  } = lessonPlannerData;

  useEffect(() => {
    let mounted = true;
    LessonQaManagementService.getScopedQaDataset(currentUser)
      .then((res) => {
        if (mounted) setQuestions(res?.questions || []);
      })
      .catch(() => {});

    LessonPlanMaterialService.listMaterials()
      .then((list) => {
        if (mounted) setPrivateMaterialsCount(Array.isArray(list) ? list.length : 0);
      })
      .catch(() => {});

    return () => {
      mounted = false;
    };
  }, [currentUser]);

  const openQuestionsCount = questions.filter(
    (q) => !q.isDeleted && q.status === QUESTION_STATUS.OPEN
  ).length;

  return (
    <div data-testid="lesson-planner-overview-panel">
      {/* 1. Hàng 4 Thẻ KPI Chuyên Môn Soạn Giáo Án */}
      <Row gutter={[isMobile ? 8 : 16, isMobile ? 8 : 16]} style={{ marginBottom: isMobile ? 12 : 20 }}>
        <Col xs={12} sm={12} xl={6}>
          <Card
            style={{ borderColor: '#1677ff', borderRadius: 10, height: '100%' }}
            styles={{ body: { padding: isMobile ? '12px 10px' : '16px 20px' } }}
          >
            <Statistic
              title={<span style={{ fontSize: isMobile ? 11 : 13 }}>{isEnglish ? 'Active Classes' : 'Lớp Đang Theo Dõi'}</span>}
              value={totalClasses}
              prefix={<BookOutlined style={{ color: '#1677ff', fontSize: isMobile ? 14 : 18 }} />}
              styles={{ content: { color: '#1677ff', fontWeight: 700, fontSize: isMobile ? 18 : 22 } }}
            />
            <Text type="secondary" style={{ fontSize: isMobile ? 10 : 12, display: 'block', marginTop: 4 }}>
              {isEnglish ? 'All active classes' : 'Toàn bộ lớp đang học'}
            </Text>
          </Card>
        </Col>

        <Col xs={12} sm={12} xl={6}>
          <Card
            style={{ borderColor: '#16a34a', borderRadius: 10, height: '100%' }}
            styles={{ body: { padding: isMobile ? '12px 10px' : '16px 20px' } }}
          >
            <Statistic
              title={<span style={{ fontSize: isMobile ? 11 : 13 }}>{isEnglish ? 'Plan Readiness' : 'Tiến Độ Giáo Án'}</span>}
              value={`${overallCompletionPct}%`}
              prefix={<CheckCircleOutlined style={{ color: '#16a34a', fontSize: isMobile ? 14 : 18 }} />}
              styles={{ content: { color: '#16a34a', fontWeight: 700, fontSize: isMobile ? 18 : 22 } }}
            />
            <Text type="secondary" style={{ fontSize: isMobile ? 10 : 12, display: 'block', marginTop: 4 }}>
              {totalReadyAll}/{totalSessionsAll} {isEnglish ? 'sessions ready' : 'buổi sẵn sàng'}
            </Text>
          </Card>
        </Col>

        <Col xs={12} sm={12} xl={6}>
          <Card
            style={{ borderColor: urgentAlerts.length > 0 ? '#cf1322' : '#52c41a', borderRadius: 10, height: '100%' }}
            styles={{ body: { padding: isMobile ? '12px 10px' : '16px 20px' } }}
          >
            <Statistic
              title={<span style={{ fontSize: isMobile ? 11 : 13 }}>{isEnglish ? 'Due Within 24h' : 'Ca Thiếu < 24H'}</span>}
              value={urgentAlerts.length}
              prefix={
                <ClockCircleOutlined
                  style={{ color: urgentAlerts.length > 0 ? '#cf1322' : '#52c41a', fontSize: isMobile ? 14 : 18 }}
                />
              }
              styles={{
                content: {
                  color: urgentAlerts.length > 0 ? '#cf1322' : '#52c41a',
                  fontWeight: 700,
                  fontSize: isMobile ? 18 : 22,
                },
              }}
            />
            <Text type="secondary" style={{ fontSize: isMobile ? 10 : 12, display: 'block', marginTop: 4 }}>
              {isEnglish ? `Past missing: ${pastMissingCount}` : `Buổi cũ chưa đủ: ${pastMissingCount}`}
            </Text>
          </Card>
        </Col>

        <Col xs={12} sm={12} xl={6}>
          <Card
            style={{ borderColor: '#722ed1', borderRadius: 10, height: '100%' }}
            styles={{ body: { padding: isMobile ? '12px 10px' : '16px 20px' } }}
          >
            <Statistic
              title={<span style={{ fontSize: isMobile ? 11 : 13 }}>{isEnglish ? 'Pending Student Q&A' : 'Câu Hỏi Chờ Đáp'}</span>}
              value={openQuestionsCount}
              prefix={<QuestionCircleOutlined style={{ color: '#722ed1', fontSize: isMobile ? 14 : 18 }} />}
              styles={{ content: { color: '#722ed1', fontWeight: 700, fontSize: isMobile ? 18 : 22 } }}
            />
            <Text type="secondary" style={{ fontSize: isMobile ? 10 : 12, display: 'block', marginTop: 4 }}>
              {isEnglish ? `Vault: ${privateMaterialsCount} docs` : `Kho riêng: ${privateMaterialsCount} tài liệu`}
            </Text>
          </Card>
        </Col>
      </Row>

      {/* 2. Thanh Điều Hướng Nhanh Công Cụ Chuyên Môn */}
      <Card
        bordered={false}
        style={{
          marginBottom: isMobile ? 12 : 20,
          borderRadius: 12,
          backgroundColor: '#f8fafc',
          border: '1px solid #e2e8f0',
        }}
        styles={{ body: { padding: isMobile ? '10px 12px' : '12px 16px' } }}
      >
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <Button
            type="primary"
            icon={<BookOutlined />}
            onClick={() => navigate('/lesson-plans')}
            data-testid="btn-lp-dashboard-open-plans"
            style={{ minHeight: 40, fontWeight: 600 }}
          >
            {isEnglish ? 'Manage Lesson Plans' : 'Quản Lý Giáo Án'}
          </Button>
          <Button
            icon={<LockOutlined />}
            onClick={() => navigate('/lesson-plans?tab=materials')}
            data-testid="btn-lp-dashboard-open-vault"
            style={{ minHeight: 40 }}
          >
            {isEnglish ? `Private Reference Vault (${privateMaterialsCount})` : `Kho Tài Liệu Bảo Mật (${privateMaterialsCount})`}
          </Button>
          <Button
            icon={<QuestionCircleOutlined />}
            onClick={() => navigate('/lesson-qa')}
            data-testid="btn-lp-dashboard-open-qa"
            style={{ minHeight: 40 }}
          >
            {isEnglish ? `Student Lesson Q&A (${openQuestionsCount})` : `Giải Đáp Hỏi Đáp Học Viên (${openQuestionsCount})`}
          </Button>
        </div>
      </Card>

      {/* 3. Preview Câu Hỏi Học Viên Mới (Tối đa 2 câu + nút sang /lesson-qa) */}
      <DashboardNewQuestionsPreviewCard
        questions={questions}
        userRole="lesson_planner"
        maxItems={2}
      />

      {/* 4. Cảnh Báo Ca Dạy Sắp Tới Trong 24H Thiếu Giáo Án */}
      {urgentAlerts.length > 0 && (
        <Card
          bordered={false}
          data-testid="lp-urgent-24h-card"
          style={{
            marginBottom: isMobile ? 12 : 20,
            borderRadius: 12,
            borderLeft: '4px solid #fa541c',
            backgroundColor: '#fff2e8',
          }}
          styles={{ body: { padding: isMobile ? '12px 14px' : '16px 20px' } }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
            <Space size={8}>
              <Badge count={urgentAlerts.length} color="#fa541c" />
              <Text strong style={{ color: '#ad2102', fontSize: isMobile ? 13 : 15 }}>
                {isEnglish ? 'Urgent: Sessions Starting Within 24h Missing Plan' : 'Cần Gấp: Ca Học Sắp Diễn Ra Trong 24H Chưa Đủ Giáo Án'}
              </Text>
            </Space>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {urgentAlerts.slice(0, 6).map((alert) => (
              <div
                key={alert.id}
                style={{
                  background: '#fff',
                  border: '1px solid #ffd8bf',
                  borderRadius: 8,
                  padding: '10px 12px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 8,
                }}
              >
                <div>
                  <Text strong>{alert.className}</Text>
                  <div style={{ fontSize: 12, color: '#64748b' }}>
                    {isEnglish ? 'Session' : 'Buổi'} {alert.sessionIndex} • {alert.sessionDate} •{' '}
                    {formatTimeRange12h(alert.timeRange)}
                  </div>
                </div>
                <Button
                  type="primary"
                  size="small"
                  danger
                  icon={<EditOutlined />}
                  onClick={() =>
                    navigate(
                      `/lesson-plans?classId=${encodeURIComponent(alert.classId)}&session=${alert.sessionIndex}`
                    )
                  }
                  style={{ minHeight: 34 }}
                >
                  {isEnglish ? 'Author Now' : 'Soạn Ngay'}
                </Button>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* 5. Tiến Độ Soạn Giáo Án Theo Từng Lớp */}
      <Card
        bordered={false}
        style={{ borderRadius: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}
        styles={{ body: { padding: isMobile ? '12px' : '16px 20px' } }}
        title={
          <Space>
            <BookOutlined style={{ color: '#1677ff' }} />
            <span>{isEnglish ? 'Per-Class Lesson Plan Progress' : 'Tiến Độ Soạn Giáo Án Theo Từng Lớp'}</span>
          </Space>
        }
      >
        {classProgressList.length === 0 ? (
          <Empty description={isEnglish ? 'No active classes found' : 'Chưa có lớp học đang hoạt động'} />
        ) : (
          <Row gutter={[12, 12]}>
            {classProgressList.map((cls) => (
              <Col xs={24} md={12} xl={8} key={cls.id}>
                <Card
                  size="small"
                  style={{ borderRadius: 10, height: '100%', borderColor: '#e2e8f0' }}
                  styles={{ body: { display: 'flex', flexDirection: 'column', gap: 8, height: '100%', justifyContent: 'space-between' } }}
                >
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 }}>
                      <Text strong style={{ fontSize: 14 }}>
                        {cls.name}
                      </Text>
                      <Tag color={cls.completionPct === 100 ? 'success' : 'processing'} style={{ margin: 0, whiteSpace: 'nowrap', flexShrink: 0 }}>
                        {cls.readyCount}/{cls.totalSessions}
                      </Tag>
                    </div>
                    <Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 2 }}>
                      {cls.schedule ? `${cls.schedule} • ` : ''}
                      {cls.timeRange ? formatTimeRange12h(cls.timeRange) : ''}
                    </Text>
                    <Progress
                      percent={cls.completionPct}
                      size="small"
                      status={cls.completionPct === 100 ? 'success' : 'active'}
                      style={{ marginTop: 8, marginBottom: 4 }}
                    />
                    <Space size={4} wrap>
                      <Tag color="green" style={{ margin: 0, fontSize: 11 }}>
                        {isEnglish ? 'Ready:' : 'Sẵn sàng:'} {cls.readyCount}
                      </Tag>
                      {cls.draftCount > 0 && (
                        <Tag color="gold" style={{ margin: 0, fontSize: 11 }}>
                          {isEnglish ? 'Draft:' : 'Nháp:'} {cls.draftCount}
                        </Tag>
                      )}
                      {cls.unplannedCount > 0 && (
                        <Tag color="default" style={{ margin: 0, fontSize: 11 }}>
                          {isEnglish ? 'Unplanned:' : 'Chưa soạn:'} {cls.unplannedCount}
                        </Tag>
                      )}
                    </Space>
                  </div>

                  <Button
                    type="default"
                    block
                    icon={<ArrowRightOutlined />}
                    iconPosition="end"
                    onClick={() =>
                      navigate(
                        `/lesson-plans?classId=${encodeURIComponent(cls.id)}&session=${cls.nextUnplannedSession}`
                      )
                    }
                    style={{ minHeight: 36, marginTop: 4 }}
                  >
                    {isEnglish
                      ? `Edit Session ${cls.nextUnplannedSession}`
                      : `Mở Soạn Buổi ${cls.nextUnplannedSession}`}
                  </Button>
                </Card>
              </Col>
            ))}
          </Row>
        )}
      </Card>
    </div>
  );
};

export default LessonPlannerOverviewPanel;
