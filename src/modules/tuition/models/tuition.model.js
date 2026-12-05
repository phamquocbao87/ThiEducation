/**
 * Domain Model, Constants & Pure Calculation Engine for Student Tuition, Adjustments, Top-Ups & VietQR
 * Spec: docs/specs/ft_20261205_student_tuition_and_topup_system.spec.md (FT-20261205-01)
 */

export const TUITION_STATUS = {
  PAID: 'PAID',
  PARTIAL: 'PARTIAL',
  PENDING_VERIFICATION: 'PENDING_VERIFICATION',
  UNPAID: 'UNPAID',
  OVERDUE: 'OVERDUE',
};

export const ADJUSTMENT_TYPES = {
  DISCOUNT: 'DISCOUNT', // Giảm học phí (-)
  SURCHARGE: 'SURCHARGE', // Phụ thu / Tăng (+)
};

export const ADJUSTMENT_MODES = {
  AMOUNT: 'AMOUNT', // Số tiền cố định VNĐ
  PERCENT: 'PERCENT', // Phần trăm %
};

export const TOPUP_CATEGORIES = {
  DIGITAL_ACCOUNT: 'DIGITAL_ACCOUNT',
  TEXTBOOK: 'TEXTBOOK',
  EXAM_FEE: 'EXAM_FEE',
  OTHER: 'OTHER',
};

export const TOPUP_REQUEST_STATUS = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
};

export const VIETQR_BANKS = [
  { bankId: 'VCB', shortName: 'Vietcombank', fullName: 'Ngân hàng TMCP Ngoại thương Việt Nam' },
  { bankId: 'MB', shortName: 'MBBank', fullName: 'Ngân hàng TMCP Quân Đội' },
  { bankId: 'TCB', shortName: 'Techcombank', fullName: 'Ngân hàng TMCP Kỹ thương Việt Nam' },
  { bankId: 'ACB', shortName: 'ACB', fullName: 'Ngân hàng TMCP Á Châu' },
  { bankId: 'BIDV', shortName: 'BIDV', fullName: 'Ngân hàng TMCP Đầu tư và Phát triển VN' },
  { bankId: 'ICB', shortName: 'VietinBank', fullName: 'Ngân hàng TMCP Công Thương Việt Nam' },
  { bankId: 'VPB', shortName: 'VPBank', fullName: 'Ngân hàng TMCP Việt Nam Thịnh Vượng' },
  { bankId: 'TPB', shortName: 'TPBank', fullName: 'Ngân hàng TMCP Tiên Phong' },
  { bankId: 'STB', shortName: 'Sacombank', fullName: 'Ngân hàng TMCP Sài Gòn Thương Tín' },
];

export const DEFAULT_BANK_CONFIG = {
  id: 'BANK_CONFIG',
  bankId: 'VCB',
  bankShortName: 'Vietcombank',
  accountNo: '1029384756',
  accountName: 'LAK EDUCATION',
  transferPrefix: 'LAK',
  paymentGuideVi: 'Quét mã VietQR để tự điền đúng số tiền & nội dung, sau đó tải ảnh biên lai lên bên dưới.',
  paymentGuideEn: 'Scan the VietQR code to auto-fill exact amount & memo, then upload your transfer receipt below.',
};

export const DEFAULT_TOPUP_CATALOG = [
  {
    id: 'TOP_IXL_12M',
    code: 'IXL-12M',
    titleVi: 'Tài khoản IXL Learning (12 tháng)',
    titleEn: 'IXL Learning Account (12 Months)',
    category: TOPUP_CATEGORIES.DIGITAL_ACCOUNT,
    unitPrice: 450000,
    unitLabelVi: '1 năm',
    unitLabelEn: '1 year',
    descriptionVi: 'Tài khoản cá nhân luyện Toán, Tiếng Anh ELA & Giáo trình McGraw-Hill Wonders không giới hạn.',
    descriptionEn: 'Personal adaptive practice account for Math, ELA & McGraw-Hill Wonders skill plans.',
    isActive: true,
    sortOrder: 1,
  },
  {
    id: 'TOP_IXL_6M',
    code: 'IXL-6M',
    titleVi: 'Tài khoản IXL Learning (6 tháng)',
    titleEn: 'IXL Learning Account (6 Months)',
    category: TOPUP_CATEGORIES.DIGITAL_ACCOUNT,
    unitPrice: 280000,
    unitLabelVi: '6 tháng',
    unitLabelEn: '6 months',
    descriptionVi: 'Gói tài khoản IXL Learning luyện tập 1 học kỳ 6 tháng.',
    descriptionEn: '6-month semester access to IXL Learning adaptive skills.',
    isActive: true,
    sortOrder: 2,
  },
  {
    id: 'TOP_RAZKIDS_12M',
    code: 'RAZKIDS-12M',
    titleVi: 'Tài khoản Raz-Kids / Kids A-Z (12 tháng)',
    titleEn: 'Raz-Kids / Kids A-Z eBook Account (12 Months)',
    category: TOPUP_CATEGORIES.DIGITAL_ACCOUNT,
    unitPrice: 350000,
    unitLabelVi: '1 năm',
    unitLabelEn: '1 year',
    descriptionVi: 'Kho sách điện tử phân cấp có giọng đọc bản xứ và câu hỏi đọc hiểu.',
    descriptionEn: 'Interactive leveled eBooks with native audio & reading comprehension quizzes.',
    isActive: true,
    sortOrder: 3,
  },
  {
    id: 'TOP_WONDERS_BOOK',
    code: 'BOOK-WONDERS',
    titleVi: 'Bộ sách in McGraw-Hill Wonders (Companion + Practice)',
    titleEn: 'McGraw-Hill Wonders Printed Book Set',
    category: TOPUP_CATEGORIES.TEXTBOOK,
    unitPrice: 380000,
    unitLabelVi: '1 bộ',
    unitLabelEn: '1 set',
    descriptionVi: 'Trọn bộ Reading/Writing Companion & Practice Book in màu theo cấp lớp.',
    descriptionEn: 'Full-color printed Reading/Writing Companion & Practice Book for student grade level.',
    isActive: true,
    sortOrder: 4,
  },
  {
    id: 'TOP_MOCK_EXAM',
    code: 'EXAM-CAM',
    titleVi: 'Lệ phí thi thử chuẩn Cambridge / IELTS định kỳ',
    titleEn: 'Cambridge / IELTS Diagnostic Mock Exam Fee',
    category: TOPUP_CATEGORIES.EXAM_FEE,
    unitPrice: 250000,
    unitLabelVi: '1 đợt thi',
    unitLabelEn: '1 exam',
    descriptionVi: 'Đánh giá toàn diện 4 kỹ năng Listening, Speaking, Reading, Writing cùng GV bản xứ.',
    descriptionEn: '4-skill diagnostic assessment graded by Native English Teachers.',
    isActive: true,
    sortOrder: 5,
  },
];

export const TUITION_STATUS_OPTIONS = [
  { value: 'ALL', label: 'Tất cả trạng thái' },
  { value: 'UNPAID', label: 'Chưa đóng' },
  { value: 'PENDING_VERIFICATION', label: 'Chờ duyệt Bill CK' },
  { value: 'PARTIAL', label: 'Đóng một phần' },
  { value: 'OVERDUE', label: 'Quá hạn' },
  { value: 'PAID', label: 'Đã đóng đủ' },
];

export const TUITION_STATUS_LABELS = {
  PAID: { text: 'ĐÃ ĐÓNG ĐỦ', color: 'green' },
  PARTIAL: { text: 'ĐÓNG 1 PHẦN', color: 'gold' },
  PENDING_VERIFICATION: { text: 'CHỜ DUYỆT BILL', color: 'processing' },
  UNPAID: { text: 'CHƯA ĐÓNG', color: 'orange' },
  OVERDUE: { text: 'QUÁ HẠN', color: 'red' },
};

export const getTuitionStatusMeta = (status, isEnglish = false) => {
  switch (status) {
    case TUITION_STATUS.PAID:
      return {
        text: isEnglish ? 'PAID IN FULL' : 'ĐÃ ĐÓNG ĐỦ',
        color: 'success',
        badgeColor: '#16a34a',
      };
    case TUITION_STATUS.PARTIAL:
      return {
        text: isEnglish ? 'PARTIALLY PAID' : 'ĐÓNG 1 PHẦN',
        color: 'gold',
        badgeColor: '#d97706',
      };
    case TUITION_STATUS.PENDING_VERIFICATION:
      return {
        text: isEnglish ? 'PENDING REVIEW' : 'CHỜ DUYỆT BILL',
        color: 'processing',
        badgeColor: '#0284c7',
      };
    case TUITION_STATUS.OVERDUE:
      return {
        text: isEnglish ? 'OVERDUE' : 'QUÁ HẠN',
        color: 'error',
        badgeColor: '#dc2626',
      };
    case 'NOT_DUE_YET':
      return {
        text: isEnglish ? 'NOT DUE YET' : 'CHƯA TỚI KỲ TÍNH NỢ',
        color: 'default',
        badgeColor: '#64748b',
      };
    case TUITION_STATUS.UNPAID:
    default:
      return {
        text: isEnglish ? 'UNPAID' : 'CHƯA ĐÓNG',
        color: 'warning',
        badgeColor: '#ea580c',
      };
  }
};

export const getTuitionStatusOptions = (isEnglish = false) => [
  { value: 'ALL', label: isEnglish ? 'All Statuses' : 'Tất cả trạng thái' },
  { value: TUITION_STATUS.UNPAID, label: isEnglish ? 'Unpaid' : 'Chưa đóng' },
  { value: TUITION_STATUS.PENDING_VERIFICATION, label: isEnglish ? 'Pending Review' : 'Chờ duyệt Bill CK' },
  { value: TUITION_STATUS.PARTIAL, label: isEnglish ? 'Partially Paid' : 'Đóng một phần' },
  { value: TUITION_STATUS.OVERDUE, label: isEnglish ? 'Overdue' : 'Quá hạn' },
  { value: TUITION_STATUS.PAID, label: isEnglish ? 'Paid in Full' : 'Đã đóng đủ' },
];

export const getTopUpCategoryMeta = (category, isEnglish = false) => {
  switch (category) {
    case TOPUP_CATEGORIES.DIGITAL_ACCOUNT:
      return {
        icon: '💻',
        color: 'purple',
        label: isEnglish ? 'Digital Account (IXL / App)' : 'Tài khoản học tập (IXL / App)',
      };
    case TOPUP_CATEGORIES.TEXTBOOK:
      return {
        icon: '📚',
        color: 'blue',
        label: isEnglish ? 'Textbooks & Kits' : 'Sách & Học liệu',
      };
    case TOPUP_CATEGORIES.EXAM_FEE:
      return {
        icon: '🏅',
        color: 'cyan',
        label: isEnglish ? 'Mock Exam / Certificate' : 'Thi thử & Chứng chỉ',
      };
    default:
      return {
        icon: '🛒',
        color: 'default',
        label: isEnglish ? 'Other Add-on' : 'Khoản thu khác',
      };
  }
};

export const getCurrentBillingMonth = (now = new Date()) => {
  const dt = now instanceof Date ? now : new Date(now);
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  return `${yyyy}-${mm}`;
};

export const getTodayYmd = (now = new Date()) => {
  const dt = now instanceof Date ? now : new Date(now);
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return {
    year: yyyy,
    month: dt.getMonth() + 1,
    day: dt.getDate(),
    ym: `${yyyy}-${mm}`,
    ymd: `${yyyy}-${mm}-${dd}`,
  };
};

export const normalizeBillingMonth = (rawMonth) => {
  if (!rawMonth) return '';
  const text = String(rawMonth).trim();
  const ymdMatch = text.match(/^(\d{4})-(\d{1,2})(?:-\d{1,2})?$/);
  if (ymdMatch) {
    return `${ymdMatch[1]}-${String(Number(ymdMatch[2])).padStart(2, '0')}`;
  }
  const myMatch = text.match(/^(\d{1,2})\/(\d{4})$/);
  if (myMatch) {
    return `${myMatch[2]}-${String(Number(myMatch[1])).padStart(2, '0')}`;
  }
  const dmyMatch = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dmyMatch) {
    return `${dmyMatch[3]}-${String(Number(dmyMatch[2])).padStart(2, '0')}`;
  }
  return '';
};

export const parseFlexibleDateToYmd = (rawDate) => {
  if (!rawDate) return null;
  if (rawDate instanceof Date && !Number.isNaN(rawDate.getTime())) {
    return getTodayYmd(rawDate);
  }
  const text = String(rawDate).trim();
  const dmy = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dmy) {
    const dd = Number(dmy[1]);
    const mm = Number(dmy[2]);
    const yyyy = Number(dmy[3]);
    if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) {
      return {
        year: yyyy,
        month: mm,
        day: dd,
        ym: `${yyyy}-${String(mm).padStart(2, '0')}`,
        ymd: `${yyyy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`,
      };
    }
  }
  const ymd = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (ymd) {
    const yyyy = Number(ymd[1]);
    const mm = Number(ymd[2]);
    const dd = Number(ymd[3]);
    if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) {
      return {
        year: yyyy,
        month: mm,
        day: dd,
        ym: `${yyyy}-${String(mm).padStart(2, '0')}`,
        ymd: `${yyyy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`,
      };
    }
  }
  return null;
};

export const enumerateMonthsInclusive = (startYm, endYm, maxMonths = 36) => {
  const cleanStart = normalizeBillingMonth(startYm);
  const cleanEnd = normalizeBillingMonth(endYm);
  if (!cleanStart || !cleanEnd || cleanStart > cleanEnd) return [];
  const [sy, sm] = cleanStart.split('-').map(Number);
  const [ey, em] = cleanEnd.split('-').map(Number);
  const totalDiff = (ey - sy) * 12 + (em - sm);
  const safeSpan = Math.min(totalDiff, maxMonths);
  const startOffset = Math.max(0, totalDiff - safeSpan);
  const list = [];
  for (let i = startOffset; i <= totalDiff; i += 1) {
    const dt = new Date(sy, sm - 1 + i, 1);
    list.push(`${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`);
  }
  return list;
};

export const buildRecentMonthOptions = (
  selectedMonth = getCurrentBillingMonth(),
  isEnglish = false,
  now = new Date()
) => {
  const currentYm = getCurrentBillingMonth(now);
  const [yStr, mStr] = currentYm.split('-');
  const baseYear = Number(yStr) || new Date().getFullYear();
  const baseMonth = (Number(mStr) || 1) - 1;
  const seen = new Set();
  const options = [];
  const pushYm = (ym) => {
    const clean = normalizeBillingMonth(ym);
    if (!clean || seen.has(clean)) return;
    seen.add(clean);
    const [yy, mm] = clean.split('-');
    const isFuture = clean > currentYm;
    const label = isEnglish
      ? `Period ${mm}/${yy}${isFuture ? ' (Upcoming)' : ''}`
      : `Kỳ tháng ${mm}/${yy}${isFuture ? ' (Chưa tới hạn)' : ''}`;
    options.push({ value: clean, label });
  };

  for (let offset = -4; offset <= 2; offset += 1) {
    const dt = new Date(baseYear, baseMonth + offset, 1);
    pushYm(`${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`);
  }
  pushYm(selectedMonth);
  return options.sort((a, b) => a.value.localeCompare(b.value));
};

export const buildStandardBillId = (studentId, month = getCurrentBillingMonth()) => {
  const cleanSid = String(studentId || 'UNKNOWN').trim().toUpperCase();
  const cleanMonth = String(month || getCurrentBillingMonth()).trim();
  return `TUI_${cleanSid}_${cleanMonth}`;
};

/**
 * Làm sạch đệ quy mọi giá trị undefined trước khi lưu Firestore
 */
export const sanitizeFirestorePayload = (val) => {
  if (val === undefined) return null;
  if (val === null || typeof val !== 'object') return val;
  if (Array.isArray(val)) return val.map(sanitizeFirestorePayload);
  const out = {};
  for (const [k, v] of Object.entries(val)) {
    if (v !== undefined) {
      out[k] = sanitizeFirestorePayload(v);
    }
  }
  return out;
};

/**
 * Tính giá trị tuyệt đối VNĐ của 1 phiếu điều chỉnh học phí (`AMOUNT` hoặc `PERCENT`)
 */
export const computeAdjustmentSlipAmount = (slip = {}, baseFeeForTarget = 0) => {
  const raw = Math.max(0, Number(slip.rawValue ?? slip.computedAmount) || 0);
  if (slip.mode === ADJUSTMENT_MODES.PERCENT) {
    const pct = Math.min(100, raw);
    return Math.round((Math.max(0, Number(baseFeeForTarget) || 0) * pct) / 100);
  }
  return Math.round(raw);
};

/**
 * Tính toán thuần túy toàn bộ các chỉ số tài chính của 1 kỳ học phí Học viên
 */
export const calculateBillTotals = ({
  classFeeItems = [],
  legacyBaseFee = 0,
  adjustmentSlips = [],
  topupItems = [],
  amountPaid = 0,
  existingStatus = TUITION_STATUS.UNPAID,
  paymentEvidences = [],
  forcePaid = false,
  forceUnpaid = false,
} = {}) => {
  const validClasses = Array.isArray(classFeeItems) ? classFeeItems : [];
  const classFeeTotal =
    validClasses.length > 0
      ? validClasses.reduce((sum, item) => sum + (Math.max(0, Number(item?.feePerMonth) || 0)), 0)
      : Math.max(0, Number(legacyBaseFee) || 0);

  const normalizedSlips = (Array.isArray(adjustmentSlips) ? adjustmentSlips : []).map((s) => {
    const targetClass = validClasses.find((c) => String(c.classId) === String(s.classId));
    const baseRef = targetClass ? Number(targetClass.feePerMonth) || 0 : classFeeTotal;
    const computedAmount = computeAdjustmentSlipAmount(s, baseRef);
    return {
      ...s,
      type: s.type === ADJUSTMENT_TYPES.SURCHARGE ? ADJUSTMENT_TYPES.SURCHARGE : ADJUSTMENT_TYPES.DISCOUNT,
      mode: s.mode === ADJUSTMENT_MODES.PERCENT ? ADJUSTMENT_MODES.PERCENT : ADJUSTMENT_MODES.AMOUNT,
      rawValue: Math.max(0, Number(s.rawValue ?? computedAmount) || 0),
      computedAmount,
    };
  });

  const adjustmentNetTotal = normalizedSlips.reduce(
    (sum, s) => sum + (s.type === ADJUSTMENT_TYPES.SURCHARGE ? s.computedAmount : -s.computedAmount),
    0
  );

  const normalizedTopups = (Array.isArray(topupItems) ? topupItems : []).map((t) => {
    const unitPrice = Math.max(0, Number(t.unitPrice) || 0);
    const quantity = Math.max(1, Number(t.quantity) || 1);
    const discount = Math.max(0, Number(t.discount) || 0);
    const subtotal = Math.max(0, unitPrice * quantity - discount);
    return {
      ...t,
      unitPrice,
      quantity,
      discount,
      subtotal,
    };
  });

  const topupTotal = normalizedTopups.reduce((sum, t) => sum + t.subtotal, 0);
  const amountDue = Math.max(0, classFeeTotal + adjustmentNetTotal + topupTotal);

  let resolvedPaid = Math.max(0, Number(amountPaid) || 0);
  if (forcePaid) {
    resolvedPaid = amountDue;
  } else if (forceUnpaid) {
    resolvedPaid = 0;
  } else if (existingStatus === TUITION_STATUS.PAID && resolvedPaid === 0 && amountDue > 0) {
    // Tương thích ngược với các bản ghi cũ chỉ lưu tuitionStatus === 'PAID' mà chưa có amountPaid
    resolvedPaid = amountDue;
  }

  const remainingAmount = Math.max(0, amountDue - resolvedPaid);

  let tuitionStatus = existingStatus || TUITION_STATUS.UNPAID;
  if (forceUnpaid) {
    tuitionStatus = TUITION_STATUS.UNPAID;
  } else if (forcePaid || (amountDue > 0 && resolvedPaid >= amountDue) || (amountDue === 0 && existingStatus === TUITION_STATUS.PAID)) {
    tuitionStatus = TUITION_STATUS.PAID;
  } else if (resolvedPaid > 0 && resolvedPaid < amountDue) {
    tuitionStatus = TUITION_STATUS.PARTIAL;
  } else if (existingStatus === TUITION_STATUS.PENDING_VERIFICATION) {
    tuitionStatus = TUITION_STATUS.PENDING_VERIFICATION;
  } else if (existingStatus === TUITION_STATUS.OVERDUE) {
    tuitionStatus = TUITION_STATUS.OVERDUE;
  } else {
    tuitionStatus = TUITION_STATUS.UNPAID;
  }

  return {
    classFeeItems: validClasses,
    adjustmentSlips: normalizedSlips,
    topupItems: normalizedTopups,
    classFeeTotal,
    adjustmentNetTotal,
    topupTotal,
    amountDue,
    amountPaid: resolvedPaid,
    remainingAmount,
    evidenceCount: Array.isArray(paymentEvidences) ? paymentEvidences.length : 0,
    tuitionStatus,
  };
};

/**
 * Tạo nội dung chuyển khoản chuẩn và ảnh mã QR chuẩn Napas VietQR
 */
export const resolveEffectiveClassMonthlyFee = (cls, courses = []) => {
  const directFee = Number(cls?.feePerMonth);
  if (Number.isFinite(directFee) && directFee > 0) {
    return directFee;
  }
  const matchedCourse = Array.isArray(courses)
    ? courses.find((c) => c && String(c.id) === String(cls?.courseId))
    : null;
  const courseFee = Number(matchedCourse?.feePerMonth);
  if (Number.isFinite(courseFee) && courseFee > 0) {
    return courseFee;
  }
  return 2500000;
};

/**
 * Đánh giá phát sinh công nợ học phí của 1 Lớp học tại kỳ `targetMonth` theo quy tắc bất biến:
 * 1) Trước tháng khai giảng lớp (`targetMonth < classStart.ym`) hoặc sau tháng kết thúc lớp (`targetMonth > classEnd.ym`): KHÔNG phát sinh (`isActiveInMonth = false`, `0 đ`).
 * 2) Tháng đầu tiên mở lớp (`targetMonth === classStart.ym`): Mốc tính nợ là **Ngày Đầu Lớp Học (`startDate`)**.
 * 3) Các tháng dương lịch tiếp theo khi lớp còn hoạt động (`targetMonth > classStart.ym`): Mốc tính nợ là **Ngày 01 Đầu Hàng Tháng (`YYYY-MM-01`)**.
 * 4) Nếu ngày hiện tại (`now`) chưa bước qua mốc `accrualDate` (VD xem trước tháng tương lai chưa tới ngày `01`): `isAccrued = false`, `feePerMonth = 0 đ` (chưa tính nợ).
 */
export const evaluateClassAccrualForMonth = (
  cls,
  targetMonth,
  { courses = [], now = new Date(), studentId = null } = {}
) => {
  const cleanMonth = normalizeBillingMonth(targetMonth) || getCurrentBillingMonth(now);
  const today = getTodayYmd(now);
  const studentJoinRaw =
    studentId && cls?.studentJoinedDates
      ? cls.studentJoinedDates[studentId] || cls.studentJoinedDates[String(studentId).toUpperCase()]
      : null;
  const startObj = parseFlexibleDateToYmd(studentJoinRaw || cls?.startDate);
  const endObj = parseFlexibleDateToYmd(cls?.endDate);
  const scheduledFee = resolveEffectiveClassMonthlyFee(cls, courses);

  if (startObj && cleanMonth < startObj.ym) {
    return {
      isActiveInMonth: false,
      isAccrued: false,
      accrualType: 'BEFORE_CLASS_START',
      accrualDate: startObj.ymd,
      scheduledFee,
      feePerMonth: 0,
    };
  }

  if (endObj && cleanMonth > endObj.ym) {
    return {
      isActiveInMonth: false,
      isAccrued: false,
      accrualType: 'AFTER_CLASS_END',
      accrualDate: endObj.ymd,
      scheduledFee,
      feePerMonth: 0,
    };
  }

  const isClassStartMonth = Boolean(startObj && cleanMonth === startObj.ym);
  const accrualType = isClassStartMonth ? 'CLASS_START' : 'MONTH_START';
  const accrualDate = isClassStartMonth ? startObj.ymd : `${cleanMonth}-01`;
  const isAccrued = today.ymd >= accrualDate;

  return {
    isActiveInMonth: true,
    isAccrued,
    accrualType,
    accrualDate,
    scheduledFee,
    feePerMonth: isAccrued ? scheduledFee : 0,
  };
};

/**
 * Tính toán snapshot công nợ 1 kỳ `targetMonth` cho 1 học viên (kết hợp lớp đang học + bản ghi Firestore nếu có)
 */
export const computeStudentBillingSnapshotForMonth = ({
  studentId,
  targetMonth,
  enrolledClasses = [],
  courses = [],
  studentBills = [],
  now = new Date(),
} = {}) => {
  const cleanMonth = normalizeBillingMonth(targetMonth) || getCurrentBillingMonth(now);
  const today = getTodayYmd(now);
  const bills = Array.isArray(studentBills) ? studentBills.filter((b) => b && !b.isDeleted) : [];

  const exactBill =
    bills.find((b) => normalizeBillingMonth(b.month) === cleanMonth) ||
    (cleanMonth === today.ym ? bills.find((b) => !b.month) : null) ||
    null;

  const liveClassFeeItems = [];
  (Array.isArray(enrolledClasses) ? enrolledClasses : []).forEach((cls) => {
    const evalRes = evaluateClassAccrualForMonth(cls, cleanMonth, {
      courses,
      now,
      studentId,
    });
    if (!evalRes.isActiveInMonth) return;
    liveClassFeeItems.push({
      classId: cls.id,
      className: cls.name || cls.id,
      courseId: cls.courseId || '',
      courseLevel: cls.courseLevel || '',
      schedule: cls.schedule || '',
      startDate: cls.startDate || '',
      billingDueDay: Number(cls.billingDueDay) || 1,
      feeNote: cls.feeNote || '',
      scheduledFee: evalRes.scheduledFee,
      feePerMonth: evalRes.feePerMonth,
      isAccrued: evalRes.isAccrued,
      accrualType: evalRes.accrualType,
      accrualDate: evalRes.accrualDate,
    });
  });

  const effectiveClassItems =
    enrolledClasses.length > 0
      ? liveClassFeeItems
      : Array.isArray(exactBill?.classFeeItems)
      ? exactBill.classFeeItems
      : [];

  const legacyBaseFee =
    enrolledClasses.length === 0 && effectiveClassItems.length === 0
      ? Number(exactBill?.amountDue) || 0
      : 0;

  const totals = calculateBillTotals({
    classFeeItems: effectiveClassItems,
    legacyBaseFee,
    adjustmentSlips: exactBill?.adjustmentSlips || [],
    topupItems: exactBill?.topupItems || [],
    amountPaid: exactBill?.amountPaid ?? 0,
    existingStatus: exactBill?.tuitionStatus || TUITION_STATUS.UNPAID,
    paymentEvidences: exactBill?.paymentEvidences || [],
  });

  const classStartItem = effectiveClassItems.find((c) => c.accrualType === 'CLASS_START');
  const dueDay = Number(effectiveClassItems[0]?.billingDueDay) || Number(exactBill?.billingDueDay) || 1;
  const defaultMilestoneDate = classStartItem
    ? classStartItem.accrualDate
    : `${cleanMonth}-${String(dueDay).padStart(2, '0')}`;
  const dueDate = exactBill?.dueDate || defaultMilestoneDate;
  const primaryAccrualType = classStartItem ? 'CLASS_START' : 'MONTH_START';

  const isFutureUnaccruedPeriod =
    cleanMonth > today.ym ||
    (effectiveClassItems.length > 0 &&
      effectiveClassItems.every((c) => c.isAccrued === false) &&
      totals.amountDue === 0);

  return {
    billId: exactBill?.id || buildStandardBillId(studentId, cleanMonth),
    exactBill,
    isPersisted: Boolean(exactBill?.id),
    month: cleanMonth,
    dueDate,
    billingDueDay: dueDay,
    primaryAccrualType,
    isFutureUnaccruedPeriod,
    ...totals,
  };
};

/**
 * Tự động phát sinh & cộng dồn lũy kế mọi kỳ nợ đã tới hạn trước `activeMonth`
 * (từ tháng Đầu lớp học `startDate` đến ngày `01` Đầu tháng hiện tại), kể cả khi chưa tạo bản ghi Firestore.
 */
export const computePriorUnpaidDebt = (
  studentBills = [],
  activeMonth = '',
  exactBillId = null,
  { studentId = '', enrolledClasses = [], courses = [], now = new Date() } = {}
) => {
  const cleanActive = normalizeBillingMonth(activeMonth) || getCurrentBillingMonth(now);
  const today = getTodayYmd(now);
  if (cleanActive > today.ym) {
    return { priorUnpaidDebt: 0, otherUnpaidPeriods: [] };
  }
  const bills = Array.isArray(studentBills) ? studentBills.filter((b) => b && !b.isDeleted) : [];

  // Nếu không truyền `enrolledClasses` (chế độ đơn thuần dựa trên danh sách hóa đơn lịch sử):
  if (!Array.isArray(enrolledClasses) || enrolledClasses.length === 0) {
    let priorUnpaidDebt = 0;
    const otherUnpaidPeriods = [];
    bills.forEach((ob) => {
      if (exactBillId && ob.id === exactBillId) return;
      const obMonth = normalizeBillingMonth(ob.month) || ob.month || '';
      if (obMonth === cleanActive) return;
      if (obMonth && (obMonth > cleanActive || obMonth > today.ym)) return;
      if (ob.tuitionStatus === TUITION_STATUS.PAID) return;
      const obDue = Math.max(0, Number(ob.amountDue) || 0);
      const obPaid = Math.max(0, Number(ob.amountPaid) || 0);
      const obRem =
        ob.remainingAmount !== undefined
          ? Math.max(0, Number(ob.remainingAmount) || 0)
          : Math.max(0, obDue - obPaid);
      if (obRem > 0) {
        priorUnpaidDebt += obRem;
        otherUnpaidPeriods.push({
          id: ob.id,
          month: obMonth || 'Kỳ trước',
          dueDate: ob.dueDate || `${obMonth}-01`,
          accrualType: 'MONTH_START',
          remainingAmount: obRem,
        });
      }
    });
    return { priorUnpaidDebt, otherUnpaidPeriods };
  }

  // Xác định kỳ tháng sớm nhất của học viên (từ `startDate` các lớp đang tham gia hoặc hóa đơn cũ nhất)
  const candidateStartYms = [];
  enrolledClasses.forEach((cls) => {
    const joinRaw =
      studentId && cls?.studentJoinedDates
        ? cls.studentJoinedDates[studentId] || cls.studentJoinedDates[String(studentId).toUpperCase()]
        : null;
    const parsed = parseFlexibleDateToYmd(joinRaw || cls?.startDate);
    if (parsed?.ym) {
      candidateStartYms.push(parsed.ym);
    } else {
      candidateStartYms.push(today.ym);
    }
  });
  bills.forEach((b) => {
    const bm = normalizeBillingMonth(b.month);
    if (bm) candidateStartYms.push(bm);
  });

  if (candidateStartYms.length === 0) {
    return { priorUnpaidDebt: 0, otherUnpaidPeriods: [] };
  }

  candidateStartYms.sort();
  const earliestYm = candidateStartYms[0];

  // Tháng trần để tính nợ kỳ trước: vừa phải `< cleanActive`, vừa phải `<= today.ym` (chỉ tính các tháng đã tới hạn)
  const [ay, am] = cleanActive.split('-').map(Number);
  const prevOfActiveDt = new Date(ay, am - 2, 1);
  const prevOfActiveYm = `${prevOfActiveDt.getFullYear()}-${String(
    prevOfActiveDt.getMonth() + 1
  ).padStart(2, '0')}`;
  const upperPriorYm = prevOfActiveYm < today.ym ? prevOfActiveYm : today.ym;

  const monthsToCheck = enumerateMonthsInclusive(earliestYm, upperPriorYm);
  let priorUnpaidDebt = 0;
  const otherUnpaidPeriods = [];

  monthsToCheck.forEach((m) => {
    const snap = computeStudentBillingSnapshotForMonth({
      studentId,
      targetMonth: m,
      enrolledClasses,
      courses,
      studentBills: bills,
      now,
    });
    if (snap.tuitionStatus === TUITION_STATUS.PAID) return;
    if (snap.remainingAmount > 0) {
      priorUnpaidDebt += snap.remainingAmount;
      otherUnpaidPeriods.push({
        id: snap.billId,
        month: m,
        dueDate: snap.dueDate,
        accrualType: snap.primaryAccrualType,
        amountDue: snap.amountDue,
        amountPaid: snap.amountPaid,
        remainingAmount: snap.remainingAmount,
        isPersisted: snap.isPersisted,
      });
    }
  });

  return { priorUnpaidDebt, otherUnpaidPeriods };
};

export const buildTransferMemo = (bankConfig = DEFAULT_BANK_CONFIG, { studentId = '', month = '' } = {}) => {
  const prefix = String(bankConfig?.transferPrefix || 'LAK').trim().toUpperCase();
  const cleanSid = String(studentId || '').trim().toUpperCase();
  const cleanMonth = String(month || '').replace('-', '');
  return [prefix, cleanSid, cleanMonth].filter(Boolean).join(' ');
};

export const buildVietQrImageUrl = (
  bankConfig = DEFAULT_BANK_CONFIG,
  { amount = 0, studentId = '', month = '' } = {}
) => {
  const bankId = String(bankConfig?.bankId || '').trim();
  const accountNo = String(bankConfig?.accountNo || '').trim();
  if (!bankId || !accountNo) return '';

  const safeAmount = Math.max(0, Math.round(Number(amount) || 0));
  const memo = buildTransferMemo(bankConfig, { studentId, month });
  const accountName = String(bankConfig?.accountName || 'LAK EDUCATION').trim();

  const params = new URLSearchParams();
  if (safeAmount > 0) params.set('amount', String(safeAmount));
  if (memo) params.set('addInfo', memo);
  if (accountName) params.set('accountName', accountName);

  return `https://img.vietqr.io/image/${encodeURIComponent(bankId)}-${encodeURIComponent(accountNo)}-compact2.png?${params.toString()}`;
};
