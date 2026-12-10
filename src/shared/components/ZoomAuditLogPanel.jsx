import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Button,
  Card,
  Col,
  Descriptions,
  Empty,
  Input,
  Modal,
  Row,
  Select,
  Space,
  Spin,
  Table,
  Tag,
  Typography,
  message,
} from 'antd';
import {
  CheckCircleFilled,
  CloseCircleFilled,
  CopyOutlined,
  DownloadOutlined,
  ExclamationCircleFilled,
  EyeOutlined,
  FileSearchOutlined,
  ReloadOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import { collection, onSnapshot } from 'firebase/firestore';
import { auth, db, IS_FIREBASE_ENABLED } from '../../core/services/firebase';
import { useAuth } from '../../core/context/AuthContext';
import { useLanguage } from '../../core/context/LanguageContext';
import { useIsMobile } from '../hooks/useIsMobile';
import {
  canViewZoomAuditLogs,
  computeZoomAuditSummary,
  filterZoomAuditLogs,
  formatZoomBytes,
  formatZoomLogTime12h,
  sanitizeUiDiagnosticMessage,
  ZOOM_SEVERITY_META,
} from '../models/zoomAuditLog.model';
import { ZoomAuditLogClientService } from '../services/ZoomAuditLogClientService';

const { Text } = Typography;

export const ZoomAuditLogPanel = ({
  fixedClassId = '',
  fixedClassName = '',
  insideDrawer = false,
  testIdPrefix = 'zoom-audit-logs',
}) => {
  const { currentUser, firebaseAuthReady, firebaseAuthUser } = useAuth();
  const { t, isEnglish } = useLanguage();
  const isMobile = useIsMobile();

  const [rawLogs, setRawLogs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [severityFilter, setSeverityFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [keyword, setKeyword] = useState('');
  const [selectedLog, setSelectedLog] = useState(null);

  const isAuthorized = canViewZoomAuditLogs(currentUser?.role);

  const loadFromApi = useCallback(async () => {
    if (!isAuthorized) return;
    setLoading(true);
    try {
      const res = await ZoomAuditLogClientService.fetchLogs({
        classId: fixedClassId,
        limit: 160,
        currentUser,
      });
      if (Array.isArray(res.items)) {
        setRawLogs(res.items);
      }
    } catch {
      // Realtime subscription below continues serving authorized managers seamlessly
    } finally {
      setLoading(false);
    }
  }, [isAuthorized, fixedClassId, currentUser]);

  useEffect(() => {
    if (!isAuthorized || !firebaseAuthReady) return undefined;
    loadFromApi();

    let unsub = null;
    let cancelled = false;

    const attachRealtime = async () => {
      if (!IS_FIREBASE_ENABLED || !db) return;
      if (auth?.authStateReady) {
        await auth.authStateReady().catch(() => {});
      }
      if (cancelled) return;
      unsub = onSnapshot(
        collection(db, 'zoom_audit_logs'),
        (snap) => {
          if (cancelled) return;
          const liveItems = snap.docs
            .map((d) => ({ ...d.data(), id: d.id }))
            .filter((x) => x && !x.isDeleted)
            .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
          setRawLogs(liveItems);
        },
        () => {}
      );
    };

    attachRealtime();

    return () => {
      cancelled = true;
      if (unsub) unsub();
    };
  }, [isAuthorized, firebaseAuthReady, firebaseAuthUser?.uid, loadFromApi]);

  const categoryLabels = useMemo(
    () => ({
      RECORDING_SYNC: t('zoomAuditLogs.catRecordingSync'),
      MEETING_LIFECYCLE: t('zoomAuditLogs.catMeetingLifecycle'),
      PARTICIPANT_EVENT: t('zoomAuditLogs.catParticipantEvent'),
      WEBHOOK_SIGNATURE: t('zoomAuditLogs.catWebhookSignature'),
      CLASS_LINK: t('zoomAuditLogs.catClassLink'),
      ROOM_PROVISION: t('zoomAuditLogs.catRoomProvision'),
      ROUTER_CONFIG: t('zoomAuditLogs.catRouterConfig'),
      LIVE_METRICS_SYNC: isEnglish ? 'Live Attendance Sync' : 'Đồng Bộ Điểm Danh Live',
    }),
    [t, isEnglish]
  );

  const classScopedLogs = useMemo(
    () =>
      fixedClassId
        ? rawLogs.filter((x) => String(x?.classId || '') === String(fixedClassId))
        : rawLogs,
    [rawLogs, fixedClassId]
  );

  const summary = useMemo(() => computeZoomAuditSummary(classScopedLogs), [classScopedLogs]);

  const filteredLogs = useMemo(
    () =>
      filterZoomAuditLogs(classScopedLogs, {
        severity: severityFilter,
        category: categoryFilter,
        classId: fixedClassId,
        keyword,
      }),
    [classScopedLogs, severityFilter, categoryFilter, fixedClassId, keyword]
  );

  const handleExportExcel = useCallback(() => {
    ZoomAuditLogClientService.exportLogsXlsx({
      items: filteredLogs,
      classId: fixedClassId,
      isEnglish,
    });
    message.success(t('zoomAuditLogs.exportedNotice'));
  }, [filteredLogs, fixedClassId, isEnglish, t]);

  const handleCopyTrace = useCallback(
    (item) => {
      if (!item) return;
      const lines = [
        `[${item.severity}] ${item.category} / ${item.stage} (${item.status})`,
        `Trace ID: ${item.traceId || item.id}`,
        `Time (GMT+7): ${formatZoomLogTime12h(item.createdAt, item.vnDateTime12h)}`,
        `Class: ${item.className || item.classId || 'Unlinked'}`,
        `Zoom Room: ${item.zoomMeetingId || '—'} | Topic: ${item.topic || '—'}`,
        `UUID: ${item.zoomMeetingUuid || '—'}`,
        `Router: ${item.routingMode || '—'} | Matched Source: ${item.sourceEnvMatched || '—'}`,
        item.errorCode ? `Error Code: ${item.errorCode}` : '',
        item.errorDetail ? `Detail: ${sanitizeUiDiagnosticMessage(item.errorDetail)}` : '',
        `Summary: ${sanitizeUiDiagnosticMessage(isEnglish ? item.messageEn || item.messageVi : item.messageVi || item.messageEn)}`,
      ]
        .filter(Boolean)
        .join('\n');
      navigator.clipboard?.writeText(lines);
      message.success(t('zoomAuditLogs.copiedNotice'));
    },
    [isEnglish, t]
  );

  const renderSeverityTag = useCallback(
    (sev) => {
      const key = String(sev || 'INFO').toUpperCase();
      const meta = ZOOM_SEVERITY_META[key] || ZOOM_SEVERITY_META.INFO;
      const icon =
        key === 'ERROR' ? (
          <CloseCircleFilled />
        ) : key === 'WARN' ? (
          <ExclamationCircleFilled />
        ) : (
          <CheckCircleFilled />
        );
      return (
        <Tag
          color={meta.color}
          icon={icon}
          style={{ fontWeight: 700, borderRadius: 6, margin: 0, whiteSpace: 'nowrap' }}
        >
          {isEnglish ? meta.labelEn : meta.labelVi}
        </Tag>
      );
    },
    [isEnglish]
  );

  const columns = useMemo(
    () => [
      {
        title: t('zoomAuditLogs.colTime'),
        dataIndex: 'createdAt',
        key: 'createdAt',
        width: 195,
        render: (_v, row) => (
          <Text style={{ fontSize: 12.5, whiteSpace: 'nowrap', fontWeight: 500 }}>
            {formatZoomLogTime12h(row.createdAt, row.vnDateTime12h)}
          </Text>
        ),
      },
      {
        title: t('zoomAuditLogs.colSeverity'),
        dataIndex: 'severity',
        key: 'severity',
        width: 115,
        render: (sev) => renderSeverityTag(sev),
      },
      {
        title: t('zoomAuditLogs.colCategory'),
        dataIndex: 'category',
        key: 'category',
        width: 195,
        render: (cat, row) => (
          <div>
            <div style={{ fontWeight: 600, fontSize: 12.5, color: '#0f172a' }}>
              {categoryLabels[cat] || cat}
            </div>
            <Text type="secondary" style={{ fontSize: 11.5 }}>
              {row.stage}
            </Text>
          </div>
        ),
      },
      {
        title: t('zoomAuditLogs.colTarget'),
        dataIndex: 'className',
        key: 'target',
        width: 220,
        render: (_v, row) => (
          <div>
            {row.classId ? (
              <div style={{ fontWeight: 600, fontSize: 12.5, color: '#1d4ed8' }}>
                {row.className || row.classId}
              </div>
            ) : (
              <Tag color="warning" style={{ margin: 0, borderRadius: 5, fontSize: 11 }}>
                {t('zoomAuditLogs.unassignedLabel')}
              </Tag>
            )}
            <Text type="secondary" style={{ fontSize: 11.5, display: 'block' }}>
              {row.zoomMeetingId ? `ID: ${row.zoomMeetingId}` : row.topic || '—'}
              {row.sessionDate ? ` • ${row.sessionDate}` : ''}
            </Text>
          </div>
        ),
      },
      {
        title: t('zoomAuditLogs.colSummary'),
        dataIndex: 'messageVi',
        key: 'summary',
        render: (_v, row) => {
          const text = sanitizeUiDiagnosticMessage(
            isEnglish ? row.messageEn || row.messageVi : row.messageVi || row.messageEn
          );
          return (
            <div>
              {row.errorCode && (
                <Tag color={row.severity === 'ERROR' ? 'red' : 'orange'} style={{ marginBottom: 4, borderRadius: 4 }}>
                  {row.errorCode}
                </Tag>
              )}
              <div style={{ fontSize: 12.5, color: '#1e293b', lineHeight: 1.45 }}>{text}</div>
              {row.recordingMeta?.sizeBytes > 0 && (
                <Text type="secondary" style={{ fontSize: 11.5 }}>
                  {formatZoomBytes(row.recordingMeta.sizeBytes)}
                  {row.recordingMeta.driveFileId ? ` • Drive: ${row.recordingMeta.driveFileId.slice(0, 12)}...` : ''}
                  {row.durationMs ? ` • ${(row.durationMs / 1000).toFixed(1)}s` : ''}
                </Text>
              )}
            </div>
          );
        },
      },
      {
        title: t('zoomAuditLogs.colAction'),
        key: 'action',
        width: 100,
        align: 'right',
        render: (_v, row) => (
          <Button
            size="small"
            icon={<EyeOutlined />}
            data-testid={`${testIdPrefix}-btn-detail-${row.id}`}
            onClick={() => setSelectedLog(row)}
            style={{ borderRadius: 6, whiteSpace: 'nowrap' }}
          >
            {t('zoomAuditLogs.inspectBtn')}
          </Button>
        ),
      },
    ],
    [t, isEnglish, categoryLabels, renderSeverityTag, testIdPrefix]
  );

  if (!isAuthorized) {
    return null;
  }

  return (
    <Card
      data-testid={`${testIdPrefix}-panel`}
      bordered={!insideDrawer}
      style={{
        marginTop: insideDrawer ? 0 : 16,
        borderRadius: 12,
        border: insideDrawer ? 'none' : '1px solid #cbd5e1',
        boxShadow: insideDrawer ? 'none' : '0 2px 8px rgba(15, 23, 42, 0.04)',
      }}
      styles={{ body: { padding: insideDrawer ? 0 : isMobile ? 12 : '16px 20px' } }}
      title={
        insideDrawer ? null : (
          <Space wrap size={8}>
            <FileSearchOutlined style={{ color: '#2563eb' }} />
            <Text strong style={{ fontSize: isMobile ? 14 : 15.5 }}>
              {fixedClassId
                ? `${t('zoomAuditLogs.classPanelTitle')}${fixedClassName ? ` — ${fixedClassName}` : ''}`
                : t('zoomAuditLogs.drawerTitle')}
            </Text>
          </Space>
        )
      }
    >
      {/* 1. KPI Strip */}
      <Row gutter={[10, 10]} style={{ marginBottom: 14 }}>
        {[
          {
            key: 'total',
            label: t('zoomAuditLogs.kpiTotal'),
            val: summary.totalCount,
            bg: '#f8fafc',
            border: '#e2e8f0',
            color: '#0f172a',
          },
          {
            key: 'errors',
            label: t('zoomAuditLogs.kpiErrors'),
            val: summary.errorCount,
            bg: '#fef2f2',
            border: '#fecaca',
            color: '#dc2626',
          },
          {
            key: 'warnings',
            label: t('zoomAuditLogs.kpiWarnings'),
            val: summary.warnCount,
            bg: '#fffbeb',
            border: '#fde68a',
            color: '#d97706',
          },
          {
            key: 'synced',
            label: t('zoomAuditLogs.kpiSynced'),
            val: summary.recordingSyncedCount,
            bg: '#f0fdf4',
            border: '#bbf7d0',
            color: '#16a34a',
          },
        ].map((kpi) => (
          <Col xs={12} sm={6} key={kpi.key}>
            <div
              data-testid={`${testIdPrefix}-kpi-${kpi.key}`}
              style={{
                padding: '10px 12px',
                borderRadius: 10,
                background: kpi.bg,
                border: `1px solid ${kpi.border}`,
              }}
            >
              <div style={{ fontSize: 11.5, color: '#64748b', fontWeight: 500 }}>{kpi.label}</div>
              <div style={{ fontSize: 20, fontWeight: 800, color: kpi.color, lineHeight: 1.25, marginTop: 2 }}>
                {kpi.val}
              </div>
            </div>
          </Col>
        ))}
      </Row>

      {/* 2. Responsive Filter & Export Bar */}
      <Row gutter={[8, 8]} align="middle" style={{ marginBottom: 14 }}>
        <Col xs={24} sm={6} md={5}>
          <Select
            value={severityFilter}
            onChange={setSeverityFilter}
            data-testid={`${testIdPrefix}-select-severity`}
            style={{ width: '100%', height: 40 }}
            options={[
              { value: 'ALL', label: t('zoomAuditLogs.filterAllSeverities') },
              { value: 'ERROR', label: t('zoomAuditLogs.filterErrorsOnly') },
              { value: 'WARN', label: t('zoomAuditLogs.filterWarningsOnly') },
              { value: 'INFO', label: t('zoomAuditLogs.filterInfoOnly') },
            ]}
          />
        </Col>
        <Col xs={24} sm={7} md={6}>
          <Select
            value={categoryFilter}
            onChange={setCategoryFilter}
            data-testid={`${testIdPrefix}-select-category`}
            style={{ width: '100%', height: 40 }}
            options={[
              { value: 'ALL', label: t('zoomAuditLogs.filterAllCategories') },
              { value: 'RECORDING_SYNC', label: t('zoomAuditLogs.catRecordingSync') },
              { value: 'MEETING_LIFECYCLE', label: t('zoomAuditLogs.catMeetingLifecycle') },
              { value: 'PARTICIPANT_EVENT', label: t('zoomAuditLogs.catParticipantEvent') },
              { value: 'WEBHOOK_SIGNATURE', label: t('zoomAuditLogs.catWebhookSignature') },
              { value: 'CLASS_LINK', label: t('zoomAuditLogs.catClassLink') },
              { value: 'ROOM_PROVISION', label: t('zoomAuditLogs.catRoomProvision') },
              { value: 'ROUTER_CONFIG', label: t('zoomAuditLogs.catRouterConfig') },
            ]}
          />
        </Col>
        <Col xs={24} sm={11} md={7}>
          <Input
            allowClear
            prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder={t('zoomAuditLogs.searchPlaceholder')}
            data-testid={`${testIdPrefix}-input-search`}
            style={{ width: '100%', height: 40, borderRadius: 8 }}
          />
        </Col>
        <Col xs={24} md={6}>
          <div style={{ display: 'flex', gap: 8, width: '100%', justifyContent: isMobile ? 'stretch' : 'flex-end' }}>
            <Button
              icon={<ReloadOutlined spin={loading} />}
              onClick={loadFromApi}
              data-testid={`${testIdPrefix}-btn-refresh`}
              style={{ height: 40, borderRadius: 8, flex: isMobile ? 1 : 'none', whiteSpace: 'nowrap' }}
            >
              {t('zoomAuditLogs.refreshBtn')}
            </Button>
            <Button
              icon={<DownloadOutlined />}
              onClick={handleExportExcel}
              disabled={filteredLogs.length === 0}
              data-testid={`${testIdPrefix}-btn-export-xlsx`}
              style={{ height: 40, borderRadius: 8, flex: isMobile ? 1 : 'none', whiteSpace: 'nowrap' }}
            >
              {t('zoomAuditLogs.exportExcelBtn')}
            </Button>
          </div>
        </Col>
      </Row>

      {/* 3. Data View: Mobile-First Cards vs Desktop Table */}
      <Spin spinning={loading && filteredLogs.length === 0}>
        {filteredLogs.length === 0 ? (
          <Empty description={t('zoomAuditLogs.emptyText')} style={{ padding: '24px 0' }} />
        ) : isMobile ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {filteredLogs.slice(0, 40).map((row) => {
              const summaryText = sanitizeUiDiagnosticMessage(
                isEnglish ? row.messageEn || row.messageVi : row.messageVi || row.messageEn
              );
              return (
                <div
                  key={row.id}
                  data-testid={`${testIdPrefix}-mobile-card-${row.id}`}
                  style={{
                    padding: 12,
                    borderRadius: 10,
                    border:
                      row.severity === 'ERROR'
                        ? '1.5px solid #fca5a5'
                        : row.severity === 'WARN'
                          ? '1.5px solid #fcd34d'
                          : '1px solid #e2e8f0',
                    background: row.severity === 'ERROR' ? '#fef2f2' : '#ffffff',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    {renderSeverityTag(row.severity)}
                    <Text type="secondary" style={{ fontSize: 11.5, whiteSpace: 'nowrap' }}>
                      {formatZoomLogTime12h(row.createdAt, row.vnDateTime12h)}
                    </Text>
                  </div>

                  <div style={{ marginTop: 6, fontWeight: 700, fontSize: 13, color: '#0f172a', wordBreak: 'break-word' }}>
                    {categoryLabels[row.category] || row.category} • {row.stage}
                  </div>

                  <div style={{ marginTop: 3, fontSize: 12, color: '#1d4ed8', fontWeight: 600, wordBreak: 'break-word' }}>
                    {row.className || row.classId || row.topic || t('zoomAuditLogs.unassignedLabel')}
                    {row.zoomMeetingId ? ` (ID: ${row.zoomMeetingId})` : ''}
                  </div>

                  {row.errorCode && (
                    <Tag color={row.severity === 'ERROR' ? 'red' : 'orange'} style={{ marginTop: 6, borderRadius: 4 }}>
                      {row.errorCode}
                    </Tag>
                  )}

                  <div style={{ marginTop: 6, fontSize: 12.5, color: '#334155', lineHeight: 1.45, wordBreak: 'break-word' }}>
                    {summaryText}
                  </div>

                  <Button
                    block
                    onClick={() => setSelectedLog(row)}
                    icon={<EyeOutlined />}
                    data-testid={`${testIdPrefix}-btn-mobile-detail-${row.id}`}
                    style={{ marginTop: 10, minHeight: 40, borderRadius: 8, fontWeight: 600 }}
                  >
                    {t('zoomAuditLogs.inspectBtn')}
                  </Button>
                </div>
              );
            })}
          </div>
        ) : (
          <Table
            rowKey="id"
            size="small"
            columns={columns}
            dataSource={filteredLogs}
            pagination={{ pageSize: 8, showSizeChanger: false }}
            scroll={{ x: 860 }}
          />
        )}
      </Spin>

      {/* 4. Diagnostic Trace Detail Modal */}
      <Modal
        open={Boolean(selectedLog)}
        onCancel={() => setSelectedLog(null)}
        width={isMobile ? 'calc(100vw - 24px)' : 680}
        title={
          <Space size={8} wrap>
            <FileSearchOutlined style={{ color: '#2563eb' }} />
            <span>{t('zoomAuditLogs.detailModalTitle')}</span>
          </Space>
        }
        footer={[
          <Button
            key="copy"
            icon={<CopyOutlined />}
            onClick={() => handleCopyTrace(selectedLog)}
            data-testid={`${testIdPrefix}-btn-copy-trace`}
            style={{ minHeight: isMobile ? 40 : 32, borderRadius: 8 }}
          >
            {t('zoomAuditLogs.copyTraceBtn')}
          </Button>,
          <Button
            key="close"
            type="primary"
            onClick={() => setSelectedLog(null)}
            data-testid={`${testIdPrefix}-btn-close-detail`}
            style={{ minHeight: isMobile ? 40 : 32, borderRadius: 8 }}
          >
            OK
          </Button>,
        ]}
      >
        {selectedLog && (
          <Descriptions
            bordered
            size="small"
            column={1}
            styles={{ label: { width: isMobile ? 120 : 190, fontWeight: 600 } }}
          >
            <Descriptions.Item label={t('zoomAuditLogs.fieldTraceId')}>
              <Text code>{selectedLog.traceId || selectedLog.id}</Text>
            </Descriptions.Item>
            <Descriptions.Item label={t('zoomAuditLogs.fieldTimestamp')}>
              <span style={{ whiteSpace: 'nowrap' }}>
                {formatZoomLogTime12h(selectedLog.createdAt, selectedLog.vnDateTime12h)}
              </span>{' '}
              {renderSeverityTag(selectedLog.severity)}
            </Descriptions.Item>
            <Descriptions.Item label={t('zoomAuditLogs.colCategory')}>
              <strong>{categoryLabels[selectedLog.category] || selectedLog.category}</strong> •{' '}
              {selectedLog.stage} ({selectedLog.eventType})
            </Descriptions.Item>
            <Descriptions.Item label={t('zoomAuditLogs.fieldRouting')}>
              Mode: <Tag color="geekblue">{selectedLog.routingMode || '—'}</Tag>
              {selectedLog.sourceEnvMatched ? (
                <span>
                  Matched Source: <Tag color="blue">{String(selectedLog.sourceEnvMatched).toUpperCase()}</Tag>
                </span>
              ) : null}
            </Descriptions.Item>
            <Descriptions.Item label={t('zoomAuditLogs.fieldClassInfo')}>
              {selectedLog.classId
                ? `${selectedLog.className || selectedLog.classId} (${selectedLog.classId})`
                : t('zoomAuditLogs.unassignedLabel')}
            </Descriptions.Item>
            <Descriptions.Item label={t('zoomAuditLogs.fieldRoomInfo')}>
              {selectedLog.zoomMeetingId || '—'} {selectedLog.topic ? `• ${selectedLog.topic}` : ''}
              {selectedLog.sessionDate ? ` (${selectedLog.sessionDate})` : ''}
            </Descriptions.Item>
            <Descriptions.Item label={t('zoomAuditLogs.fieldMeetingUuid')}>
              <Text style={{ wordBreak: 'break-all', fontSize: 12 }}>
                {selectedLog.zoomMeetingUuid || '—'}
              </Text>
            </Descriptions.Item>
            {selectedLog.recordingMeta && (
              <Descriptions.Item label={t('zoomAuditLogs.fieldRecordingMeta')}>
                <div style={{ fontSize: 12.5 }}>
                  Size: <strong>{formatZoomBytes(selectedLog.recordingMeta.sizeBytes)}</strong>
                  {selectedLog.recordingMeta.driveFileId
                    ? ` • Drive ID: ${selectedLog.recordingMeta.driveFileId}`
                    : ''}
                  {selectedLog.recordingMeta.recDocId
                    ? ` • Record: ${selectedLog.recordingMeta.recDocId}`
                    : ''}
                </div>
              </Descriptions.Item>
            )}
            <Descriptions.Item label={t('zoomAuditLogs.fieldActor')}>
              {selectedLog.actorId || 'ZOOM_WEBHOOK'} ({selectedLog.triggerSource || 'WEBHOOK_AUTO'})
              {selectedLog.durationMs ? ` • ${selectedLog.durationMs} ms` : ''}
            </Descriptions.Item>
            {selectedLog.errorCode && (
              <Descriptions.Item label={t('zoomAuditLogs.fieldErrorCode')}>
                <Tag color={selectedLog.severity === 'ERROR' ? 'red' : 'orange'}>
                  {selectedLog.errorCode}
                </Tag>
              </Descriptions.Item>
            )}
            {selectedLog.errorDetail && (
              <Descriptions.Item label={t('zoomAuditLogs.fieldErrorDetail')}>
                <Text type="danger" style={{ wordBreak: 'break-word' }}>
                  {sanitizeUiDiagnosticMessage(selectedLog.errorDetail)}
                </Text>
              </Descriptions.Item>
            )}
            <Descriptions.Item label={t('zoomAuditLogs.colSummary')}>
              {sanitizeUiDiagnosticMessage(
                isEnglish
                  ? selectedLog.messageEn || selectedLog.messageVi
                  : selectedLog.messageVi || selectedLog.messageEn
              )}
            </Descriptions.Item>
          </Descriptions>
        )}
      </Modal>
    </Card>
  );
};

export default ZoomAuditLogPanel;

