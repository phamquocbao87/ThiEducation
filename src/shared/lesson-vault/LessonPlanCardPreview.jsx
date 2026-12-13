import React, { useState } from 'react';
import { Button, Col, Row, Space, Tag, Typography } from 'antd';
import { EyeOutlined, LinkOutlined } from '@ant-design/icons';
import { FormattedText } from '../components/controls';
import { PrivateMaterialPreviewModal } from '../components/PrivateMaterialPreviewModal';
import { MaterialPreviewModal } from '../../modules/materials/components/MaterialPreviewModal';
import { formatGradeShortLabel, LESSON_HUB_USAGE_MODES } from '../practice-hub';
import { getVaultLevelMeta, TEMPLATE_SCOPES } from './lessonPlanVault.model';

const { Text } = Typography;

/**
 * Hiển thị chi tiết 2 cột của một Giáo Án Mẫu giống hệt 100% khung hiển thị buổi học thực tế
 * (`Objectives`, `Reading/Writing Goals`, `Student Prep`, `Homework`, `Attached Materials + pp.`, `LAK Hub`)
 */
export function LessonPlanCardPreview({ template, isEnglish = true, compact = false }) {
  const [previewMaterial, setPreviewMaterial] = useState(null);
  const [privatePreviewMaterial, setPrivatePreviewMaterial] = useState(null);

  if (!template) return null;

  const levelMeta = getVaultLevelMeta(template.curriculumLevel, isEnglish);
  const isPersonal = template.templateScope === TEMPLATE_SCOPES.PERSONAL;
  const isShared = template.templateScope === TEMPLATE_SCOPES.SHARED;
  const attachedMaterials = Array.isArray(template.attachedMaterials) ? template.attachedMaterials : [];
  const attachedHub = Array.isArray(template.attachedHubActivities) ? template.attachedHubActivities : [];

  const handleOpenMaterial = (mat) => {
    if (!mat) return;
    if (mat.matchScope === 'PRIVATE_VAULT') {
      setPrivatePreviewMaterial(mat);
      return;
    }
    setPreviewMaterial(mat);
  };

  return (
    <div
      data-testid={`lesson-vault-preview-${template.id}`}
      style={{
        backgroundColor: '#ffffff',
        border: '1px solid #dbeafe',
        borderRadius: 12,
        padding: compact ? 12 : 16,
      }}
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          paddingBottom: 10,
          marginBottom: 12,
          borderBottom: '1px solid #f1f5f9',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, minWidth: 0, flex: 1 }}>
          <Tag color="blue" style={{ margin: 0, fontWeight: 700, whiteSpace: 'nowrap' }}>
            {template.code || levelMeta.shortCode}
          </Tag>
          <Text strong style={{ fontSize: 14, color: '#0f172a', whiteSpace: 'pre-line' }}>
            {template.lessonTitle}
          </Text>
          {template.unitWeek && (
            <Tag color="cyan" style={{ margin: 0, fontWeight: 600 }}>
              {template.unitWeek}
            </Tag>
          )}
        </div>

        <Space size={6} wrap>
          <Tag color={isPersonal ? 'purple' : isShared ? 'cyan' : 'geekblue'} style={{ margin: 0, whiteSpace: 'nowrap' }}>
            {isPersonal
              ? isEnglish
                ? '👤 My Template'
                : '👤 Mẫu Cá Nhân'
              : isShared
              ? isEnglish
                ? '🌐 Shared (Level)'
                : '🌐 Dùng Chung Cấp Độ'
              : isEnglish
              ? '🏛️ Official'
              : '🏛️ Mẫu Chuẩn'}
          </Tag>
          <Tag color="default" style={{ margin: 0, whiteSpace: 'nowrap' }}>
            v{template.version || 1}
          </Tag>
        </Space>
      </div>

      <Row gutter={[14, 14]}>
        <Col xs={24} md={compact ? 24 : 12} xl={12}>
          <div
            style={{
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: 8,
              padding: 12,
              height: '100%',
            }}
          >
            <Text strong style={{ fontSize: 12, color: '#096dd9', display: 'block', marginBottom: 6 }}>
              🎯 {isEnglish ? 'Lesson Objectives & Phonics:' : 'Mục Tiêu Bài Học & Ngữ Âm:'}
            </Text>
            <div style={{ fontSize: 12, color: '#1e293b', lineHeight: '20px', whiteSpace: 'pre-line' }}>
              {Array.isArray(template.objectives) && template.objectives.length > 0 ? (
                template.objectives.map((obj, idx) => (
                  <div key={idx}>
                    <FormattedText content={obj} />
                  </div>
                ))
              ) : (
                <FormattedText
                  content={template.objectives}
                  fallback={isEnglish ? 'No objectives specified.' : 'Chưa nhập mục tiêu bài học.'}
                />
              )}
            </div>
          </div>
        </Col>

        <Col xs={24} md={compact ? 24 : 12} xl={12}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {template.readingLessonGoals && (
              <div
                style={{
                  backgroundColor: '#eff6ff',
                  border: '1px solid #bfdbfe',
                  borderRadius: 8,
                  padding: 10,
                }}
              >
                <Text strong style={{ fontSize: 12, color: '#1d4ed8', display: 'block', marginBottom: 3 }}>
                  📖 {isEnglish ? 'Reading Lesson Goals:' : 'Mục Tiêu Đọc Hiểu:'}
                </Text>
                <Text style={{ fontSize: 12, color: '#1e293b', whiteSpace: 'pre-line', display: 'block' }}>
                  {template.readingLessonGoals}
                </Text>
              </div>
            )}

            {template.writingLessonGoals && (
              <div
                style={{
                  backgroundColor: '#f0fdf4',
                  border: '1px solid #bbf7d0',
                  borderRadius: 8,
                  padding: 10,
                }}
              >
                <Text strong style={{ fontSize: 12, color: '#15803d', display: 'block', marginBottom: 3 }}>
                  ✍️ {isEnglish ? 'Writing Lesson Goals:' : 'Mục Tiêu Kỹ Năng Viết:'}
                </Text>
                <Text style={{ fontSize: 12, color: '#1e293b', whiteSpace: 'pre-line', display: 'block' }}>
                  {template.writingLessonGoals}
                </Text>
              </div>
            )}

            <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 8, padding: 10 }}>
              <Text strong style={{ fontSize: 12, color: '#389e0d', display: 'block', marginBottom: 3 }}>
                📖 {isEnglish ? 'Student Pre-Class Reading:' : 'Học Sinh Đọc Chuẩn Bị:'}
              </Text>
              <Text style={{ fontSize: 12, color: '#262626', whiteSpace: 'pre-line', display: 'block' }}>
                {template.studentPrep || (isEnglish ? 'None required' : 'Không có yêu cầu đọc trước')}
              </Text>
            </div>

            <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 8, padding: 10 }}>
              <Text strong style={{ fontSize: 12, color: '#cf1322', display: 'block', marginBottom: 3 }}>
                📚 {isEnglish ? 'Homework & Practice Tasks:' : 'Bài Tập Về Nhà:'}
              </Text>
              <Text style={{ fontSize: 12, color: '#262626', whiteSpace: 'pre-line', display: 'block' }}>
                {template.homework || (isEnglish ? 'No homework assigned' : 'Chưa có bài tập về nhà')}
              </Text>
            </div>

            {attachedMaterials.length > 0 && (
              <div
                style={{
                  backgroundColor: '#faf5ff',
                  border: '1px solid #d8b4fe',
                  borderRadius: 8,
                  padding: 10,
                }}
              >
                <Text strong style={{ fontSize: 12, color: '#6b21a8', display: 'block', marginBottom: 6 }}>
                  📎{' '}
                  {isEnglish
                    ? `Attached Session Materials (${attachedMaterials.length}):`
                    : `Tài Liệu Đính Kèm Buổi Học (${attachedMaterials.length}):`}
                </Text>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {attachedMaterials.map((mat, idx) => (
                    <div
                      key={`${mat.id || idx}_${idx}`}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: 6,
                        padding: '6px 10px',
                        borderRadius: 8,
                        backgroundColor: '#ffffff',
                        border: '1px solid #d8b4fe',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', minWidth: 160, flex: '1 1 200px' }}>
                        <Tag
                          color={mat.matchScope === 'PRIVATE_VAULT' ? 'geekblue' : mat.type === 'AUDIO' ? 'orange' : 'purple'}
                          style={{ margin: 0, fontSize: 10, fontWeight: 700, flexShrink: 0, whiteSpace: 'nowrap' }}
                        >
                          {mat.matchScope === 'PRIVATE_VAULT' ? (isEnglish ? 'INTERNAL' : 'NỘI BỘ') : mat.type || 'PDF'}
                        </Tag>
                        <Text strong style={{ fontSize: 12, color: '#581c87', minWidth: 0, wordBreak: 'break-word' }}>
                          {mat.title}
                        </Text>
                      </div>
                      <Space size={6} wrap>
                        {mat.pageLocation && (
                          <Tag color="gold" style={{ margin: 0, fontSize: 11, fontWeight: 700, color: '#92400e', borderRadius: 6 }}>
                            📍 {mat.pageLocation}
                          </Tag>
                        )}
                        {(mat.url || mat.matchScope === 'PRIVATE_VAULT') && (
                          <Button
                            size="small"
                            type="primary"
                            ghost
                            icon={<EyeOutlined />}
                            onClick={() => handleOpenMaterial(mat)}
                            style={{ borderColor: '#7e22ce', color: '#7e22ce', borderRadius: 6, fontSize: 11 }}
                          >
                            {isEnglish ? 'Preview' : 'Xem trước'}
                          </Button>
                        )}
                      </Space>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {attachedHub.length > 0 && (
              <div
                style={{
                  backgroundColor: '#f0f9ff',
                  border: '1px solid #93c5fd',
                  borderRadius: 8,
                  padding: 10,
                }}
              >
                <Text strong style={{ fontSize: 12, color: '#0369a1', display: 'block', marginBottom: 6 }}>
                  🎮{' '}
                  {isEnglish
                    ? `Interactive Exercises & Games (${attachedHub.length}):`
                    : `Bài Tập & Game LAK Hub (${attachedHub.length}):`}
                </Text>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  {attachedHub.map((act) => (
                    <div
                      key={act.lakSkillId}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: 6,
                        padding: '5px 8px',
                        borderRadius: 6,
                        backgroundColor: '#ffffff',
                        border: '1px solid #bfdbfe',
                      }}
                    >
                      <Space size={6} wrap>
                        <Tag color={act.usageMode === LESSON_HUB_USAGE_MODES.HOMEWORK ? 'green' : 'cyan'} style={{ margin: 0, fontSize: 10 }}>
                          {act.usageMode === LESSON_HUB_USAGE_MODES.HOMEWORK
                            ? isEnglish
                              ? 'HOMEWORK'
                              : 'VỀ NHÀ'
                            : isEnglish
                            ? 'IN-CLASS'
                            : 'TRÊN LỚP'}
                        </Tag>
                        <Text strong style={{ fontSize: 12 }}>
                          {act.title}
                        </Text>
                      </Space>
                      <Tag color="geekblue" style={{ margin: 0, fontSize: 10 }}>
                        {formatGradeShortLabel(act, isEnglish)}
                      </Tag>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {template.slideLink && (
              <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 8, padding: 8 }}>
                <a
                  href={template.slideLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ fontSize: 12, color: '#1677ff', display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  <LinkOutlined /> {isEnglish ? 'Open Presentation Slides' : 'Mở Slide Bài Giảng'}
                </a>
              </div>
            )}

            {template.teacherNotes && (
              <div
                style={{
                  backgroundColor: '#fffbe6',
                  border: '1px solid #ffe58f',
                  padding: '6px 10px',
                  borderRadius: 6,
                  fontSize: 12,
                  color: '#ad6800',
                  fontStyle: 'italic',
                }}
              >
                <strong>{isEnglish ? 'Teacher Internal Note: ' : 'Lưu ý nội bộ GV: '}</strong>"{template.teacherNotes}"
              </div>
            )}
          </div>
        </Col>
      </Row>

      {previewMaterial && (
        <MaterialPreviewModal
          open={Boolean(previewMaterial)}
          material={previewMaterial}
          onClose={() => setPreviewMaterial(null)}
        />
      )}

      {privatePreviewMaterial && (
        <PrivateMaterialPreviewModal
          open={Boolean(privatePreviewMaterial)}
          material={privatePreviewMaterial}
          onClose={() => setPrivatePreviewMaterial(null)}
        />
      )}
    </div>
  );
}
