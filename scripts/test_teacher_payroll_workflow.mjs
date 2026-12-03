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
