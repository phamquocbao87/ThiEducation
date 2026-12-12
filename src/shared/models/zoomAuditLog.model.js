import { matchLikeSearch } from '../utils/searchUtils.js';

export const ZOOM_LOG_VIEWER_ROLES = new Set(['admin', 'director', 'academic']);

export const ZOOM_SEVERITY_META = {
  ERROR: { color: 'error', badgeHex: '#dc2626', labelEn: 'ERROR', labelVi: 'LỖI' },
  WARN: { color: 'warning', badgeHex: '#d97706', labelEn: 'WARN', labelVi: 'CẢNH BÁO' },
  INFO: { color: 'processing', badgeHex: '#2563eb', labelEn: 'INFO', labelVi: 'THÔNG TIN' },
};

export function canViewZoomAuditLogs(role = '') {
  return ZOOM_LOG_VIEWER_ROLES.has(String(role || '').trim().toLowerCase());
}

/**
 * Chuẩn hóa thời gian hiển thị sang giờ Việt Nam (GMT+7) theo định dạng Mỹ 12h (DD/MM/YYYY • h:mm:ss AM/PM).
 * Đảm bảo 0% xuất hiện chuỗi giờ 24h (13:00..23:59) trên toàn bộ giao diện.
 */
export function formatZoomLogTime12h(utcIso = '', preformatted12h = '') {
  if (
    preformatted12h &&
    /\b(AM|PM)\b/i.test(preformatted12h) &&
    !/(?<!:)\b(?:1[3-9]|2[0-3]):[0-5]\d\b/.test(preformatted12h)
  ) {
    return String(preformatted12h);
  }
  const parsed = utcIso ? new Date(utcIso) : null;
  if (!parsed || Number.isNaN(parsed.getTime())) {
    return '—';
  }
  const vn = new Date(parsed.getTime() + 7 * 3600 * 1000);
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
 * Làm sạch chuỗi hiển thị trong thông báo lỗi kỹ thuật để không chứa chuỗi giờ 24h hoặc từ khóa hạ tầng thô.
 */
export function sanitizeUiDiagnosticMessage(raw = '') {
  if (!raw) return '';
  return String(raw)
    .replace(/(?<!:)\b(1[3-9]|2[0-3]):([0-5]\d)\b/g, (_full, hh, mm) => {
      const h = Number(hh);
      const h12 = h % 12 === 0 ? 12 : h % 12;
      return `${h12}:${mm} PM`;
    })
    .replace(/\bFirestore\b/gi, 'Cloud DB')
    .replace(/\bJSON\b/gi, 'Data')
    .replace(/\bPayload\b/gi, 'Packet');
}

export function formatZoomBytes(bytes = 0) {
  const num = Number(bytes || 0);
  if (!num || num <= 0) return '0 MB';
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(1)} MB`;
}

export function filterZoomAuditLogs(
  items = [],
  { severity = 'ALL', category = 'ALL', classId = '', keyword = '' } = {}
) {
  const sev = String(severity || 'ALL').toUpperCase();
  const cat = String(category || 'ALL').toUpperCase();
  const cls = String(classId || '').trim();
  const kw = String(keyword || '').trim();

  return (Array.isArray(items) ? items : []).filter((item) => {
    if (!item || item.isDeleted) return false;
    if (cls && String(item.classId || '') !== cls) return false;
    if (sev !== 'ALL' && String(item.severity || '').toUpperCase() !== sev) return false;
    if (cat !== 'ALL' && String(item.category || '').toUpperCase() !== cat) return false;

    if (kw) {
      const searchable = [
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
        .join(' | ');
      if (!matchLikeSearch(searchable, kw)) return false;
    }

    return true;
  });
}

export function computeZoomAuditSummary(items = []) {
  const list = Array.isArray(items) ? items : [];
  return {
    totalCount: list.length,
    errorCount: list.filter((x) => x?.severity === 'ERROR').length,
    warnCount: list.filter((x) => x?.severity === 'WARN').length,
    infoCount: list.filter((x) => x?.severity === 'INFO').length,
    recordingSyncedCount: list.filter(
      (x) => x?.category === 'RECORDING_SYNC' && x?.stage === 'RECORDING_SYNC_COMPLETED'
    ).length,
    unassignedCount: list.filter((x) => x?.stage === 'CLASS_UNASSIGNED').length,
  };
}
