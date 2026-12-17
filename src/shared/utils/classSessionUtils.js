const parseDaysOfWeek = (schedule = '', data) => {
  if (Array.isArray(data?.days) && data.days.length) return data.days.map(Number);
  const text = String(schedule).toLowerCase();
  if (/t2 đến t6|thứ 2 đến thứ 6|mon to fri/.test(text)) return [1, 2, 3, 4, 5];
  if (/2-4-6|246/.test(text)) return [1, 3, 5];
  if (/3-5-7|357/.test(text)) return [2, 4, 6];
  return [/chủ nhật|\bcn\b|sun/, /thứ 2|\bt2\b|mon/, /thứ 3|\bt3\b|tue/,
    /thứ 4|\bt4\b|wed/, /thứ 5|\bt5\b|thu/, /thứ 6|\bt6\b|fri/,
    /thứ 7|\bt7\b|sat/].flatMap((pattern, day) => pattern.test(text) ? [day] : []);
};

const DAY = 86400000;
export const POST_SESSION_FEEDBACK_WINDOW_HOURS = 18;
export const POST_SESSION_FEEDBACK_WINDOW_MS = POST_SESSION_FEEDBACK_WINDOW_HOURS * 3600 * 1000;

const dateKey = (value) => {
  if (!value) return null;
  if (typeof value.toDate === 'function') value = value.toDate();
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    value = new Date(value);
  }
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    value = value.toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
  }
  const text = String(value).trim();
  const dmy = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  const ymd = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  const parts = dmy ? [+dmy[3], +dmy[2], +dmy[1]] : ymd ? [+ymd[1], +ymd[2], +ymd[3]] : null;
  if (!parts) return null;
  const [y, m, d] = parts;
  const result = Date.UTC(y, m - 1, d);
  const check = new Date(result);
  return check.getUTCFullYear() === y && check.getUTCMonth() === m - 1 && check.getUTCDate() === d ? result : null;
};

export const parseSessionDateMs = (value) => dateKey(value);

export const normalizeSessionDateKey = (value) => {
  const ms = dateKey(value);
  if (ms === null) return '';
  const dt = new Date(ms);
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = dt.getUTCFullYear();
  return `${dd}/${mm}/${yyyy}`;
};

export const normalizeSessionDateIso = (value) => {
  const ms = dateKey(value);
  if (ms === null) return '';
  const dt = new Date(ms);
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = dt.getUTCFullYear();
  return `${yyyy}-${mm}-${dd}`;
};

export const stripFeedbackHtml = (raw = '') =>
  String(raw || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export const mergeSessionEvaluationDocs = (existingDoc = null, incomingDoc = null) => {
  if (!existingDoc) return incomingDoc ? { ...incomingDoc } : null;
  if (!incomingDoc) return { ...existingDoc };

  const mergedPresence = {
    ...(existingDoc.presence || {}),
    ...(incomingDoc.presence || {}),
  };
  const mergedQuickNotes = {
    ...(existingDoc.quickNotes || {}),
    ...(incomingDoc.quickNotes || {}),
  };
  const mergedAttentionFlags = {
    ...(existingDoc.attentionFlags || {}),
    ...(incomingDoc.attentionFlags || {}),
  };

  const prevEvals = existingDoc.studentEvaluations || {};
  const nextEvals = incomingDoc.studentEvaluations || {};
  const allStudentIds = new Set([...Object.keys(prevEvals), ...Object.keys(nextEvals)]);
  const mergedEvals = {};

  allStudentIds.forEach((sid) => {
    const prevItem = prevEvals[sid];
    const nextItem = nextEvals[sid];
    if (!prevItem) {
      mergedEvals[sid] = nextItem;
      return;
    }
    if (!nextItem) {
      mergedEvals[sid] = prevItem;
      return;
    }
    const prevComment = stripFeedbackHtml(prevItem.comment);
    const nextComment = stripFeedbackHtml(nextItem.comment);
    if (nextComment.length > 0 && prevComment.length === 0) {
      mergedEvals[sid] = { ...prevItem, ...nextItem };
    } else if (prevComment.length > 0 && nextComment.length === 0) {
      mergedEvals[sid] = { ...nextItem, ...prevItem, comment: prevItem.comment };
    } else {
      mergedEvals[sid] = { ...prevItem, ...nextItem };
    }
  });

  const prevUpdated = String(existingDoc.updatedAt || existingDoc.createdAt || '');
  const nextUpdated = String(incomingDoc.updatedAt || incomingDoc.createdAt || '');

  const getUnlockStamp = (u) => {
    if (!u || typeof u !== 'object') return 0;
    const relockMs = u.relockedAt ? (Date.parse(u.relockedAt) || 0) : 0;
    return Math.max(Number(u.requestedAtMs) || 0, Number(u.unlockedAtMs) || 0, relockMs);
  };
  const prevUnlock = existingDoc.unlockState || null;
  const nextUnlock = incomingDoc.unlockState || null;
  const mergedUnlockState = getUnlockStamp(nextUnlock) >= getUnlockStamp(prevUnlock)
    ? (nextUnlock || prevUnlock)
    : prevUnlock;

  const existingRoster = Array.isArray(existingDoc.roster) && existingDoc.roster.length > 0 ? existingDoc.roster : null;
  const incomingRoster = Array.isArray(incomingDoc.roster) && incomingDoc.roster.length > 0 ? incomingDoc.roster : null;
  const mergedRoster = incomingRoster || existingRoster;

  return {
    ...existingDoc,
    ...incomingDoc,
    presence: mergedPresence,
    quickNotes: mergedQuickNotes,
    attentionFlags: mergedAttentionFlags,
    studentEvaluations: mergedEvals,
    ...(mergedRoster ? { roster: mergedRoster } : {}),
    ...(mergedUnlockState ? { unlockState: mergedUnlockState } : {}),
    updatedAt: nextUpdated >= prevUpdated ? (incomingDoc.updatedAt || existingDoc.updatedAt) : existingDoc.updatedAt,
  };
};

/**
 * Đánh giá mức độ hoàn tất nhận xét buổi học:
 * Bắt buộc 100% học sinh có mặt (không vắng mặt OFFLINE) trong danh sách buổi học có lời nhận xét thực tế (không rỗng).
 * Khi buổi học đã có snapshot điểm danh/sĩ số thực tế (`roster` hoặc `presence`), ưu tiên tập học viên tại thời điểm diễn ra buổi đó
 * để học viên mới ghi danh giữa khóa không làm các buổi cũ bị báo thiếu oan (BG-20261213-01).
 */
export const evaluateSessionFeedbackCompleteness = (sessionDoc = null, rosterIds = []) => {
  const uniqueRoster = [...new Set((Array.isArray(rosterIds) ? rosterIds : []).filter(Boolean))];
  const presence = sessionDoc?.presence || {};
  const evals = sessionDoc?.studentEvaluations || {};
  const sessionRosterEntries = Array.isArray(sessionDoc?.roster) ? sessionDoc.roster : [];
  const sessionRosterIds = sessionRosterEntries.map((r) => (typeof r === 'string' ? r : r?.id)).filter(Boolean);
  const presenceIds = Object.keys(presence).filter(Boolean);
  const evalIds = Object.keys(evals).filter(Boolean);
  const nonEmptyEvalIds = evalIds.filter((sid) => stripFeedbackHtml(evals[sid]?.comment).length > 0);

  const hasHistoricalAttendanceSnapshot = sessionRosterIds.length > 0 || presenceIds.length > 0;
  const baseIds = hasHistoricalAttendanceSnapshot
    ? [...new Set([...sessionRosterIds, ...presenceIds, ...nonEmptyEvalIds])]
    : uniqueRoster.length > 0
      ? uniqueRoster
      : [...new Set([...presenceIds, ...evalIds])];

  const rosterEntryMap = new Map(
    sessionRosterEntries
      .filter((r) => r && typeof r === 'object' && r.id)
      .map((r) => [r.id, r])
  );

  const isStudentAbsent = (sid) =>
    presence[sid] === 'OFFLINE'
    || evals[sid]?.presence === 'OFFLINE'
    || evals[sid]?.attendanceStatus === 'OFFLINE'
    || (presence[sid] === undefined && rosterEntryMap.get(sid)?.present === false);

  const requiredStudentIds = baseIds.filter((sid) => !isStudentAbsent(sid));
  const hasExplicitAllAbsent = baseIds.length > 0 && requiredStudentIds.length === 0 && baseIds.every((sid) => isStudentAbsent(sid));

  const completedStudentIds = requiredStudentIds.filter((sid) => stripFeedbackHtml(evals[sid]?.comment).length > 0);
  const missingStudentIds = requiredStudentIds.filter((sid) => stripFeedbackHtml(evals[sid]?.comment).length === 0);

  const requiredCount = requiredStudentIds.length;
  const completedCount = completedStudentIds.length;
  const missingCount = missingStudentIds.length;
  const isComplete = hasExplicitAllAbsent || (requiredCount > 0 && missingCount === 0);
  const isPartial = completedCount > 0 && missingCount > 0;

  const totalStars = completedStudentIds.reduce((sum, sid) => sum + (Number(evals[sid]?.stars) || 5), 0);
  const avgStars = completedCount > 0 ? (totalStars / completedCount).toFixed(1) : null;

  return {
    requiredCount,
    completedCount,
    missingCount,
    requiredStudentIds,
    completedStudentIds,
    missingStudentIds,
    isComplete,
    isPartial,
    hasExplicitAllAbsent,
    avgStars,
  };
};

export const getSessionFeedbackWindowState = (
  endMs,
  now = Date.now(),
  graceWindowMs = POST_SESSION_FEEDBACK_WINDOW_MS,
  unlockState = null
) => {
  const numericEnd = Number(endMs);
  if (!Number.isFinite(numericEnd)) {
    return {
      isEnded: false,
      isWithinWindow: false,
      isOverdue: false,
      isLockedAfter18h: false,
      isTemporarilyUnlocked: false,
      isUnlockExpired: false,
      isUnlockRequested: false,
      deadlineMs: null,
      remainingMs: 0,
      overdueMs: 0,
      unlockedUntilMs: null,
      unlockRemainingMs: 0,
      unlockState: unlockState || null,
    };
  }
  const deadlineMs = numericEnd + graceWindowMs;
  const isEnded = numericEnd <= now;
  const isWithinWindow = isEnded && now <= deadlineMs;
  const isOverdue = isEnded && now > deadlineMs;

  const unlockedUntilMs = Number(unlockState?.unlockedUntilMs) || 0;
  const isTemporarilyUnlocked = Boolean(
    isOverdue && unlockState?.status === 'UNLOCKED' && unlockedUntilMs > now
  );
  const isUnlockExpired = Boolean(
    isOverdue && unlockState?.status === 'UNLOCKED' && unlockedUntilMs > 0 && unlockedUntilMs <= now
  );
  const isUnlockRequested = Boolean(
    isOverdue && !isTemporarilyUnlocked && unlockState?.status === 'REQUESTED'
  );
  const isLockedAfter18h = Boolean(isOverdue && !isTemporarilyUnlocked);

  return {
    isEnded,
    isWithinWindow,
    isOverdue,
    isLockedAfter18h,
    isTemporarilyUnlocked,
    isUnlockExpired,
    isUnlockRequested,
    deadlineMs,
    remainingMs: isWithinWindow ? Math.max(0, deadlineMs - now) : 0,
    overdueMs: isOverdue ? Math.max(0, now - deadlineMs) : 0,
    unlockedUntilMs: unlockedUntilMs || null,
    unlockRemainingMs: isTemporarilyUnlocked ? Math.max(0, unlockedUntilMs - now) : 0,
    unlockState: unlockState || null,
  };
};

export const resolveSessionEndMs = (cls, sessionMeta = {}, expectedSessionId = '') => {
  const explicitEnd = Number(sessionMeta?.sessionEnd || sessionMeta?.end || sessionMeta?.endMs);
  if (Number.isFinite(explicitEnd) && explicitEnd > 0) return explicitEnd;

  let startMs = Number(sessionMeta?.sessionStart || sessionMeta?.start || sessionMeta?.dateMs);
  if (!Number.isFinite(startMs) || startMs <= 0) {
    const idMatch = String(expectedSessionId || '').match(/_(\d{11,15})$/);
    if (idMatch) startMs = Number(idMatch[1]);
  }

  const data = cls?.scheduleData || {};
  const range = String(cls?.schedule || '').match(/(\d{1,2}:\d{2})\s*(?:[-–~]|to|đến)\s*(\d{1,2}:\d{2})/i);
  const sMin = minutes(data.startTime || range?.[1]);
  const eMin = minutes(data.endTime || range?.[2]);
  const durationMs = (sMin !== null && eMin !== null && eMin !== sMin)
    ? ((eMin + (eMin < sMin ? 1440 : 0) - sMin) * 60000)
    : (2 * 3600 * 1000);

  if (Number.isFinite(startMs) && startMs > 0) {
    return startMs + durationMs;
  }
  return null;
};

export const formatFeedbackCountdown = (ms, isEnglish = false) => {
  const totalMinutes = Math.max(1, Math.ceil(Math.max(0, Number(ms) || 0) / 60000));
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours <= 0) return isEnglish ? `${mins}m` : `${mins}p`;
  if (mins === 0) return isEnglish ? `${hours}h` : `${hours}g`;
  return isEnglish ? `${hours}h ${mins}m` : `${hours}g ${mins}p`;
};

const minutes = (value) => {
  const match = String(value || '').match(/^(\d{1,2}):(\d{2})$/);
  return match && +match[1] < 24 && +match[2] < 60 ? +match[1] * 60 + +match[2] : null;
};

const EN_MONTH_MAP = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

const isDayInAnnualRange = (month, day, startM, startD, endM, endD) => {
  const cur = month * 100 + day;
  const s = startM * 100 + startD;
  const e = endM * 100 + endD;
  if (s <= e) return cur >= s && cur <= e;
  // Cross-year range (e.g., Dec 30 - Jan 2)
  return cur >= s || cur <= e;
};

const doesHolidayLabelMatchDate = (rawLabel = '', year, month, day) => {
  const text = String(rawLabel || '').trim();
  if (!text) return false;

  // 1. Exact full-date range: DD/MM/YYYY - DD/MM/YYYY or YYYY-MM-DD - YYYY-MM-DD
  const fullRangeDmy = text.match(/(\d{1,2})[/-](\d{1,2})[/-](\d{4})\s*(?:[-–~]|to|đến)\s*(\d{1,2})[/-](\d{1,2})[/-](\d{4})/i);
  if (fullRangeDmy) {
    const startUtc = Date.UTC(+fullRangeDmy[3], +fullRangeDmy[2] - 1, +fullRangeDmy[1]);
    const endUtc = Date.UTC(+fullRangeDmy[6], +fullRangeDmy[5] - 1, +fullRangeDmy[4]);
    const curUtc = Date.UTC(year, month - 1, day);
    return curUtc >= startUtc && curUtc <= endUtc;
  }

  // 2. Single exact full date: DD/MM/YYYY or YYYY-MM-DD
  const singleDmy = text.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/);
  if (singleDmy) {
    return +singleDmy[3] === year && +singleDmy[2] === month && +singleDmy[1] === day;
  }
  const singleYmd = text.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if (singleYmd) {
    return +singleYmd[1] === year && +singleYmd[2] === month && +singleYmd[3] === day;
  }

  // 3. English month range: "Dec 24 - 25", "Dec 24 - Dec 25", "Dec 24–26"
  const enRangeSameMonth = text.match(/\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})\s*(?:[-–~]|to|đến)\s*(?:(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+)?(\d{1,2})\b/i);
  if (enRangeSameMonth) {
    const m1 = EN_MONTH_MAP[enRangeSameMonth[1].toLowerCase()];
    const d1 = +enRangeSameMonth[2];
    const m2 = enRangeSameMonth[3] ? EN_MONTH_MAP[enRangeSameMonth[3].toLowerCase()] : m1;
    const d2 = +enRangeSameMonth[4];
    if (m1 && m2) return isDayInAnnualRange(month, day, m1, d1, m2, d2);
  }

  // 4. Single English month+day: "Dec 25", "Jan 1"
  const enSingle = text.match(/\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})\b/i);
  if (enSingle) {
    const m1 = EN_MONTH_MAP[enSingle[1].toLowerCase()];
    const d1 = +enSingle[2];
    if (m1) return month === m1 && day === d1;
  }

  // 5. Annual numeric range: "30/4 - 01/5", "24/12 - 25/12"
  const annualRange = text.match(/(\d{1,2})\/(\d{1,2})\s*(?:[-–~]|to|đến)\s*(\d{1,2})\/(\d{1,2})/i);
  if (annualRange) {
    return isDayInAnnualRange(month, day, +annualRange[2], +annualRange[1], +annualRange[4], +annualRange[3]);
  }

  // 6. Single annual numeric date: "(01/01)", "(02/09)", "(25/12)"
  const annualSingle = text.match(/(?<!\d)(\d{1,2})\/(\d{1,2})(?!\/\d{4})/);
  if (annualSingle) {
    return month === +annualSingle[2] && day === +annualSingle[1];
  }

  // 7. Keyword fallback for Christmas without explicit digits
  if (/\b(?:christmas|noel)\b|giáng\s*sinh/i.test(text)) {
    return month === 12 && (day === 24 || day === 25);
  }

  return false;
};

/**
 * BG-20261215-01: Kiểm tra xem một ngày dương lịch cụ thể có rơi vào lịch nghỉ lễ đã cấu hình của lớp hay không.
 * Đọc hợp nhất `cls.holidays` & `cls.scheduleData.holidays`, tương thích 100% chuỗi preset trên PROD.
 */
export const getClassHolidayMatch = (clsOrSlot, dayInput) => {
  if (!clsOrSlot || dayInput == null) return null;
  const rawList = [
    ...(Array.isArray(clsOrSlot.holidays) ? clsOrSlot.holidays : []),
    ...(Array.isArray(clsOrSlot.scheduleData?.holidays) ? clsOrSlot.scheduleData.holidays : []),
  ];
  const uniqueHolidays = [...new Set(rawList.map((h) => String(h || '').trim()).filter(Boolean))];
  if (uniqueHolidays.length === 0) return null;

  const dayMs = dateKey(dayInput);
  if (dayMs === null) return null;
  const dt = new Date(dayMs);
  const year = dt.getUTCFullYear();
  const month = dt.getUTCMonth() + 1;
  const day = dt.getUTCDate();

  for (const label of uniqueHolidays) {
    if (doesHolidayLabelMatchDate(label, year, month, day)) {
      return { isHoliday: true, label };
    }
  }
  return null;
};

export const isClassHolidayDate = (clsOrSlot, dayInput) => Boolean(getClassHolidayMatch(clsOrSlot, dayInput));

/** Resolve an actual session from configured weekly schedules, in their stored timezone. */
export const findClassSession = (cls, now = Date.now(), options = {}) => {
  if (!cls || cls.isDeleted || ['Deleted', 'Đã xóa', 'Completed', 'Đã hoàn thành', 'Cancelled', 'Tạm hoãn'].includes(cls.status)
    || cls.operationStatus === 'Tạm hoãn') return null;
  const allowRecentEnded = options.allowRecentEnded ?? false;
  const graceWindowMs = options.graceWindowMs ?? POST_SESSION_FEEDBACK_WINDOW_MS; // 18 hours post-session evaluation window
  const classStart = dateKey(cls.startDate);
  const classEnd = dateKey(cls.endDate);
  const history = Array.isArray(cls.scheduleHistory) ? cls.scheduleHistory : [];
  const periods = history.length ? history : [{ schedule: cls.schedule, scheduleData: cls.scheduleData }];
  const liveOrUpcoming = [];
  const recentEnded = [];
  const lookbackMs = Math.max(DAY, Math.ceil(graceWindowMs / DAY) * DAY);
  for (const period of periods) {
    const data = period.scheduleData || {};
    const range = String(period.schedule || '').match(/(\d{1,2}:\d{2})\s*(?:[-–~]|to|đến)\s*(\d{1,2}:\d{2})/i);
    const startMinutes = minutes(data.startTime || range?.[1]);
    const endMinutes = minutes(data.endTime || range?.[2]);
    const days = parseDaysOfWeek(period.schedule, data);
    if (startMinutes === null || endMinutes === null || !days.length || startMinutes === endMinutes) continue;
    const offset = Number.isFinite(Number(data.baseTimezoneOffset)) ? Number(data.baseTimezoneOffset) : 7;
    const today = Math.floor((now + offset * 3600000) / DAY) * DAY;
    const from = Math.max(classStart ?? -Infinity, dateKey(period.effectiveFrom) ?? -Infinity);
    const to = Math.min(classEnd ?? Infinity, dateKey(period.effectiveTo) ?? Infinity);
    const first = Math.max(today - lookbackMs, from);
    // At most two weeks of candidates per period (handles multi-day holidays like Christmas/Tet), including lookback window for overnight/18h post-session grace.
    for (let day = first; day <= Math.min(first + 15 * DAY + lookbackMs, to); day += DAY) {
      if (!days.includes(new Date(day).getUTCDay())) continue;
      if (isClassHolidayDate(cls, day)) continue;
      const start = day + startMinutes * 60000 - offset * 3600000;
      const end = day + (endMinutes + (endMinutes < startMinutes ? 1440 : 0)) * 60000 - offset * 3600000;
      if (end > now) {
        liveOrUpcoming.push({ start, end });
      } else if (allowRecentEnded && end <= now && (now - end) <= graceWindowMs) {
        recentEnded.push({ start, end, isEnded: true });
      }
    }
  }

  // Ưu tiên 1: Phiên đang diễn ra trực tiếp (Live)
  const live = liveOrUpcoming.find((s) => now >= s.start && now < s.end);
  if (live) return live;

  // Ưu tiên 2: Phiên vừa kết thúc trong cửa sổ hậu buổi học (Recent Ended) nếu cho phép
  if (allowRecentEnded && recentEnded.length > 0) {
    return recentEnded.sort((a, b) => b.end - a.end)[0];
  }

  // Ưu tiên 3: Phiên sắp diễn ra (Upcoming)
  return liveOrUpcoming.sort((a, b) => a.start - b.start)[0] || null;
};

export const getSessionTimer = (session, now) => {
  if (!session) return null;
  if (now < session.start) return { state: 'upcoming', startsIn: Math.ceil((session.start - now) / 1000) };
  if (now < session.end) return {
    state: 'live', elapsed: Math.floor((now - session.start) / 1000), remaining: Math.ceil((session.end - now) / 1000),
  };
  return null;
};

export const formatTimerDuration = (seconds, t) => {
  let rest = Math.max(0, Math.floor(seconds));
  return [['days', 86400], ['hours', 3600], ['minutes', 60], ['seconds', 1]].flatMap(([unit, size]) => {
    const count = Math.floor(rest / size);
    rest %= size;
    return count || unit === 'seconds' ? [t(`dashboard.classTimer.${unit}`, { count })] : [];
  }).join(' ');
};

const VI_DAYS = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
const EN_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/**
 * Tự động tính toán danh sách N buổi học thực tế của lớp học dựa trên thời khóa biểu & ngày bắt đầu
 */
export const generateClassSessionDates = (cls, totalCount = null, isEnglish = false) => {
  if (!cls) return [];
  const effectiveTotal = Math.max(1, Number(totalCount) || Number(cls?.totalSessions) || 12);
  const classStart = dateKey(cls.startDate) || Date.now();
  const classEnd = dateKey(cls.endDate) || (classStart + 365 * DAY);
  const data = cls.scheduleData || {};
  const range = String(cls.schedule || '').match(/(\d{1,2}:\d{2})\s*(?:[-–~]|to|đến)\s*(\d{1,2}:\d{2})/i);
  const startMinutes = minutes(data.startTime || range?.[1]) ?? (19 * 60);
  const endMinutes = minutes(data.endTime || range?.[2]) ?? (21 * 60);
  const days = parseDaysOfWeek(cls.schedule, data);
  const activeDays = days.length ? days : [1, 3, 5];
  const offset = Number.isFinite(Number(data.baseTimezoneOffset)) ? Number(data.baseTimezoneOffset) : 7;

  const result = [];
  let currentDay = classStart;
  const maxDay = classStart + 365 * DAY;
  let sessionIndex = 1;

  while (result.length < effectiveTotal && currentDay <= maxDay && currentDay <= classEnd) {
    const checkDate = new Date(currentDay);
    const dayOfWeek = checkDate.getUTCDay();
    if (activeDays.includes(dayOfWeek) && !isClassHolidayDate(cls, currentDay)) {
      const startMs = currentDay + startMinutes * 60000 - offset * 3600000;
      const endMs = currentDay + endMinutes * 60000 - offset * 3600000;
      const dayStr = String(checkDate.getUTCDate()).padStart(2, '0');
      const monthStr = String(checkDate.getUTCMonth() + 1).padStart(2, '0');
      const yearStr = checkDate.getUTCFullYear();
      const dateFormatted = `${dayStr}/${monthStr}/${yearStr}`;
      const dayName = isEnglish ? EN_DAYS[dayOfWeek] : VI_DAYS[dayOfWeek];

      const savedPlan = cls?.lessonPlans?.[sessionIndex];
      const unitWeek = savedPlan?.unitWeek || '';

      result.push({
        sessionIndex,
        date: dateFormatted,
        dateMs: startMs,
        endMs,
        dayOfWeek,
        dayName,
        timeRange: `${data.startTime || '19:00'} - ${data.endTime || '21:00'}`,
        unitWeek,
        label: isEnglish
          ? `Session ${sessionIndex}: ${dayName}, ${dateFormatted}${savedPlan?.lessonTitle ? ` — ${savedPlan.lessonTitle}` : ''}`
          : `Buổi ${sessionIndex}: ${dayName}, ${dateFormatted}${savedPlan?.lessonTitle ? ` — ${savedPlan.lessonTitle}` : ''}`,
      });
      sessionIndex += 1;
    }
    currentDay += DAY;
  }
  return result;
};

/**
 * FB-20261217-01: Trích xuất danh sách các ngày nghỉ học/nghỉ lễ trùng ngày học trong lịch của lớp
 * trong phạm vi từ `startDate` đến buổi cuối `effectiveTotal`, giữ đúng vị trí xen kẽ trên Timeline
 * (`afterSessionIndex` -> `nextSessionIndex`).
 */
export const generateClassHolidayDates = (cls, totalCount = null, isEnglish = false) => {
  if (!cls) return [];
  const effectiveTotal = Math.max(1, Number(totalCount) || Number(cls?.totalSessions) || 12);
  const classStart = dateKey(cls.startDate) || Date.now();
  const classEnd = dateKey(cls.endDate) || (classStart + 365 * DAY);
  const data = cls.scheduleData || {};
  const range = String(cls.schedule || '').match(/(\d{1,2}:\d{2})\s*(?:[-–~]|to|đến)\s*(\d{1,2}:\d{2})/i);
  const startMinutes = minutes(data.startTime || range?.[1]) ?? (19 * 60);
  const days = parseDaysOfWeek(cls.schedule, data);
  const activeDays = days.length ? days : [1, 3, 5];
  const offset = Number.isFinite(Number(data.baseTimezoneOffset)) ? Number(data.baseTimezoneOffset) : 7;

  const holidays = [];
  let currentDay = classStart;
  const maxDay = classStart + 365 * DAY;
  let sessionIndex = 1;
  let collectedSessions = 0;

  while (collectedSessions < effectiveTotal && currentDay <= maxDay && currentDay <= classEnd) {
    const checkDate = new Date(currentDay);
    const dayOfWeek = checkDate.getUTCDay();
    if (activeDays.includes(dayOfWeek)) {
      const holidayMatch = getClassHolidayMatch(cls, currentDay);
      if (holidayMatch) {
        const startMs = currentDay + startMinutes * 60000 - offset * 3600000;
        const dayStr = String(checkDate.getUTCDate()).padStart(2, '0');
        const monthStr = String(checkDate.getUTCMonth() + 1).padStart(2, '0');
        const yearStr = checkDate.getUTCFullYear();
        const isoDate = `${yearStr}-${monthStr}-${dayStr}`;
        holidays.push({
          isHoliday: true,
          id: `holiday_${isoDate}`,
          isoDate,
          date: `${dayStr}/${monthStr}/${yearStr}`,
          shortDate: `${dayStr}/${monthStr}`,
          dateMs: startMs,
          dayOfWeek,
          dayName: isEnglish ? EN_DAYS[dayOfWeek] : VI_DAYS[dayOfWeek],
          holidayLabel: holidayMatch.label,
          afterSessionIndex: sessionIndex - 1,
          nextSessionIndex: sessionIndex,
        });
      } else {
        collectedSessions += 1;
        sessionIndex += 1;
      }
    }
    currentDay += DAY;
  }
  return holidays;
};

/**
 * FB-20261217-01: Xác định ngày giảng dạy hiệu lực cho một giáo án:
 * - Nếu giáo viên bật khóa ngày thủ công (`isManualDate === true`): giữ nguyên `plan.date`.
 * - Nếu theo TKB tự động (`isManualDate !== true`): ưu tiên ngày TKB đã loại trừ ngày nghỉ lễ (`scheduleSession.date`
 *   hoặc tra động từ `generateClassSessionDates`) thay vì ngày cũ lưu cứng trong Firestore.
 */
export const resolveEffectiveLessonPlanDate = (cls, plan = null, scheduleSession = null) => {
  if (!plan) return scheduleSession?.date || '';
  if (plan.isManualDate === true) {
    return plan.date || scheduleSession?.date || '';
  }
  if (scheduleSession?.date) {
    return scheduleSession.date;
  }
  const sIdx = Number(plan.sessionIndex);
  if (cls?.startDate && Number.isFinite(sIdx) && sIdx > 0) {
    const totalNeeded = Math.max(sIdx, Number(cls?.totalSessions) || 12);
    const generated = generateClassSessionDates(cls, totalNeeded, false);
    const matched = generated.find((s) => Number(s.sessionIndex) === sIdx);
    if (matched?.date) return matched.date;
  }
  return plan.date || '';
};

/**
 * FB-20261217-01: Đồng bộ lại trường `date` cho các giáo án tự động (`isManualDate !== true`)
 * khi lịch nghỉ lễ (`holidays`) của lớp được cập nhật, bảo toàn 100% nội dung giáo án & các buổi đặt ngày thủ công.
 */
export const syncAutoLessonPlanDatesForClass = (cls) => {
  if (!cls || !cls.lessonPlans || typeof cls.lessonPlans !== 'object') return cls?.lessonPlans;
  const planEntries = Object.entries(cls.lessonPlans);
  if (planEntries.length === 0) return cls.lessonPlans;
  const maxIdx = Math.max(
    Number(cls.totalSessions) || 12,
    ...planEntries.map(([k, p]) => Number(p?.sessionIndex || k) || 0)
  );
  const generated = generateClassSessionDates(cls, maxIdx, false);
  const dateBySession = new Map(generated.map((s) => [Number(s.sessionIndex), s.date]));

  let changed = false;
  const nextPlans = { ...cls.lessonPlans };
  for (const [key, plan] of planEntries) {
    if (!plan || plan.isManualDate === true) continue;
    const sIdx = Number(plan.sessionIndex || key);
    const computedDate = dateBySession.get(sIdx);
    if (computedDate && plan.date !== computedDate) {
      nextPlans[key] = { ...plan, date: computedDate };
      changed = true;
    }
  }
  return changed ? nextPlans : cls.lessonPlans;
};

/**
 * Chuẩn hóa mốc thời gian bắt đầu thực tế (sessionStartMs) cho 1 buổi giáo án cụ thể:
 * - Ưu tiên 1: Nếu giáo án có ngày tường minh (`lessonPrep.date`), ghép ngày đó với giờ bắt đầu của lớp (`startTime` + `baseTimezoneOffset`)
 *   — TRỪ trường hợp giáo án theo TKB tự động (`!isManualDate`) mà ngày cũ nay đã rơi vào ngày nghỉ lễ (`holidays`) của lớp.
 * - Ưu tiên 2: Nếu `lessonPrep.sessionStartMs` hợp lệ (> 0) và không bật `explicitDateOnly`, trả về giá trị đó.
 * - Ưu tiên 3: Nếu giáo án chưa điền ngày (hoặc ngày cũ rơi vào ngày nghỉ lễ) & lớp có `startDate` + `sessionIndex`, tra theo lộ trình chuẩn `generateClassSessionDates`.
 * - Ưu tiên 4 (Fallback): Ca học hiện hành / sắp tới của lớp (`findClassSession`).
 */
export const resolveLessonPlanSessionStartMs = (
  cls,
  lessonPrep = null,
  { explicitDateOnly = false, now = Date.now() } = {}
) => {
  const isStaleHolidayDate = Boolean(
    cls &&
    lessonPrep &&
    lessonPrep.isManualDate !== true &&
    lessonPrep.date &&
    isClassHolidayDate(cls, lessonPrep.date)
  );
  const planDateMs = isStaleHolidayDate ? null : dateKey(lessonPrep?.date);
  if (planDateMs !== null) {
    const data = cls?.scheduleData || {};
    const range = String(cls?.schedule || '').match(/(\d{1,2}:\d{2})\s*(?:[-–~]|to|đến)\s*(\d{1,2}:\d{2})/i);
    const startMinutes = minutes(data.startTime || range?.[1]) ?? (19 * 60);
    const offset = Number.isFinite(Number(data.baseTimezoneOffset)) ? Number(data.baseTimezoneOffset) : 7;
    return planDateMs + startMinutes * 60000 - offset * 3600000;
  }

  if (explicitDateOnly && !isStaleHolidayDate) {
    return null;
  }

  const presetStart = isStaleHolidayDate ? 0 : Number(lessonPrep?.sessionStartMs);
  if (Number.isFinite(presetStart) && presetStart > 0) {
    return presetStart;
  }

  const sIdx = Number(lessonPrep?.sessionIndex);
  if (cls?.startDate && Number.isFinite(sIdx) && sIdx > 0) {
    const totalNeeded = Math.max(sIdx, Number(cls?.totalSessions) || 12);
    const generated = generateClassSessionDates(cls, totalNeeded, false);
    const matched = generated.find((s) => Number(s.sessionIndex) === sIdx);
    if (matched?.dateMs && matched.dateMs > 0) {
      return matched.dateMs;
    }
  }

  if (cls) {
    const upcoming = findClassSession(cls, now);
    if (upcoming?.start && upcoming.start > 0) {
      return upcoming.start;
    }
  }

  return null;
};
