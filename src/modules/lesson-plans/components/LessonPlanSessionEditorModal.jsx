import React from 'react';
import {
  Alert,
  Button,
  Col,
  Input,
  Modal,
  Radio,
  Row,
  Select,
  Space,
  Tag,
  Typography,
} from 'antd';
import { BookOutlined } from '@ant-design/icons';
import { LESSON_PLAN_STATUS } from '../../../shared/models/classroom.model';

const { Text } = Typography;
const { TextArea } = Input;

export function LessonPlanSessionEditorModal({
  isEnglish,
  isMobile,
  editingClass,
  onClose,
  onSave,
  savingPlan,
  conflictBanner,
  onReloadConflict,
  sessionIndex,
  sessionOptions,
  onSessionChange,
  unitWeek,
  setUnitWeek,
  lessonTitle,
  setLessonTitle,
  objectives,
  setObjectives,
  readingLessonGoals,
  setReadingLessonGoals,
  writingLessonGoals,
  setWritingLessonGoals,
  studentPrep,
  setStudentPrep,
  homework,
  setHomework,
  teacherNotes,
  setTeacherNotes,
  slideLink,
  setSlideLink,
  planStatus,
  onPlanStatusChange,
  attachedPrivateMaterials,
  onAttachedMaterialChange,
  materials,
  markTyped,
}) {
  return (
    <Modal
      open={Boolean(editingClass)}
      onCancel={onClose}
      onOk={onSave}
      confirmLoading={savingPlan}
      width={isMobile ? 'calc(100vw - 24px)' : 760}
      okText={isEnglish ? 'Save Lesson Plan' : 'Lưu Giáo Án'}
      cancelText={isEnglish ? 'Close' : 'Đóng'}
      title={
        <Space wrap>
          <BookOutlined style={{ color: '#2563eb' }} />
          <span>{editingClass?.name || editingClass?.id}</span>
          <Tag color="geekblue">
            {isEnglish ? `Session ${sessionIndex}` : `Buổi ${sessionIndex}`}
          </Tag>
        </Space>
      }
      destroyOnHidden
    >
      {editingClass && (
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          {conflictBanner && (
            <Alert
              type="error"
              showIcon
              message={conflictBanner}
              action={
                <Button size="small" onClick={onReloadConflict}>
                  {isEnglish ? 'Reload Latest' : 'Tải bản mới'}
                </Button>
              }
            />
          )}

          <div>
            <Text strong style={{ display: 'block', marginBottom: 4 }}>
              {isEnglish ? 'Session' : 'Chọn buổi học'}
            </Text>
            <Select
              style={{ width: '100%' }}
              value={sessionIndex}
              options={sessionOptions}
              onChange={(val) => onSessionChange(editingClass, val, false)}
              data-testid="lesson-plan-session-select"
            />
          </div>

          <Row gutter={12}>
            <Col xs={24} sm={10}>
              <Text strong style={{ display: 'block', marginBottom: 4 }}>
                Unit / Week
              </Text>
              <Input
                value={unitWeek}
                onChange={markTyped(setUnitWeek)}
                placeholder="Unit 1 Week 1 · Lesson 1"
                data-testid="lesson-plan-unit-input"
              />
            </Col>
            <Col xs={24} sm={14}>
              <Text strong style={{ display: 'block', marginBottom: 4 }}>
                {isEnglish
                  ? 'Lesson Title / Text Set & Essential Question'
                  : 'Tên bài học / Text Set & Essential Question'}
              </Text>
              <TextArea
                autoSize={{ minRows: 2, maxRows: 4 }}
                value={lessonTitle}
                onChange={markTyped(setLessonTitle)}
                placeholder={'Text Set 1: ...\nEssential Question: ...'}
                data-testid="lesson-plan-title-input"
              />
            </Col>
          </Row>

          <div>
            <Text strong style={{ display: 'block', marginBottom: 4 }}>
              {isEnglish ? 'Objectives' : 'Mục tiêu bài học'}
            </Text>
            <TextArea
              autoSize={{ minRows: 2, maxRows: 5 }}
              value={objectives}
              onChange={markTyped(setObjectives)}
              data-testid="lesson-plan-objectives-input"
            />
          </div>

          <Row gutter={12}>
            <Col xs={24} sm={12}>
              <Text strong style={{ display: 'block', marginBottom: 4 }}>
                {isEnglish ? 'Reading Lesson Goals' : 'Mục tiêu Reading (Wonders)'}
              </Text>
              <TextArea
                autoSize={{ minRows: 2, maxRows: 4 }}
                value={readingLessonGoals}
                onChange={markTyped(setReadingLessonGoals)}
              />
            </Col>
            <Col xs={24} sm={12}>
              <Text strong style={{ display: 'block', marginBottom: 4 }}>
                {isEnglish ? 'Writing Lesson Goals' : 'Mục tiêu Writing (Wonders)'}
              </Text>
              <TextArea
                autoSize={{ minRows: 2, maxRows: 4 }}
                value={writingLessonGoals}
                onChange={markTyped(setWritingLessonGoals)}
              />
            </Col>
          </Row>

          <Row gutter={12}>
            <Col xs={24} sm={12}>
              <Text strong style={{ display: 'block', marginBottom: 4 }}>
                {isEnglish ? 'Student Preparation' : 'Chuẩn bị của học viên'}
              </Text>
              <TextArea
                autoSize={{ minRows: 2, maxRows: 4 }}
                value={studentPrep}
                onChange={markTyped(setStudentPrep)}
              />
            </Col>
            <Col xs={24} sm={12}>
              <Text strong style={{ display: 'block', marginBottom: 4 }}>
                {isEnglish ? 'Homework' : 'Bài tập về nhà'}
              </Text>
              <TextArea
                autoSize={{ minRows: 2, maxRows: 4 }}
                value={homework}
                onChange={markTyped(setHomework)}
              />
            </Col>
          </Row>

          <div>
            <Text strong style={{ display: 'block', marginBottom: 4 }}>
              {isEnglish
                ? 'Attach Private Reference Materials'
                : 'Đính kèm Tài liệu tham khảo riêng tư'}
            </Text>
            <Select
              mode="multiple"
              allowClear
              style={{ width: '100%' }}
              placeholder={
                isEnglish
                  ? 'Select private materials for this session...'
                  : 'Chọn tài liệu riêng tư gắn vào buổi học...'
              }
              value={attachedPrivateMaterials.map((m) => m.id)}
              onChange={onAttachedMaterialChange}
              options={materials.map((m) => ({
                value: m.id,
                label: `🔒 ${m.title || m.fileName}`,
              }))}
            />
          </div>

          <Row gutter={12} align="middle">
            <Col xs={24} sm={14}>
              <Text strong style={{ display: 'block', marginBottom: 4 }}>
                {isEnglish ? 'Slide Link' : 'Liên kết Slide'}
              </Text>
              <Input
                value={slideLink}
                onChange={markTyped(setSlideLink)}
                placeholder="https://docs.google.com/presentation/..."
              />
            </Col>
            <Col xs={24} sm={10}>
              <Text strong style={{ display: 'block', marginBottom: 4 }}>
                {isEnglish ? 'Status' : 'Trạng thái'}
              </Text>
              <Radio.Group
                value={planStatus}
                onChange={(e) => onPlanStatusChange(e.target.value)}
              >
                <Radio value={LESSON_PLAN_STATUS.READY}>🟢 Ready</Radio>
                <Radio value={LESSON_PLAN_STATUS.DRAFT}>✏️ Draft</Radio>
              </Radio.Group>
            </Col>
          </Row>

          <div>
            <Text strong style={{ display: 'block', marginBottom: 4 }}>
              {isEnglish ? 'Teacher Notes (Internal)' : 'Ghi chú nội bộ cho giáo viên'}
            </Text>
            <TextArea
              autoSize={{ minRows: 2, maxRows: 4 }}
              value={teacherNotes}
              onChange={markTyped(setTeacherNotes)}
            />
          </div>
        </Space>
      )}
    </Modal>
  );
}
