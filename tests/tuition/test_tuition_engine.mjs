import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADJUSTMENT_MODES,
  ADJUSTMENT_TYPES,
  DEFAULT_BANK_CONFIG,
  DEFAULT_TOPUP_CATALOG,
  TUITION_STATUS,
  buildTransferMemo,
  buildVietQrImageUrl,
  calculateBillTotals,
  computePriorUnpaidDebt,
  computeStudentBillingSnapshotForMonth,
  evaluateClassAccrualForMonth,
  resolveEffectiveClassMonthlyFee,
} from '../../src/modules/tuition/models/tuition.model.js';
import { PermissionService } from '../../src/core/services/PermissionService.js';

test('FT-20261205-01 (1): Per-Class Monthly Fee prioritizes class.feePerMonth and falls back cleanly to course.feePerMonth', () => {
  const courses = [{ id: 'CRS_G5', feePerMonth: 2800000 }];
  const clsWithOverride = { id: 'LH002', courseId: 'CRS_G5', feePerMonth: 3100000 };
  const clsInheritCourse = { id: 'LH004', courseId: 'CRS_G5' };
  const clsFallbackDefault = { id: 'LH999', courseId: 'UNKNOWN' };

  assert.equal(resolveEffectiveClassMonthlyFee(clsWithOverride, courses), 3100000);
  assert.equal(resolveEffectiveClassMonthlyFee(clsInheritCourse, courses), 2800000);
  assert.equal(resolveEffectiveClassMonthlyFee(clsFallbackDefault, courses), 2500000);
});

test('FT-20261205-01 (2): Itemized Calculation Engine combines Multi-Class Fees + Adjustments (+/- % & Amount) + Top-Ups (IXL & Books) + Partial & Paid transitions', () => {
  const classFeeItems = [
    { classId: 'LH002', className: 'Wonders G5', feePerMonth: 2500000 },
    { classId: 'LH005', className: 'IELTS Prep', feePerMonth: 3000000 },
  ];

  // 10% scholarship on LH002 (-250,000) + Fixed surcharge (+100,000) => net -150,000
  const adjustmentSlips = [
    {
      id: 'ADJ_1',
      type: ADJUSTMENT_TYPES.DISCOUNT,
      mode: ADJUSTMENT_MODES.PERCENT,
      rawValue: 10,
      classId: 'LH002',
      reason: '10% sibling scholarship',
    },
    {
      id: 'ADJ_2',
      type: ADJUSTMENT_TYPES.SURCHARGE,
      mode: ADJUSTMENT_MODES.AMOUNT,
      rawValue: 100000,
      reason: 'Extra 1-on-1 tutoring session',
    },
  ];

  // Top-Ups: IXL 12M (450,000 x 1) + Wonders Book Set (380,000 x 1) => +830,000
  const topupItems = [
    { ...DEFAULT_TOPUP_CATALOG[0], quantity: 1 },
    { ...DEFAULT_TOPUP_CATALOG[3], quantity: 1 },
  ];

  // Expected total due = 5,500,000 - 150,000 + 830,000 = 6,180,000
  const unpaidBill = calculateBillTotals({
    classFeeItems,
    adjustmentSlips,
    topupItems,
    amountPaid: 0,
    existingStatus: TUITION_STATUS.UNPAID,
  });

  assert.equal(unpaidBill.classFeeTotal, 5500000);
  assert.equal(unpaidBill.adjustmentNetTotal, -150000);
  assert.equal(unpaidBill.topupTotal, 830000);
  assert.equal(unpaidBill.amountDue, 6180000);
  assert.equal(unpaidBill.remainingAmount, 6180000);
  assert.equal(unpaidBill.tuitionStatus, TUITION_STATUS.UNPAID);

  // Partial payment of 4,000,000 -> PARTIAL, remaining 2,180,000
  const partialBill = calculateBillTotals({
    classFeeItems,
    adjustmentSlips,
    topupItems,
    amountPaid: 4000000,
    existingStatus: TUITION_STATUS.PARTIAL,
  });
  assert.equal(partialBill.tuitionStatus, TUITION_STATUS.PARTIAL);
  assert.equal(partialBill.amountPaid, 4000000);
  assert.equal(partialBill.remainingAmount, 2180000);

  // 1-Click Mark Paid -> PAID, remaining 0
  const paidBill = calculateBillTotals({
    classFeeItems,
    adjustmentSlips,
    topupItems,
    forcePaid: true,
  });
  assert.equal(paidBill.tuitionStatus, TUITION_STATUS.PAID);
  assert.equal(paidBill.amountPaid, 6180000);
  assert.equal(paidBill.remainingAmount, 0);

  // Revert to Unpaid -> UNPAID, remaining 6,180,000
  const revertedBill = calculateBillTotals({
    classFeeItems,
    adjustmentSlips,
    topupItems,
    amountPaid: 6180000,
    existingStatus: TUITION_STATUS.PAID,
    forceUnpaid: true,
  });
  assert.equal(revertedBill.tuitionStatus, TUITION_STATUS.UNPAID);
  assert.equal(revertedBill.amountPaid, 0);
  assert.equal(revertedBill.remainingAmount, 6180000);
});

test('FT-20261205-01 (3): Cumulative Debt carries forward unpaid balances from prior months & generates exact Napas VietQR URL', () => {
  const historicalBills = [
    { id: 'TUI_HV196_2026-10', month: '2026-10', amountDue: 2500000, amountPaid: 2500000, tuitionStatus: TUITION_STATUS.PAID },
    { id: 'TUI_HV196_2026-11', month: '2026-11', amountDue: 2500000, amountPaid: 1000000, remainingAmount: 1500000, tuitionStatus: TUITION_STATUS.PARTIAL },
    { id: 'TUI_HV196_2026-12', month: '2026-12', amountDue: 2950000, amountPaid: 0, remainingAmount: 2950000, tuitionStatus: TUITION_STATUS.UNPAID },
  ];

  const { priorUnpaidDebt, otherUnpaidPeriods } = computePriorUnpaidDebt(
    historicalBills,
    '2026-12',
    'TUI_HV196_2026-12',
    { now: new Date('2026-12-05T10:00:00+07:00') }
  );
  assert.equal(priorUnpaidDebt, 1500000);
  assert.equal(otherUnpaidPeriods.length, 1);
  assert.equal(otherUnpaidPeriods[0].month, '2026-11');

  const memo = buildTransferMemo(DEFAULT_BANK_CONFIG, { studentId: 'hv196', month: '2026-12' });
  assert.equal(memo, 'LAK HV196 202612');

  const qrUrl = buildVietQrImageUrl(DEFAULT_BANK_CONFIG, {
    amount: 2950000,
    studentId: 'HV196',
    month: '2026-12',
  });
  assert.ok(qrUrl.startsWith('https://img.vietqr.io/image/VCB-1029384756-compact2.png?'));
  assert.ok(qrUrl.includes('amount=2950000'));
  assert.ok(qrUrl.includes('addInfo=LAK+HV196+202612'));
});

test('FT-20261205-01 (4): 7-Role RBAC Matrix enforces Accountant Read-Only, Student Evidence Upload, and Teacher/LessonPlanner Zero-Fee Privacy', () => {
  // Admin, Director, Academic -> Full Manage & Payment Confirmation
  for (const mgr of ['admin', 'director', 'academic']) {
    assert.equal(PermissionService.canAccessModule(mgr, 'tuition'), true, `${mgr} access`);
    assert.equal(PermissionService.canManageTuition(mgr), true, `${mgr} manage`);
    assert.equal(PermissionService.canConfirmTuitionPayment(mgr), true, `${mgr} confirm`);
    assert.equal(PermissionService.canUploadTuitionEvidence(mgr), true, `${mgr} upload`);
  }

  // Accountant -> Strictly Read-Only Audit
  assert.equal(PermissionService.canAccessModule('accountant', 'tuition'), true);
  assert.equal(PermissionService.canViewTuitionAudit('accountant'), true);
  assert.equal(PermissionService.canManageTuition('accountant'), false);
  assert.equal(PermissionService.canConfirmTuitionPayment('accountant'), false);
  assert.equal(PermissionService.canSendTuitionReminder('accountant'), false);
  assert.equal(PermissionService.canUploadTuitionEvidence('accountant'), false);

  // Student -> Can access own portal & upload receipt, CANNOT manage or confirm payment
  assert.equal(PermissionService.canAccessModule('student', 'tuition'), true);
  assert.equal(PermissionService.canUploadTuitionEvidence('student'), true);
  assert.equal(PermissionService.canManageTuition('student'), false);
  assert.equal(PermissionService.canConfirmTuitionPayment('student'), false);

  // Native Teacher & Lesson Planner -> 100% Blocked from Tuition Module
  for (const blocked of ['teacher', 'lesson_planner']) {
    assert.equal(PermissionService.canAccessModule(blocked, 'tuition'), false, `${blocked} blocked`);
    assert.equal(PermissionService.canManageTuition(blocked), false);
    assert.equal(PermissionService.canConfirmTuitionPayment(blocked), false);
    assert.equal(PermissionService.canUploadTuitionEvidence(blocked), false);
  }
});

test('FT-20261205-01 (5): Class-Start & 1st-of-Month Accrual Engine auto-accrues from startDate + 1st of month and zeroes pre-class & future months', () => {
  const nowDec05 = new Date('2026-12-05T10:00:00+07:00');
  const clsLH004 = {
    id: 'LH004',
    name: 'WP02 G5 Ms. Maj/246',
    startDate: '16/11/2026',
    feePerMonth: 2500000,
  };

  // 1) Before class start (2026-10) -> 0 VND
  const octSnap = computeStudentBillingSnapshotForMonth({
    studentId: 'HV196',
    targetMonth: '2026-10',
    enrolledClasses: [clsLH004],
    studentBills: [],
    now: nowDec05,
  });
  assert.equal(octSnap.amountDue, 0);
  assert.equal(octSnap.classFeeItems.length, 0);

  // 2) Class opening month (2026-11) -> Accrued on CLASS_START (2026-11-16), 2,500,000 VND
  const novSnap = computeStudentBillingSnapshotForMonth({
    studentId: 'HV196',
    targetMonth: '2026-11',
    enrolledClasses: [clsLH004],
    studentBills: [],
    now: nowDec05,
  });
  assert.equal(novSnap.primaryAccrualType, 'CLASS_START');
  assert.equal(novSnap.dueDate, '2026-11-16');
  assert.equal(novSnap.amountDue, 2500000);

  // 3) Ongoing month (2026-12 on Dec 05) -> Accrued on MONTH_START (2026-12-01) + auto-carried 2026-11 unpaid debt = 5,000,000 VND
  const decSnap = computeStudentBillingSnapshotForMonth({
    studentId: 'HV196',
    targetMonth: '2026-12',
    enrolledClasses: [clsLH004],
    studentBills: [],
    now: nowDec05,
  });
  const decPrior = computePriorUnpaidDebt([], '2026-12', null, {
    studentId: 'HV196',
    enrolledClasses: [clsLH004],
    now: nowDec05,
  });
  assert.equal(decSnap.primaryAccrualType, 'MONTH_START');
  assert.equal(decSnap.dueDate, '2026-12-01');
  assert.equal(decSnap.amountDue, 2500000);
  assert.equal(decPrior.priorUnpaidDebt, 2500000);
  assert.equal(decSnap.remainingAmount + decPrior.priorUnpaidDebt, 5000000);

  // 4) Once 2026-11 is marked PAID in Firestore -> priorUnpaidDebt drops to 0 immediately
  const decPriorAfterNovPaid = computePriorUnpaidDebt(
    [{ id: 'TUI_HV196_2026-11', month: '2026-11', tuitionStatus: TUITION_STATUS.PAID, amountDue: 2500000, amountPaid: 2500000 }],
    '2026-12',
    null,
    { studentId: 'HV196', enrolledClasses: [clsLH004], now: nowDec05 }
  );
  assert.equal(decPriorAfterNovPaid.priorUnpaidDebt, 0);

  // 5) Future month not yet at 1st (2027-01 evaluated on 2026-12-05) -> 0 VND (NOT accrued yet!)
  const janFutureSnap = computeStudentBillingSnapshotForMonth({
    studentId: 'HV196',
    targetMonth: '2027-01',
    enrolledClasses: [clsLH004],
    studentBills: [],
    now: nowDec05,
  });
  const janFuturePrior = computePriorUnpaidDebt([], '2027-01', null, {
    studentId: 'HV196',
    enrolledClasses: [clsLH004],
    now: nowDec05,
  });
  assert.equal(janFutureSnap.amountDue, 0);
  assert.equal(janFutureSnap.isFutureUnaccruedPeriod, true);
  assert.equal(janFuturePrior.priorUnpaidDebt, 0);

  // 6) Upcoming class starting later this month (20/12/2026 evaluated on 05/12/2026) -> 0 VND until 20/12/2026
  const upcomingClsEval = evaluateClassAccrualForMonth(
    { id: 'LH099', startDate: '20/12/2026', feePerMonth: 3000000 },
    '2026-12',
    { now: nowDec05 }
  );
  assert.equal(upcomingClsEval.accrualType, 'CLASS_START');
  assert.equal(upcomingClsEval.accrualDate, '2026-12-20');
  assert.equal(upcomingClsEval.isAccrued, false);
  assert.equal(upcomingClsEval.feePerMonth, 0);
});
