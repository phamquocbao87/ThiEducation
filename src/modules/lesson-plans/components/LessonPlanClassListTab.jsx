import React, { useState } from 'react';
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
import {
  DownOutlined,
  EditOutlined,
  RocketOutlined,
  SearchOutlined,
  UpOutlined,
} from '@ant-design/icons';
import { formatScheduleForViewer } from '../../../shared/utils/scheduleUtils';
import { ClassroomCurriculumPanel } from '../../classroom/components/ClassroomCurriculumPanel';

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
  onOpenBulkApply,
  onClassPlansMutated,
}) {
  const [expandedOverrides, setExpandedOverrides] = useState({});

  const controlStyle = isMobile
    ? { width: '100%', height: 40, borderRadius: 8 }
    : { width: '100%' };

  const firstClassId = classSummaryItems?.[0]?.id || null;

  const isClassExpanded = (clsId) => {
    if (Object.prototype.hasOwnProperty.call(expandedOverrides, clsId)) {
      return Boolean(expandedOverrides[clsId]);
    }
    if (selectedClassFilter && selectedClassFilter !== 'ALL') {
      return clsId === selectedClassFilter;
    }
    return clsId === firstClassId;
  };

  const toggleExpandClass = (clsId) => {
    setExpandedOverrides((prev) => ({
      ...prev,
      [clsId]: !isClassExpanded(clsId),
    }));
  };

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
          const expanded = isClassExpanded(item.id);

          return (
            <List.Item
              key={item.id}
              style={{
                background: '#fff',
                border: expanded ? '1.5px solid #93c5fd' : '1px solid #e2e8f0',
                borderRadius: 12,
                padding: isMobile ? '12px 14px' : '14px 18px',
                marginBottom: 14,
                display: 'block',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  flexDirection: isMobile ? 'column' : 'row',
                  alignItems: isMobile ? 'stretch' : 'center',
                  justifyContent: 'space-between',
                  gap: isMobile ? 12 : 16,
                }}
              >
                <div
                  style={{ flex: isMobile ? '0 0 auto' : 1, minWidth: 0, cursor: 'pointer' }}
                  onClick={() => toggleExpandClass(item.id)}
                >
                  <Space wrap size={[6, 6]}>
                    <Text strong style={{ fontSize: 15 }}>
                      {item.name || item.id}
                    </Text>
                    <Tag color="blue" style={{ margin: 0 }}>
                      {item.code || item.id}
                    </Tag>
                    {item.teacherName && (
                      <Tag color="geekblue" style={{ margin: 0 }}>
                        {item.teacherName}
                      </Tag>
                    )}
                  </Space>
                  <div style={{ marginTop: 8 }}>
                    <Space wrap size={[6, 6]}>
                      <Tag color="green" style={{ margin: 0, whiteSpace: 'nowrap' }}>
                        🟢 {isEnglish ? 'Ready' : 'Đã soạn'}: {item.readyCount}/
                        {item.totalSessionsCount}
                      </Tag>
                      {item.draftCount > 0 && (
                        <Tag color="orange" style={{ margin: 0, whiteSpace: 'nowrap' }}>
                          ✏️ {isEnglish ? 'Draft' : 'Nháp'}: {item.draftCount}
                        </Tag>
                      )}
                      <Tag color="default" style={{ margin: 0, whiteSpace: 'nowrap' }}>
                        ⚪ {isEnglish ? 'Unplanned' : 'Chưa soạn'}: {item.unplannedCount}
                      </Tag>
                      {scheduleLabel && (
                        <Text type="secondary" style={{ fontSize: 12 }}>
                          • {scheduleLabel}
                        </Text>
                      )}
                    </Space>
                  </div>
                </div>

                <Space
                  wrap
                  size={[8, 8]}
                  style={isMobile ? { width: '100%' } : { flexShrink: 0 }}
                >
                  <Button
                    type={expanded ? 'default' : 'dashed'}
                    icon={expanded ? <UpOutlined /> : <DownOutlined />}
                    onClick={() => toggleExpandClass(item.id)}
                    style={
                      isMobile
                        ? { flex: 1, minHeight: 40, borderRadius: 8 }
                        : { minHeight: 36, borderRadius: 8 }
                    }
                    data-testid={`btn-toggle-roadmap-${item.id}`}
                  >
                    {expanded
                      ? isEnglish
                        ? 'Collapse Sessions'
                        : 'Thu gọn các buổi'
                      : isEnglish
                      ? 'View All Sessions'
                      : 'Sổ các buổi học'}
                  </Button>

                  {canAuthorPlans && (
                    <>
                      {onOpenBulkApply && (
                        <Button
                          icon={<RocketOutlined />}
                          onClick={() => onOpenBulkApply(item)}
                          style={
                            isMobile
                              ? { flex: 1, minHeight: 40, borderRadius: 8 }
                              : { minHeight: 36, borderRadius: 8 }
                          }
                          data-testid={`btn-class-bulk-vault-${item.id}`}
                        >
                          {isEnglish ? 'Bulk Pack' : 'Áp Lộ Trình'}
                        </Button>
                      )}
                      <Button
                        type="primary"
                        style={
                          isMobile
                            ? { flex: 1, minHeight: 40, borderRadius: 8, fontWeight: 600 }
                            : { minHeight: 36, borderRadius: 8, fontWeight: 600 }
                        }
                        icon={<EditOutlined />}
                        onClick={() => onOpenEditor(item)}
                        data-testid={`btn-open-class-plan-${item.id}`}
                      >
                        {isEnglish ? 'Edit Plans' : 'Mở giáo án'}
                      </Button>
                    </>
                  )}
                </Space>
              </div>

              {expanded && (
                <div
                  style={{ marginTop: 14, paddingTop: 14, borderTop: '1px dashed #e2e8f0' }}
                  data-testid={`inline-session-roadmap-${item.id}`}
                >
                  <ClassroomCurriculumPanel
                    cls={item}
                    lessonPlans={item.lessonPlans || {}}
                    currentSessionIndex={
                      sessionFilter !== 'ALL' ? Number(sessionFilter) : null
                    }
                    userRole={String(currentUser?.role || 'lesson_planner').toLowerCase()}
                    currentUser={currentUser}
                    lessonPlanOnly={true}
                    onSessionPlansMutated={onClassPlansMutated}
                    onOpenEditor={(planOrIdx) => {
                      const idx =
                        typeof planOrIdx === 'object'
                          ? planOrIdx?.sessionIndex
                          : planOrIdx;
                      onOpenEditor(item, idx);
                    }}
                  />
                </div>
              )}
            </List.Item>
          );
        }}
      />
    </div>
  );
}
