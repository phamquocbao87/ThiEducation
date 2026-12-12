export const CONTRACT_TYPES = [
  {
    value: 'Full-time Native',
    label: 'Full-time Native (Toàn thời gian)',
    labelEn: 'Full-time Native',
    color: 'blue',
  },
  {
    value: 'Part-time Native',
    label: 'Part-time Native (Bán thời gian)',
    labelEn: 'Part-time Native',
    color: 'cyan',
  },
  {
    value: 'Visiting Native',
    label: 'Visiting Native (Thỉnh giảng)',
    labelEn: 'Visiting Native',
    color: 'orange',
  },
];

export const CONTRACT_LIFECYCLE_STATUS = {
  DRAFT: 'DRAFT',
  PENDING_DIRECTOR: 'PENDING_DIRECTOR',
  RETURNED: 'RETURNED',
  DIRECTOR_SIGNED: 'DIRECTOR_SIGNED',
  FULLY_SIGNED: 'FULLY_SIGNED',
  LEGACY_ACTIVE: 'Active',
};

export const CONTRACT_LIFECYCLE_LABELS = {
  DRAFT: {
    textVi: 'Bản nháp (Giáo vụ đang soạn)',
    textEn: 'Draft (Academic Editing)',
    color: 'default',
  },
  PENDING_DIRECTOR: {
    textVi: 'Chờ Giám đốc review & ký',
    textEn: 'Pending Director Review & Sign',
    color: 'gold',
  },
  RETURNED: {
    textVi: 'Giám đốc trả về chỉnh sửa',
    textEn: 'Returned for Revision',
    color: 'volcano',
  },
  DIRECTOR_SIGNED: {
    textVi: 'GĐ đã duyệt ký • Chờ GV ký',
    textEn: 'Director Signed • Awaiting Teacher',
    color: 'processing',
  },
  FULLY_SIGNED: {
    textVi: 'Đã ký 2 bên (Khóa bất biến)',
    textEn: 'Fully Signed (Immutable)',
    color: 'success',
  },
  Active: {
    textVi: 'Đang hiệu lực',
    textEn: 'Active',
    color: 'green',
  },
};

export const CONTRACT_AUDIT_ACTIONS = {
  CREATE_DRAFT: 'CREATE_DRAFT',
  UPDATE_DRAFT: 'UPDATE_DRAFT',
  SUBMIT_TO_DIRECTOR: 'SUBMIT_TO_DIRECTOR',
  DIRECTOR_RETURN: 'DIRECTOR_RETURN',
  DIRECTOR_APPROVE_SIGN: 'DIRECTOR_APPROVE_SIGN',
  TEACHER_COUNTER_SIGN: 'TEACHER_COUNTER_SIGN',
  EXPORT_DOCX: 'EXPORT_DOCX',
};

export const isImmutableSignedContract = (contract) => {
  return String(contract?.status || '') === CONTRACT_LIFECYCLE_STATUS.FULLY_SIGNED;
};

export const isTeacherVisibleContractStatus = (status) => {
  return [
    CONTRACT_LIFECYCLE_STATUS.DIRECTOR_SIGNED,
    CONTRACT_LIFECYCLE_STATUS.FULLY_SIGNED,
    CONTRACT_LIFECYCLE_STATUS.LEGACY_ACTIVE,
  ].includes(String(status || ''));
};

export const isAcademicEditableContractStatus = (status) => {
  return [
    '',
    CONTRACT_LIFECYCLE_STATUS.DRAFT,
    CONTRACT_LIFECYCLE_STATUS.RETURNED,
  ].includes(String(status || ''));
};

export const PHILIPPINE_COMMON_BANKS = [
  { bankName: 'BDO Unibank, Inc.', swiftCode: 'BNORPHMM' },
  { bankName: 'Bank of the Philippine Islands (BPI)', swiftCode: 'BOPIPHMM' },
  { bankName: 'Metropolitan Bank & Trust Co. (Metrobank)', swiftCode: 'MBTCPHMM' },
  { bankName: 'UnionBank of the Philippines', swiftCode: 'UBPHPHMM' },
  { bankName: 'Land Bank of the Philippines', swiftCode: 'TLBPPHMM' },
  { bankName: 'Philippine National Bank (PNB)', swiftCode: 'PNBMPHMM' },
  { bankName: 'Security Bank Corporation', swiftCode: 'SETCPHMM' },
  { bankName: 'Rizal Commercial Banking Corp. (RCBC)', swiftCode: 'RCBCPHMM' },
  { bankName: 'EastWest Banking Corporation', swiftCode: 'EWBCPHMM' },
  { bankName: 'China Banking Corporation (Chinabank)', swiftCode: 'CHBKPHMM' },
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
