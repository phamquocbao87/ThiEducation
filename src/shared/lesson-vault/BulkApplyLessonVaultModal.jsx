import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Button,
  Checkbox,
  Col,
  Empty,
  InputNumber,
  Modal,
  Popconfirm,
  Row,
  Segmented,
  Select,
  Space,
  Switch,
  Tag,
  Tooltip,
  Typography,
  message,
} from 'antd';
import { DeleteOutlined, EditOutlined, RocketOutlined, ShareAltOutlined, StarOutlined } from '@ant-design/icons';
import { LESSON_PLAN_STATUS } from '../models/classroom.model';
import { generateClassSessionDates } from '../utils/classSessionUtils';
import { useIsMobile } from '../hooks/useIsMobile';
import { LessonPlanVaultService } from './LessonPlanVaultService';
import { LessonPlanTemplateFormModal } from './LessonPlanTemplateFormModal';
import {
  buildBulkApplyMapping,
  canEditOrDeleteTemplate,
  canShareOrPromoteTemplate,
  filterTemplatesByCriteria,
  normalizeVaultLevelCode,
  sortTemplatesPedagogically,
  TEMPLATE_SCOPES,
  VAULT_LEVEL_OPTIONS,
} from './lessonPlanVault.model';

const { Text } = Typography;

/**
 * Hộp thoại Áp Bộ Lộ Trình Giáo Án Mẫu Hàng Loạt Cho Lớp Học (`Session start -> N`)
 * - Mặc định bật chốt an toàn `onlyUnplanned = true` (chỉ điền buổi trống, không ghi đè buổi đã có giáo án)
 * - Tự động giữ nguyên ngày dạy theo Thời Khóa Biểu của lớp đích
 */
export function BulkApplyLessonVaultModal({
  open,
  cls = null,
  currentUser = null,
  privateMaterials = [],
  isEnglish = true,
  onCancel,
  onBulkApplied,
  onTemplatesChanged,
}) {
  const isMobile = useIsMobile();
  const [allTemplates, setAllTemplates] = useState([]);
  const [levelFilter, setLevelFilter] = useState('ALL');
  const [selectedIds, setSelectedIds] = useState([]);
  const [startSessionIndex, setStartSessionIndex] = useState(1);
  const [onlyUnplanned, setOnlyUnplanned] = useState(true);
  const [targetStatus, setTargetStatus] = useState(LESSON_PLAN_STATUS.READY);
  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState(null);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [deletingTemplateId, setDeletingTemplateId] = useState(null);
  const [sharingTemplateId, setSharingTemplateId] = useState(null);

  const userInteractedRef = useRef(false);
  const latestContextRef = useRef({ cls, currentUser });
  latestContextRef.current = { cls, currentUser };

  const clsId = cls?.id || '';
  const actorId = currentUser?.id || '';
  const actorRole = currentUser?.role || '';

  useEffect(() => {
    if (!open || !clsId) {
      userInteractedRef.current = false;
      return undefined;
    }
    userInteractedRef.current = false;
    let mounted = true;
    const { cls: curCls, currentUser: curUser } = latestContextRef.current;
    setLoading(true);
    setStartSessionIndex(1);
    setOnlyUnplanned(true);

    Promise.all([
      LessonPlanVaultService.resolveClassVaultLevel(curCls),
      LessonPlanVaultService.listTemplates(curUser, { classes: [curCls] }),
    ])
      .then(([lvl, list]) => {
        if (!mounted) return;
        setAllTemplates(list || []);
        if (userInteractedRef.current) return;
        const normLvl = lvl && lvl !== 'GENERAL' ? lvl : 'ALL';
        const matched =
          normLvl !== 'ALL'
            ? (list || []).filter((t) => normalizeVaultLevelCode(t.curriculumLevel) === normLvl)
            : [];
        const initLvl = matched.length > 0 ? normLvl : 'ALL';
        setLevelFilter(initLvl);
        const visible = filterTemplatesByCriteria(list || [], { levelFilter: initLvl });
        const maxCount = Math.max(1, Number(curCls?.totalSessions) || 12);
        setSelectedIds(visible.slice(0, maxCount).map((t) => t.id));
      })
      .catch(() => {
        if (mounted) setAllTemplates([]);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [open, clsId, actorId, actorRole]);

  const filteredTemplates = useMemo(
    () => filterTemplatesByCriteria(allTemplates, { levelFilter }),
    [allTemplates, levelFilter]
  );

  const chosenTemplates = useMemo(() => {
    const set = new Set(selectedIds);
    return filteredTemplates.filter((t) => set.has(t.id));
  }, [filteredTemplates, selectedIds]);

  const scheduleSessions = useMemo(() => {
    if (!cls) return [];
    const maxLen = Math.max(Number(cls.totalSessions) || 12, startSessionIndex + chosenTemplates.length + 2);
    return generateClassSessionDates(cls, maxLen, isEnglish);
  }, [cls, startSessionIndex, chosenTemplates.length, isEnglish]);

  const mappingRows = useMemo(
    () =>
      buildBulkApplyMapping({
        templates: chosenTemplates,
        scheduleSessions,
        existingPlans: cls?.lessonPlans || {},
        startSessionIndex,
        onlyUnplanned,
      }),
    [chosenTemplates, scheduleSessions, cls?.lessonPlans, startSessionIndex, onlyUnplanned]
  );

  const actionableCount = useMemo(
    () => mappingRows.filter((r) => r.action !== 'SKIP_EXISTING').length,
    [mappingRows]
  );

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
      setAllTemplates((prev) =>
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
      setAllTemplates((prev) =>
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
    const prevTemplates = allTemplates;
    const prevSelected = selectedIds;
    setDeletingTemplateId(tpl.id);
    setAllTemplates((prev) => prev.filter((x) => x.id !== tpl.id));
    setSelectedIds((prev) => prev.filter((id) => id !== tpl.id));
    try {
      await LessonPlanVaultService.softDeleteTemplate(tpl.id, currentUser);
      message.success(
        isEnglish
          ? `Deleted template "${tpl.code}" from Vault`
          : `Đã xóa giáo án mẫu "${tpl.code}" khỏi Kho`
      );
      onTemplatesChanged?.({ action: 'delete', templateId: tpl.id });
    } catch (err) {
      setAllTemplates(prevTemplates);
      setSelectedIds(prevSelected);
      message.error(
        err?.message ||
          (isEnglish ? 'Unable to delete template' : 'Không thể xóa giáo án mẫu')
      );
    } finally {
      setDeletingTemplateId(null);
    }
  };

  const handleApplyAll = async () => {
    if (!cls?.id || chosenTemplates.length === 0) return;
    setApplying(true);
    try {
      const res = await LessonPlanVaultService.bulkApplyTemplatesToClass({
        templates: chosenTemplates,
        cls,
        startSessionIndex,
        onlyUnplanned,
        status: targetStatus,
        actor: currentUser,
        isEnglish,
      });
      message.success(
        isEnglish
          ? `Bulk-applied ${res.appliedCount} session plans (${res.skippedCount} skipped)!`
          : `Đã áp hàng loạt ${res.appliedCount} buổi học (${res.skippedCount} buổi giữ nguyên)!`
      );
      onBulkApplied?.(res);
    } catch (err) {
      message.error(
        err?.message ||
          (isEnglish ? 'Bulk apply failed' : 'Không thể áp bộ giáo án hàng loạt')
      );
    } finally {
      setApplying(false);
    }
  };

  return (
    <>
    <Modal
      open={open}
      onCancel={onCancel}
      zIndex={1100}
      width={isMobile ? 'calc(100vw - 16px)' : 'min(780px, calc(100vw - 32px))'}
      styles={{ body: { overflowX: 'hidden' } }}
      title={
        <Space size={8} wrap>
          <RocketOutlined style={{ color: '#16a34a' }} />
          <span>
            {isEnglish
              ? `Bulk Apply Lesson Plan Pack — ${cls?.name || cls?.id || ''}`
              : `Áp Bộ Lộ Trình Giáo Án Mẫu Hàng Loạt — ${cls?.name || cls?.id || ''}`}
          </span>
        </Space>
      }
      footer={[
        <Button key="cancel" onClick={onCancel} style={isMobile ? { minHeight: 40 } : undefined}>
          {isEnglish ? 'Cancel' : 'Hủy'}
        </Button>,
        <Button
          key="apply"
          type="primary"
          icon={<RocketOutlined />}
          loading={applying}
          disabled={actionableCount === 0}
          data-testid="btn-confirm-bulk-apply-vault"
          onClick={handleApplyAll}
          style={isMobile ? { minHeight: 40, fontWeight: 700 } : { fontWeight: 700 }}
        >
          {isEnglish
            ? `Apply ${actionableCount} Sessions Now`
            : `Áp Dụng ${actionableCount} Buổi Ngay`}
        </Button>,
      ]}
      destroyOnHidden
    >
      <Alert
        type="success"
        showIcon
        style={{ marginBottom: 12, borderRadius: 8 }}
        message={
          isEnglish
            ? 'Each selected template is automatically paired with your class timetable dates.'
            : 'Hệ thống tự động ghép từng giáo án mẫu theo đúng ngày học trên Thời Khóa Biểu của lớp.'
        }
      />

      <Row gutter={[12, 12]} style={{ marginBottom: 14 }} align="middle">
        <Col xs={24} sm={10}>
          <Text strong style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>
            {isEnglish ? 'Curriculum Pack Level:' : 'Chọn Cấp Độ Bộ Mẫu:'}
          </Text>
          <Select
            value={levelFilter}
            onChange={(val) => {
              userInteractedRef.current = true;
              setLevelFilter(val);
              const nextList = filterTemplatesByCriteria(allTemplates, { levelFilter: val });
              setSelectedIds(nextList.slice(0, Number(cls?.totalSessions) || 12).map((t) => t.id));
            }}
            style={{ width: '100%', height: 40 }}
            data-testid="select-bulk-vault-level"
            options={VAULT_LEVEL_OPTIONS.map((o) => ({
              value: o.value,
              label: isEnglish ? o.labelEn : o.labelVi,
            }))}
          />
        </Col>

        <Col xs={24} sm={5}>
          <Text strong style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>
            {isEnglish ? 'Start at Session:' : 'Bắt đầu từ Buổi:'}
          </Text>
          <InputNumber
            min={1}
            max={60}
            value={startSessionIndex}
            onChange={(v) => setStartSessionIndex(Number(v) || 1)}
            style={{ width: '100%', height: 40 }}
            data-testid="input-bulk-start-session"
          />
        </Col>

        <Col xs={24} sm={9}>
          <Text strong style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>
            {isEnglish ? 'Session Visibility:' : 'Trạng thái sau khi áp:'}
          </Text>
          <Segmented
            block
            value={targetStatus}
            onChange={setTargetStatus}
            style={{ height: 40, display: 'flex', alignItems: 'center' }}
            options={[
              { value: LESSON_PLAN_STATUS.READY, label: isEnglish ? '🟢 Ready' : '🟢 Hiện ngay' },
              { value: LESSON_PLAN_STATUS.DRAFT, label: isEnglish ? '✏️ Draft' : '✏️ Lưu nháp' },
            ]}
          />
        </Col>
      </Row>

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          padding: '8px 12px',
          borderRadius: 8,
          backgroundColor: '#f8fafc',
          border: '1px solid #e2e8f0',
          marginBottom: 12,
        }}
      >
        <Space size={8}>
          <Switch
            checked={onlyUnplanned}
            onChange={setOnlyUnplanned}
            data-testid="switch-bulk-only-unplanned"
          />
          <Text style={{ fontSize: 12.5 }}>
            {isEnglish
              ? 'Protect existing planned sessions (only fill unplanned sessions)'
              : 'Bảo vệ các buổi đã có giáo án (chỉ điền vào các buổi đang trống)'}
          </Text>
        </Space>

        <Space size={6}>
          <Button
            size="small"
            onClick={() => setSelectedIds(filteredTemplates.map((t) => t.id))}
          >
            {isEnglish ? 'Select All' : 'Chọn hết'}
          </Button>
          <Button size="small" onClick={() => setSelectedIds([])}>
            {isEnglish ? 'Clear' : 'Bỏ chọn'}
          </Button>
        </Space>
      </div>

      {filteredTemplates.length === 0 ? (
        <Empty
          description={
            loading
              ? isEnglish
                ? 'Loading Vault templates...'
                : 'Đang tải kho mẫu...'
              : isEnglish
              ? 'No templates in this level yet'
              : 'Chưa có giáo án mẫu nào thuộc cấp độ này'
          }
        />
      ) : (
        <Row gutter={[12, 12]}>
          <Col xs={24} md={11}>
            <Text strong style={{ fontSize: 12, display: 'block', marginBottom: 6 }}>
              1️⃣ {isEnglish ? 'Select Templates in Order:' : 'Chọn các bài mẫu theo thứ tự:'}
            </Text>
            <div
              style={{
                maxHeight: 280,
                overflowY: 'auto',
                border: '1px solid #e2e8f0',
                borderRadius: 8,
                padding: 8,
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              {filteredTemplates.map((tpl) => {
                const checked = selectedIds.includes(tpl.id);
                const isPersonal = tpl.templateScope === TEMPLATE_SCOPES.PERSONAL;
                const isShared = tpl.templateScope === TEMPLATE_SCOPES.SHARED;
                const canMutate = canEditOrDeleteTemplate(tpl, currentUser);
                const shareAction = canShareOrPromoteTemplate(tpl, currentUser);
                const toggleSelect = () => {
                  setSelectedIds((prev) =>
                    prev.includes(tpl.id)
                      ? prev.filter((x) => x !== tpl.id)
                      : [...prev, tpl.id]
                  );
                };
                return (
                  <div
                    key={tpl.id}
                    data-testid={`bulk-template-item-${tpl.id}`}
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 8,
                      padding: '8px 10px',
                      borderRadius: 8,
                      backgroundColor: checked ? '#eff6ff' : '#ffffff',
                      border: `1px solid ${checked ? '#93c5fd' : '#e2e8f0'}`,
                    }}
                  >
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={toggleSelect}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          toggleSelect();
                        }
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: 8,
                        minWidth: 0,
                        flex: 1,
                        cursor: 'pointer',
                      }}
                    >
                      <Checkbox
                        checked={checked}
                        style={{ marginTop: 2 }}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => {
                          setSelectedIds((prev) =>
                            e.target.checked
                              ? prev.includes(tpl.id)
                                ? prev
                                : [...prev, tpl.id]
                              : prev.filter((x) => x !== tpl.id)
                          );
                        }}
                      />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <Space size={4} wrap>
                          <Tag color="blue" style={{ margin: 0, fontSize: 10, fontWeight: 700 }}>
                            {tpl.code}
                          </Tag>
                          <Tag
                            color={isPersonal ? 'purple' : isShared ? 'cyan' : 'green'}
                            style={{ margin: 0, fontSize: 10, whiteSpace: 'nowrap' }}
                          >
                            {isPersonal
                              ? isEnglish
                                ? '👤 Personal'
                                : '👤 Cá nhân'
                              : isShared
                              ? isEnglish
                                ? '🌐 Shared'
                                : '🌐 Dùng chung'
                              : isEnglish
                              ? '🏛️ Official'
                              : '🏛️ Chuẩn'}
                          </Tag>
                          {tpl.unitWeek && (
                            <Text type="secondary" style={{ fontSize: 11 }}>
                              {tpl.unitWeek}
                            </Text>
                          )}
                        </Space>
                        <div style={{ fontSize: 12, fontWeight: 600, color: '#0f172a', marginTop: 2 }}>
                          {tpl.lessonTitle}
                        </div>
                      </div>
                    </div>

                    {(canMutate || shareAction) && (
                      <Space
                        size={2}
                        style={{ flexShrink: 0 }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        {shareAction && (
                          <Tooltip
                            title={
                              shareAction === 'PROMOTE_OFFICIAL'
                                ? isEnglish
                                  ? 'Promote to Official (All classes)'
                                  : 'Chuyển thành Mẫu Chuẩn dùng chung toàn trung tâm'
                                : isEnglish
                                ? 'Share with other teachers at this level'
                                : 'Chia sẻ dùng chung cho các cô dạy cùng cấp độ'
                            }
                          >
                            <Button
                              size="small"
                              type="text"
                              loading={sharingTemplateId === tpl.id}
                              icon={shareAction === 'PROMOTE_OFFICIAL' ? <StarOutlined /> : <ShareAltOutlined />}
                              aria-label={
                                shareAction === 'PROMOTE_OFFICIAL'
                                  ? `Promote ${tpl.code}`
                                  : `Share ${tpl.code}`
                              }
                              data-testid={
                                shareAction === 'PROMOTE_OFFICIAL'
                                  ? `btn-bulk-promote-template-${tpl.id}`
                                  : `btn-bulk-share-template-${tpl.id}`
                              }
                              onClick={(e) => {
                                e.stopPropagation();
                                handleShareOrPromoteTemplate(tpl, shareAction);
                              }}
                              style={{
                                minWidth: isMobile ? 40 : 30,
                                minHeight: isMobile ? 40 : 30,
                                borderRadius: 6,
                                color: shareAction === 'PROMOTE_OFFICIAL' ? '#d97706' : '#0891b2',
                              }}
                            />
                          </Tooltip>
                        )}
                        {canMutate && (
                          <>
                            <Tooltip title={isEnglish ? 'Edit template' : 'Chỉnh sửa giáo án mẫu'}>
                              <Button
                                size="small"
                                type="text"
                                icon={<EditOutlined />}
                                aria-label={isEnglish ? `Edit ${tpl.code}` : `Sửa ${tpl.code}`}
                                data-testid={`btn-bulk-edit-template-${tpl.id}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setEditingTemplate(tpl);
                                }}
                                style={{
                                  minWidth: isMobile ? 40 : 30,
                                  minHeight: isMobile ? 40 : 30,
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
                              okButtonProps={{ danger: true, 'data-testid': `btn-confirm-delete-bulk-template-${tpl.id}` }}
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
                                data-testid={`btn-bulk-delete-template-${tpl.id}`}
                                onClick={(e) => e.stopPropagation()}
                                style={{
                                  minWidth: isMobile ? 40 : 30,
                                  minHeight: isMobile ? 40 : 30,
                                  borderRadius: 6,
                                }}
                              />
                            </Popconfirm>
                          </>
                        )}
                      </Space>
                    )}
                  </div>
                );
              })}
            </div>
          </Col>

          <Col xs={24} md={13}>
            <Text strong style={{ fontSize: 12, display: 'block', marginBottom: 6 }}>
              2️⃣ {isEnglish ? 'Session Mapping Preview:' : 'Xem trước đối chiếu buổi học:'}
            </Text>
            <div
              style={{
                maxHeight: 280,
                overflowY: 'auto',
                border: '1px solid #e2e8f0',
                borderRadius: 8,
                padding: 8,
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              {mappingRows.map((row) => (
                <div
                  key={`${row.targetSessionIndex}_${row.template.id}`}
                  data-testid={`bulk-preview-row-${row.targetSessionIndex}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 6,
                    padding: '6px 10px',
                    borderRadius: 6,
                    backgroundColor: row.action === 'SKIP_EXISTING' ? '#f8fafc' : '#f0fdf4',
                    border: `1px solid ${row.action === 'SKIP_EXISTING' ? '#e2e8f0' : '#bbf7d0'}`,
                    opacity: row.action === 'SKIP_EXISTING' ? 0.65 : 1,
                  }}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <Space size={6} wrap>
                      <Tag color="geekblue" style={{ margin: 0, fontWeight: 700 }}>
                        {isEnglish ? `Session ${row.targetSessionIndex}` : `Buổi ${row.targetSessionIndex}`}
                      </Tag>
                      {row.scheduledDate && (
                        <Text type="secondary" style={{ fontSize: 11, whiteSpace: 'nowrap' }}>
                          📅 {row.scheduledDate}
                        </Text>
                      )}
                      <Text strong style={{ fontSize: 12 }}>
                        ← {row.template.code}
                      </Text>
                    </Space>
                  </div>
                  <Tag
                    color={
                      row.action === 'SKIP_EXISTING'
                        ? 'default'
                        : row.action === 'OVERWRITE'
                        ? 'orange'
                        : 'success'
                    }
                    style={{ margin: 0, fontSize: 10, whiteSpace: 'nowrap' }}
                  >
                    {row.action === 'SKIP_EXISTING'
                      ? isEnglish
                        ? 'Protected (Skip)'
                        : 'Giữ nguyên (Bỏ qua)'
                      : row.action === 'OVERWRITE'
                      ? isEnglish
                        ? 'Overwrite'
                        : 'Ghi đè'
                      : isEnglish
                      ? 'Will Apply'
                      : 'Sẽ áp mới'}
                  </Tag>
                </div>
              ))}
            </div>
          </Col>
        </Row>
      )}
    </Modal>

    <LessonPlanTemplateFormModal
      open={Boolean(editingTemplate)}
      initialTemplate={editingTemplate}
      privateMaterials={privateMaterials}
      existingTemplates={allTemplates}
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
