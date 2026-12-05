import {
  normalizeSessionDateIso,
  normalizeSessionDateKey,
  parseSessionDateMs,
} from '../../../shared/utils/classSessionUtils.js';

export const HOMEWORK_STATUS = {
  ASSIGNED: 'ASSIGNED',
  SUBMITTED: 'SUBMITTED',
};

export const HOMEWORK_STATUS_LABELS = {
  ASSIGNED: { text: 'Chưa nộp bài', color: 'orange' },
  SUBMITTED: { text: 'Đã nộp bài', color: 'green' },
};

export const CLASS_CHECKIN_STATUS = {
  UPCOMING: 'UPCOMING',
  CHECKED_IN: 'CHECKED_IN',
};

export const EVALUATION_SORT_MODES = Object.freeze({
  DATE_DESC: 'DATE_DESC',
  DATE_ASC: 'DATE_ASC',
  CLASS_ASC: 'CLASS_ASC',
  CLASS_DESC: 'CLASS_DESC',
});

/**
 * Suy diễn mốc thời gian (ms) từ sessionId dạng `LIVE_<classId>_<epochMs>` nếu bản ghi thiếu sessionStart
 */
const extractTimestampFromSessionId = (sessionId = '') => {
  const match = String(sessionId || '').match(/_(\d{12,15})$/);
  if (!match) return null;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
};

/**
 * Chuẩn hóa số lượng Có mặt / Vắng / Chưa điểm danh về số nguyên >= 0 (tuyệt đối 0% `undefined` hoặc `NaN`).
 * Tương thích 100% với cả bản ghi Điểm danh trực tiếp lẫn bản ghi Đánh giá bù (chỉ có `studentEvaluations`).
 */
export const resolveAttendanceCounts = (record = {}) => {
  const hasNumericPresent =
    record.presentCount !== undefined &&
    record.presentCount !== null &&
    record.presentCount !== '' &&
    Number.isFinite(Number(record.presentCount));
  const hasNumericAbsent =
    record.absentCount !== undefined &&
    record.absentCount !== null &&
    record.absentCount !== '' &&
    Number.isFinite(Number(record.absentCount));

  if (hasNumericPresent && hasNumericAbsent) {
    const presentCount = Math.max(0, Math.round(Number(record.presentCount)));
    const absentCount = Math.max(0, Math.round(Number(record.absentCount)));
    const unmarkedCount =
      record.unmarkedCount !== undefined &&
      record.unmarkedCount !== null &&
      Number.isFinite(Number(record.unmarkedCount))
        ? Math.max(0, Math.round(Number(record.unmarkedCount)))
        : 0;
    return { presentCount, absentCount, unmarkedCount };
  }

  // Nguồn 1: Map `presence` (`ONLINE` / `OFFLINE` / `UNMARKED`)
  const presenceEntries = Object.values(record.presence || {});
  if (presenceEntries.length > 0) {
    const presentCount = presenceEntries.filter(
      (st) => st === 'ONLINE' || st === 'present' || st === true
    ).length;
    const absentCount = presenceEntries.filter(
      (st) => st === 'OFFLINE' || st === 'absent' || st === false
    ).length;
    const unmarkedCount = presenceEntries.filter((st) => st === 'UNMARKED').length;
    return { presentCount, absentCount, unmarkedCount };
  }

  // Nguồn 2: Mảng `presentIds` / `absentIds`
  if (Array.isArray(record.presentIds) || Array.isArray(record.absentIds)) {
    const presentCount = Array.isArray(record.presentIds) ? record.presentIds.length : 0;
    const absentCount = Array.isArray(record.absentIds) ? record.absentIds.length : 0;
    const unmarkedCount = Array.isArray(record.unmarkedIds) ? record.unmarkedIds.length : 0;
    return { presentCount, absentCount, unmarkedCount };
  }

  // Nguồn 3: Mảng `roster` (`{ id, name, present }`)
  if (Array.isArray(record.roster) && record.roster.length > 0) {
    const presentCount = record.roster.filter((r) => r?.present === true).length;
    const absentCount = record.roster.filter((r) => r?.present === false).length;
    const unmarkedCount = record.roster.filter((r) => r?.present === null || r?.present === undefined).length;
    return { presentCount, absentCount, unmarkedCount };
  }

  // Nguồn 4: Bản ghi Đánh giá bù sau buổi học (chỉ lưu `studentEvaluations`)
  const evalEntries = Object.values(record.studentEvaluations || {}).filter(Boolean);
  if (evalEntries.length > 0) {
    const absentFromEval = evalEntries.filter(
      (ev) => ev.presence === 'OFFLINE' || ev.attendanceStatus === 'ABSENT'
    ).length;
    const presentCount = Math.max(0, evalEntries.length - absentFromEval);
    const totalStudents = Number.isFinite(Number(record.totalStudents))
      ? Math.max(0, Math.round(Number(record.totalStudents)))
      : 0;
    const unmarkedCount = totalStudents > evalEntries.length ? totalStudents - evalEntries.length : 0;
    return { presentCount, absentCount: absentFromEval, unmarkedCount };
  }

  return {
    presentCount: hasNumericPresent ? Math.max(0, Math.round(Number(record.presentCount))) : 0,
    absentCount: hasNumericAbsent ? Math.max(0, Math.round(Number(record.absentCount))) : 0,
    unmarkedCount: 0,
  };
};

/**
 * Tính mốc timestamp số nguyên ổn định để sắp xếp chính xác các buổi học (0% `NaN`).
 */
export const resolveSessionSortTimestamp = (record = {}) => {
  const sessionStartNum = Number(record.sessionStart);
  if (Number.isFinite(sessionStartNum) && sessionStartNum > 0) {
    return sessionStartNum;
  }

  const fromIdMs = extractTimestampFromSessionId(record.sessionId || record.id);
  if (fromIdMs) {
    return fromIdMs;
  }

  const parsedDateMs = parseSessionDateMs(record.date || record.sessionDate || record.dateIso);
  if (parsedDateMs !== null) {
    return parsedDateMs;
  }

  const createdMs = Date.parse(record.createdAt || record.updatedAt || '');
  if (Number.isFinite(createdMs) && createdMs > 0) {
    return createdMs;
  }

  return 0;
};

/**
 * Chuẩn hóa toàn diện 1 bản ghi đánh giá buổi học:
 * - `displayDate`: Luôn đồng nhất định dạng `DD/MM/YYYY` (ví dụ `17/11/2026`, `04/12/2026`).
 * - `dateIso`: Luôn đồng nhất định dạng `YYYY-MM-DD` (ví dụ `2026-11-17`, `2026-12-04`).
 * - `sortTimestampMs`: Mốc ms số nguyên dùng để sort không bao giờ sinh `NaN`.
 * - `presentCount`, `absentCount`, `unmarkedCount`: Luôn là số nguyên >= 0.
 */
export const normalizeSessionEvaluationRecord = (record = {}) => {
  const sessionStartNum =
    Number.isFinite(Number(record.sessionStart)) && Number(record.sessionStart) > 0
      ? Number(record.sessionStart)
      : extractTimestampFromSessionId(record.sessionId || record.id);

  const rawDateCandidate =
    record.date ||
    record.sessionDate ||
    record.dateIso ||
    sessionStartNum ||
    record.createdAt ||
    '';

  const displayDate =
    normalizeSessionDateKey(rawDateCandidate) ||
    (sessionStartNum ? normalizeSessionDateKey(sessionStartNum) : '') ||
    String(record.date || '—').trim();

  const dateIso =
    normalizeSessionDateIso(rawDateCandidate) ||
    (sessionStartNum ? normalizeSessionDateIso(sessionStartNum) : '') ||
    '';

  const counts = resolveAttendanceCounts(record);
  const sortTimestampMs = resolveSessionSortTimestamp({
    ...record,
    sessionStart: sessionStartNum || record.sessionStart,
    dateIso,
  });

  return {
    ...record,
    displayDate,
    dateIso,
    sortTimestampMs,
    presentCount: counts.presentCount,
    absentCount: counts.absentCount,
    unmarkedCount: counts.unmarkedCount,
  };
};

const getClassTimetableWeight = (label = '') => {
  const txt = String(label || '').toLowerCase();
  if (/2-4-6|246|mon.*wed.*fri/.test(txt)) return 10;
  if (/3-5-7|357|tue.*thu.*sat/.test(txt)) return 20;
  if (/t2 đến t6|mon to fri|daily/.test(txt)) return 30;
  if (/t7.*cn|sat.*sun|weekend/.test(txt)) return 40;
  return 50;
};

/**
 * Trích xuất danh sách lớp học duy nhất có trong bảng đánh giá để hiển thị bộ lọc Lớp học.
 */
export const extractEvaluationClassOptions = (records = []) => {
  const map = new Map();
  (records || []).forEach((rec) => {
    const classId = String(rec.classId || '').trim();
    const className = String(rec.className || classId || '').trim();
    const key = classId || className;
    if (!key) return;
    if (!map.has(key)) {
      map.set(key, {
        id: classId || key,
        key,
        name: className || key,
        count: 0,
      });
    }
    map.get(key).count += 1;
  });

  const sorted = Array.from(map.values()).sort((a, b) => {
    const wDiff = getClassTimetableWeight(a.name) - getClassTimetableWeight(b.name);
    if (wDiff !== 0) return wDiff;
    return a.name.localeCompare(b.name, 'vi', { numeric: true, sensitivity: 'base' });
  });

  return sorted.map((item) => ({
    value: item.key,
    label: item.name,
    count: item.count,
  }));
};

const compareClassName = (a = {}, b = {}) => {
  const nameA = String(a.className || a.classId || '').trim();
  const nameB = String(b.className || b.classId || '').trim();
  return nameA.localeCompare(nameB, 'vi', { numeric: true, sensitivity: 'base' });
};

/**
 * Lọc theo lớp (`classFilter`) và sắp xếp danh sách đánh giá theo Ngày hoặc theo Lớp.
 */
export const filterAndSortEvaluations = (
  records = [],
  { classFilter = 'ALL', sortBy = EVALUATION_SORT_MODES.DATE_DESC } = {}
) => {
  const normalizedList = (records || []).map((rec) =>
    rec && rec.displayDate && typeof rec.sortTimestampMs === 'number'
      ? rec
      : normalizeSessionEvaluationRecord(rec)
  );

  const filtered =
    !classFilter || classFilter === 'ALL'
      ? normalizedList
      : normalizedList.filter((rec) => {
          const recKey = String(rec.classId || rec.className || '').trim();
          const recName = String(rec.className || '').trim();
          return recKey === classFilter || recName === classFilter;
        });

  return [...filtered].sort((a, b) => {
    const timeDiffDesc = (b.sortTimestampMs || 0) - (a.sortTimestampMs || 0);
    const timeDiffAsc = (a.sortTimestampMs || 0) - (b.sortTimestampMs || 0);

    switch (sortBy) {
      case EVALUATION_SORT_MODES.DATE_ASC:
        return timeDiffAsc !== 0 ? timeDiffAsc : compareClassName(a, b);
      case EVALUATION_SORT_MODES.CLASS_ASC: {
        const clsCmp = compareClassName(a, b);
        return clsCmp !== 0 ? clsCmp : timeDiffDesc;
      }
      case EVALUATION_SORT_MODES.CLASS_DESC: {
        const clsCmp = compareClassName(b, a);
        return clsCmp !== 0 ? clsCmp : timeDiffDesc;
      }
      case EVALUATION_SORT_MODES.DATE_DESC:
      default:
        return timeDiffDesc !== 0 ? timeDiffDesc : compareClassName(a, b);
    }
  });
};
