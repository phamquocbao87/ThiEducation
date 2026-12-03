export const CONTRACT_TYPES = [
  { value: 'Full-time Native', label: 'Full-time Native (Toàn thời gian)', color: 'blue' },
  { value: 'Part-time Native', label: 'Part-time Native (Bán thời gian)', color: 'cyan' },
  { value: 'Visiting Native', label: 'Visiting Native (Thỉnh giảng)', color: 'orange' },
];

export const PAYROLL_STATUS = {
  DRAFT_AUTO: 'AUTO_COMPUTED',
  REVIEWING: 'REVIEWING',
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  PAID: 'PAID',
};

export const PAYROLL_AUDIT_ACTIONS = {
  ADJUST_SALARY: 'ADJUST_SALARY',
  ADJUST_SLIP_ADD: 'ADJUST_SLIP_ADD',
  ADJUST_SLIP_REMOVE: 'ADJUST_SLIP_REMOVE',
  ACADEMIC_REVIEW_SUBMIT: 'ACADEMIC_REVIEW_SUBMIT',
  DIRECTOR_APPROVE: 'DIRECTOR_APPROVE',
  DIRECTOR_RETURN: 'DIRECTOR_RETURN',
  ACCOUNTANT_DISBURSE: 'ACCOUNTANT_DISBURSE',
};

export const ADJUSTMENT_SLIP_TYPES = {
  INCREASE: 'INCREASE',
  DECREASE: 'DECREASE',
};

export const CONTRACT_SOURCE = {
  STORED: 'STORED',
  PROFILE_SYNCED: 'PROFILE_SYNCED',
};

export const PAYROLL_STATUS_LABELS = {
  AUTO_COMPUTED: {
    text: 'Tạm tính (Chưa GV rà soát)',
    textEn: 'Auto-Computed (Unreviewed)',
    color: 'purple',
  },
  REVIEWING: {
    text: 'Giáo vụ đang rà soát',
    textEn: 'Academic Reviewing',
    color: 'cyan',
  },
  PENDING: {
    text: 'GV đã rà soát • Chờ GĐ duyệt',
    textEn: 'Reviewed • Pending Director',
    color: 'gold',
  },
  APPROVED: {
    text: 'GĐ đã duyệt • Chờ KT chi',
    textEn: 'Director Approved • Pending Payment',
    color: 'blue',
  },
  PAID: {
    text: 'KT đã chốt chi lương',
    textEn: 'Paid by Accountant',
    color: 'green',
  },
};

