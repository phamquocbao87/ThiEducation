export const CONTRACT_TYPES = [
  { value: 'Full-time Native', label: 'Full-time Native (Toàn thời gian)', color: 'blue' },
  { value: 'Part-time Native', label: 'Part-time Native (Bán thời gian)', color: 'cyan' },
  { value: 'Visiting Native', label: 'Visiting Native (Thỉnh giảng)', color: 'orange' },
];

export const PAYROLL_STATUS = {
  DRAFT_AUTO: 'AUTO_COMPUTED',
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  PAID: 'PAID',
};

export const CONTRACT_SOURCE = {
  STORED: 'STORED',
  PROFILE_SYNCED: 'PROFILE_SYNCED',
};

export const PAYROLL_STATUS_LABELS = {
  AUTO_COMPUTED: { text: 'Tạm tính (Realtime)', textEn: 'Auto-Computed', color: 'purple' },
  PENDING: { text: 'Chờ duyệt', textEn: 'Pending Approval', color: 'gold' },
  APPROVED: { text: 'Đã duyệt (Chờ chi)', textEn: 'Approved', color: 'blue' },
  PAID: { text: 'Đã thanh toán', textEn: 'Paid', color: 'green' },
};

