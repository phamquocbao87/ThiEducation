import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Button,
  Col,
  Empty,
  Input,
  Modal,
  Row,
  Segmented,
  Select,
  Space,
  Tag,
  Typography,
  message,
} from 'antd';
import {
  BookOutlined,
  CheckCircleOutlined,
  CopyOutlined,
  SearchOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import { LESSON_PLAN_STATUS } from '../models/classroom.model';
import { generateClassSessionDates } from '../utils/classSessionUtils';
import { useIsMobile } from '../hooks/useIsMobile';
import { LessonPlanVaultService } from './LessonPlanVaultService';
import {
  filterTemplatesByCriteria,
  getVaultLevelMeta,
  normalizeVaultLevelCode,
  TEMPLATE_SCOPES,
  VAULT_LEVEL_OPTIONS,
} from './lessonPlanVault.model';
import { LessonPlanCardPreview } from './LessonPlanCardPreview';

const { Text } = Typography;
const EMPTY_CLASSES = Object.freeze([]);

/**
 * Hộp thoại Duyệt & Chọn Giáo Án Từ Kho Mẫu dùng chung toàn hệ thống:
 * - mode="fill_editor": Đổ 100% nội dung mẫu vào Form `LessonPlanEditorModal` để GV tùy chỉnh
 * - mode="apply_session": Áp dụng 1 chạm trực tiếp vào `Session X` của lớp `cls`
 * - mode="assign_class": Từ trang `/lesson-plans?tab=vault`, chọn Lớp + Buổi đích để gán mẫu đang chọn
 */
export function LessonPlanVaultPickerModal({
  open,
  mode = 'fill_editor',
  cls = null,
  availableClasses = EMPTY_CLASSES,
  sessionIndex = 1,
  preselectedTemplate = null,
  currentUser = null,
  isEnglish = true,
  onCancel,
  onSelectForEditor,
  onAppliedToSession,
}) {
  const isMobile = useIsMobile();
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);

  const [levelFilter, setLevelFilter] = useState('ALL');
  const [scopeFilter, setScopeFilter] = useState('ALL');
  const [queryText, setQueryText] = useState('');
  const [selectedId, setSelectedId] = useState(null);

  const [targetClassId, setTargetClassId] = useState(cls?.id || '');
  const [targetSessionIdx, setTargetSessionIdx] = useState(sessionIndex || 1);
  const [targetStatus, setTargetStatus] = useState(LESSON_PLAN_STATUS.READY);

  const userInteractedRef = useRef(false);
  const latestContextRef = useRef({
    cls,
    availableClasses,
    currentUser,
    preselectedTemplate,
    sessionIndex,
  });
  latestContextRef.current = {
    cls,
    availableClasses,
    currentUser,
    preselectedTemplate,
    sessionIndex,
  };

  const userRole = String(currentUser?.role || '').trim().toLowerCase();
  const isTeacher = userRole === 'teacher';

  const effectiveTargetCls = useMemo(() => {
    if (mode === 'assign_class') {
      return (availableClasses || []).find((c) => c.id === targetClassId) || availableClasses?.[0] || cls;
    }
    return cls;
  }, [mode, availableClasses, targetClassId, cls]);

  const clsId = cls?.id || '';
  const preselectedId = preselectedTemplate?.id || '';
  const actorId = currentUser?.id || '';
  const actorRole = currentUser?.role || '';

  useEffect(() => {
    if (!open) {
      userInteractedRef.current = false;
      return undefined;
    }

    userInteractedRef.current = false;
    let mounted = true;
    const {
      cls: curCls,
      availableClasses: curAvail,
      currentUser: curUser,
      preselectedTemplate: curPreselected,
      sessionIndex: curSessionIdx,
    } = latestContextRef.current;

    setLoading(true);
    setQueryText('');
    setScopeFilter('ALL');
    setTargetSessionIdx(Number(curSessionIdx) || 1);
    if (curCls?.id) {
      setTargetClassId(curCls.id);
    } else if (curAvail?.length > 0) {
      setTargetClassId((prev) => prev || curAvail[0].id);
    }

    const initTargetCls =
      mode === 'assign_class'
        ? curAvail?.[0] || curCls
        : curCls;
    const classPool = curAvail?.length > 0 ? curAvail : curCls ? [curCls] : null;

    Promise.all([
      initTargetCls
        ? LessonPlanVaultService.resolveClassVaultLevel(initTargetCls)
        : Promise.resolve('ALL'),
      LessonPlanVaultService.listTemplates(curUser, { classes: classPool }),
    ])
      .then(([lvl, list]) => {
        if (!mounted) return;
        setTemplates(list || []);
        if (userInteractedRef.current) return;

        if (curPreselected?.id) {
          setSelectedId(curPreselected.id);
          setLevelFilter('ALL');
          return;
        }
        const normLvl = lvl && lvl !== 'GENERAL' ? lvl : 'ALL';
        const hasMatchForLevel =
          normLvl !== 'ALL' &&
          (list || []).some((t) => normalizeVaultLevelCode(t.curriculumLevel) === normLvl);
        const initLvl = hasMatchForLevel ? normLvl : 'ALL';
        setLevelFilter(initLvl);

        const initialVisible = filterTemplatesByCriteria(list || [], {
          levelFilter: initLvl,
        });
        setSelectedId(initialVisible[0]?.id || list?.[0]?.id || null);
      })
      .catch(() => {
        if (mounted) setTemplates([]);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [open, mode, clsId, preselectedId, actorId, actorRole]);

  const filteredTemplates = useMemo(() => {
    return filterTemplatesByCriteria(templates, {
      levelFilter,
      scopeFilter: scopeFilter === 'MINE' ? 'MINE' : scopeFilter,
      queryText,
      actorId: currentUser?.id || '',
    });
  }, [templates, levelFilter, scopeFilter, queryText, currentUser?.id]);

  const activeTemplate = useMemo(() => {
    if (selectedId) {
      const matchedFiltered = filteredTemplates.find((t) => t.id === selectedId);
      if (matchedFiltered) return matchedFiltered;
    }
    if (preselectedTemplate && mode === 'assign_class' && (!selectedId || preselectedTemplate.id === selectedId)) {
      return preselectedTemplate;
    }
    return filteredTemplates[0] || null;
  }, [filteredTemplates, selectedId, preselectedTemplate, mode]);

  const targetScheduleOptions = useMemo(() => {
    if (!effectiveTargetCls) return [];
    const total = Math.max(Number(effectiveTargetCls.totalSessions) || 12, 24);
    return generateClassSessionDates(effectiveTargetCls, total, isEnglish);
  }, [effectiveTargetCls, isEnglish]);

  const handleConfirmAction = async () => {
    if (!activeTemplate) return;
    if (mode === 'fill_editor') {
      onSelectForEditor?.(activeTemplate);
      return;
    }

    if (!effectiveTargetCls?.id) {
      message.warning(isEnglish ? 'Please choose a target class' : 'Vui lòng chọn lớp áp dụng');
      return;
    }

    setApplying(true);
    try {
      const matchedSched = targetScheduleOptions.find(
        (s) => Number(s.sessionIndex) === Number(targetSessionIdx)
      );
      const savedPlan = await LessonPlanVaultService.applyTemplateToClassSession({
        template: activeTemplate,
        cls: effectiveTargetCls,
        sessionIndex: targetSessionIdx,
        scheduledDate: matchedSched?.date || '',
        status: targetStatus,
        actor: currentUser,
        isEnglish,
      });
      message.success(
        isEnglish
          ? `Assigned "${activeTemplate.code}" to ${effectiveTargetCls.name || effectiveTargetCls.id} • Session ${targetSessionIdx}`
          : `Đã gán giáo án "${activeTemplate.code}" vào lớp ${effectiveTargetCls.name || effectiveTargetCls.id} • Buổi ${targetSessionIdx}`
      );
      onAppliedToSession?.(savedPlan, effectiveTargetCls.id, targetSessionIdx);
    } catch (err) {
      message.error(
        err?.message || (isEnglish ? 'Failed to apply template' : 'Không thể áp giáo án mẫu')
      );
    } finally {
      setApplying(false);
    }
  };

  const controlStyle = { width: '100%', height: 40, borderRadius: 8 };

  const availableLevelOptions = useMemo(() => {
    if (!isTeacher) {
      return VAULT_LEVEL_OPTIONS.map((o) => ({
        value: o.value,
        label: isEnglish ? o.labelEn : o.labelVi,
      }));
    }
    const levelSet = new Set(templates.map((t) => normalizeVaultLevelCode(t.curriculumLevel)));
    return VAULT_LEVEL_OPTIONS.filter((o) => o.value === 'ALL' || levelSet.has(o.value)).map((o) => ({
      value: o.value,
      label: isEnglish ? o.labelEn : o.labelVi,
    }));
  }, [isTeacher, templates, isEnglish]);

  return (
    <Modal
      open={open}
      onCancel={onCancel}
      zIndex={1100}
      width={isMobile ? 'calc(100vw - 16px)' : 'min(960px, calc(100vw - 32px))'}
      styles={{ body: { overflowX: 'hidden', padding: isMobile ? 10 : 16 } }}
      title={
        <Space size={8} wrap>
          <BookOutlined style={{ color: '#2563eb' }} />
          <span>
            {mode === 'fill_editor'
              ? isEnglish
                ? 'Choose Template to Fill Lesson Editor'
                : 'Chọn Giáo Án Mẫu Để Đổ Vào Form Soạn Bài'
              : mode === 'assign_class'
              ? isEnglish
                ? 'Assign Vault Template to Class Session'
                : 'Gán Giáo Án Mẫu Vào Lớp & Buổi Học'
              : isEnglish
              ? `Assign Stored Plan to Session ${targetSessionIdx}`
              : `Gán Giáo Án Mẫu Cho Buổi ${targetSessionIdx}`}
          </span>
        </Space>
      }
      footer={[
        <Button key="cancel" onClick={onCancel} style={isMobile ? { minHeight: 40 } : undefined}>
          {isEnglish ? 'Cancel' : 'Đóng'}
        </Button>,
        <Button
          key="confirm"
          type="primary"
          loading={applying}
          disabled={!activeTemplate}
          icon={mode === 'fill_editor' ? <CopyOutlined /> : <ThunderboltOutlined />}
          data-testid="btn-confirm-vault-picker"
          onClick={handleConfirmAction}
          style={isMobile ? { minHeight: 40, fontWeight: 700 } : { fontWeight: 700 }}
        >
          {mode === 'fill_editor'
            ? isEnglish
              ? 'Copy into Editor Form'
              : 'Đổ Nội Dung Vào Form'
            : isEnglish
            ? 'Apply & Show Immediately'
            : 'Áp Dụng & Hiển Thị Ngay'}
        </Button>,
      ]}
      destroyOnHidden
    >
      {/* Khung chọn Lớp & Buổi đích khi gán trực tiếp */}
      {mode !== 'fill_editor' && (
        <div
          style={{
            padding: 12,
            marginBottom: 12,
            borderRadius: 10,
            backgroundColor: '#f0fdf4',
            border: '1px solid #bbf7d0',
          }}
        >
          <Row gutter={[10, 10]} align="middle">
            {mode === 'assign_class' && (
              <Col xs={24} md={9}>
                <Text strong style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>
                  {isEnglish ? 'Target Class:' : 'Lớp học nhận giáo án:'}
                </Text>
                <Select
                  value={targetClassId}
                  onChange={setTargetClassId}
                  style={controlStyle}
                  data-testid="select-vault-assign-target-class"
                  options={(availableClasses || []).map((c) => ({
                    value: c.id,
                    label: `${c.name || c.id} (${c.code || c.id})`,
                  }))}
                />
              </Col>
            )}
            <Col xs={24} sm={14} md={mode === 'assign_class' ? 9 : 14}>
              <Text strong style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>
                {isEnglish ? 'Target Session (Timetable Date Preserved):' : 'Buổi học áp dụng (Giữ nguyên ngày TKB lớp):'}
              </Text>
              <Select
                value={targetSessionIdx}
                onChange={setTargetSessionIdx}
                style={controlStyle}
                data-testid="select-vault-assign-target-session"
                options={targetScheduleOptions.map((s) => ({
                  value: s.sessionIndex,
                  label: s.label,
                }))}
              />
            </Col>
            <Col xs={24} sm={10} md={mode === 'assign_class' ? 6 : 10}>
              <Text strong style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>
                {isEnglish ? 'Visibility Status:' : 'Trạng thái hiển thị:'}
              </Text>
              <Segmented
                block
                value={targetStatus}
                onChange={setTargetStatus}
                options={[
                  { value: LESSON_PLAN_STATUS.READY, label: isEnglish ? '🟢 Ready' : '🟢 Hiện ngay' },
                  { value: LESSON_PLAN_STATUS.DRAFT, label: isEnglish ? '✏️ Draft' : '✏️ Lưu nháp' },
                ]}
              />
            </Col>
          </Row>
        </div>
      )}

      {/* Thanh bộ lọc tìm kiếm (Không bao giờ cắt chữ Segmented trên Tablet 768px & Mobile 390px) */}
      <Row gutter={[10, 10]} style={{ marginBottom: 12 }}>
        <Col xs={24} lg={9}>
          <Input
            prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
            value={queryText}
            onChange={(e) => {
              userInteractedRef.current = true;
              setQueryText(e.target.value);
            }}
            placeholder={
              isEnglish
                ? 'Search Unit, Essential Question, Book, Topic...'
                : 'Tìm Unit, câu hỏi trọng tâm, tên sách PDF...'
            }
            allowClear
            style={controlStyle}
            data-testid="input-vault-picker-search"
          />
        </Col>
        <Col xs={24} sm={13} lg={8}>
          <Select
            value={levelFilter}
            onChange={(val) => {
              userInteractedRef.current = true;
              setLevelFilter(val);
            }}
            options={availableLevelOptions}
            style={controlStyle}
            data-testid="select-vault-picker-level"
          />
        </Col>
        <Col xs={24} sm={11} lg={7}>
          <Segmented
            block
            value={scopeFilter}
            onChange={(val) => {
              userInteractedRef.current = true;
              setScopeFilter(val);
            }}
            style={{ height: 40, display: 'flex', alignItems: 'center' }}
            options={[
              { value: 'ALL', label: isEnglish ? 'All' : 'Tất cả' },
              { value: TEMPLATE_SCOPES.OFFICIAL, label: isEnglish ? 'Official' : 'Chuẩn' },
              { value: 'MINE', label: isEnglish ? 'Mine' : 'Của tôi' },
            ]}
          />
        </Col>
      </Row>

      {filteredTemplates.length === 0 ? (
        <Empty
          description={
            loading
              ? isEnglish
                ? 'Loading templates...'
                : 'Đang tải kho giáo án mẫu...'
              : isEnglish
              ? 'No matching lesson templates found'
              : 'Không tìm thấy giáo án mẫu phù hợp'
          }
          style={{ padding: '28px 0' }}
        />
      ) : (
        <Row gutter={[14, 14]}>
          <Col xs={24} lg={9}>
            <div
              data-testid="vault-picker-left-list"
              style={{
                height: isMobile ? undefined : 410,
                maxHeight: isMobile ? 220 : 410,
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                padding: '2px 4px',
              }}
            >
              {filteredTemplates.map((tpl) => {
                const selected = activeTemplate?.id === tpl.id;
                const lvl = getVaultLevelMeta(tpl.curriculumLevel, isEnglish);
                const matCount = Array.isArray(tpl.attachedMaterials) ? tpl.attachedMaterials.length : 0;
                return (
                  <div
                    key={tpl.id}
                    role="option"
                    aria-selected={selected}
                    data-testid={`vault-picker-item-${tpl.id}`}
                    onClick={() => {
                      userInteractedRef.current = true;
                      setSelectedId(tpl.id);
                    }}
                    onDoubleClick={() => {
                      if (mode === 'fill_editor') {
                        onSelectForEditor?.(tpl);
                      }
                    }}
                    style={{
                      cursor: 'pointer',
                      userSelect: 'none',
                      padding: '10px 12px',
                      borderRadius: 10,
                      border: selected ? '1.5px solid #2563eb' : '1.5px solid #e2e8f0',
                      boxShadow: selected ? '0 0 0 1.5px rgba(37, 99, 235, 0.16)' : 'none',
                      backgroundColor: selected ? '#eff6ff' : '#ffffff',
                      transition: 'border-color 0.12s ease, background-color 0.12s ease, box-shadow 0.12s ease',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap', marginBottom: 4 }}>
                      <Space size={4} wrap>
                        <Tag color="blue" style={{ margin: 0, fontSize: 10, fontWeight: 700 }}>
                          {tpl.code || lvl.shortCode}
                        </Tag>
                        {tpl.unitWeek && (
                          <Tag color="cyan" style={{ margin: 0, fontSize: 10 }}>
                            {tpl.unitWeek}
                          </Tag>
                        )}
                      </Space>
                      {selected && <CheckCircleOutlined style={{ color: '#2563eb' }} />}
                    </div>
                    <Text
                      strong
                      style={{
                        fontSize: 12.5,
                        color: '#0f172a',
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                      }}
                    >
                      {tpl.lessonTitle}
                    </Text>
                    <div style={{ marginTop: 4, fontSize: 11, color: '#64748b' }}>
                      {matCount > 0 ? `📎 ${matCount} files • ` : ''}
                      {tpl.templateScope === TEMPLATE_SCOPES.PERSONAL
                        ? isEnglish
                          ? '👤 My Template'
                          : '👤 Mẫu cá nhân'
                        : isEnglish
                        ? '🏛️ Official'
                        : '🏛️ Mẫu chuẩn'}
                    </div>
                  </div>
                );
              })}
            </div>
          </Col>

          <Col xs={24} lg={15}>
            <div
              data-testid="vault-picker-right-preview"
              style={{
                height: isMobile ? undefined : 410,
                maxHeight: isMobile ? 'none' : 410,
                overflowY: isMobile ? 'visible' : 'auto',
              }}
            >
              <LessonPlanCardPreview template={activeTemplate} isEnglish={isEnglish} compact />
            </div>
          </Col>
        </Row>
      )}
    </Modal>
  );
}
