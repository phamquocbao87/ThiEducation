import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EVALUATION_SORT_MODES,
  extractEvaluationClassOptions,
  filterAndSortEvaluations,
  normalizeSessionEvaluationRecord,
  resolveAttendanceCounts,
} from '../../src/modules/attendance/models/attendance.model.js';
import { buildStudentEvaluation } from '../../src/shared/models/classroom.model.js';

// Tập dữ liệu tái hiện chính xác 100% ảnh chụp phản hồi của người dùng ngày 05/12/2026
const SCREENSHOT_SAMPLE_RECORDS = [
  {
    id: 'AT_1',
    date: '2026-11-17',
    classId: 'LH003',
    className: 'WP02 G5 Ms. Maj/357 7:00-9:10 pm',
    teacherName: 'Teacher Maj',
    presentCount: 9,
    absentCount: 0,
    studentEvaluations: { HV1: { stars: 5, comment: 'Good' } },
  },
  {
    id: 'LIVE_LH004_RETRO',
    date: '17/11/2026', // Định dạng DD/MM/YYYY từng gây lỗi NaN sort & Present: undefined
    classId: 'LH004',
    className: 'WP03 G5 Ms. Maj/357 7:20-9:20 pm',
    teacherName: 'Teacher Maj',
    // Cố tình để trống presentCount & absentCount như ca đánh giá bù thực tế
    studentEvaluations: Object.fromEntries(
      Array.from({ length: 9 }, (_, idx) => [`HV_${idx + 1}`, { stars: 5, comment: 'Great work!' }])
    ),
  },
  {
    id: 'LIVE_LH002_1204',
    date: '2026-12-04',
    classId: 'LH002',
    className: 'WP02 G5 Ms. Maj/246 7:20-9:20 pm',
    teacherName: 'Teacher Maj',
    presentCount: 9,
    absentCount: 0,
    unmarkedCount: 3,
  },
  {
    id: 'LIVE_LH004_1203',
    date: '2026-12-03',
    classId: 'LH004',
    className: 'WP03 G5 Ms. Maj/357 7:20-9:20 pm',
    teacherName: 'Teacher Maj',
    presentCount: 12,
    absentCount: 0,
  },
  {
    id: 'LIVE_LH002_1202',
    date: '2026-12-02',
    classId: 'LH002',
    className: 'WP02 G5 Ms. Maj/246 7:20-9:20 pm',
    teacherName: 'Teacher Maj',
    presentCount: 10,
    absentCount: 0,
    unmarkedCount: 2,
  },
];

test('FB-01 & FB-04: normalizeSessionEvaluationRecord chuẩn hóa đồng nhất DD/MM/YYYY và loại bỏ 100% Present: undefined', () => {
  const normalized = SCREENSHOT_SAMPLE_RECORDS.map((r) => normalizeSessionEvaluationRecord(r));

  // Mọi dòng ngày đều khớp chuẩn DD/MM/YYYY (không còn lẫn YYYY-MM-DD với DD/MM/YYYY)
  for (const rec of normalized) {
    assert.match(rec.displayDate, /^\d{2}\/\d{2}\/\d{4}$/, `displayDate phải có dạng DD/MM/YYYY, nhận: ${rec.displayDate}`);
    assert.match(rec.dateIso, /^\d{4}-\d{2}-\d{2}$/, `dateIso phải có dạng YYYY-MM-DD, nhận: ${rec.dateIso}`);
    assert.equal(Number.isNaN(rec.sortTimestampMs), false);
    assert.ok(rec.sortTimestampMs > 0);
    assert.equal(typeof rec.presentCount, 'number');
    assert.equal(typeof rec.absentCount, 'number');
  }

  assert.equal(normalized[0].displayDate, '17/11/2026');
  assert.equal(normalized[1].displayDate, '17/11/2026');
  assert.equal(normalized[2].displayDate, '04/12/2026');

  // Bản ghi đánh giá bù 17/11/2026 có 9 nhận xét -> presentCount = 9, absentCount = 0 (không bao giờ undefined)
  assert.equal(normalized[1].presentCount, 9);
  assert.equal(normalized[1].absentCount, 0);
});

test('FB-02 & FB-03: filterAndSortEvaluations sắp xếp đúng Ngày mới nhất / cũ nhất (tháng 12 đứng trên tháng 11, không bị NaN)', () => {
  const sortedNewest = filterAndSortEvaluations(SCREENSHOT_SAMPLE_RECORDS, {
    classFilter: 'ALL',
    sortBy: EVALUATION_SORT_MODES.DATE_DESC,
  });

  assert.deepEqual(
    sortedNewest.map((r) => r.displayDate),
    ['04/12/2026', '03/12/2026', '02/12/2026', '17/11/2026', '17/11/2026']
  );

  const sortedOldest = filterAndSortEvaluations(SCREENSHOT_SAMPLE_RECORDS, {
    classFilter: 'ALL',
    sortBy: EVALUATION_SORT_MODES.DATE_ASC,
  });

  assert.deepEqual(
    sortedOldest.map((r) => r.displayDate),
    ['17/11/2026', '17/11/2026', '02/12/2026', '03/12/2026', '04/12/2026']
  );
});

test('FB-03: filterAndSortEvaluations sắp xếp gom nhóm theo Lớp học (A→Z / Z→A) và lọc riêng từng lớp', () => {
  const sortedByClassAsc = filterAndSortEvaluations(SCREENSHOT_SAMPLE_RECORDS, {
    classFilter: 'ALL',
    sortBy: EVALUATION_SORT_MODES.CLASS_ASC,
  });

  // WP02/246 đứng trước WP02/357 rồi tới WP03/357; trong cùng lớp LH002 ngày 04/12 đứng trước 02/12
  assert.deepEqual(
    sortedByClassAsc.map((r) => r.id),
    ['LIVE_LH002_1204', 'LIVE_LH002_1202', 'AT_1', 'LIVE_LH004_1203', 'LIVE_LH004_RETRO']
  );

  const sortedByClassDesc = filterAndSortEvaluations(SCREENSHOT_SAMPLE_RECORDS, {
    classFilter: 'ALL',
    sortBy: EVALUATION_SORT_MODES.CLASS_DESC,
  });
  assert.equal(sortedByClassDesc[0].classId, 'LH004');
  assert.equal(sortedByClassDesc[0].displayDate, '03/12/2026');
  assert.equal(sortedByClassDesc[1].classId, 'LH004');
  assert.equal(sortedByClassDesc[1].displayDate, '17/11/2026');

  // Lọc riêng lớp LH004
  const onlyLh004 = filterAndSortEvaluations(SCREENSHOT_SAMPLE_RECORDS, {
    classFilter: 'LH004',
    sortBy: EVALUATION_SORT_MODES.DATE_DESC,
  });
  assert.equal(onlyLh004.length, 2);
  assert.deepEqual(
    onlyLh004.map((r) => r.displayDate),
    ['03/12/2026', '17/11/2026']
  );

  const classOptions = extractEvaluationClassOptions(SCREENSHOT_SAMPLE_RECORDS);
  assert.equal(classOptions.length, 3);
});

test('buildStudentEvaluation chuẩn hóa date lưu xuống DB về YYYY-MM-DD và cập nhật đúng presentCount khi lưu hàng loạt', () => {
  const cls = {
    id: 'LH004',
    teacherId: 'GV952',
    studentIds: ['S1', 'S2', 'S3'],
    startDate: '01/11/2026',
    scheduleData: { days: [2, 4, 6], startTime: '19:20', endTime: '21:20' },
  };
  const teacher = { id: 'GV952', name: 'Teacher Maj', role: 'teacher' };
  const sessionStartMs = Date.parse('2026-11-17T12:20:00Z');
  const sessionEndMs = Date.parse('2026-11-17T14:20:00Z');
  const evalNowMs = sessionEndMs + 3600 * 1000; // Trong cửa sổ 18h sau ca học

  let current = {};
  for (const sid of ['S1', 'S2', 'S3']) {
    current = buildStudentEvaluation(
      cls,
      current,
      sid,
      {
        sessionId: `LIVE_LH004_${sessionStartMs}`,
        sessionStart: sessionStartMs,
        sessionEnd: sessionEndMs,
        date: '17/11/2026', // Truyền vào DD/MM/YYYY từ dropdown buổi học
        stars: 5,
        comment: `Feedback for ${sid}`,
      },
      teacher,
      evalNowMs
    );
  }

  assert.equal(current.date, '2026-11-17');
  assert.equal(current.presentCount, 3);
  assert.equal(current.absentCount, 0);
  assert.equal(current.unmarkedCount, 0);

  // resolveAttendanceCounts ưu tiên map presence khi có cả có mặt và vắng
  const fromPresence = resolveAttendanceCounts({
    presence: { S1: 'ONLINE', S2: 'OFFLINE', S3: 'UNMARKED' },
  });
  assert.deepEqual(fromPresence, { presentCount: 1, absentCount: 1, unmarkedCount: 1 });
});
