import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import {
  canViewZoomAuditLogs,
  computeZoomAuditSummary,
  filterZoomAuditLogs,
  formatZoomLogTime12h,
  sanitizeUiDiagnosticMessage,
} from '../src/shared/models/zoomAuditLog.model.js';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const requireZoom = createRequire(path.resolve(ROOT, 'zoom-sync-service/package.json'));
const {
  classifyZoomErrorCode,
  formatVietnam12hTimestamp,
  sanitizeZoomLogText,
} = requireZoom('./lib/services/zoomAuditLogService.js');

const TIME_24H_RE = /\b(?:1[3-9]|2[0-3]):[0-5]\d\b/;

test('FT-20261208-01: 7-Role RBAC strictly permits only admin, director, academic to view Zoom Audit Logs', () => {
  for (const allowed of ['admin', 'director', 'academic', 'ADMIN', 'Academic']) {
    assert.equal(canViewZoomAuditLogs(allowed), true, `Expected ${allowed} to be allowed`);
  }
  for (const denied of ['teacher', 'student', 'lesson_planner', 'accountant', '', null, undefined]) {
    assert.equal(canViewZoomAuditLogs(denied), false, `Expected ${denied} to be denied`);
  }
});

test('FT-20261208-01: Backend & Frontend timestamp formatters output strict GMT+7 US 12h time with 0% 24h strings', () => {
  // 2026-12-07T14:42:12Z = 21:42:12 GMT+7 -> 07/12/2026 • 9:42:12 PM
  const beStr = formatVietnam12hTimestamp('2026-12-07T14:42:12Z');
  const feStr = formatZoomLogTime12h('2026-12-07T14:42:12Z');
  assert.equal(beStr, '07/12/2026 • 9:42:12 PM');
  assert.equal(feStr, '07/12/2026 • 9:42:12 PM');
  assert.equal(TIME_24H_RE.test(beStr), false);
  assert.equal(TIME_24H_RE.test(feStr), false);

  // Midnight & Noon edge cases
  assert.equal(formatVietnam12hTimestamp('2026-12-07T17:05:00Z'), '08/12/2026 • 12:05:00 AM');
  assert.equal(formatVietnam12hTimestamp('2026-12-08T05:05:00Z'), '08/12/2026 • 12:05:00 PM');
});

test('FT-20261208-01: sanitizeZoomLogText & classifyZoomErrorCode redact secrets and extract deterministic error codes', () => {
  const dirty =
    'DRIVE_CHUNK_PUT_FAILED: Failed at https://zoom.us/j/91968804675?pwd=SuperSecretPass.1 with Bearer eyJhbGciOiJIUzI1NiJ9.secret';
  const clean = sanitizeZoomLogText(dirty);
  assert.equal(clean.includes('SuperSecretPass'), false);
  assert.equal(clean.includes('eyJhbGci'), false);
  assert.equal(clean.includes('[REDACTED]'), true);
  assert.equal(classifyZoomErrorCode(dirty), 'DRIVE_CHUNK_PUT_FAILED');
  assert.equal(classifyZoomErrorCode('BYTE_MISMATCH: Zoom=100 vs Drive=50'), 'BYTE_MISMATCH');
});

test('FT-20261208-01: sanitizeUiDiagnosticMessage removes raw infra jargon and converts embedded 24h times', () => {
  const msg = 'Saved Firestore JSON Payload at 21:29 successfully';
  const uiClean = sanitizeUiDiagnosticMessage(msg);
  assert.equal(/firestore|json|payload/i.test(uiClean), false);
  assert.equal(TIME_24H_RE.test(uiClean), false);
  assert.equal(uiClean.includes('9:29 PM'), true);
});

test('FT-20261208-01: filterZoomAuditLogs & computeZoomAuditSummary support severity, category, class scoping & 2-way Vietnamese search', () => {
  const sample = [
    {
      id: 'z1',
      severity: 'ERROR',
      category: 'RECORDING_SYNC',
      stage: 'RECORDING_SYNC_FAILED',
      classId: 'LH007',
      className: 'WP05 G5 Ms. Aira/246 7:20-9:20 pm',
      zoomMeetingId: '91968804675',
      errorCode: 'DRIVE_CHUNK_PUT_FAILED',
      messageVi: 'Lỗi đồng bộ video lớp WP05 do gián đoạn kết nối mạng',
      messageEn: 'Failed to sync WP05 video due to network interruption',
    },
    {
      id: 'z2',
      severity: 'INFO',
      category: 'RECORDING_SYNC',
      stage: 'RECORDING_SYNC_COMPLETED',
      classId: 'LH007',
      className: 'WP05 G5 Ms. Aira/246 7:20-9:20 pm',
      zoomMeetingId: '91968804675',
      messageVi: 'Đã đồng bộ thành công video lớp WP05',
      messageEn: 'Successfully synced WP05 recording',
    },
    {
      id: 'z3',
      severity: 'WARN',
      category: 'RECORDING_SYNC',
      stage: 'CLASS_UNASSIGNED',
      classId: '',
      topic: 'Personal Meeting Room',
      zoomMeetingId: '5667591308',
      errorCode: 'NEEDS_MANUAL_ASSIGN',
      messageVi: 'Phòng chưa liên kết lớp học',
      messageEn: 'Unlinked Zoom room',
    },
  ];

  const kpi = computeZoomAuditSummary(sample);
  assert.deepEqual(kpi, {
    totalCount: 3,
    errorCount: 1,
    warnCount: 1,
    infoCount: 1,
    recordingSyncedCount: 1,
    unassignedCount: 1,
  });

  // Diacritic-insensitive Vietnamese search ("gian doan ket noi" matches "gián đoạn kết nối")
  const hitVi = filterZoomAuditLogs(sample, { keyword: 'gian doan ket noi' });
  assert.equal(hitVi.length, 1);
  assert.equal(hitVi[0].id, 'z1');

  // Filter by ERROR + classId LH007
  const errOnly = filterZoomAuditLogs(sample, { severity: 'ERROR', classId: 'LH007' });
  assert.equal(errOnly.length, 1);
  assert.equal(errOnly[0].errorCode, 'DRIVE_CHUNK_PUT_FAILED');
});

