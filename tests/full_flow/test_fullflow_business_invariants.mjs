import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PermissionService } from '../../src/core/services/PermissionService.js';
import { resolveAttendanceCounts } from '../../src/modules/attendance/models/attendance.model.js';
import {
  CONTRACT_LIFECYCLE_STATUS,
  isAcademicEditableContractStatus,
  isImmutableSignedContract,
  isTeacherVisibleContractStatus,
} from '../../src/modules/contracts/models/contracts.model.js';
import { evaluatePrepStatus, PREP_STATUS } from '../../src/modules/lesson-reader/models/lessonReader.model.js';
import {
  ADJUSTMENT_MODES,
  ADJUSTMENT_TYPES,
  buildTransferMemo,
  buildVietQrImageUrl,
  calculateBillTotals,
  computePriorUnpaidDebt,
  computeStudentBillingSnapshotForMonth,
  DEFAULT_BANK_CONFIG,
  evaluateClassAccrualForMonth,
  TUITION_STATUS,
} from '../../src/modules/tuition/models/tuition.model.js';
import { matchesMultiFields, matchLikeSearch } from '../../src/shared/utils/searchUtils.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../..');

test('BG-20261211-03: PermissionService user creation & root-admin delete protection + UserService transaction invariants', () => {
  assert.deepEqual(
    PermissionService.getAllowedCreatableRoles('admin'),
    ['director', 'admin', 'academic', 'teacher', 'lesson_planner', 'accountant', 'student']
  );
  assert.deepEqual(
    PermissionService.getAllowedCreatableRoles('director'),
    ['academic', 'teacher', 'lesson_planner', 'student']
  );
  assert.deepEqual(
    PermissionService.getAllowedCreatableRoles('academic'),
    ['teacher', 'lesson_planner', 'student']
  );
  assert.deepEqual(PermissionService.getAllowedCreatableRoles('teacher'), []);

  // Delete protection: cannot delete self or ADM001; Academic can only delete students
  assert.equal(PermissionService.canDeleteUser({ id: 'ADM001', role: 'admin' }, { id: 'HV196', role: 'student' }), true);
  assert.equal(PermissionService.canDeleteUser({ id: 'ADM002', role: 'admin' }, { id: 'ADM001', role: 'admin' }), false);
  assert.equal(PermissionService.canDeleteUser({ id: 'ADM002', role: 'admin' }, { id: 'ADM002', role: 'admin' }), false);
  assert.equal(PermissionService.canDeleteUser({ id: 'ACA404', role: 'academic' }, { id: 'HV196', role: 'student' }), true);
  assert.equal(PermissionService.canDeleteUser({ id: 'ACA404', role: 'academic' }, { id: 'GV830', role: 'teacher' }), false);

  const userServiceSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/modules/users/services/UserService.js'), 'utf8');
  assert.match(userServiceSrc, /allocateUniqueUserCode/);
  assert.match(userServiceSrc, /runTransaction/);
  assert.match(userServiceSrc, /existingSnap\.exists\(\)/);
});

test('FULL-20261212-01: 7-Role RBAC route & module matrix prevents privilege leakage', () => {
  // lesson_planner strict isolation (only dashboard + lesson-plans; blocked from courses, payroll, tuition, exercises, users)
  assert.equal(PermissionService.canAccessRoutePath('lesson_planner', '/dashboard').allowed, true);
  assert.equal(PermissionService.canAccessRoutePath('lesson_planner', '/lesson-plans').allowed, true);
  assert.equal(PermissionService.canAccessRoutePath('lesson_planner', '/courses-classes').allowed, false);
  assert.equal(PermissionService.canAccessRoutePath('lesson_planner', '/contracts-payroll').allowed, false);
  assert.equal(PermissionService.canAccessRoutePath('lesson_planner', '/tuition-fees').allowed, false);
  assert.equal(PermissionService.canAccessRoutePath('lesson_planner', '/english-exercises').allowed, false);
  assert.equal(PermissionService.canAccessRoutePath('lesson_planner', '/classroom/CLS_01').allowed, false);
  assert.equal(PermissionService.canManageUsers('lesson_planner'), false);

  // teacher strict privacy (hidden tuition)
  assert.equal(PermissionService.canAccessRoutePath('teacher', '/tuition-fees').allowed, false);
  assert.equal(PermissionService.canAccessRoutePath('teacher', '/contracts-payroll').allowed, true);
  assert.equal(PermissionService.canAccessRoutePath('teacher', '/classroom/CLS_01').allowed, true);
  assert.equal(PermissionService.canAccessRoutePath('teacher', '/english-exercises').allowed, true);

  // accountant strict separation (tuition + contracts only, read-only tuition)
  assert.equal(PermissionService.canAccessRoutePath('accountant', '/tuition-fees').allowed, true);
  assert.equal(PermissionService.canAccessRoutePath('accountant', '/contracts-payroll').allowed, true);
  assert.equal(PermissionService.canAccessRoutePath('accountant', '/english-exercises').allowed, false);
  assert.equal(PermissionService.canAccessRoutePath('accountant', '/lesson-plans').allowed, false);
  assert.equal(PermissionService.canAccessRoutePath('accountant', '/classroom/CLS_01').allowed, false);

  // student scoping
  assert.equal(PermissionService.canAccessRoutePath('student', '/tuition-fees').allowed, true);
  assert.equal(PermissionService.canAccessRoutePath('student', '/english-exercises').allowed, true);
  assert.equal(PermissionService.canAccessRoutePath('student', '/courses-classes').allowed, true);
  assert.equal(PermissionService.canAccessRoutePath('student', '/contracts-payroll').allowed, false);
  assert.equal(PermissionService.canAccessRoutePath('student', '/lesson-plans').allowed, false);

  // Zoom Router exclusive to admin
  assert.equal(PermissionService.canManageZoomRouterSettings('admin'), true);
  assert.equal(PermissionService.canManageZoomRouterSettings('director'), false);
  assert.equal(PermissionService.canManageZoomRouterSettings('academic'), false);
});

test('FULL-20261212-02 & BG-20261211-06: Two-way Vietnamese %like% search & enrollment write guard', () => {
  assert.equal(matchLikeSearch('Giáo án Tuần 1 Wonders G1', 'giao an'), true);
  assert.equal(matchLikeSearch('Lớp Wonders G1 Sáng Thứ 7', '%wonders%g1%'), true);
  assert.equal(matchLikeSearch('Phạm Quốc Bảo', 'quoc bao'), true);
  assert.equal(matchLikeSearch('Wonders G2', 'Wonders G5'), false);

  const items = [
    { id: 'CLS_W1', name: 'Lớp Wonders Grade 1 Sáng', teacherName: 'Mr. David' },
    { id: 'CLS_W5', name: 'Lớp Wonders Grade 5 Tối', teacherName: 'Ms. Sarah' },
  ];
  assert.equal(matchesMultiFields(items[0], 'sang%wonders', ['name', 'teacherName']), true);
  assert.equal(matchesMultiFields(items[1], 'sang%wonders', ['name', 'teacherName']), false);

  assert.equal(PermissionService.canManageCourses('academic'), true);
  assert.equal(PermissionService.canManageCourses('teacher'), false);
  assert.equal(PermissionService.canManageCourses('student'), false);

  const classSvcSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/modules/courses/services/ClassService.js'), 'utf8');
  assert.match(classSvcSrc, /saveStudentPendingEnrollment/);
});

test('FULL-20261212-03: Pre-Class Reading & Attached Materials Gate (evaluatePrepStatus)', () => {
  // 0 seconds -> NOT_STARTED
  const none = evaluatePrepStatus({ preClassActiveSeconds: 0, maxScrollPercent: 0, materialsTotalCount: 2, materialsCompletedCount: 0 });
  assert.equal(none.prepStatus, PREP_STATUS.NOT_STARTED);
  assert.equal(none.prepScore, 0);

  // Brief skim before completing materials -> SKIMMED
  const skimmed = evaluatePrepStatus({
    preClassActiveSeconds: 20,
    maxScrollPercent: 30,
    minRequiredSeconds: 60,
    materialsTotalCount: 2,
    materialsCompletedCount: 1,
  });
  assert.equal(skimmed.prepStatus, PREP_STATUS.SKIMMED);

  // Completed reading threshold + all attached materials -> PREPARED (100%)
  const prepared = evaluatePrepStatus({
    preClassActiveSeconds: 180,
    maxScrollPercent: 95,
    minRequiredSeconds: 60,
    materialsTotalCount: 2,
    materialsCompletedCount: 2,
    materialActiveSeconds: 120,
  });
  assert.equal(prepared.prepStatus, PREP_STATUS.PREPARED);
  assert.equal(prepared.prepScore, 100);

  // Read only after session started -> POST_READ
  const postOnly = evaluatePrepStatus({
    preClassActiveSeconds: 0,
    postClassActiveSeconds: 120,
    maxScrollPercent: 90,
  });
  assert.equal(postOnly.prepStatus, PREP_STATUS.POST_READ);
});

test('FULL-20261212-04: Attendance counts never return NaN/undefined across live & retroactive evaluation records', () => {
  const fromPresence = resolveAttendanceCounts({
    presence: { HV1: 'ONLINE', HV2: 'OFFLINE', HV3: 'UNMARKED' },
  });
  assert.deepEqual(fromPresence, { presentCount: 1, absentCount: 1, unmarkedCount: 1 });

  const fromRetroactiveEval = resolveAttendanceCounts({
    studentEvaluations: {
      HV1: { stars: 5, presence: 'ONLINE', comment: 'Great speaking' },
      HV2: { stars: 4, comment: 'Good effort' },
      HV3: { stars: 1, presence: 'OFFLINE', attendanceStatus: 'ABSENT' },
    },
  });
  assert.deepEqual(fromRetroactiveEval, { presentCount: 2, absentCount: 1, unmarkedCount: 0 });

  const fromRoster = resolveAttendanceCounts({
    roster: [
      { id: 'HV1', present: true },
      { id: 'HV2', present: false },
      { id: 'HV3', present: null },
    ],
  });
  assert.deepEqual(fromRoster, { presentCount: 1, absentCount: 1, unmarkedCount: 1 });
});

test('FULL-20261212-05: Rule 09 Tuition Accrual, Cumulative Prior Debt, -10% Sibling Discount & Contract State Invariants', () => {
  const cls = {
    id: 'CLS_DEC10',
    name: 'Wonders Test',
    startDate: '2026-12-10',
    endDate: '2027-03-31',
    feePerMonth: 1800000,
  };

  // Before class start month -> 0 VND (BEFORE_CLASS_START)
  const nov = evaluateClassAccrualForMonth(cls, '2026-11', { now: new Date('2026-12-12T08:00:00Z') });
  assert.equal(nov.isActiveInMonth, false);
  assert.equal(nov.feePerMonth, 0);
  assert.equal(nov.accrualType, 'BEFORE_CLASS_START');

  // Start month BEFORE startDate (2026-12-09) -> not accrued yet -> 0 VND
  const decBeforeStart = evaluateClassAccrualForMonth(cls, '2026-12', { now: new Date('2026-12-09T10:00:00Z') });
  assert.equal(decBeforeStart.isActiveInMonth, true);
  assert.equal(decBeforeStart.isAccrued, false);
  assert.equal(decBeforeStart.feePerMonth, 0);

  // Start month ON startDate (2026-12-10) -> CLASS_START accrued 1,800,000 VND
  const decOnStart = evaluateClassAccrualForMonth(cls, '2026-12', { now: new Date('2026-12-10T10:00:00Z') });
  assert.equal(decOnStart.isAccrued, true);
  assert.equal(decOnStart.accrualType, 'CLASS_START');
  assert.equal(decOnStart.feePerMonth, 1800000);

  // Next month (2027-01) evaluated BEFORE Jan 1 -> NOT accrued yet (0 VND)
  const janBefore1st = evaluateClassAccrualForMonth(cls, '2027-01', { now: new Date('2026-12-28T10:00:00Z') });
  assert.equal(janBefore1st.isAccrued, false);
  assert.equal(janBefore1st.feePerMonth, 0);

  // Next month (2027-01) evaluated ON Jan 1 -> MONTH_START accrued 1,800,000 VND
  const janOn1st = evaluateClassAccrualForMonth(cls, '2027-01', { now: new Date('2027-01-01T10:00:00Z') });
  assert.equal(janOn1st.isAccrued, true);
  assert.equal(janOn1st.accrualType, 'MONTH_START');
  assert.equal(janOn1st.feePerMonth, 1800000);

  // Cumulative prior debt when 2026-12 wasn't persisted yet & now is 2027-01-05
  const janSnapshot = computeStudentBillingSnapshotForMonth({
    studentId: 'HV196',
    targetMonth: '2027-01',
    enrolledClasses: [cls],
    studentBills: [],
    now: new Date('2027-01-05T10:00:00Z'),
  });
  assert.equal(janSnapshot.amountDue, 1800000);

  const priorDebt = computePriorUnpaidDebt([], '2027-01', 'BILL_HV196_2027-01', {
    studentId: 'HV196',
    enrolledClasses: [cls],
    now: new Date('2027-01-05T10:00:00Z'),
  });
  assert.equal(priorDebt.priorUnpaidDebt, 1800000);

  // -10% sibling discount + Top-up IXL 12M (450,000 VND) + Partial Payment + VietQR memo
  const totals = calculateBillTotals({
    classFeeItems: [{ classId: 'CLS_DEC10', feePerMonth: 1800000 }],
    adjustmentSlips: [
      { id: 'ADJ1', classId: 'CLS_DEC10', type: ADJUSTMENT_TYPES.DISCOUNT, mode: ADJUSTMENT_MODES.PERCENT, rawValue: 10 },
    ],
    topupItems: [{ id: 'TOP_IXL_12M', unitPrice: 450000, quantity: 1 }],
    amountPaid: 1000000,
  });
  assert.equal(totals.classFeeTotal, 1800000);
  assert.equal(totals.adjustmentNetTotal, -180000);
  assert.equal(totals.topupTotal, 450000);
  assert.equal(totals.amountDue, 2070000);
  assert.equal(totals.remainingAmount, 1070000);
  assert.equal(totals.tuitionStatus, TUITION_STATUS.PARTIAL);

  const memo = buildTransferMemo(DEFAULT_BANK_CONFIG, { studentId: 'HV196', month: '2026-12' });
  assert.match(memo, /LAK/i);
  assert.match(memo, /HV196/);
  const qrUrl = buildVietQrImageUrl(DEFAULT_BANK_CONFIG, {
    amount: totals.remainingAmount,
    studentId: 'HV196',
    month: '2026-12',
  });
  assert.match(qrUrl, /img\.vietqr\.io/);

  // Contract lifecycle visibility & immutability invariants
  assert.equal(isTeacherVisibleContractStatus(CONTRACT_LIFECYCLE_STATUS.DRAFT), false);
  assert.equal(isTeacherVisibleContractStatus(CONTRACT_LIFECYCLE_STATUS.PENDING_DIRECTOR), false);
  assert.equal(isTeacherVisibleContractStatus(CONTRACT_LIFECYCLE_STATUS.RETURNED), false);
  assert.equal(isTeacherVisibleContractStatus(CONTRACT_LIFECYCLE_STATUS.DIRECTOR_SIGNED), true);
  assert.equal(isTeacherVisibleContractStatus(CONTRACT_LIFECYCLE_STATUS.FULLY_SIGNED), true);
  assert.equal(isImmutableSignedContract({ status: CONTRACT_LIFECYCLE_STATUS.FULLY_SIGNED }), true);
  assert.equal(isImmutableSignedContract({ status: CONTRACT_LIFECYCLE_STATUS.DIRECTOR_SIGNED }), false);
  assert.equal(isAcademicEditableContractStatus(CONTRACT_LIFECYCLE_STATUS.DRAFT), true);
  assert.equal(isAcademicEditableContractStatus(CONTRACT_LIFECYCLE_STATUS.RETURNED), true);
  assert.equal(isAcademicEditableContractStatus(CONTRACT_LIFECYCLE_STATUS.DIRECTOR_SIGNED), false);
});
