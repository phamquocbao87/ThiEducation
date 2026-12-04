import test from 'node:test';
import assert from 'node:assert/strict';
import { PermissionService } from '../src/core/services/PermissionService.js';
import {
  ADJUSTMENT_SLIP_TYPES,
  PAYROLL_STATUS,
  PAYROLL_AUDIT_ACTIONS,
} from '../src/modules/contracts/models/contracts.model.js';
import { TeacherPayrollService } from '../src/modules/contracts/services/TeacherPayrollService.js';
import { PayrollAggregationService } from '../src/modules/contracts/services/PayrollAggregationService.js';

const academicActor = { id: 'GVU001', name: 'Ms. Academic', role: 'academic' };
const directorActor = { id: 'DIR505', name: 'Mr. Director', role: 'director' };
const accountantActor = { id: 'ACC330', name: 'Ms. Accountant', role: 'accountant' };

test('RBAC: 4-step payroll permissions are strictly separated by role', () => {
  assert.equal(PermissionService.canReviewTeacherPayroll('academic'), true);
  assert.equal(PermissionService.canReviewTeacherPayroll('director'), false);
  assert.equal(PermissionService.canReviewTeacherPayroll('accountant'), false);

  assert.equal(PermissionService.canApprovePayroll('director'), true);
  assert.equal(PermissionService.canApprovePayroll('academic'), false);
  assert.equal(PermissionService.canApprovePayroll('accountant'), false);

  assert.equal(PermissionService.canDisbursePayroll('accountant'), true);
  assert.equal(PermissionService.canDisbursePayroll('director'), false);
  assert.equal(PermissionService.canDisbursePayroll('academic'), false);
});

test('TeacherPayrollService: full 4-step workflow + bonus/deduction audit log + strict state guards', async () => {
  // Prevent Firestore calls in unit test environment by stubbing savePayroll
  const origSave = TeacherPayrollService.savePayroll;
  TeacherPayrollService.savePayroll = async (p) => p;

  try {
    const baseRow = {
      id: 'PAY-GV952-202612',
      teacherId: 'GV952',
      teacherName: 'Teacher Maj',
      contractId: 'HS-GV952',
      month: '2026-12',
      totalSessions: 15,
      ratePerSession: 450000,
      bonus: 0,
      deduction: 0,
      totalSalary: 6750000,
      classBreakdown: [
        { classId: 'LH002', className: 'Class 2', sessionsCount: 7 },
        { classId: 'LH004', className: 'Class 4', sessionsCount: 8 },
      ],
      status: PAYROLL_STATUS.DRAFT_AUTO,
      auditLogs: [],
    };

    // 1. Director cannot approve before Academic reviews
    await assert.rejects(
      () => TeacherPayrollService.approvePayroll([baseRow], baseRow.id, directorActor, baseRow),
      /Giáo vụ rà soát/
    );

    // 2. Adjustment without reason is rejected
    await assert.rejects(
      () =>
        TeacherPayrollService.adjustSalaryWithReason({
          payrollRow: baseRow,
          bonus: 300000,
          deduction: 0,
          reason: ' ',
          actor: academicActor,
        }),
      /lý do/
    );

    // 3. Academic adds multiple Increase (+) and Decrease (-) adjustment slips with reason -> status REVIEWING + audit log
    const slip1 = await TeacherPayrollService.addAdjustmentSlip({
      payrollRow: baseRow,
      type: ADJUSTMENT_SLIP_TYPES.INCREASE,
      amount: 300000,
      reason: 'Thưởng chuyên cần tháng 12',
      actor: academicActor,
    });
    const slip2 = await TeacherPayrollService.addAdjustmentSlip({
      payrollRow: slip1,
      type: ADJUSTMENT_SLIP_TYPES.INCREASE,
      amount: 200000,
      reason: 'Hỗ trợ dạy thay lớp LH002',
      actor: academicActor,
    });
    const slip3 = await TeacherPayrollService.addAdjustmentSlip({
      payrollRow: slip2,
      type: ADJUSTMENT_SLIP_TYPES.DECREASE,
      amount: 100000,
      reason: 'Trừ đi trễ buổi 12/12',
      actor: academicActor,
    });
    assert.equal(slip3.adjustmentSlips.length, 3);
    assert.equal(slip3.bonus, 500000);
    assert.equal(slip3.deduction, 100000);
    assert.equal(slip3.totalSalary, 15 * 450000 + 500000 - 100000);

    // Test removing 1 slip and re-adding so net stays consistent
    const afterRemove = await TeacherPayrollService.removeAdjustmentSlip({
      payrollRow: slip3,
      slipId: slip3.adjustmentSlips[1].id,
      actor: academicActor,
    });
    assert.equal(afterRemove.adjustmentSlips.length, 2);
    assert.equal(afterRemove.bonus, 300000);
    assert.equal(afterRemove.deduction, 100000);

    const adjusted = await TeacherPayrollService.addAdjustmentSlip({
      payrollRow: afterRemove,
      type: ADJUSTMENT_SLIP_TYPES.INCREASE,
      amount: 200000,
      reason: 'Thưởng dạy thay lớp LH002 (lần 2)',
      actor: academicActor,
    });
    assert.equal(adjusted.status, PAYROLL_STATUS.REVIEWING);
    assert.equal(adjusted.bonus, 500000);
    assert.equal(adjusted.deduction, 100000);
    assert.equal(adjusted.totalSalary, 15 * 450000 + 500000 - 100000);
    assert.equal(adjusted.auditLogs.length, 5);
    assert.equal(adjusted.auditLogs[0].action, PAYROLL_AUDIT_ACTIONS.ADJUST_SLIP_ADD);
    assert.equal(adjusted.auditLogs[1].action, PAYROLL_AUDIT_ACTIONS.ADJUST_SLIP_REMOVE);
    assert.equal(adjusted.auditLogs[0].actorName, 'Ms. Academic');

    // 4. Accountant cannot disburse before Director approves
    await assert.rejects(
      () => TeacherPayrollService.disbursePayroll([adjusted], adjusted.id, accountantActor, adjusted),
      /Giám đốc đã phê duyệt/
    );

    // 5. Academic submits review -> PENDING
    const submitted = await TeacherPayrollService.submitAcademicReview({
      payrollRow: adjusted,
      actor: academicActor,
    });
    assert.equal(submitted.status, PAYROLL_STATUS.PENDING);
    assert.equal(submitted.academicReviewedByName, 'Ms. Academic');
    assert.equal(submitted.auditLogs.length, 6);

    // 6. Director approves -> APPROVED
    const { savedTarget: approved } = await TeacherPayrollService.approvePayroll(
      [submitted],
      submitted.id,
      directorActor,
      submitted
    );
    assert.equal(approved.status, PAYROLL_STATUS.APPROVED);
    assert.equal(approved.directorApprovedByName, 'Mr. Director');
    assert.equal(approved.auditLogs.length, 7);

    // 7. Academic cannot add adjustment slip after Director approved
    await assert.rejects(
      () =>
        TeacherPayrollService.addAdjustmentSlip({
          payrollRow: approved,
          type: ADJUSTMENT_SLIP_TYPES.INCREASE,
          amount: 999999,
          reason: 'Cố tình sửa sau duyệt',
          actor: academicActor,
        }),
      /không thể chỉnh sửa/
    );

    // 8. Accountant disburses -> PAID
    const { savedTarget: paid } = await TeacherPayrollService.disbursePayroll(
      [approved],
      approved.id,
      accountantActor,
      approved
    );
    assert.equal(paid.status, PAYROLL_STATUS.PAID);
    assert.equal(paid.disbursedByName, 'Ms. Accountant');
    assert.equal(paid.auditLogs.length, 8);

    // 9. Aggregation preserves auditLogs, adjustmentSlips & workflow metadata
    const aggregated = PayrollAggregationService.buildTeacherPayrolls({
      teachers: [{ id: 'GV952', name: 'Teacher Maj', hourlyRate: 450000 }],
      classes: [],
      evaluations: [],
      contracts: [],
      storedPayrolls: [paid],
      selectedMonth: '2026-12',
    });
    assert.equal(aggregated.length, 1);
    assert.equal(aggregated[0].auditLogs.length, 8);
    assert.equal(aggregated[0].adjustmentSlips.length, 3);
    assert.equal(aggregated[0].academicReviewedByName, 'Ms. Academic');
    assert.equal(aggregated[0].directorApprovedByName, 'Mr. Director');
    assert.equal(aggregated[0].disbursedByName, 'Ms. Accountant');
  } finally {
    TeacherPayrollService.savePayroll = origSave;
  }
});

test('PayrollAggregationService: groupTeacherPayrollsByTeacher groups periods per teacher, keeps active classes & syncs live sessions while REVIEWING', () => {
  const teachers = [
    { id: 'GV952', name: 'Teacher Maj', hourlyRate: 667000 },
    { id: 'GV888', name: 'Teacher Liam', hourlyRate: 500000 },
  ];
  const classes = [
    { id: 'LH002', name: 'Wonders G4 A', teacherId: 'GV952', studentIds: ['HV1', 'HV2'] },
    { id: 'LH004', name: 'Wonders G5 B', teacherId: 'GV952', studentIds: ['HV3'] },
    { id: 'LH009', name: 'Wonders G1 C', teacherId: 'GV888', studentIds: ['HV4'] },
  ];
  const evaluations = [
    // 3 live sessions in 2026-12 for GV952 (stored REVIEWING only had 2 -> must auto-sync to 3!)
    { id: 'EV1', teacherId: 'GV952', classId: 'LH002', date: '2026-12-01' },
    { id: 'EV2', teacherId: 'GV952', classId: 'LH004', date: '2026-12-02' },
    { id: 'EV3', teacherId: 'GV952', classId: 'LH002', date: '2026-12-04' },
    // 2 sessions in 2026-11 for GV952
    { id: 'EV4', teacherId: 'GV952', classId: 'LH002', date: '2026-11-20' },
    { id: 'EV5', teacherId: 'GV952', classId: 'LH004', date: '2026-11-22' },
    // 1 session in 2026-12 for GV888
    { id: 'EV6', teacherId: 'GV888', classId: 'LH009', date: '2026-12-03' },
  ];
  const storedPayrolls = [
    {
      id: 'PAY-GV952-202612',
      teacherId: 'GV952',
      teacherName: 'Teacher Maj',
      month: '2026-12',
      totalSessions: 2,
      ratePerSession: 667000,
      bonus: 200000,
      deduction: 50000,
      totalSalary: 2 * 667000 + 150000,
      status: PAYROLL_STATUS.REVIEWING,
    },
  ];

  const flat = PayrollAggregationService.buildTeacherPayrolls({
    teachers,
    classes,
    evaluations,
    contracts: [],
    storedPayrolls,
    selectedMonth: 'ALL',
  });

  const decMaj = flat.find((r) => r.id === 'PAY-GV952-202612');
  assert.equal(decMaj.totalSessions, 3, 'REVIEWING payroll must pick up newly taught sessions');
  assert.equal(decMaj.totalSalary, 3 * 667000 + 200000 - 50000);

  const grouped = PayrollAggregationService.groupTeacherPayrollsByTeacher({
    payrolls: flat,
    classes,
    teachers,
  });

  assert.equal(grouped.length, 2);
  const majGrp = grouped.find((g) => g.teacherId === 'GV952');
  assert.ok(majGrp);
  assert.equal(majGrp.monthsCount, 2);
  assert.deepEqual(majGrp.monthsList, ['2026-12', '2026-11']);
  assert.deepEqual(
    majGrp.activeClasses.map((c) => c.classId),
    ['LH002', 'LH004']
  );
  assert.equal(majGrp.totalSessions, 5);
  assert.equal(majGrp.statusCounts[PAYROLL_STATUS.REVIEWING], 1);
  assert.equal(majGrp.statusCounts[PAYROLL_STATUS.DRAFT_AUTO], 1);

  // Verify each period expands into separate per-class rows (1 row per class of the teacher)
  const decPeriod = majGrp.monthlyRecords.find((r) => r.month === '2026-12');
  assert.equal(decPeriod.classRows.length, 2, 'Teacher with 2 classes must render 2 separate class rows');
  assert.deepEqual(
    decPeriod.classRows.map((cr) => cr.classId),
    ['LH002', 'LH004']
  );
  assert.equal(decPeriod.classRows[0].sessionsCount, 2);
  assert.equal(decPeriod.classRows[1].sessionsCount, 1);
});

test('TeacherPayrollService & PayrollAggregationService: per-class attendance bonus and deduction slips compute per-class subtotals accurately', async () => {
  const origSave = TeacherPayrollService.savePayroll;
  TeacherPayrollService.savePayroll = async (p) => p;
  try {
    const baseRow = {
      id: 'PAY-GV952-202611',
      teacherId: 'GV952',
      teacherName: 'Teacher Maj',
      contractId: 'HS-GV952',
      month: '2026-11',
      totalSessions: 15,
      ratePerSession: 667000,
      bonus: 0,
      deduction: 0,
      totalSalary: 15 * 667000,
      classBreakdown: [
        { classId: 'LH002', className: 'Wonders G4 A', sessionsCount: 7 },
        { classId: 'LH004', className: 'Wonders G5 B', sessionsCount: 8 },
      ],
      status: PAYROLL_STATUS.DRAFT_AUTO,
      auditLogs: [],
    };

    // Add attendance bonus +300k to LH002
    const afterBonus = await TeacherPayrollService.addAdjustmentSlip({
      payrollRow: baseRow,
      classId: 'LH002',
      className: 'Wonders G4 A',
      type: ADJUSTMENT_SLIP_TYPES.INCREASE,
      amount: 300000,
      reason: 'Thưởng chuyên cần lớp LH002',
      actor: academicActor,
    });

    // Add deduction -100k to LH004
    const afterDeduct = await TeacherPayrollService.addAdjustmentSlip({
      payrollRow: afterBonus,
      classId: 'LH004',
      className: 'Wonders G5 B',
      type: ADJUSTMENT_SLIP_TYPES.DECREASE,
      amount: 100000,
      reason: 'Trừ vào trễ lớp LH004',
      actor: academicActor,
    });

    assert.ok(afterDeduct.auditLogs[0].reason.includes('Lớp LH004'));
    assert.ok(afterDeduct.auditLogs[1].reason.includes('Lớp LH002'));

    const { classRows, generalAdjustments } = PayrollAggregationService.buildClassRowsForPayroll(
      afterDeduct,
      [
        { classId: 'LH002', className: 'Wonders G4 A', studentCount: 12 },
        { classId: 'LH004', className: 'Wonders G5 B', studentCount: 12 },
      ]
    );

    assert.equal(generalAdjustments, null);
    assert.equal(classRows.length, 2);

    const rowLH002 = classRows.find((r) => r.classId === 'LH002');
    const rowLH004 = classRows.find((r) => r.classId === 'LH004');

    assert.equal(rowLH002.classBonus, 300000);
    assert.equal(rowLH002.classDeduction, 0);
    assert.equal(rowLH002.classNetSalary, 7 * 667000 + 300000);

    assert.equal(rowLH004.classBonus, 0);
    assert.equal(rowLH004.classDeduction, 100000);
    assert.equal(rowLH004.classNetSalary, 8 * 667000 - 100000);

    assert.equal(rowLH002.classNetSalary + rowLH004.classNetSalary, afterDeduct.totalSalary);
  } finally {
    TeacherPayrollService.savePayroll = origSave;
  }
});
