import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Button,
  Col,
  Empty,
  Input,
  Modal,
  Popconfirm,
  Row,
  Segmented,
  Select,
  Space,
  Tag,
  Tooltip,
  Typography,
  message,
} from 'antd';
import {
  BookOutlined,
  CheckCircleOutlined,
  CopyOutlined,
  DeleteOutlined,
  EditOutlined,
  SearchOutlined,
  ShareAltOutlined,
  StarOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import { LESSON_PLAN_STATUS } from '../models/classroom.model';
import { generateClassSessionDates } from '../utils/classSessionUtils';
import { useIsMobile } from '../hooks/useIsMobile';
import { LessonPlanVaultService } from './LessonPlanVaultService';
import { LessonPlanTemplateFormModal } from './LessonPlanTemplateFormModal';
import {
  canEditOrDeleteTemplate,
  canShareOrPromoteTemplate,
  filterTemplatesByCriteria,
  getVaultLevelMeta,
  normalizeVaultLevelCode,
  sortTemplatesPedagogically,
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
  privateMaterials = [],
  isEnglish = true,
  onCancel,
  onSelectForEditor,
  onAppliedToSession,
  onTemplatesChanged,
}) {
  const isMobile = useIsMobile();
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState(null);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [deletingTemplateId, setDeletingTemplateId] = useState(null);
  const [sharingTemplateId, setSharingTemplateId] = useState(null);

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

  const handleSaveTemplateEdit = async (formValues) => {
    if (!editingTemplate?.id) return;
    setSavingTemplate(true);
    try {
      const saved = await LessonPlanVaultService.saveTemplate(
        {
          ...editingTemplate,
          ...formValues,
          id: editingTemplate.id,
        },
        currentUser
      );
      setTemplates((prev) =>
        sortTemplatesPedagogically(prev.map((x) => (x.id === saved.id ? saved : x)))
      );
      setEditingTemplate(null);
      message.success(
        isEnglish
          ? `Updated lesson plan template "${saved.code}"`
          : `Đã cập nhật giáo án mẫu "${saved.code}"`
      );
      onTemplatesChanged?.({ action: 'update', template: saved });
    } catch (err) {
      message.error(
        err?.message ||
          (isEnglish ? 'Unable to update template' : 'Không thể cập nhật giáo án mẫu')
      );
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleShareOrPromoteTemplate = async (tpl, actionKind) => {
    if (!tpl?.id || !actionKind) return;
    setSharingTemplateId(tpl.id);
    try {
      const updated =
        actionKind === 'PROMOTE_OFFICIAL'
          ? await LessonPlanVaultService.promoteTemplateToOfficial(tpl.id, currentUser)
          : await LessonPlanVaultService.shareTemplateToLevel(tpl.id, currentUser);
      setTemplates((prev) =>
        sortTemplatesPedagogically(prev.map((x) => (x.id === updated.id ? updated : x)))
      );
      message.success(
        actionKind === 'PROMOTE_OFFICIAL'
          ? isEnglish
            ? `Promoted "${updated.code}" to Official Center Template!`
            : `Đã chuyển "${updated.code}" thành Mẫu Chuẩn Trung Tâm!`
          : isEnglish
          ? `Shared "${updated.code}" with all teachers at this level!`
          : `Đã chia sẻ "${updated.code}" dùng chung cho các cô dạy cùng cấp độ!`
      );
      onTemplatesChanged?.({ action: 'update', template: updated });
    } catch (err) {
      message.error(
        err?.message ||
          (isEnglish ? 'Unable to share template' : 'Không thể chia sẻ giáo án mẫu')
      );
    } finally {
      setSharingTemplateId(null);
    }
  };

  const handleDeleteTemplate = async (tpl) => {
    if (!tpl?.id) return;
    const prevTemplates = templates;
    setDeletingTemplateId(tpl.id);
    setTemplates((prev) => prev.filter((x) => x.id !== tpl.id));
    if (selectedId === tpl.id) {
      setSelectedId(null);
    }
    try {
      await LessonPlanVaultService.softDeleteTemplate(tpl.id, currentUser);
      message.success(
        isEnglish
          ? `Deleted template "${tpl.code}" from Vault`
          : `Đã xóa giáo án mẫu "${tpl.code}" khỏi Kho`
      );
      onTemplatesChanged?.({ action: 'delete', templateId: tpl.id });
    } catch (err) {
      setTemplates(prevTemplates);
      message.error(
        err?.message ||
          (isEnglish ? 'Unable to delete template' : 'Không thể xóa giáo án mẫu')
      );
    } finally {
      setDeletingTemplateId(null);
    }
  };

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
    <>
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
                    <div style={{ marginTop: 4, fontSize: 11, color: '#64748b', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                      <span>
                        {matCount > 0 ? `📎 ${matCount} files • ` : ''}
                        {tpl.templateScope === TEMPLATE_SCOPES.PERSONAL
                          ? isEnglish
                            ? '👤 My Template'
                            : '👤 Mẫu cá nhân'
                          : tpl.templateScope === TEMPLATE_SCOPES.SHARED
                          ? isEnglish
                            ? '🌐 Shared'
                            : '🌐 Dùng chung'
                          : isEnglish
                          ? '🏛️ Official'
                          : '🏛️ Mẫu chuẩn'}
                      </span>
                      {(canEditOrDeleteTemplate(tpl, currentUser) || canShareOrPromoteTemplate(tpl, currentUser)) && (
                        <Space size={2} onClick={(e) => e.stopPropagation()}>
                          {canShareOrPromoteTemplate(tpl, currentUser) && (
                            <Tooltip
                              title={
                                canShareOrPromoteTemplate(tpl, currentUser) === 'PROMOTE_OFFICIAL'
                                  ? isEnglish
                                    ? 'Promote to Official'
                                    : 'Duyệt Mẫu Chuẩn'
                                  : isEnglish
                                  ? 'Share with same-level teachers'
                                  : 'Chia sẻ cho các cô cùng cấp độ'
                              }
                            >
                              <Button
                                size="small"
                                type="text"
                                loading={sharingTemplateId === tpl.id}
                                icon={
                                  canShareOrPromoteTemplate(tpl, currentUser) === 'PROMOTE_OFFICIAL' ? (
                                    <StarOutlined />
                                  ) : (
                                    <ShareAltOutlined />
                                  )
                                }
                                data-testid={
                                  canShareOrPromoteTemplate(tpl, currentUser) === 'PROMOTE_OFFICIAL'
                                    ? `btn-picker-promote-template-${tpl.id}`
                                    : `btn-picker-share-template-${tpl.id}`
                                }
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleShareOrPromoteTemplate(tpl, canShareOrPromoteTemplate(tpl, currentUser));
                                }}
                                style={{
                                  minWidth: isMobile ? 40 : 28,
                                  minHeight: isMobile ? 40 : 28,
                                  borderRadius: 6,
                                  color:
                                    canShareOrPromoteTemplate(tpl, currentUser) === 'PROMOTE_OFFICIAL'
                                      ? '#d97706'
                                      : '#0891b2',
                                }}
                              />
                            </Tooltip>
                          )}
                          {canEditOrDeleteTemplate(tpl, currentUser) && (
                            <>
                              <Tooltip title={isEnglish ? 'Edit template' : 'Chỉnh sửa giáo án mẫu'}>
                                <Button
                                  size="small"
                                  type="text"
                                  icon={<EditOutlined />}
                                  aria-label={isEnglish ? `Edit ${tpl.code}` : `Sửa ${tpl.code}`}
                                  data-testid={`btn-picker-edit-template-${tpl.id}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setEditingTemplate(tpl);
                                  }}
                                  style={{
                                    minWidth: isMobile ? 40 : 28,
                                    minHeight: isMobile ? 40 : 28,
                                    borderRadius: 6,
                                    color: '#2563eb',
                                  }}
                                />
                              </Tooltip>
                              <Popconfirm
                                zIndex={1200}
                                title={
                                  isEnglish
                                    ? `Delete "${tpl.code}" from Vault?`
                                    : `Xóa giáo án mẫu "${tpl.code}" khỏi Kho?`
                                }
                                description={
                                  isEnglish
                                    ? 'Existing lesson plans already applied to classes will NOT be affected.'
                                    : 'Các giáo án đã áp vào buổi học của lớp trước đó sẽ KHÔNG bị ảnh hưởng.'
                                }
                                okText={isEnglish ? 'Delete' : 'Xóa'}
                                cancelText={isEnglish ? 'Cancel' : 'Hủy'}
                                okButtonProps={{ danger: true, 'data-testid': `btn-confirm-delete-picker-template-${tpl.id}` }}
                                onConfirm={(e) => {
                                  e?.stopPropagation?.();
                                  handleDeleteTemplate(tpl);
                                }}
                                onCancel={(e) => e?.stopPropagation?.()}
                              >
                                <Button
                                  size="small"
                                  type="text"
                                  danger
                                  loading={deletingTemplateId === tpl.id}
                                  icon={<DeleteOutlined />}
                                  title={isEnglish ? 'Delete template' : 'Xóa giáo án mẫu'}
                                  aria-label={isEnglish ? `Delete ${tpl.code}` : `Xóa ${tpl.code}`}
                                  data-testid={`btn-picker-delete-template-${tpl.id}`}
                                  onClick={(e) => e.stopPropagation()}
                                  style={{
                                    minWidth: isMobile ? 40 : 28,
                                    minHeight: isMobile ? 40 : 28,
                                    borderRadius: 6,
                                  }}
                                />
                              </Popconfirm>
                            </>
                          )}
                        </Space>
                      )}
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

    <LessonPlanTemplateFormModal
      open={Boolean(editingTemplate)}
      initialTemplate={editingTemplate}
      privateMaterials={privateMaterials}
      existingTemplates={templates}
      currentUser={currentUser}
      isEnglish={isEnglish}
      saving={savingTemplate}
      zIndex={1200}
      onCancel={() => setEditingTemplate(null)}
      onSubmit={handleSaveTemplateEdit}
    />
    </>
  );
}
