import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Grid, Modal, Segmented, Select, Space, Tag, Typography, message } from 'antd';
import { BookOutlined, EyeOutlined, ThunderboltOutlined } from '@ant-design/icons';
import { LESSON_PLAN_STATUS } from '../models/classroom.model';
import { useIsMobile } from '../hooks/useIsMobile';
import { LessonPlanVaultService } from './LessonPlanVaultService';
import {
  canAccessLessonVault,
  getVaultLevelMeta,
  normalizeVaultLevelCode,
  TEMPLATE_SCOPES,
} from './lessonPlanVault.model';
import { LessonPlanCardPreview } from './LessonPlanCardPreview';

const { Text } = Typography;

/**
 * Thanh chọn nhanh 1 chạm đặt trực tiếp tại khung buổi học trống (`Empty Session Card`)
 * - Tự động ưu tiên hiển thị các mẫu cùng Cấp độ (`curriculumLevel`) với lớp học
 * - Mặc định bật `🟢 Ready (Visible)` theo chỉ đạo Sếp Bảo, có gạt nhanh sang `✏️ Draft`
 * - Bấm `Áp Dụng Ngay` -> hiển thị chi tiết đầy đủ ngay bên dưới trong `0ms`
 */
export function QuickSessionTemplateBar({
  cls,
  sessionIndex = 1,
  scheduledDate = '',
  currentUser = null,
  isEnglish = true,
  onApplied = null,
  onOpenVaultBrowser = null,
  refreshTrigger = 0,
}) {
  const isMobile = useIsMobile();
  const screens = Grid.useBreakpoint();
  const isCompactLayout = !screens.lg; // < 992px (Mobile 360/390 + Tablet 768)
  const [templates, setTemplates] = useState([]);
  const [classLevel, setClassLevel] = useState('ALL');
  const [selectedTemplateId, setSelectedTemplateId] = useState(null);
  const [targetStatus, setTargetStatus] = useState(LESSON_PLAN_STATUS.READY);
  const [loadingList, setLoadingList] = useState(false);
  const [applying, setApplying] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  const userRole = String(currentUser?.role || '').trim().toLowerCase();
  const canUseVault = canAccessLessonVault(userRole);

  const userSelectedRef = useRef(false);
  const prevSessionRef = useRef(sessionIndex);
  const latestContextRef = useRef({ cls, currentUser });
  latestContextRef.current = { cls, currentUser };

  if (prevSessionRef.current !== sessionIndex) {
    prevSessionRef.current = sessionIndex;
    userSelectedRef.current = false;
  }

  const clsId = cls?.id || '';
  const clsCourseId = cls?.courseId || '';
  const clsLevel = cls?.courseLevel || cls?.level || '';
  const actorId = currentUser?.id || '';

  useEffect(() => {
    if (!canUseVault || !clsId) return undefined;
    let mounted = true;
    const { cls: curCls, currentUser: curUser } = latestContextRef.current;
    setLoadingList(true);

    Promise.all([
      LessonPlanVaultService.resolveClassVaultLevel(curCls),
      LessonPlanVaultService.listTemplates(curUser, { classes: [curCls] }),
    ])
      .then(([lvl, list]) => {
        if (!mounted) return;
        const resolvedLvl = lvl || 'GENERAL';
        setClassLevel(resolvedLvl);
        setTemplates(list || []);

        const matching = (list || []).filter(
          (t) => normalizeVaultLevelCode(t.curriculumLevel) === resolvedLvl
        );
        const pool = matching.length > 0 ? matching : list || [];
        // Ưu tiên tự gợi ý bài khớp số buổi (orderIndex === sessionIndex) nếu có
        const exactOrder = pool.find((t) => Number(t.orderIndex) === Number(sessionIndex)) || pool[0] || null;
        setSelectedTemplateId((prev) => {
          if (userSelectedRef.current && prev && (list || []).some((t) => t.id === prev)) {
            return prev;
          }
          return exactOrder?.id || null;
        });
      })
      .catch(() => {
        if (mounted) setTemplates([]);
      })
      .finally(() => {
        if (mounted) setLoadingList(false);
      });

    return () => {
      mounted = false;
    };
  }, [canUseVault, clsId, clsCourseId, clsLevel, actorId, userRole, sessionIndex, refreshTrigger]);

  const orderedTemplates = useMemo(() => {
    if (!templates.length) return [];
    const exactLvl = [];
    const others = [];
    templates.forEach((t) => {
      if (classLevel !== 'ALL' && normalizeVaultLevelCode(t.curriculumLevel) === classLevel) {
        exactLvl.push(t);
      } else {
        others.push(t);
      }
    });
    return [...exactLvl, ...others];
  }, [templates, classLevel]);

  const selectedTemplate = useMemo(
    () => orderedTemplates.find((t) => t.id === selectedTemplateId) || null,
    [orderedTemplates, selectedTemplateId]
  );

  if (!canUseVault) return null;

  const handleQuickApply = async () => {
    if (!selectedTemplate || !cls?.id) return;
    setApplying(true);
    try {
      const savedPlan = await LessonPlanVaultService.applyTemplateToClassSession({
        template: selectedTemplate,
        cls,
        sessionIndex,
        scheduledDate,
        status: targetStatus,
        actor: currentUser,
        isEnglish,
      });
      message.success(
        isEnglish
          ? `Applied "${selectedTemplate.code}" to Session ${sessionIndex}!`
          : `Đã áp giáo án mẫu "${selectedTemplate.code}" vào Buổi ${sessionIndex}!`
      );
      onApplied?.(savedPlan, selectedTemplate);
    } catch (err) {
      message.error(
        err?.message ||
          (isEnglish ? 'Unable to apply lesson template' : 'Không thể áp giáo án mẫu')
      );
    } finally {
      setApplying(false);
    }
  };

  const levelMeta = getVaultLevelMeta(classLevel, isEnglish);

  return (
    <div
      data-testid="quick-session-template-bar"
      style={{
        marginTop: 16,
        padding: isMobile ? 12 : '14px 16px',
        borderRadius: 12,
        backgroundColor: '#eff6ff',
        border: '1px solid #93c5fd',
        textAlign: 'left',
        maxWidth: 760,
        marginInline: 'auto',
      }}
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          marginBottom: 10,
        }}
      >
        <Space size={6} wrap>
          <BookOutlined style={{ color: '#1d4ed8' }} />
          <Text strong style={{ fontSize: 13, color: '#1e3a8a' }}>
            {isEnglish
              ? 'Quick-Assign from Lesson Plan Vault (1-Click Show):'
              : 'Chọn Nhanh Giáo Án Có Sẵn Từ Kho Mẫu (1 Chạm Hiện Chi Tiết):'}
          </Text>
          {classLevel && classLevel !== 'ALL' && classLevel !== 'GENERAL' && (
            <Tag color="blue" style={{ margin: 0, fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap' }}>
              {levelMeta.shortCode}
            </Tag>
          )}
        </Space>

        <Segmented
          size="small"
          data-testid="toggle-quick-vault-status"
          value={targetStatus}
          onChange={setTargetStatus}
          options={[
            {
              value: LESSON_PLAN_STATUS.READY,
              label: isEnglish ? '🟢 Ready (Visible)' : '🟢 Ready (Hiện ngay)',
            },
            {
              value: LESSON_PLAN_STATUS.DRAFT,
              label: isEnglish ? '✏️ Draft' : '✏️ Lưu nháp',
            },
          ]}
        />
      </div>

      {orderedTemplates.length === 0 ? (
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
          }}
        >
          <Text type="secondary" style={{ fontSize: 12 }}>
            {loadingList
              ? isEnglish
                ? 'Loading templates from Vault...'
                : 'Đang tải danh sách giáo án mẫu...'
              : isEnglish
              ? 'No templates saved in Vault for this level yet. Save any planned session to Vault to reuse in 1 click.'
              : 'Chưa có giáo án mẫu cho cấp độ này trong Kho. Bạn có thể lưu bất kỳ buổi học đã soạn nào vào Kho Mẫu để tái sử dụng 1 chạm.'}
          </Text>
          {onOpenVaultBrowser && (
            <Button
              size="small"
              onClick={onOpenVaultBrowser}
              data-testid="btn-open-vault-picker-empty"
              style={{ minHeight: isMobile ? 40 : 32, borderRadius: 8 }}
            >
              {isEnglish ? 'Browse Vault' : 'Mở Kho Mẫu'}
            </Button>
          )}
        </div>
      ) : (
        <div
          style={{
            display: 'flex',
            flexDirection: isCompactLayout ? 'column' : 'row',
            alignItems: isCompactLayout ? 'stretch' : 'center',
            gap: 8,
          }}
        >
          <div style={{ flex: isCompactLayout ? '0 0 auto' : '1 1 280px', minWidth: 0 }}>
            <Select
              showSearch
              loading={loadingList}
              value={selectedTemplateId}
              onChange={(val) => {
                userSelectedRef.current = true;
                setSelectedTemplateId(val);
              }}
              style={{ width: '100%', height: 40 }}
              placeholder={
                isEnglish ? 'Select a stored lesson plan...' : 'Chọn giáo án mẫu có sẵn...'
              }
              optionFilterProp="searchLabel"
              data-testid="select-quick-vault-template"
              options={orderedTemplates.map((tpl) => {
                const matCount = Array.isArray(tpl.attachedMaterials)
                  ? tpl.attachedMaterials.length
                  : 0;
                const scopePrefix =
                  tpl.templateScope === TEMPLATE_SCOPES.PERSONAL
                    ? '👤 '
                    : tpl.templateScope === TEMPLATE_SCOPES.SHARED
                    ? '🌐 '
                    : '🏛️ ';
                const shortTitle = String(tpl.lessonTitle || '')
                  .replace(/\s+/g, ' ')
                  .slice(0, 72);
                return {
                  value: tpl.id,
                  searchLabel: `${tpl.code} ${tpl.unitWeek} ${tpl.lessonTitle}`.toLowerCase(),
                  label: `${scopePrefix}[${tpl.code}] ${tpl.unitWeek ? `${tpl.unitWeek} • ` : ''}${shortTitle}${matCount ? ` (📎${matCount})` : ''}`,
                };
              })}
            />
          </div>

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 8,
              width: isCompactLayout ? '100%' : 'auto',
            }}
          >
            {selectedTemplate && (
              <Button
                icon={<EyeOutlined />}
                onClick={() => setPreviewOpen(true)}
                data-testid="btn-preview-quick-vault-template"
                style={{
                  minHeight: 40,
                  borderRadius: 8,
                  flex: isCompactLayout ? '1 1 auto' : '0 0 auto',
                  whiteSpace: 'nowrap',
                }}
              >
                {isEnglish ? 'Preview' : 'Xem thử'}
              </Button>
            )}

            <Button
              type="primary"
              icon={<ThunderboltOutlined />}
              loading={applying}
              disabled={!selectedTemplate}
              onClick={handleQuickApply}
              data-testid="btn-apply-quick-vault-template"
              style={{
                minHeight: 40,
                borderRadius: 8,
                fontWeight: 700,
                backgroundColor: '#16a34a',
                borderColor: '#16a34a',
                flex: isCompactLayout ? '2 1 auto' : '0 0 auto',
                whiteSpace: 'nowrap',
              }}
            >
              {isEnglish ? 'Apply & Show Now' : 'Áp Dụng Ngay'}
            </Button>

            {onOpenVaultBrowser && (
              <Button
                icon={<BookOutlined />}
                onClick={onOpenVaultBrowser}
                data-testid="btn-open-vault-picker-from-bar"
                style={{
                  minHeight: 40,
                  borderRadius: 8,
                  flex: isMobile ? '1 1 100%' : isCompactLayout ? '1 1 auto' : '0 0 auto',
                  whiteSpace: 'nowrap',
                }}
              >
                {isEnglish ? 'Full Library' : 'Duyệt Kho'}
              </Button>
            )}
          </div>
        </div>
      )}

      <Modal
        open={previewOpen}
        onCancel={() => setPreviewOpen(false)}
        width={isMobile ? 'calc(100vw - 16px)' : 'min(840px, calc(100vw - 32px))'}
        title={
          isEnglish
            ? `Template Preview — ${selectedTemplate?.code || ''}`
            : `Xem Trước Giáo Án Mẫu — ${selectedTemplate?.code || ''}`
        }
        footer={[
          <Button
            key="close"
            onClick={() => setPreviewOpen(false)}
            style={isMobile ? { minHeight: 40 } : undefined}
          >
            {isEnglish ? 'Close' : 'Đóng'}
          </Button>,
          <Button
            key="apply"
            type="primary"
            icon={<ThunderboltOutlined />}
            loading={applying}
            onClick={async () => {
              await handleQuickApply();
              setPreviewOpen(false);
            }}
            style={isMobile ? { minHeight: 40 } : undefined}
          >
            {isEnglish ? 'Apply to This Session' : 'Áp Dụng Vào Buổi Này'}
          </Button>,
        ]}
        destroyOnHidden
      >
        <LessonPlanCardPreview template={selectedTemplate} isEnglish={isEnglish} />
      </Modal>
    </div>
  );
}
