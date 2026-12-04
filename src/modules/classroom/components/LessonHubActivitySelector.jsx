import React, { useMemo, useState } from 'react';
import { Button, Modal, Segmented, Space, Tag, Tooltip, Typography, message } from 'antd';
import {
  CloseOutlined,
  DesktopOutlined,
  EyeOutlined,
  HomeOutlined,
  PlusOutlined,
  RocketOutlined,
} from '@ant-design/icons';
import { useLanguage } from '../../../core/context/LanguageContext';
import { useIsMobile } from '../../../shared/hooks/useIsMobile';
import {
  formatGradeShortLabel,
  getHubTopicMeta,
  HubCatalogPickerPanel,
  LESSON_HUB_USAGE_MODES,
  PracticeHubBridgeService,
  PracticeHubEmbedDrawer,
  sanitizeLessonHubActivities,
} from '../../../shared/practice-hub';

const { Text } = Typography;

export const LessonHubActivitySelector = ({
  value = [],
  onChange,
  cls = null,
  defaultLevel = 'ALL',
  onHomeworkAdded,
}) => {
  const { isEnglish } = useLanguage();
  const isMobile = useIsMobile();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [embedPreview, setEmbedPreview] = useState({ url: '', title: '' });

  const attachedList = useMemo(
    () => (Array.isArray(value) ? sanitizeLessonHubActivities(value) : []),
    [value]
  );

  const selectedIds = useMemo(() => attachedList.map((x) => x.lakSkillId), [attachedList]);

  const counts = useMemo(() => {
    let inClass = 0;
    let homework = 0;
    for (const a of attachedList) {
      if (a.usageMode === LESSON_HUB_USAGE_MODES.HOMEWORK) homework += 1;
      else inClass += 1;
    }
    return { inClass, homework };
  }, [attachedList]);

  const handleToggleActivity = (hubAct) => {
    if (!hubAct?.lakSkillId) return;
    const exists = attachedList.some((x) => x.lakSkillId === hubAct.lakSkillId);
    if (exists) {
      onChange?.(attachedList.filter((x) => x.lakSkillId !== hubAct.lakSkillId));
    } else {
      const nextItem = {
        ...hubAct,
        usageMode:
          hubAct.activityKind === 'GAME'
            ? LESSON_HUB_USAGE_MODES.IN_CLASS
            : LESSON_HUB_USAGE_MODES.IN_CLASS,
      };
      onChange?.(sanitizeLessonHubActivities([...attachedList, nextItem]));
    }
  };

  const handleChangeUsageMode = (lakSkillId, nextMode) => {
    const updated = attachedList.map((item) =>
      item.lakSkillId === lakSkillId ? { ...item, usageMode: nextMode } : item
    );
    onChange?.(updated);
    if (nextMode === LESSON_HUB_USAGE_MODES.HOMEWORK) {
      const matched = updated.find((x) => x.lakSkillId === lakSkillId);
      if (matched) onHomeworkAdded?.(matched);
    }
  };

  const handleRemove = (lakSkillId) => {
    onChange?.(attachedList.filter((x) => x.lakSkillId !== lakSkillId));
  };

  const handleLaunchPreview = async (lakSkillId) => {
    try {
      const isQc =
        typeof window !== 'undefined' &&
        new URLSearchParams(window.location.search).get('qcTest') === '1';
      const url = await PracticeHubBridgeService.createSignedLaunchUrl({
        classId: cls?.id || '',
        skillId: lakSkillId,
        preview: true,
        embed: !isMobile,
        qcTest: isQc,
      });
      if (isMobile) {
        window.open(url, '_blank', 'noopener,noreferrer');
      } else {
        const found = attachedList.find((x) => x.lakSkillId === lakSkillId);
        setEmbedPreview({ url, title: found?.title || lakSkillId });
      }
    } catch (err) {
      message.error(
        err?.message ||
          (isEnglish ? 'Unable to preview LAK Hub activity' : 'Không thể mở xem thử bài LAK Hub')
      );
    }
  };

  return (
    <div
      data-testid="lesson-hub-selector-box"
      style={{
        padding: isMobile ? 10 : 12,
        borderRadius: 10,
        backgroundColor: '#f0f9ff',
        border: '1px solid #bae6fd',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 8,
          marginBottom: attachedList.length > 0 ? 10 : 0,
        }}
      >
        <Space size={6} wrap>
          <Tag color="blue" style={{ margin: 0, fontWeight: 700, borderRadius: 6 }}>
            <RocketOutlined /> LAK HUB (IXL)
          </Tag>
          {attachedList.length === 0 ? (
            <Text type="secondary" style={{ fontSize: 12 }}>
              {isEnglish
                ? 'Import interactive games for live class or auto-assigned homework.'
                : 'Đính kèm bài tập / game chiếu dạy trực tiếp trên lớp hoặc tự động giao về nhà.'}
            </Text>
          ) : (
            <Space size={4} wrap>
              <Tag color="cyan" style={{ margin: 0, fontSize: 11, fontWeight: 600 }}>
                🎯 {counts.inClass} {isEnglish ? 'In-Class' : 'Trên lớp'}
              </Tag>
              <Tag color="green" style={{ margin: 0, fontSize: 11, fontWeight: 600 }}>
                🏠 {counts.homework} {isEnglish ? 'Homework' : 'Bài về nhà'}
              </Tag>
            </Space>
          )}
        </Space>

        <Button
          size="small"
          type="primary"
          icon={<PlusOutlined />}
          data-testid="btn-open-lesson-hub-picker"
          onClick={() => setPickerOpen(true)}
          style={{
            borderRadius: 7,
            minHeight: isMobile ? 38 : 32,
            fontWeight: 600,
          }}
        >
          {isEnglish
            ? attachedList.length > 0
              ? `Add / Edit (${attachedList.length})`
              : 'Import Exercise / Game'
            : attachedList.length > 0
              ? `Chọn thêm (${attachedList.length})`
              : 'Import Bài Tập / Game'}
        </Button>
      </div>

      {attachedList.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {attachedList.map((item) => {
            const topicMeta = getHubTopicMeta(item);
            const isGame = item.activityKind === 'GAME';
            return (
              <div
                key={item.lakSkillId}
                data-testid={`lesson-hub-attached-${item.lakSkillId}`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 8,
                  padding: '8px 10px',
                  borderRadius: 8,
                  backgroundColor: '#ffffff',
                  border: '1px solid #cbd5e1',
                }}
              >
                <div style={{ flex: 1, minWidth: 180 }}>
                  <Space size={4} wrap style={{ marginBottom: 2 }}>
                    <Tag
                      color={isGame ? 'gold' : 'geekblue'}
                      style={{ margin: 0, fontSize: 10.5, fontWeight: 600 }}
                    >
                      {formatGradeShortLabel(item, isEnglish)}
                    </Tag>
                    <Tag color={topicMeta.tagColor} style={{ margin: 0, fontSize: 10.5 }}>
                      {topicMeta.icon} {isEnglish ? topicMeta.labelEn : topicMeta.labelVi}
                    </Tag>
                    <Text type="secondary" style={{ fontSize: 11 }}>
                      {isGame
                        ? isEnglish
                          ? '🎮 5-Scene Game'
                          : '🎮 Game 5 cảnh'
                        : `✓ ${item.itemCount} ${isEnglish ? 'items' : 'câu'}`}
                    </Text>
                  </Space>
                  <div style={{ fontWeight: 600, fontSize: 13, color: '#0f172a', lineHeight: 1.35 }}>
                    {item.title}
                  </div>
                </div>

                <Space size={6} wrap>
                  <Segmented
                    size="small"
                    data-testid={`seg-hub-usage-${item.lakSkillId}`}
                    value={item.usageMode}
                    onChange={(val) => handleChangeUsageMode(item.lakSkillId, val)}
                    options={[
                      {
                        value: LESSON_HUB_USAGE_MODES.IN_CLASS,
                        label: (
                          <span data-testid={`opt-inclass-${item.lakSkillId}`}>
                            <DesktopOutlined style={{ marginRight: 3 }} />
                            {isEnglish ? 'In-Class' : 'Trên lớp'}
                          </span>
                        ),
                      },
                      {
                        value: LESSON_HUB_USAGE_MODES.HOMEWORK,
                        label: (
                          <span data-testid={`opt-homework-${item.lakSkillId}`}>
                            <HomeOutlined style={{ marginRight: 3 }} />
                            {isEnglish ? 'Homework' : 'Về nhà'}
                          </span>
                        ),
                      },
                    ]}
                  />

                  <Tooltip title={isEnglish ? 'Preview' : 'Xem thử'}>
                    <Button
                      size="small"
                      type="text"
                      icon={<EyeOutlined />}
                      data-testid={`btn-preview-lesson-hub-${item.lakSkillId}`}
                      onClick={() => handleLaunchPreview(item.lakSkillId)}
                      style={{ minHeight: isMobile ? 36 : 28, minWidth: isMobile ? 36 : 28, color: '#0284c7' }}
                    />
                  </Tooltip>

                  <Tooltip title={isEnglish ? 'Remove' : 'Gỡ bỏ'}>
                    <Button
                      size="small"
                      type="text"
                      danger
                      icon={<CloseOutlined />}
                      data-testid={`btn-remove-lesson-hub-${item.lakSkillId}`}
                      onClick={() => handleRemove(item.lakSkillId)}
                      style={{ minHeight: isMobile ? 36 : 28, minWidth: isMobile ? 36 : 28 }}
                    />
                  </Tooltip>
                </Space>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={pickerOpen}
        onCancel={() => setPickerOpen(false)}
        zIndex={1250}
        width={isMobile ? 'calc(100vw - 16px)' : 920}
        style={{ top: isMobile ? 10 : 24, maxWidth: '100%' }}
        title={
          <Space size={8} wrap>
            <RocketOutlined style={{ color: '#0284c7' }} />
            <span>
              {isEnglish
                ? 'Select Interactive Exercises & Games for Lesson Plan'
                : 'Chọn Bài Tập & Game LAK Hub Cho Buổi Học'}
            </span>
            {cls?.name && <Tag color="geekblue">{cls.name}</Tag>}
          </Space>
        }
        footer={
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {isEnglish
                ? `Selected ${attachedList.length} activity(ies) for this session`
                : `Đã chọn ${attachedList.length} bài tập & game cho buổi học này`}
            </Text>
            <Button
              type="primary"
              data-testid="btn-done-lesson-hub-picker"
              onClick={() => setPickerOpen(false)}
              style={{ minHeight: isMobile ? 40 : 34, borderRadius: 8, fontWeight: 600 }}
            >
              {isEnglish ? `Done (${attachedList.length})` : `Xong (${attachedList.length})`}
            </Button>
          </div>
        }
        destroyOnClose
      >
        <HubCatalogPickerPanel
          key={defaultLevel}
          selectedSkillIds={selectedIds}
          allowMultiSelect
          defaultLevelFilter={defaultLevel}
          preferredLevels={defaultLevel && defaultLevel !== 'ALL' ? [defaultLevel] : []}
          onSelectHubActivity={handleToggleActivity}
          onClearAllSelected={() => onChange?.([])}
          onPreviewSkill={handleLaunchPreview}
          isMobile={isMobile}
        />
      </Modal>

      <PracticeHubEmbedDrawer
        url={embedPreview.url}
        title={embedPreview.title}
        modeBadge={isEnglish ? 'Teacher Preview' : 'Xem Thử Giáo Án'}
        onClose={() => setEmbedPreview({ url: '', title: '' })}
      />
    </div>
  );
};
