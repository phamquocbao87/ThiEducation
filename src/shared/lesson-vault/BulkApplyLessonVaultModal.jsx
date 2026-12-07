import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Button,
  Checkbox,
  Col,
  Empty,
  InputNumber,
  Modal,
  Row,
  Segmented,
  Select,
  Space,
  Switch,
  Tag,
  Typography,
  message,
} from 'antd';
import { RocketOutlined } from '@ant-design/icons';
import { LESSON_PLAN_STATUS } from '../models/classroom.model';
import { generateClassSessionDates } from '../utils/classSessionUtils';
import { useIsMobile } from '../hooks/useIsMobile';
import { LessonPlanVaultService } from './LessonPlanVaultService';
import {
  buildBulkApplyMapping,
  filterTemplatesByCriteria,
  normalizeVaultLevelCode,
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
  isEnglish = true,
  onCancel,
  onBulkApplied,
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
                return (
                  <label
                    key={tpl.id}
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 8,
                      padding: '6px 8px',
                      borderRadius: 6,
                      cursor: 'pointer',
                      backgroundColor: checked ? '#eff6ff' : '#ffffff',
                      border: `1px solid ${checked ? '#93c5fd' : '#f1f5f9'}`,
                    }}
                  >
                    <Checkbox
                      checked={checked}
                      onChange={(e) => {
                        setSelectedIds((prev) =>
                          e.target.checked
                            ? [...prev, tpl.id]
                            : prev.filter((x) => x !== tpl.id)
                        );
                      }}
                    />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <Space size={4} wrap>
                        <Tag color="blue" style={{ margin: 0, fontSize: 10, fontWeight: 700 }}>
                          {tpl.code}
                        </Tag>
                        <Text type="secondary" style={{ fontSize: 11 }}>
                          {tpl.unitWeek}
                        </Text>
                      </Space>
                      <div style={{ fontSize: 12, fontWeight: 600, color: '#0f172a' }}>
                        {tpl.lessonTitle}
                      </div>
                    </div>
                  </label>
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
  );
}
