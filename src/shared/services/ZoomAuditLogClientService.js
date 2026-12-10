import { BaseModuleService } from './BaseModuleService';
import { ZoomBackendGateway } from './ZoomBackendGateway';
import { downloadXlsxFile } from '../utils/xlsxExportUtils';
import {
  canViewZoomAuditLogs,
  formatZoomBytes,
  formatZoomLogTime12h,
  sanitizeUiDiagnosticMessage,
} from '../models/zoomAuditLog.model';

export class ZoomAuditLogClientService extends BaseModuleService {
  static async fetchLogs({
    severity = 'ALL',
    category = 'ALL',
    classId = '',
    zoomMeetingId = '',
    keyword = '',
    limit = 120,
    currentUser = null,
    targetEnv = null,
  } = {}) {
    const actorRole = String(currentUser?.role || '').toLowerCase();
    if (!canViewZoomAuditLogs(actorRole)) {
      throw new Error('FORBIDDEN_MANAGER_ONLY');
    }
    const actorId = currentUser?.id || currentUser?.code || 'ADM001';
    const env = targetEnv || ZoomBackendGateway.getCurrentTargetEnv();

    const params = new URLSearchParams();
    params.set('env', env);
    if (severity && severity !== 'ALL') params.set('severity', severity);
    if (category && category !== 'ALL') params.set('category', category);
    if (classId) params.set('classId', classId);
    if (zoomMeetingId) params.set('zoomMeetingId', zoomMeetingId);
    if (keyword) params.set('keyword', keyword);
    if (limit) params.set('limit', String(limit));

    const res = await ZoomBackendGateway.call(`/logs?${params.toString()}`, {
      method: 'GET',
      targetEnv: env,
      actorId,
      actorRole,
    });

    return {
      summary: res?.data?.summary || {
        totalCount: 0,
        errorCount: 0,
        warnCount: 0,
        infoCount: 0,
        recordingSyncedCount: 0,
        unassignedCount: 0,
      },
      items: Array.isArray(res?.data?.items) ? res.data.items : [],
    };
  }

  static exportLogsXlsx({ items = [], classId = '', isEnglish = false } = {}) {
    const todayStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const scopePart = classId ? `_${classId}` : '_System';
    const filename = `LAK_Zoom_Audit_Logs${scopePart}_${todayStr}.xlsx`;

    const headers = isEnglish
      ? [
          'No.',
          'Time (GMT+7 12h)',
          'Level',
          'Category',
          'Stage',
          'Status',
          'Class ID',
          'Class / Room Topic',
          'Zoom Meeting ID',
          'Session Date',
          'Video Size',
          'Drive File ID',
          'Error Code',
          'Summary',
          'Trace ID',
        ]
      : [
          'STT',
          'Thời Gian (GMT+7 12h)',
          'Mức Độ',
          'Nhóm Sự Kiện',
          'Chặng Xử Lý',
          'Trạng Thái',
          'Mã Lớp',
          'Tên Lớp / Phòng Zoom',
          'Meeting ID',
          'Ngày Học',
          'Dung Lượng Video',
          'Mã File Drive',
          'Mã Lỗi / Cảnh Báo',
          'Nội Dung Truy Vết',
          'Trace ID',
        ];

    const rows = (Array.isArray(items) ? items : []).map((it, idx) => [
      idx + 1,
      formatZoomLogTime12h(it.createdAt, it.vnDateTime12h),
      it.severity || '',
      it.category || '',
      it.stage || '',
      it.status || '',
      it.classId || '',
      it.className || it.topic || '',
      it.zoomMeetingId || '',
      it.sessionDate || '',
      it.recordingMeta?.sizeBytes ? formatZoomBytes(it.recordingMeta.sizeBytes) : '',
      it.recordingMeta?.driveFileId || '',
      it.errorCode || '',
      sanitizeUiDiagnosticMessage(isEnglish ? it.messageEn || it.messageVi : it.messageVi || it.messageEn),
      it.traceId || it.id || '',
    ]);

    return downloadXlsxFile({
      filename,
      sheetName: classId ? `ZoomLogs_${classId}` : 'ZoomAuditLogs',
      headers,
      rows,
    });
  }
}

