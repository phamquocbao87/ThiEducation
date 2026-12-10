import {
  Firestore,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
} from '../config/adminFirestoreCompat';
import {
  dbDev,
  dbProd,
  getZoomRouterConfig,
  LakEnvKey,
  RoutingMode,
} from '../config/firestoreRouter';
import { normalizeZoomMeetingId } from './zoomClassMatcher';

export type ZoomLogSeverity = 'INFO' | 'WARN' | 'ERROR';

export type ZoomLogCategory =
  | 'WEBHOOK_SIGNATURE'
  | 'MEETING_LIFECYCLE'
  | 'PARTICIPANT_EVENT'
  | 'RECORDING_SYNC'
  | 'CLASS_LINK'
  | 'ROOM_PROVISION'
  | 'LIVE_METRICS_SYNC'
  | 'ROUTER_CONFIG';

export type ZoomLogStatus = 'SUCCESS' | 'WARNING' | 'FAILED' | 'SKIPPED';

export interface ZoomRecordingTelemetryMeta {
  zoomRecordingFileId?: string;
  mp4Count?: number;
  sizeBytes?: number;
  durationSeconds?: number;
  driveFileId?: string;
  recDocId?: string;
  reusedExistingDriveFile?: boolean;
  hasAiSummary?: boolean;
}

export interface ZoomAuditLogInput {
  traceId?: string;
  severity: ZoomLogSeverity;
  category: ZoomLogCategory;
  eventType: string;
  stage: string;
  status: ZoomLogStatus;
  routingMode?: RoutingMode;
  sourceEnvMatched?: LakEnvKey | null;
  zoomMeetingId?: string | number | null;
  zoomMeetingUuid?: string | null;
  topic?: string | null;
  sessionDate?: string | null;
  classId?: string | null;
  className?: string | null;
  matchReason?: string | null;
  recordingMeta?: ZoomRecordingTelemetryMeta | null;
  actorId?: string | null;
  actorRole?: string | null;
  triggerSource?: string | null;
  durationMs?: number | null;
  errorCode?: string | null;
  errorDetail?: string | null;
  messageVi: string;
  messageEn: string;
  notifyManagersBell?: boolean;
}

export interface ZoomAuditLogRecord {
  id: string;
  traceId: string;
  createdAt: string;
  vnDateTime12h: string;
  severity: ZoomLogSeverity;
  category: ZoomLogCategory;
  eventType: string;
  stage: string;
  status: ZoomLogStatus;
  routingMode: RoutingMode;
  targetEnvs: LakEnvKey[];
  sourceEnvMatched: LakEnvKey | null;
  zoomMeetingId: string;
  zoomMeetingUuid: string;
  topic: string;
  sessionDate: string;
  classId: string;
  className: string;
  matchReason: string;
  recordingMeta: ZoomRecordingTelemetryMeta | null;
  actorId: string;
  actorRole: string;
  triggerSource: string;
  durationMs: number;
  errorCode: string;
  errorDetail: string;
  messageVi: string;
  messageEn: string;
}

const ALLOWED_LOG_VIEWER_ROLES = new Set(['admin', 'director', 'academic']);

/**
 * Chuẩn hóa mốc thời gian sang giờ Việt Nam (GMT+7) định dạng Mỹ 12h:
 * Ví dụ: "08/12/2026 • 8:05:12 PM" (Tuyệt đối không sinh chuỗi giờ 24h 13:00..23:59)
 */
export function formatVietnam12hTimestamp(utcIso?: string | null): string {
  const parsed = utcIso ? new Date(utcIso) : new Date();
  const safe = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const vn = new Date(safe.getTime() + 7 * 3600 * 1000);

  const dd = String(vn.getUTCDate()).padStart(2, '0');
  const mm = String(vn.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = vn.getUTCFullYear();

  const rawH = vn.getUTCHours();
  const ampm = rawH >= 12 ? 'PM' : 'AM';
  const h12 = rawH % 12 === 0 ? 12 : rawH % 12;
  const min = String(vn.getUTCMinutes()).padStart(2, '0');
  const sec = String(vn.getUTCSeconds()).padStart(2, '0');

  return `${dd}/${mm}/${yyyy} • ${h12}:${min}:${sec} ${ampm}`;
}

/**
 * Khử sạch hoàn toàn token / mật khẩu phòng Zoom nếu có trong thông báo lỗi trước khi ghi log
 */
export function sanitizeZoomLogText(raw?: string | null, maxLen = 420): string {
  if (!raw) return '';
  return String(raw)
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/([?&](?:pwd|access_token|token)=)[^&\s]+/gi, '$1[REDACTED]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

/**
 * Trích xuất mã lỗi chuẩn hóa từ thông điệp ngoại lệ để lọc & thống kê chính xác nguyên nhân
 */
export function classifyZoomErrorCode(errMessage?: string | null, fallback = 'ZOOM_SYNC_ERROR'): string {
  const msg = String(errMessage || '');
  if (!msg) return '';
  const knownCodes = [
    'INVALID_ZOOM_SIGNATURE',
    'DRIVE_SESSION_INIT_FAILED',
    'ZOOM_DOWNLOAD_STREAM_FAILED',
    'DRIVE_CHUNK_PUT_FAILED',
    'DRIVE_FINALIZE_MISSING_ID',
    'BYTE_MISMATCH',
    'PROD_WRITE_LOCKED',
    'NEEDS_MANUAL_ASSIGN',
    'NO_ELIGIBLE_MP4_ABOVE_THRESHOLD',
    'FORBIDDEN_ADMIN_ONLY',
    'FORBIDDEN_MANAGER_ONLY',
  ];
  for (const code of knownCodes) {
    if (msg.includes(code)) return code;
  }
  const prefixMatch = msg.match(/^([A-Z][A-Z0-9_]{3,40}):/);
  if (prefixMatch) return prefixMatch[1];
  return fallback;
}

function stripUndefinedDeep<T>(val: T): T {
  if (Array.isArray(val)) {
    return val.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (val && typeof val === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(val as Record<string, any>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return val;
}

export function createZoomTraceId(prefix = 'ztr'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

/**
 * Ghi log kép (Google Cloud Structured Log + Sổ cái `zoom_audit_logs` + Chuông cảnh báo Manager khi có sự cố)
 * Fail-Safe 100%: Không bao giờ ném lỗi ngược làm gián đoạn luồng tải video chính.
 */
export async function writeZoomAuditLog(
  targets: Array<{ env: LakEnvKey; db: Firestore }>,
  input: ZoomAuditLogInput
): Promise<ZoomAuditLogRecord | null> {
  try {
    const now = new Date();
    const nowIso = now.toISOString();
    const rand = Math.random().toString(36).slice(2, 8);
    const logId = `zlog_${now.getTime()}_${rand}`;
    const routerCfg = await getZoomRouterConfig().catch(() => null);
    const effectiveTargets =
      Array.isArray(targets) && targets.length > 0 ? targets : [{ env: 'dev' as LakEnvKey, db: dbDev }];

    const record: ZoomAuditLogRecord = stripUndefinedDeep({
      id: logId,
      traceId: input.traceId || logId,
      createdAt: nowIso,
      vnDateTime12h: formatVietnam12hTimestamp(nowIso),
      severity: input.severity,
      category: input.category,
      eventType: String(input.eventType || 'unknown'),
      stage: String(input.stage || 'EVENT'),
      status: input.status,
      routingMode: input.routingMode || routerCfg?.routingMode || 'DEV_ONLY',
      targetEnvs: effectiveTargets.map((t) => t.env),
      sourceEnvMatched: input.sourceEnvMatched ?? null,
      zoomMeetingId: normalizeZoomMeetingId(input.zoomMeetingId) || String(input.zoomMeetingId || ''),
      zoomMeetingUuid: String(input.zoomMeetingUuid || ''),
      topic: sanitizeZoomLogText(input.topic, 200),
      sessionDate: String(input.sessionDate || ''),
      classId: String(input.classId || ''),
      className: sanitizeZoomLogText(input.className, 180),
      matchReason: sanitizeZoomLogText(input.matchReason, 160),
      recordingMeta: input.recordingMeta ? stripUndefinedDeep(input.recordingMeta) : null,
      actorId: String(input.actorId || 'ZOOM_WEBHOOK'),
      actorRole: String(input.actorRole || 'system'),
      triggerSource: String(input.triggerSource || 'WEBHOOK_AUTO'),
      durationMs: Math.max(0, Math.round(Number(input.durationMs || 0))),
      errorCode: input.errorCode
        ? String(input.errorCode)
        : input.severity === 'ERROR'
          ? classifyZoomErrorCode(input.errorDetail)
          : '',
      errorDetail: sanitizeZoomLogText(input.errorDetail, 420),
      messageVi: sanitizeZoomLogText(input.messageVi, 360),
      messageEn: sanitizeZoomLogText(input.messageEn, 360),
    });

    // 1. Google Cloud Structured Logging (tự động đánh chỉ mục theo severity trên Cloud Run / Functions v2)
    const cloudPayload = JSON.stringify({
      domain: 'LAK_ZOOM_AUDIT',
      ...record,
      severity:
        record.severity === 'ERROR'
          ? 'ERROR'
          : record.severity === 'WARN'
            ? 'WARNING'
            : 'INFO',
    });
    if (record.severity === 'ERROR') {
      console.error(cloudPayload);
    } else if (record.severity === 'WARN') {
      console.warn(cloudPayload);
    } else {
      console.info(cloudPayload);
    }

    // 2. Ghi bền vững vào collection `zoom_audit_logs` trên các môi trường đích
    await Promise.allSettled(
      effectiveTargets.map((t) => setDoc(doc(t.db, 'zoom_audit_logs', logId), record))
    );

    // 3. Nếu là lỗi đồng bộ video nghiêm trọng hoặc phòng ghi hình chưa gán lớp -> bắn chuông cảnh báo tức thì cho Admin / Giám đốc / Giáo vụ!
    if (input.notifyManagersBell) {
      const notifId = `notif_zoom_audit_${now.getTime()}_${rand.slice(0, 4)}`;
      const isError = record.severity === 'ERROR';
      const titleVi = isError
        ? `🚨 Lỗi đồng bộ Video Zoom — ${record.className || record.topic || record.zoomMeetingId || 'Zoom Cloud'}`
        : `⚠️ Video Zoom chờ gán lớp — ${record.topic || record.zoomMeetingId || 'Phòng chưa liên kết'}`;
      const titleEn = isError
        ? `🚨 Zoom Recording Sync Error — ${record.className || record.topic || record.zoomMeetingId || 'Zoom Cloud'}`
        : `⚠️ Unassigned Zoom Recording — ${record.topic || record.zoomMeetingId || 'Unlinked Room'}`;

      await Promise.allSettled(
        effectiveTargets.map((t) =>
          setDoc(doc(t.db, 'notifications', notifId), {
            id: notifId,
            type: isError ? 'ZOOM_RECORDING_SYNC_FAILED' : 'ZOOM_RECORDING_UNASSIGNED',
            title: titleVi,
            titleEn,
            message: record.messageVi,
            messageEn: record.messageEn,
            recipientId: null,
            recipientRole: 'academic',
            targetKeys: ['ROLE:admin', 'ROLE:director', 'ROLE:academic'],
            relatedId: record.classId || record.zoomMeetingId || logId,
            actionUrl: '/zoom-schedules?zoomLogs=1',
            readBy: [],
            readAt: {},
            createdBy: 'ZOOM_AUDIT_GUARD',
            createdByName: 'Zoom Audit Guard',
            createdByRole: 'system',
            createdAt: nowIso,
          })
        )
      );
    }

    return record;
  } catch (err: any) {
    console.error('[ZoomAuditLogService] Fail-safe log write error:', err?.message || err);
    return null;
  }
}

/**
 * Xác thực quyền đọc Nhật ký Log Zoom (Chỉ cho phép Admin, Giám đốc, Giáo vụ — chặn 403 các role còn lại)
 */
export async function verifyZoomLogViewerPermission(
  actorId?: string,
  headerRole?: string
): Promise<{ allowed: boolean; resolvedRole: string }> {
  const cleanId = String(actorId || '').trim();
  const cleanHeaderRole = String(headerRole || '').trim().toLowerCase();

  if (!cleanId) {
    return { allowed: false, resolvedRole: '' };
  }
  if (cleanHeaderRole && !ALLOWED_LOG_VIEWER_ROLES.has(cleanHeaderRole)) {
    return { allowed: false, resolvedRole: cleanHeaderRole };
  }

  const [prodSnap, devSnap] = await Promise.all([
    getDoc(doc(dbProd, 'users', cleanId)).catch(() => null),
    getDoc(doc(dbDev, 'users', cleanId)).catch(() => null),
  ]);

  const userDoc =
    prodSnap && prodSnap.exists()
      ? prodSnap.data()
      : devSnap && devSnap.exists()
        ? devSnap.data()
        : null;

  if (!userDoc || userDoc.isDeleted || String(userDoc.status || '').toLowerCase() === 'inactive') {
    return { allowed: false, resolvedRole: '' };
  }

  const resolvedRole = String(userDoc.role || '').trim().toLowerCase();
  return {
    allowed: ALLOWED_LOG_VIEWER_ROLES.has(resolvedRole),
    resolvedRole,
  };
}

/**
 * Truy vấn & lọc danh sách `zoom_audit_logs` sắp xếp mới nhất lên đầu kèm bộ đếm KPI sức khỏe Zoom
 */
export async function queryZoomAuditLogs(
  db: Firestore,
  filters: {
    severity?: string;
    category?: string;
    classId?: string;
    zoomMeetingId?: string;
    keyword?: string;
    limit?: number;
  } = {}
) {
  const snap = await getDocs(collection(db, 'zoom_audit_logs'));
  const allLogs: ZoomAuditLogRecord[] = snap.docs
    .map((d) => ({ ...(d.data() as any), id: d.id }))
    .filter((item) => item && !item.isDeleted)
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

  const sevFilter = String(filters.severity || 'ALL').toUpperCase();
  const catFilter = String(filters.category || 'ALL').toUpperCase();
  const clsFilter = String(filters.classId || '').trim();
  const meetingFilter = normalizeZoomMeetingId(filters.zoomMeetingId) || String(filters.zoomMeetingId || '').trim();
  const kw = String(filters.keyword || '').trim().toLowerCase();
  const maxItems = Math.min(Math.max(Number(filters.limit) || 100, 1), 300);

  // Tính KPI tổng quan trên phạm vi lớp (nếu truyền classId) hoặc toàn hệ thống
  const scopedForKpi = clsFilter
    ? allLogs.filter((x) => String(x.classId || '') === clsFilter)
    : allLogs;

  const summary = {
    totalCount: scopedForKpi.length,
    errorCount: scopedForKpi.filter((x) => x.severity === 'ERROR').length,
    warnCount: scopedForKpi.filter((x) => x.severity === 'WARN').length,
    infoCount: scopedForKpi.filter((x) => x.severity === 'INFO').length,
    recordingSyncedCount: scopedForKpi.filter(
      (x) => x.category === 'RECORDING_SYNC' && x.stage === 'RECORDING_SYNC_COMPLETED'
    ).length,
    unassignedCount: scopedForKpi.filter((x) => x.stage === 'CLASS_UNASSIGNED').length,
  };

  const filtered = scopedForKpi.filter((item) => {
    if (sevFilter !== 'ALL' && String(item.severity || '').toUpperCase() !== sevFilter) {
      return false;
    }
    if (catFilter !== 'ALL' && String(item.category || '').toUpperCase() !== catFilter) {
      return false;
    }
    if (meetingFilter && !String(item.zoomMeetingId || '').includes(meetingFilter)) {
      return false;
    }
    if (kw) {
      const haystack = [
        item.id,
        item.traceId,
        item.classId,
        item.className,
        item.topic,
        item.zoomMeetingId,
        item.zoomMeetingUuid,
        item.sessionDate,
        item.eventType,
        item.stage,
        item.errorCode,
        item.errorDetail,
        item.messageVi,
        item.messageEn,
        item.actorId,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(kw)) return false;
    }
    return true;
  });

  return {
    summary,
    items: filtered.slice(0, maxItems),
  };
}
