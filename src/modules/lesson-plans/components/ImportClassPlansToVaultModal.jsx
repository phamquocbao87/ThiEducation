import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Button,
  Checkbox,
  Col,
  Empty,
  Modal,
  Row,
  Select,
  Space,
  Tag,
  Typography,
  message,
} from 'antd';
import { ImportOutlined } from '@ant-design/icons';
import { useIsMobile } from '../../../shared/hooks/useIsMobile';
import {
  canManageOfficialTemplates,
  isPlanContentPopulated,
  LessonPlanVaultService,
  TEMPLATE_SCOPES,
  VAULT_LEVEL_OPTIONS,
} from '../../../shared/lesson-vault';

const { Text } = Typography;
const EMPTY_CLASSES = Object.freeze([]);

/**
 * Hộp thoại Trích Xuất Giáo Án Từ Lớp Hiện Có Vào Kho Mẫu (1-Click Batch Import)
 * Giúp trung tâm biến ngay các buổi học đã soạn đẹp (như Session 1..10 trên lớp hiện tại) thành Kho Mẫu Chuẩn!
 */
export function ImportClassPlansToVaultModal({
  open,
  classes = EMPTY_CLASSES,
  currentUser = null,
  isEnglish = true,
  onCancel,
  onImported,
}) {
  const isMobile = useIsMobile();
  const [sourceClassId, setSourceClassId] = useState('');
  const [targetLevel, setTargetLevel] = useState('WONDERS-G5');
  const [selectedSessions, setSelectedSessions] = useState([]);
  const [importing, setImporting] = useState(false);

  const classesWithPlans = useMemo(() => {
    return (classes || []).filter((c) => {
      const map = c?.lessonPlans || {};
      return Object.values(map).some((p) => isPlanContentPopulated(p));
    });
  }, [classes]);

  const activeSourceCls = useMemo(() => {
    return (
      classesWithPlans.find((c) => c.id === sourceClassId) ||
      classesWithPlans[0] ||
      null
    );
  }, [classesWithPlans, sourceClassId]);

  const plannedSessionEntries = useMemo(() => {
    if (!activeSourceCls?.lessonPlans) return [];
    return Object.entries(activeSourceCls.lessonPlans)
      .map(([k, p]) => ({ sessionIndex: Number(k), plan: p }))
      .filter((item) => item.sessionIndex > 0 && isPlanContentPopulated(item.plan))
      .sort((a, b) => a.sessionIndex - b.sessionIndex);
  }, [activeSourceCls]);

  const latestSourceRef = useRef({ activeSourceCls, plannedSessionEntries });
  latestSourceRef.current = { activeSourceCls, plannedSessionEntries };
  const activeSourceId = activeSourceCls?.id || '';

  useEffect(() => {
    if (!open) return;
    if (classesWithPlans.length > 0 && !sourceClassId) {
      setSourceClassId(classesWithPlans[0].id);
    }
  }, [open, classesWithPlans, sourceClassId]);

  useEffect(() => {
    if (!open || !activeSourceId) return;
    const { activeSourceCls: curCls, plannedSessionEntries: curEntries } = latestSourceRef.current;
    setSelectedSessions(curEntries.map((e) => e.sessionIndex));
    LessonPlanVaultService.resolveClassVaultLevel(curCls)
      .then((lvl) => {
        if (lvl && lvl !== 'ALL' && lvl !== 'GENERAL') {
          setTargetLevel(lvl);
        }
      })
      .catch(() => {});
  }, [open, activeSourceId]);

  const handleRunImport = async () => {
    if (!activeSourceCls || selectedSessions.length === 0) return;
    setImporting(true);
    try {
      const canOfficial = canManageOfficialTemplates(currentUser?.role);
      const created = await LessonPlanVaultService.importClassSessionsToVault({
        sourceCls: activeSourceCls,
        sessionIndices: selectedSessions,
        curriculumLevel: targetLevel,
        templateScope: canOfficial ? TEMPLATE_SCOPES.OFFICIAL : TEMPLATE_SCOPES.PERSONAL,
        actor: currentUser,
      });
      message.success(
        isEnglish
          ? `Extracted ${created.length} lesson plans into Vault!`
          : `Đã trích xuất ${created.length} giáo án buổi học vào Kho Mẫu!`
      );
      onImported?.(created);
    } catch (err) {
      message.error(
        err?.message ||
          (isEnglish ? 'Failed to extract lesson plans' : 'Không thể trích xuất giáo án')
      );
    } finally {
      setImporting(false);
    }
  };

  return (
    <Modal
      open={open}
      onCancel={onCancel}
      width={isMobile ? 'calc(100vw - 16px)' : 'min(660px, calc(100vw - 32px))'}
      styles={{ body: { overflowX: 'hidden' } }}
      title={
        <Space size={8} wrap>
          <ImportOutlined style={{ color: '#2563eb' }} />
          <span>
            {isEnglish
              ? 'Extract Existing Class Lesson Plans into Vault'
              : 'Trích Xuất Giáo Án Đã Soạn Từ Lớp Hiện Có Vào Kho Mẫu'}
          </span>
        </Space>
      }
      footer={[
        <Button key="cancel" onClick={onCancel} style={isMobile ? { minHeight: 40 } : undefined}>
          {isEnglish ? 'Cancel' : 'Hủy'}
        </Button>,
        <Button
          key="import"
          type="primary"
          icon={<ImportOutlined />}
          loading={importing}
          disabled={selectedSessions.length === 0}
          data-testid="btn-confirm-import-class-to-vault"
          onClick={handleRunImport}
          style={isMobile ? { minHeight: 40, fontWeight: 700 } : { fontWeight: 700 }}
        >
          {isEnglish
            ? `Import ${selectedSessions.length} Sessions to Vault`
            : `Lưu ${selectedSessions.length} Buổi Vào Kho Mẫu`}
        </Button>,
      ]}
      destroyOnHidden
    >
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 14, borderRadius: 8 }}
        message={
          isEnglish
            ? 'Turn well-prepared sessions from an active class into reusable Master Templates in 1 click (class dates are stripped automatically).'
            : 'Chuyển đổi 1 chạm các buổi học đã soạn kỹ từ lớp đang dạy thành Bộ Giáo Án Mẫu Chuẩn (tự động lọc bỏ ngày dạy riêng của lớp nguồn).'
        }
      />

      {classesWithPlans.length === 0 ? (
        <Empty
          description={
            isEnglish
              ? 'No classes with prepared lesson plans found yet'
              : 'Chưa có lớp nào có sẵn giáo án đã soạn để trích xuất'
          }
        />
      ) : (
        <>
          <Row gutter={[12, 12]} style={{ marginBottom: 12 }}>
            <Col xs={24} sm={12}>
              <Text strong style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>
                {isEnglish ? 'Source Class:' : 'Chọn Lớp Nguồn Đã Soạn Bài:'}
              </Text>
              <Select
                value={activeSourceCls?.id}
                onChange={setSourceClassId}
                style={{ width: '100%', height: 40 }}
                data-testid="select-import-vault-source-class"
                options={classesWithPlans.map((c) => ({
                  value: c.id,
                  label: `${c.name || c.id} (${c.code || c.id})`,
                }))}
              />
            </Col>
            <Col xs={24} sm={12}>
              <Text strong style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>
                {isEnglish ? 'Target Vault Level:' : 'Gắn Vào Cấp Độ Trong Kho:'}
              </Text>
              <Select
                value={targetLevel}
                onChange={setTargetLevel}
                style={{ width: '100%', height: 40 }}
                data-testid="select-import-vault-target-level"
                options={VAULT_LEVEL_OPTIONS.filter((o) => o.value !== 'ALL').map((o) => ({
                  value: o.value,
                  label: isEnglish ? o.labelEn : o.labelVi,
                }))}
              />
            </Col>
          </Row>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 8,
            }}
          >
            <Text strong style={{ fontSize: 12 }}>
              {isEnglish
                ? `Prepared Sessions (${plannedSessionEntries.length}):`
                : `Các buổi đã soạn của lớp (${plannedSessionEntries.length}):`}
            </Text>
            <Space size={6}>
              <Button
                size="small"
                onClick={() =>
                  setSelectedSessions(plannedSessionEntries.map((e) => e.sessionIndex))
                }
              >
                {isEnglish ? 'Select All' : 'Chọn tất cả'}
              </Button>
              <Button size="small" onClick={() => setSelectedSessions([])}>
                {isEnglish ? 'Clear' : 'Bỏ chọn'}
              </Button>
            </Space>
          </div>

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
            {plannedSessionEntries.map(({ sessionIndex, plan }) => {
              const checked = selectedSessions.includes(sessionIndex);
              const matCount = Array.isArray(plan?.attachedMaterials)
                ? plan.attachedMaterials.length
                : 0;
              return (
                <label
                  key={sessionIndex}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 8,
                    padding: '8px 10px',
                    borderRadius: 8,
                    cursor: 'pointer',
                    backgroundColor: checked ? '#eff6ff' : '#ffffff',
                    border: `1px solid ${checked ? '#93c5fd' : '#f1f5f9'}`,
                  }}
                >
                  <Checkbox
                    checked={checked}
                    onChange={(e) => {
                      setSelectedSessions((prev) =>
                        e.target.checked
                          ? [...prev, sessionIndex]
                          : prev.filter((x) => x !== sessionIndex)
                      );
                    }}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <Space size={6} wrap>
                      <Tag color="blue" style={{ margin: 0, fontWeight: 700 }}>
                        {isEnglish ? `Session ${sessionIndex}` : `Buổi ${sessionIndex}`}
                      </Tag>
                      {plan.unitWeek && (
                        <Tag color="cyan" style={{ margin: 0 }}>
                          {plan.unitWeek}
                        </Tag>
                      )}
                      {matCount > 0 && (
                        <Tag color="purple" style={{ margin: 0 }}>
                          📎 {matCount} PDF
                        </Tag>
                      )}
                    </Space>
                    <div style={{ marginTop: 3, fontSize: 12.5, fontWeight: 600, color: '#0f172a' }}>
                      {plan.lessonTitle || (isEnglish ? 'Untitled Lesson' : 'Bài học đã soạn')}
                    </div>
                  </div>
                </label>
              );
            })}
          </div>
        </>
      )}
    </Modal>
  );
}
