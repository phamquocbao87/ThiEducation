import React from 'react';
import { Button, Col, Form, Input, Row, Select, Space, Tag, Typography } from 'antd';
import {
  CheckCircleFilled,
  ClockCircleOutlined,
  CloseOutlined,
  EyeOutlined,
  RocketOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import {
  computeQuickDueAtLocalInput,
  formatGradeShortLabel,
  getHubTopicMeta,
} from '../models/hubCatalogSort.model';

const { Text } = Typography;

/**
 * Reusable compact Exercise Configuration panel used inside ExerciseBuilderModal:
 * - Supports 1..N Multi-Select Hub Cart (`selectedHubItems`)
 * - Supports 1-click Instant Class Assignment (`instantClassIds` + `classOptions`)
 * - Supports both Side-column card (`compactTopBar = false`) and Slim top bar (`compactTopBar = true`)
 */
export const ExerciseMetadataFields = ({
  form,
  isEnglish,
  t,
  isMobile,
  isHubMode,
  isManualMode,
  isEditing = false,
  compactTopBar = false,
  selectedHubItem,
  selectedHubItems = [],
  onRemoveHubItem,
  onClearAllHubItems,
  onPreviewHubSkill,
  classOptions = [],
  instantClassIds = [],
  onChangeInstantClassIds,
}) => {
  const effectiveHubList =
    Array.isArray(selectedHubItems) && selectedHubItems.length > 0
      ? selectedHubItems
      : selectedHubItem?.lakSkillId
        ? [selectedHubItem]
        : [];
  const isMultiHub = isHubMode && effectiveHubList.length >= 2;
  const singleHubItem = effectiveHubList.length === 1 ? effectiveHubList[0] : null;
  const eligibleClasses = classOptions.filter((c) => !c.disabled);

  const applyDuePreset = (preset) => {
    form.setFieldsValue({ dueAt: computeQuickDueAtLocalInput(preset) });
  };

  const duePresetChips = (
    <Space size={4} wrap>
      <Tag
        color="blue"
        data-testid="due-preset-tonight"
        style={{ cursor: 'pointer', margin: 0, fontSize: 11, borderRadius: 999 }}
        onClick={() => applyDuePreset('TONIGHT_21')}
      >
        {isEnglish ? 'Tonight 9pm' : 'Tối nay 21:00'}
      </Tag>
      <Tag
        color="geekblue"
        data-testid="due-preset-2d"
        style={{ cursor: 'pointer', margin: 0, fontSize: 11, borderRadius: 999 }}
        onClick={() => applyDuePreset('PLUS_2D')}
      >
        {isEnglish ? '+2 days' : '+2 ngày'}
      </Tag>
      <Tag
        color="purple"
        data-testid="due-preset-7d"
        style={{ cursor: 'pointer', margin: 0, fontSize: 11, borderRadius: 999 }}
        onClick={() => applyDuePreset('PLUS_7D')}
      >
        {isEnglish ? '+1 week' : '+1 tuần'}
      </Tag>
      <Tag
        style={{ cursor: 'pointer', margin: 0, fontSize: 11, borderRadius: 999 }}
        onClick={() => applyDuePreset('CLEAR')}
      >
        {isEnglish ? 'Clear' : 'Xoá'}
      </Tag>
    </Space>
  );

  const renderInstantAssignField = (compact = false) => {
    if (isEditing || classOptions.length === 0 || !onChangeInstantClassIds) return null;
    const allSelected =
      eligibleClasses.length > 0 && eligibleClasses.every((c) => instantClassIds.includes(c.classId));

    return (
      <div
        data-testid="instant-assign-classes-block"
        style={{
          padding: compact ? '8px 10px' : '9px 11px',
          borderRadius: 10,
          backgroundColor: instantClassIds.length > 0 ? '#f0fdf4' : '#f8fafc',
          border: instantClassIds.length > 0 ? '1.5px solid #86efac' : '1px solid #e2e8f0',
          marginBottom: compact ? 0 : 10,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 4,
            marginBottom: 5,
          }}
        >
          <span style={{ fontSize: 12.5, fontWeight: 600, color: '#14532d' }}>
            <TeamOutlined style={{ marginRight: 5, color: '#16a34a' }} />
            {isEnglish ? 'Assign Immediately to Class (Optional)' : 'Giao Ngay Cho Lớp Học (Tuỳ chọn)'}
          </span>
          {eligibleClasses.length >= 2 && (
            <Tag
              color={allSelected ? 'green' : 'default'}
              data-testid="btn-instant-select-all-classes"
              style={{ cursor: 'pointer', margin: 0, fontSize: 11, borderRadius: 999 }}
              onClick={() =>
                onChangeInstantClassIds(allSelected ? [] : eligibleClasses.map((c) => c.classId))
              }
            >
              {allSelected
                ? isEnglish
                  ? 'Clear classes'
                  : 'Bỏ chọn lớp'
                : isEnglish
                  ? `+ All ${eligibleClasses.length} classes`
                  : `+ Chọn cả ${eligibleClasses.length} lớp`}
            </Tag>
          )}
        </div>

        <Select
          mode="multiple"
          allowClear
          maxTagCount="responsive"
          data-testid="select-instant-assign-classes"
          value={instantClassIds}
          onChange={onChangeInstantClassIds}
          placeholder={
            isEnglish
              ? 'Leave empty to save to bank only, or select class(es)...'
              : 'Để trống nếu chỉ lưu vào Kho Đề, hoặc chọn lớp giao luôn...'
          }
          style={{ width: '100%' }}
          options={classOptions.map((opt) => ({
            value: opt.classId,
            disabled: opt.disabled,
            label: `${opt.className} (${opt.studentCount} ${isEnglish ? 'students' : 'HV'})`,
          }))}
        />
      </div>
    );
  };

  if (compactTopBar) {
    return (
      <div
        style={{
          padding: isMobile ? '10px 12px' : '12px 14px',
          borderRadius: 12,
          backgroundColor: '#f8fafc',
          border: '1px solid #e2e8f0',
          marginBottom: 12,
        }}
      >
        <Row gutter={[10, 8]}>
          <Col xs={24} md={10}>
            <Form.Item
              name="title"
              label={t('exercises.exerciseTitle', isEnglish ? 'Exercise Title' : 'Tên Bài Tập')}
              rules={[
                {
                  required: true,
                  message: isEnglish ? 'Please enter exercise title' : 'Vui lòng nhập tên bài tập',
                },
              ]}
              style={{ marginBottom: 8 }}
            >
              <Input
                data-testid="input-exercise-title"
                placeholder={t(
                  'exercises.exerciseTitlePlaceholder',
                  isEnglish ? 'Enter exercise title...' : 'Nhập tên bài tập...'
                )}
                style={{ width: '100%', height: 38, borderRadius: 8 }}
              />
            </Form.Item>
          </Col>

          <Col xs={12} md={4}>
            <Form.Item
              name="status"
              label={t('exercises.status', isEnglish ? 'Status' : 'Trạng Thái')}
              style={{ marginBottom: 8 }}
            >
              <Select
                data-testid="select-exercise-status"
                options={[
                  { value: 'DRAFT', label: t('exercises.statusDraft', isEnglish ? 'Draft' : 'Bản Nháp') },
                  {
                    value: 'PUBLISHED',
                    label: t('exercises.statusPublished', isEnglish ? 'Published' : 'Đã Xuất Bản'),
                  },
                ]}
                style={{ width: '100%', height: 38 }}
              />
            </Form.Item>
          </Col>

          <Col xs={12} md={3}>
            <Form.Item
              name="attemptsAllowed"
              label={t('exercises.attemptsAllowed', isEnglish ? 'Attempts' : 'Số Lần Làm')}
              style={{ marginBottom: 8 }}
            >
              <Input type="number" min="1" style={{ width: '100%', height: 38, borderRadius: 8 }} />
            </Form.Item>
          </Col>

          <Col xs={24} md={7}>
            <Form.Item
              name="dueAt"
              label={
                <Space size={6} wrap>
                  <span>{t('exercises.dueAt', isEnglish ? 'Due Date' : 'Hạn Nộp')}</span>
                  {duePresetChips}
                </Space>
              }
              style={{ marginBottom: 8 }}
            >
              <Input
                type="datetime-local"
                data-testid="input-exercise-due-at"
                style={{ width: '100%', height: 38, borderRadius: 8 }}
              />
            </Form.Item>
          </Col>

          <Col xs={24} md={isEditing || classOptions.length === 0 ? 24 : 13}>
            <Form.Item
              name="description"
              label={t('exercises.instructions', isEnglish ? 'Instructions (Optional)' : 'Hướng Dẫn Làm Bài (Tuỳ chọn)')}
              style={{ marginBottom: 0 }}
            >
              <Input.TextArea
                placeholder={t(
                  'exercises.instructionsPlaceholder',
                  isEnglish ? 'Short instructions for learners...' : 'Ghi chú hướng dẫn ngắn gọn cho học viên...'
                )}
                autoSize={{ minRows: 1, maxRows: 3 }}
                style={{ borderRadius: 8 }}
              />
            </Form.Item>
          </Col>

          {!isEditing && classOptions.length > 0 && (
            <Col xs={24} md={11}>
              {renderInstantAssignField(true)}
            </Col>
          )}
        </Row>
      </div>
    );
  }

  const singleTopic = singleHubItem ? getHubTopicMeta(singleHubItem) : null;

  return (
    <div
      data-testid="exercise-settings-side-card"
      style={{
        padding: isMobile ? 12 : 14,
        borderRadius: 12,
        backgroundColor: '#ffffff',
        border: '1px solid #e2e8f0',
        boxShadow: '0 1px 4px rgba(15, 23, 42, 0.04)',
      }}
    >
      <div style={{ marginBottom: 10 }}>
        <Text strong style={{ fontSize: 13.5, color: '#0f172a' }}>
          ⚙️ {isEnglish ? 'Assignment Settings' : 'Thiết Lập Bài Tập'}
        </Text>
      </div>

      {isHubMode && (
        <div
          data-testid="selected-hub-summary-card"
          style={{
            padding: '10px 12px',
            borderRadius: 10,
            marginBottom: 12,
            backgroundColor: effectiveHubList.length > 0 ? '#eff6ff' : '#f8fafc',
            border: effectiveHubList.length > 0 ? '1.5px solid #60a5fa' : '1.5px dashed #cbd5e1',
          }}
        >
          {isMultiHub ? (
            <div data-testid="selected-hub-cart-list">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 6,
                }}
              >
                <Text strong style={{ fontSize: 12.5, color: '#1d4ed8' }}>
                  🛒{' '}
                  {isEnglish
                    ? `Selected ${effectiveHubList.length} items (independent scoring)`
                    : `Đã chọn ${effectiveHubList.length} bài (chấm điểm độc lập từng bài)`}
                </Text>
                {onClearAllHubItems && (
                  <Button
                    size="small"
                    type="link"
                    danger
                    className="lak-nowrap-btn"
                    onClick={onClearAllHubItems}
                    style={{ padding: 0, height: 20, fontSize: 11.5, flexShrink: 0 }}
                  >
                    {isEnglish ? 'Clear all' : 'Xoá hết'}
                  </Button>
                )}
              </div>

              <div
                style={{
                  maxHeight: 150,
                  overflowY: 'auto',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 5,
                  paddingRight: 2,
                }}
              >
                {effectiveHubList.map((item, idx) => (
                  <div
                    key={item.lakSkillId}
                    data-testid={`cart-item-${item.lakSkillId}`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 6,
                      padding: '5px 8px',
                      borderRadius: 7,
                      backgroundColor: '#ffffff',
                      border: '1px solid #bfdbfe',
                    }}
                  >
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <Text
                        ellipsis={{ tooltip: item.title }}
                        style={{ fontSize: 12, fontWeight: 600, color: '#0f172a', display: 'block' }}
                      >
                        {idx + 1}. [{formatGradeShortLabel(item, isEnglish)}]{' '}
                        {item.activityKind === 'GAME' ? '🎮 ' : ''}
                        {item.title}
                      </Text>
                    </div>
                    <Space size={2} style={{ flexShrink: 0 }}>
                      {onPreviewHubSkill && (
                        <Button
                          size="small"
                          type="text"
                          icon={<EyeOutlined />}
                          onClick={() => onPreviewHubSkill(item.lakSkillId)}
                          style={{ height: 24, width: 24, minWidth: 24, padding: 0, color: '#0284c7' }}
                        />
                      )}
                      {onRemoveHubItem && (
                        <Button
                          size="small"
                          type="text"
                          danger
                          icon={<CloseOutlined />}
                          data-testid={`btn-remove-cart-${item.lakSkillId}`}
                          onClick={() => onRemoveHubItem(item.lakSkillId)}
                          style={{ height: 24, width: 24, minWidth: 24, padding: 0 }}
                        />
                      )}
                    </Space>
                  </div>
                ))}
              </div>
            </div>
          ) : singleHubItem ? (
            <div>
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8, marginBottom: 4 }}>
                <Space size={4} wrap style={{ flex: 1, minWidth: 0 }}>
                  <Tag color="blue" style={{ margin: 0, fontSize: 11, fontWeight: 600 }}>
                    <CheckCircleFilled /> {formatGradeShortLabel(singleHubItem, isEnglish)}
                  </Tag>
                  {singleTopic && (
                    <Tag color={singleTopic.tagColor} style={{ margin: 0, fontSize: 11 }}>
                      {singleTopic.icon} {isEnglish ? singleTopic.labelEn : singleTopic.labelVi}
                    </Tag>
                  )}
                </Space>
                <Space size={4} style={{ flexShrink: 0 }}>
                  {onPreviewHubSkill && (
                    <Button
                      size="small"
                      type="link"
                      icon={<EyeOutlined />}
                      className="lak-nowrap-btn"
                      data-testid="btn-preview-selected-single-hub"
                      style={{ padding: 0, height: 22, whiteSpace: 'nowrap', flexShrink: 0 }}
                      onClick={() => onPreviewHubSkill(singleHubItem.lakSkillId)}
                    >
                      {isEnglish ? 'Preview' : 'Xem thử'}
                    </Button>
                  )}
                  {!isEditing && onRemoveHubItem && (
                    <Button
                      size="small"
                      type="text"
                      danger
                      icon={<CloseOutlined />}
                      data-testid={`btn-remove-cart-${singleHubItem.lakSkillId}`}
                      onClick={() => onRemoveHubItem(singleHubItem.lakSkillId)}
                      style={{ height: 22, width: 22, minWidth: 22, padding: 0 }}
                    />
                  )}
                </Space>
              </div>
              <div style={{ fontWeight: 700, fontSize: 13, color: '#1e3a8a', lineHeight: 1.35 }}>
                {singleHubItem.title}
              </div>
              <Text type="secondary" style={{ fontSize: 11.5 }}>
                <RocketOutlined />{' '}
                {singleHubItem.activityKind === 'GAME'
                  ? isEnglish
                    ? '5-Scene Interactive Game • Auto-scored'
                    : 'Trò chơi tương tác 5 cảnh • Tự động chấm điểm'
                  : isEnglish
                    ? `${singleHubItem.itemCount || 10} interactive questions • Auto-scored`
                    : `${singleHubItem.itemCount || 10} câu hỏi từng bước • Tự động lưu điểm`}
              </Text>
            </div>
          ) : (
            <Text type="secondary" style={{ fontSize: 12.5, display: 'block' }}>
              {isEditing
                ? isEnglish
                  ? '👈 Select a skill or game on the left to update this exercise.'
                  : '👈 Chọn một bài tập hoặc game bên trái để cập nhật đề này.'
                : isEnglish
                  ? '👈 Tick one or multiple skills & games on the left to create & assign in bulk.'
                  : '👈 Tích chọn 1 hoặc nhiều bài tập & game bên trái để tạo đề hàng loạt.'}
            </Text>
          )}
        </div>
      )}

      {isMultiHub ? (
        <Form.Item
          name="batchPrefix"
          label={isEnglish ? 'Batch Label / Title Prefix (Optional)' : 'Nhãn Đợt Giao / Tiền Tố Tên (Tuỳ chọn)'}
          style={{ marginBottom: 10 }}
        >
          <Input
            data-testid="input-batch-prefix"
            placeholder={
              isEnglish
                ? 'e.g. Week 3 Homework (optional)'
                : 'VD: Tuần 3 / Bài về nhà (bỏ trống sẽ đặt mặc định [Lớp X] Tên bài)'
            }
            style={{ width: '100%', height: 38, borderRadius: 8 }}
          />
        </Form.Item>
      ) : (
        <Form.Item
          name="title"
          label={t('exercises.exerciseTitle', isEnglish ? 'Exercise Title' : 'Tên Bài Tập')}
          rules={[{ required: true, message: isEnglish ? 'Please enter exercise title' : 'Vui lòng nhập tên bài tập' }]}
          style={{ marginBottom: 10 }}
        >
          <Input
            data-testid="input-exercise-title"
            placeholder={
              isManualMode
                ? isEnglish
                  ? 'e.g. Practice Book pp. 12–15 / Unit 2 Review'
                  : 'VD: Bài tập Sách trang 12–15 / Ôn tập Unit 2'
                : t('exercises.exerciseTitlePlaceholder', isEnglish ? 'Enter exercise title...' : 'Nhập tên bài tập...')
            }
            style={{ width: '100%', height: 38, borderRadius: 8 }}
          />
        </Form.Item>
      )}

      {renderInstantAssignField(false)}

      <Row gutter={[10, 0]}>
        <Col xs={12} sm={12}>
          <Form.Item
            name="status"
            label={t('exercises.status', isEnglish ? 'Status' : 'Trạng Thái')}
            style={{ marginBottom: 10 }}
          >
            <Select
              data-testid="select-exercise-status"
              options={[
                { value: 'DRAFT', label: t('exercises.statusDraft', isEnglish ? 'Draft' : 'Bản Nháp') },
                {
                  value: 'PUBLISHED',
                  label: t('exercises.statusPublished', isEnglish ? 'Published' : 'Đã Xuất Bản'),
                },
              ]}
              style={{ width: '100%', height: 38 }}
            />
          </Form.Item>
        </Col>
        <Col xs={12} sm={12}>
          <Form.Item
            name="attemptsAllowed"
            label={t('exercises.attemptsAllowed', isEnglish ? 'Allowed Attempts' : 'Số Lần Làm')}
            style={{ marginBottom: 10 }}
          >
            <Input type="number" min="1" style={{ width: '100%', height: 38, borderRadius: 8 }} />
          </Form.Item>
        </Col>
      </Row>

      <div style={{ marginBottom: 4 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 4,
            marginBottom: 4,
          }}
        >
          <span style={{ fontSize: 13, fontWeight: 500, color: '#1e293b' }}>
            <ClockCircleOutlined style={{ marginRight: 4, color: '#64748b' }} />
            {t('exercises.dueAt', isEnglish ? 'Due Date & Time' : 'Hạn Nộp Bài')}
          </span>
          {duePresetChips}
        </div>
        <Form.Item name="dueAt" style={{ marginBottom: isManualMode || isMultiHub ? 0 : 10 }}>
          <Input
            type="datetime-local"
            data-testid="input-exercise-due-at"
            style={{ width: '100%', height: 38, borderRadius: 8 }}
          />
        </Form.Item>
      </div>

      {!isManualMode && !isMultiHub && (
        <Form.Item
          name="description"
          label={t('exercises.instructions', isEnglish ? 'Instructions' : 'Hướng Dẫn Làm Bài')}
          style={{ marginBottom: 0 }}
        >
          <Input.TextArea
            placeholder={t(
              'exercises.instructionsPlaceholder',
              isEnglish ? 'Enter instructions for learners...' : 'Nhập hướng dẫn làm bài cho học viên...'
            )}
            autoSize={{ minRows: 2, maxRows: 3 }}
            style={{ borderRadius: 8 }}
          />
        </Form.Item>
      )}
    </div>
  );
};
