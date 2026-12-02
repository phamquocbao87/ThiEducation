import React from 'react';
import {
  Button,
  Card,
  Col,
  DatePicker,
  Empty,
  Input,
  List,
  Row,
  Select,
  Space,
  Tag,
  Typography,
} from 'antd';
import { EditOutlined, SearchOutlined } from '@ant-design/icons';
import { formatScheduleForViewer } from '../../../shared/utils/scheduleUtils';

const { Text } = Typography;

export function LessonPlanClassListTab({
  isEnglish,
  isMobile,
  currentUser,
  classes,
  loadingClasses,
  classSummaryItems,
  queryText,
  setQueryText,
  selectedClassFilter,
  setSelectedClassFilter,
  statusFilter,
  setStatusFilter,
  sessionFilter,
  setSessionFilter,
  dateFilter,
  setDateFilter,
  canAuthorPlans,
  onOpenEditor,
}) {
  const controlStyle = isMobile
    ? { width: '100%', height: 40, borderRadius: 8 }
    : { width: '100%' };

  return (
    <div>
      <Card size="small" style={{ marginBottom: 16, borderRadius: 12, background: '#f8fafc' }}>
        <Row gutter={[10, 10]} align="middle">
          <Col xs={24} md={7}>
            <Input
              prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder={
                isEnglish
                  ? 'Search class, topic, teacher...'
                  : 'Tìm lớp, chủ đề bài học, giáo viên...'
              }
              allowClear
              style={controlStyle}
              data-testid="lesson-plans-search-input"
            />
          </Col>
          <Col xs={24} sm={12} md={5}>
            <Select
              style={controlStyle}
              value={selectedClassFilter}
              onChange={setSelectedClassFilter}
              options={[
                { value: 'ALL', label: isEnglish ? 'All Classes' : 'Tất cả lớp học' },
                ...classes.map((c) => ({ value: c.id, label: c.name || c.code || c.id })),
              ]}
              data-testid="lesson-plans-class-filter"
            />
          </Col>
          <Col xs={24} sm={6} md={4}>
            <Select
              style={controlStyle}
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: 'ALL', label: isEnglish ? 'All Statuses' : 'Tất cả trạng thái' },
                { value: 'READY', label: isEnglish ? '🟢 Ready' : '🟢 Đã soạn (Ready)' },
                { value: 'DRAFT', label: isEnglish ? '✏️ Draft' : '✏️ Bản nháp' },
                { value: 'UNPLANNED', label: isEnglish ? '⚪ Unplanned' : '⚪ Chưa soạn' },
              ]}
              data-testid="lesson-plans-status-filter"
            />
          </Col>
          <Col xs={24} sm={6} md={4}>
            <Select
              style={controlStyle}
              value={sessionFilter}
              onChange={setSessionFilter}
              options={[
                { value: 'ALL', label: isEnglish ? 'All Sessions' : 'Mọi buổi học' },
                ...Array.from({ length: 24 }, (_, idx) => ({
                  value: idx + 1,
                  label: `${isEnglish ? 'Session' : 'Buổi'} ${idx + 1}`,
                })),
              ]}
            />
          </Col>
          <Col xs={24} sm={12} md={4}>
            <DatePicker
              style={controlStyle}
              value={dateFilter}
              onChange={setDateFilter}
              format={isEnglish ? 'MM/DD/YYYY' : 'DD/MM/YYYY'}
              placeholder={isEnglish ? 'Filter by date' : 'Lọc theo ngày học'}
            />
          </Col>
        </Row>
      </Card>

      <List
        loading={loadingClasses}
        dataSource={classSummaryItems}
        locale={{
          emptyText: (
            <Empty
              description={
                isEnglish
                  ? 'No matching classes/sessions found'
                  : 'Không có lớp hoặc buổi học phù hợp'
              }
            />
          ),
        }}
        renderItem={(item) => {
          const scheduleLabel =
            item.scheduleData || item.schedule
              ? formatScheduleForViewer(item.scheduleData || item.schedule, isEnglish, currentUser)
              : '';

          return (
            <List.Item
              key={item.id}
              style={{
                background: '#fff',
                border: '1px solid #e2e8f0',
                borderRadius: 12,
                padding: isMobile ? '12px 14px' : '14px 18px',
                marginBottom: 12,
                flexDirection: isMobile ? 'column' : 'row',
                alignItems: isMobile ? 'stretch' : 'center',
                gap: isMobile ? 10 : 0,
              }}
              actions={
                canAuthorPlans && !isMobile
                  ? [
                      <Button
                        key="open"
                        type="primary"
                        icon={<EditOutlined />}
                        onClick={() => onOpenEditor(item, 1)}
                        data-testid={`btn-open-class-plan-${item.id}`}
                      >
                        {isEnglish ? 'Edit Plans' : 'Mở giáo án'}
                      </Button>,
                    ]
                  : []
              }
            >
              <List.Item.Meta
                title={
                  <Space wrap>
                    <Text strong style={{ fontSize: 15 }}>
                      {item.name || item.id}
                    </Text>
                    <Tag color="blue">{item.code || item.id}</Tag>
                    {item.teacherName && <Tag color="geekblue">{item.teacherName}</Tag>}
                  </Space>
                }
                description={
                  <Space wrap size={[6, 6]} style={{ marginTop: 6 }}>
                    <Tag color="green">
                      🟢 {isEnglish ? 'Ready' : 'Đã soạn'}: {item.readyCount}/
                      {item.totalSessionsCount}
                    </Tag>
                    {item.draftCount > 0 && (
                      <Tag color="orange">
                        ✏️ {isEnglish ? 'Draft' : 'Nháp'}: {item.draftCount}
                      </Tag>
                    )}
                    <Tag color="default">
                      ⚪ {isEnglish ? 'Unplanned' : 'Chưa soạn'}: {item.unplannedCount}
                    </Tag>
                    {scheduleLabel && (
                      <Text type="secondary" style={{ whiteSpace: 'nowrap' }}>
                        • {scheduleLabel}
                      </Text>
                    )}
                  </Space>
                }
              />
              {canAuthorPlans && isMobile && (
                <Button
                  type="primary"
                  block
                  style={{ height: 40, borderRadius: 8 }}
                  icon={<EditOutlined />}
                  onClick={() => onOpenEditor(item, 1)}
                  data-testid={`btn-open-class-plan-${item.id}`}
                >
                  {isEnglish ? 'Edit Plans' : 'Mở giáo án'}
                </Button>
              )}
            </List.Item>
          );
        }}
      />
    </div>
  );
}
