/**
 * Pure Domain Model for Teacher Bilingual Word Contract Generation & Lifecycle (`Rule 01`)
 * Testable directly via `node --test` without browser or Firebase dependencies.
 */

export const DEFAULT_USD_EXCHANGE_RATE = 25000;
export const DEFAULT_SESSION_HOURS = 2;

export const SIG_ANCHOR_PARTY_A = '__SIG_ANCHOR_PARTY_A__';
export const SIG_ANCHOR_PARTY_B = '__SIG_ANCHOR_PARTY_B__';

export const DEFAULT_PARTY_A_LEGAL_INFO = {
  companyNameVi: 'CÔNG TY CỔ PHẦN LAK EDUCATION',
  companyNameEn: 'LAK EDUCATION JOINT STOCK COMPANY',
  taxCode: '0319234683',
  addressVi: '40 đường 6, Phường Phước Long, TP. Hồ Chí Minh, Việt Nam',
  addressEn: '40 Street No. 6, Phuoc Long Ward, Ho Chi Minh City, Vietnam',
  repVi: 'Bà PHẠM THỊ HIẾU THI',
  repEn: 'Ms. PHAM THI HIEU THI',
  repSignName: 'PHẠM THỊ HIẾU THI',
  titleVi: 'Giám đốc',
  titleEn: 'Director',
  email: 'lakvietnam@lakeducation.com',
  phone: '0961557696',
};

export const DEFAULT_OFFICIAL_CONTRACT_TEMPLATE = {
  id: 'TPL_HDDV_LAK_2026_BILINGUAL',
  code: 'HDDV-LAK-2026-BI',
  name: 'Hợp đồng Dịch vụ Giảng dạy Trực tuyến Song ngữ (Luật TNCN 109/2025/QH15)',
  nameEn: 'Bilingual Online Teaching Service Agreement (PIT Law 109/2025/QH15)',
  contractType: 'ALL',
  languageMode: 'VI-EN',
  staticPublicUrl: '/templates/Hop_Dong_Dich_Vu_Giang_Day_Song_Ngu_LAK_Education.template.docx',
  fileName: 'Hop_Dong_Dich_Vu_Giang_Day_Song_Ngu_LAK_Education.template.docx',
  isBuiltInDefault: true,
  isActive: true,
  version: '1.0',
};

export const LAK_CONTRACT_MERGE_TAGS = [
  { tag: 'contract_no', group: 'contract', labelVi: 'Số Hợp đồng (001/2026/HĐDV-LAK)', labelEn: 'Contract No.' },
  { tag: 'sign_day', group: 'contract', labelVi: 'Ngày ký (DD)', labelEn: 'Signing Day (DD)' },
  { tag: 'sign_month', group: 'contract', labelVi: 'Tháng ký (MM)', labelEn: 'Signing Month (MM)' },
  { tag: 'sign_year', group: 'contract', labelVi: 'Năm ký (YYYY)', labelEn: 'Signing Year (YYYY)' },
  { tag: 'sign_date_en', group: 'contract', labelVi: 'Ngày ký tiếng Anh (December 10, 2026)', labelEn: 'Signing Date (English)' },
  { tag: 'party_a_rep_vi', group: 'party_a', labelVi: 'Đại diện Bên A (VI)', labelEn: 'Party A Representative (VI)' },
  { tag: 'party_a_rep_en', group: 'party_a', labelVi: 'Đại diện Bên A (EN)', labelEn: 'Party A Representative (EN)' },
  { tag: 'party_a_rep_sign_name', group: 'party_a', labelVi: 'Tên ký Bên A', labelEn: 'Party A Signatory Name' },
  { tag: 'teacher_full_name', group: 'teacher', labelVi: 'Họ và tên pháp lý Giáo viên', labelEn: 'Teacher Legal Full Name' },
  { tag: 'nationality_vi', group: 'teacher', labelVi: 'Quốc tịch (VI)', labelEn: 'Nationality (VI)' },
  { tag: 'nationality_en', group: 'teacher', labelVi: 'Quốc tịch (EN)', labelEn: 'Nationality (EN)' },
  { tag: 'passport_no', group: 'teacher', labelVi: 'Số Hộ chiếu / Định danh', labelEn: 'Passport / ID No.' },
  { tag: 'passport_issue_date_vi', group: 'teacher', labelVi: 'Ngày cấp Hộ chiếu (VI)', labelEn: 'Passport Issue Date (VI)' },
  { tag: 'passport_issue_date_en', group: 'teacher', labelVi: 'Ngày cấp Hộ chiếu (EN)', labelEn: 'Passport Issue Date (EN)' },
  { tag: 'bir_2303_no_vi', group: 'tax_bank', labelVi: 'Mã BIR Form 2303 (VI)', labelEn: 'BIR Form 2303 No. (VI)' },
  { tag: 'bir_2303_no_en', group: 'tax_bank', labelVi: 'Mã BIR Form 2303 (EN)', labelEn: 'BIR Form 2303 No. (EN)' },
  { tag: 'residential_address', group: 'teacher', labelVi: 'Địa chỉ cư trú nước sở tại', labelEn: 'Residential Address' },
  { tag: 'teaching_certificate', group: 'teacher', labelVi: 'Chứng chỉ giảng dạy (TESOL/TEFL)', labelEn: 'Teaching Certificate' },
  { tag: 'bank_account_holder', group: 'tax_bank', labelVi: 'Chủ tài khoản nhận thù lao', labelEn: 'Bank Account Holder' },
  { tag: 'bank_account_no', group: 'tax_bank', labelVi: 'Số tài khoản ngân hàng', labelEn: 'Bank Account Number' },
  { tag: 'bank_name', group: 'tax_bank', labelVi: 'Tên Ngân hàng', labelEn: 'Bank Name' },
  { tag: 'bank_swift_code', group: 'tax_bank', labelVi: 'Mã SWIFT/BIC', labelEn: 'SWIFT/BIC Code' },
  { tag: 'hourly_rate_vnd', group: 'compensation', labelVi: 'Đơn giá Gross / giờ (VNĐ)', labelEn: 'Hourly Gross Rate (VND)' },
  { tag: 'hourly_rate_usd', group: 'compensation', labelVi: 'Đơn giá tương đương / giờ (USD)', labelEn: 'Equivalent Hourly Rate (USD)' },
  { tag: 'term_months', group: 'contract', labelVi: 'Thời hạn hợp đồng (tháng)', labelEn: 'Contract Term (Months)' },
  { tag: 'teacher_signature_name', group: 'signature', labelVi: 'Họ tên ký Bên B (IN HOA)', labelEn: 'Party B Signatory Name' },
  { tag: 'party_a_signature_slot', group: 'signature', labelVi: 'Vị trí ảnh chữ ký Bên A', labelEn: 'Party A Signature Image Slot' },
  { tag: 'party_b_signature_slot', group: 'signature', labelVi: 'Vị trí ảnh chữ ký Bên B', labelEn: 'Party B Signature Image Slot' },
  { tag: 'party_a_signed_stamp', group: 'signature', labelVi: 'Dấu thời gian ký Bên A', labelEn: 'Party A Signed Timestamp' },
  { tag: 'party_b_signed_stamp', group: 'signature', labelVi: 'Dấu thời gian ký Bên B', labelEn: 'Party B Signed Timestamp' },
];

export const KNOWN_MERGE_TAG_SET = new Set(LAK_CONTRACT_MERGE_TAGS.map((item) => item.tag));

const EN_MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const NATIONALITY_BILINGUAL_MAP = {
  philippines: { vi: 'Philippines', en: 'Philippines' },
  phillippines: { vi: 'Philippines', en: 'Philippines' },
  filipino: { vi: 'Philippines', en: 'Philippines' },
  'việt nam': { vi: 'Việt Nam', en: 'Vietnam' },
  vietnam: { vi: 'Việt Nam', en: 'Vietnam' },
  'hoa kỳ': { vi: 'Hoa Kỳ', en: 'United States' },
  'mỹ (us)': { vi: 'Hoa Kỳ', en: 'United States' },
  'united states': { vi: 'Hoa Kỳ', en: 'United States' },
  'vương quốc anh': { vi: 'Vương Quốc Anh', en: 'United Kingdom' },
  'united kingdom': { vi: 'Vương Quốc Anh', en: 'United Kingdom' },
  'ấn độ': { vi: 'Ấn Độ', en: 'India' },
  india: { vi: 'Ấn Độ', en: 'India' },
  'nhật bản': { vi: 'Nhật Bản', en: 'Japan' },
  japan: { vi: 'Nhật Bản', en: 'Japan' },
  australia: { vi: 'Úc (Australia)', en: 'Australia' },
};

const COUNTRY_ONLY_TOKENS = new Set([
  'philippines', 'phillippines', 'vietnam', 'việt nam', 'united states',
  'united kingdom', 'india', 'japan', 'australia',
]);

/**
 * Loại bỏ ký tự điều khiển XML 1.0 bất hợp lệ (\x00-\x08, \x0B, \x0C, \x0E-\x1F)
 * hay xuất hiện khi copy-paste từ file PDF Hộ chiếu / BIR Form 2303 để không bao giờ gây lỗi Docxtemplater.
 */
export function sanitizeXmlSafeText(val = '') {
  if (val === null || val === undefined) return '';
  return String(val)
    .replace(/\x0B/g, '\n')
    .replace(/[\x00-\x08\x0C\x0E-\x1F]/g, ' ')
    .trim();
}

export function toUpperAsciiName(str = '') {
  if (!str) return '';
  return sanitizeXmlSafeText(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

export function mapNationalityBilingual(rawNationality = '') {
  const clean = sanitizeXmlSafeText(rawNationality)
    .replace(/[\u{1F1E6}-\u{1F1FF}]/gu, '')
    .trim();
  if (!clean || clean.toLowerCase() === 'foreign native') {
    return { vi: 'Philippines', en: 'Philippines' };
  }
  const found = NATIONALITY_BILINGUAL_MAP[clean.toLowerCase()];
  if (found) return found;
  return { vi: clean, en: clean };
}

export function parseFlexibleDateParts(dateInput = '') {
  const raw = String(dateInput || '').trim();
  if (!raw) return null;

  const iso = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) {
    return {
      year: Number(iso[1]),
      month: Number(iso[2]),
      day: Number(iso[3]),
    };
  }
  const dmy = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (dmy) {
    return {
      day: Number(dmy[1]),
      month: Number(dmy[2]),
      year: Number(dmy[3]),
    };
  }
  const ts = Date.parse(raw);
  if (!Number.isNaN(ts)) {
    const d = new Date(ts);
    return {
      year: d.getFullYear(),
      month: d.getMonth() + 1,
      day: d.getDate(),
    };
  }
  return null;
}

export function toIsoYmd(dateInput = '') {
  const parts = parseFlexibleDateParts(dateInput);
  if (!parts) return '';
  const y = String(parts.year).padStart(4, '0');
  const m = String(parts.month).padStart(2, '0');
  const d = String(parts.day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDateViDmy(dateInput = '') {
  const parts = parseFlexibleDateParts(dateInput);
  if (!parts) return '';
  return `${String(parts.day).padStart(2, '0')}/${String(parts.month).padStart(2, '0')}/${parts.year}`;
}

export function formatDateEnLong(dateInput = '') {
  const parts = parseFlexibleDateParts(dateInput);
  if (!parts) return '';
  const monthName = EN_MONTH_NAMES[(parts.month - 1 + 12) % 12] || 'January';
  return `${monthName} ${String(parts.day).padStart(2, '0')}, ${parts.year}`;
}

export function computeContractEndDate(signDateInput, termMonths = 12) {
  const parts = parseFlexibleDateParts(signDateInput);
  if (!parts) return '';
  const months = Math.max(1, Number(termMonths) || 12);
  const dt = new Date(Date.UTC(parts.year, parts.month - 1 + months, parts.day));
  dt.setUTCDate(dt.getUTCDate() - 1);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

export function convertVndToUsd(vndAmount, exchangeRate = DEFAULT_USD_EXCHANGE_RATE) {
  const vnd = Number(vndAmount) || 0;
  const rate = Number(exchangeRate) > 0 ? Number(exchangeRate) : DEFAULT_USD_EXCHANGE_RATE;
  if (vnd <= 0) return 0;
  return Math.round((vnd / rate) * 100) / 100;
}

export function convertUsdToVnd(usdAmount, exchangeRate = DEFAULT_USD_EXCHANGE_RATE) {
  const usd = Number(usdAmount) || 0;
  const rate = Number(exchangeRate) > 0 ? Number(exchangeRate) : DEFAULT_USD_EXCHANGE_RATE;
  if (usd <= 0) return 0;
  return Math.round(usd * rate);
}

export function formatNumberWithCommas(val, maxFractionDigits = 2) {
  const num = Number(val);
  if (Number.isNaN(num)) return '0';
  const isInt = Math.abs(num - Math.round(num)) < 0.001;
  if (isInt) {
    return Math.round(num)
      .toString()
      .replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  const fixed = num.toFixed(maxFractionDigits).replace(/\.?0+$/, '');
  const [intPart, decPart] = fixed.split('.');
  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return decPart ? `${formattedInt}.${decPart}` : formattedInt;
}

export function formatContractSeqNumber(seq = 1, year = 2026) {
  return `${String(Math.max(1, Number(seq) || 1)).padStart(3, '0')}/${year}/HĐDV-LAK`;
}

export function generateNextOfficialContractNo(existingContracts = [], yearInput = null) {
  const year = Number(yearInput) || new Date().getFullYear();
  let maxSeq = 0;
  (existingContracts || []).forEach((c) => {
    if (!c || c.isDeleted || c.status === 'Deleted') return;
    const candidates = [c?.contractNo, c?.id];
    candidates.forEach((str) => {
      if (!str) return;
      const mOfficial = String(str).match(/^(\d{1,5})\/(\d{4})\/HĐDV-LAK$/i);
      if (mOfficial && Number(mOfficial[2]) === year) {
        maxSeq = Math.max(maxSeq, Number(mOfficial[1]));
      }
      const mId = String(str).match(/^HD-(\d{4})-(\d{1,5})$/i);
      if (mId && Number(mId[1]) === year) {
        maxSeq = Math.max(maxSeq, Number(mId[2]));
      }
    });
  });
  return formatContractSeqNumber(maxSeq + 1, year);
}

export function resolveWithholdingTaxRate(hasBir2303, birForm2303No = '', customTaxRate = null) {
  if (customTaxRate !== null && customTaxRate !== undefined && customTaxRate !== '') {
    const num = Number(customTaxRate);
    if (Number.isFinite(num)) {
      return Math.max(0, Math.min(100, Math.round(num * 100) / 100));
    }
  }
  const cleanNo = String(birForm2303No || '').trim();
  const hasValidBir =
    Boolean(hasBir2303) ||
    (Boolean(cleanNo) && !['không có', 'khong co', 'n/a', 'none', '-'].includes(cleanNo.toLowerCase()));
  return hasValidBir ? 5 : 20;
}

/**
 * Chuẩn hóa đơn giá giờ dạy từ `users/{teacherId}`:
 * Trong ERP hiện hữu (`UserDetailPage`), `users.hourlyRate` (VD: 450,000 cho GV830; 667,000 cho GV952)
 * là đơn giá 1 BUỔI DẠY 2 GIỜ (`ratePerSession`). Nếu chưa có `hourlyRateVnd` riêng và `rawUserRate >= 350000`,
 * tự động chia cho `sessionHours` (2h) để ra đúng đơn giá 1 GIỜ (225,000 / 333,500), tránh nhân đôi 200% bảng lương!
 */
export function normalizeHourlyAndSessionRatesFromProfile(
  teacherUser = {},
  previousContract = null,
  sessionHours = DEFAULT_SESSION_HOURS
) {
  const hrs = Number(sessionHours) > 0 ? Number(sessionHours) : DEFAULT_SESSION_HOURS;
  if (Number(previousContract?.hourlyRateVnd) > 0) {
    const hVnd = Number(previousContract.hourlyRateVnd);
    return {
      hourlyRateVnd: hVnd,
      ratePerSession: Number(previousContract.ratePerSession || Math.round(hVnd * hrs)),
    };
  }
  if (Number(teacherUser?.hourlyRateVnd) > 0) {
    const hVnd = Number(teacherUser.hourlyRateVnd);
    return {
      hourlyRateVnd: hVnd,
      ratePerSession: Math.round(hVnd * hrs),
    };
  }
  const rawRate = Number(teacherUser?.hourlyRate || 0);
  if (rawRate >= 350000) {
    const hVnd = Math.round(rawRate / hrs);
    return {
      hourlyRateVnd: hVnd,
      ratePerSession: rawRate,
    };
  }
  const hVnd = rawRate > 0 ? rawRate : 225000;
  return {
    hourlyRateVnd: hVnd,
    ratePerSession: Math.round(hVnd * hrs),
  };
}

/**
 * Tự động đổ dữ liệu từ Hồ sơ Giáo viên (`users/{teacherId}`) & hợp đồng chính thức gần nhất vào Form Giáo vụ
 */
export function prefillContractFormFromTeacher(
  teacherUser = {},
  previousContract = null,
  existingContracts = [],
  nowDateStr = ''
) {
  const todayIso = toIsoYmd(nowDateStr) || new Date().toISOString().slice(0, 10);
  const signParts = parseFlexibleDateParts(todayIso);
  const signYear = signParts?.year || new Date().getFullYear();

  const nat = mapNationalityBilingual(
    teacherUser?.nationality || previousContract?.nationalityVi || 'Philippines'
  );

  const rawStreet = sanitizeXmlSafeText(teacherUser?.address || '');
  const rawCity = sanitizeXmlSafeText(teacherUser?.city || '');
  const isRedundantCity =
    !rawCity ||
    COUNTRY_ONLY_TOKENS.has(rawCity.toLowerCase()) ||
    rawStreet.toLowerCase().includes(rawCity.toLowerCase());
  let joinedAddress = '';
  if (rawStreet) {
    joinedAddress = isRedundantCity ? rawStreet : `${rawStreet}, ${rawCity}`;
  } else if (rawCity && !COUNTRY_ONLY_TOKENS.has(rawCity.toLowerCase())) {
    joinedAddress = rawCity;
  } else {
    joinedAddress = sanitizeXmlSafeText(previousContract?.residentialAddress || '');
  }

  const sessionHours = Number(previousContract?.sessionHours || DEFAULT_SESSION_HOURS);
  const { hourlyRateVnd, ratePerSession } = normalizeHourlyAndSessionRatesFromProfile(
    teacherUser,
    previousContract,
    sessionHours
  );
  const usdExchangeRate = Number(
    previousContract?.usdExchangeRate || DEFAULT_USD_EXCHANGE_RATE
  );
  const hourlyRateUsd = Number(
    previousContract?.hourlyRateUsd || convertVndToUsd(hourlyRateVnd, usdExchangeRate)
  );
  const legalFullName = sanitizeXmlSafeText(
    previousContract?.teacherFullName || teacherUser?.legalFullName || teacherUser?.name || ''
  );

  const rawBirNo = sanitizeXmlSafeText(
    previousContract?.birForm2303No || teacherUser?.birForm2303No || ''
  );
  const hasBir2303 = Boolean(
    previousContract?.hasBir2303 ??
      teacherUser?.hasBir2303 ??
      (rawBirNo && !['không có', 'n/a', 'none'].includes(rawBirNo.toLowerCase()))
  );

  return {
    templateId: previousContract?.templateId || DEFAULT_OFFICIAL_CONTRACT_TEMPLATE.id,
    contractNo: generateNextOfficialContractNo(existingContracts, signYear),
    type: previousContract?.type || 'Full-time Native',
    signDate: todayIso,
    termMonths: Number(previousContract?.termMonths || 12),
    startDate: todayIso,
    endDate: computeContractEndDate(todayIso, Number(previousContract?.termMonths || 12)),
    teacherId: teacherUser?.id || teacherUser?.code || '',
    teacherName: sanitizeXmlSafeText(teacherUser?.name || ''),
    teacherEnglishName: sanitizeXmlSafeText(teacherUser?.englishName || teacherUser?.name || ''),
    teacherEmail: sanitizeXmlSafeText(teacherUser?.email || ''),
    teacherFullName: legalFullName,
    nationalityVi: nat.vi,
    nationalityEn: nat.en,
    passportNo: sanitizeXmlSafeText(
      teacherUser?.idCardNumber || teacherUser?.passportNo || previousContract?.passportNo || ''
    ),
    passportIssueDate: toIsoYmd(
      teacherUser?.passportIssueDate || previousContract?.passportIssueDate || ''
    ),
    hasBir2303,
    birForm2303No: hasBir2303 ? rawBirNo : '',
    withholdingTaxRate: resolveWithholdingTaxRate(hasBir2303, rawBirNo, previousContract?.withholdingTaxRate),
    residentialAddress: joinedAddress,
    teachingCertificate: sanitizeXmlSafeText(
      teacherUser?.certificate || previousContract?.teachingCertificate || 'TESOL 120h'
    ),
    bankAccountHolder: sanitizeXmlSafeText(
      teacherUser?.bankAccountHolder ||
        previousContract?.bankAccountHolder ||
        toUpperAsciiName(legalFullName)
    ),
    bankAccountNo: sanitizeXmlSafeText(
      teacherUser?.bankAccountNo || previousContract?.bankAccountNo || ''
    ),
    bankName: sanitizeXmlSafeText(teacherUser?.bankName || previousContract?.bankName || ''),
    bankSwiftCode: sanitizeXmlSafeText(
      teacherUser?.bankSwiftCode || previousContract?.bankSwiftCode || ''
    ).toUpperCase(),
    hourlyRateVnd,
    usdExchangeRate,
    hourlyRateUsd,
    sessionHours,
    ratePerSession,
    minSessionsPerMonth: Number(previousContract?.minSessionsPerMonth || 24),
    partyARepVi: DEFAULT_PARTY_A_LEGAL_INFO.repVi,
    partyARepEn: DEFAULT_PARTY_A_LEGAL_INFO.repEn,
    partyARepSignName: DEFAULT_PARTY_A_LEGAL_INFO.repSignName,
    customMergeValues: { ...(previousContract?.customMergeValues || {}) },
    syncBackToTeacherProfile: true,
  };
}

/**
 * Kiểm tra đầy đủ điều kiện pháp lý trước khi Giáo vụ bấm Gửi Giám đốc duyệt (`PENDING_DIRECTOR`)
 */
export function validateContractForDirectorSubmission(
  values = {},
  isEnglish = false,
  existingContracts = [],
  editingContractId = ''
) {
  const errors = [];
  const req = (field, labelVi, labelEn) => {
    if (!sanitizeXmlSafeText(values?.[field] ?? '')) {
      errors.push(isEnglish ? `Missing ${labelEn}` : `Thiếu ${labelVi}`);
    }
  };

  req('teacherId', 'Giáo viên', 'Teacher');
  req('contractNo', 'Số Hợp đồng', 'Contract Number');
  req('signDate', 'Ngày ký hợp đồng', 'Signing Date');
  req('teacherFullName', 'Họ và tên pháp lý trên Hộ chiếu', 'Legal Full Name');
  req('nationalityVi', 'Quốc tịch', 'Nationality');
  req('passportNo', 'Số Hộ chiếu', 'Passport Number');
  req('passportIssueDate', 'Ngày cấp Hộ chiếu', 'Passport Issue Date');
  req('residentialAddress', 'Địa chỉ cư trú', 'Residential Address');
  req('teachingCertificate', 'Chứng chỉ giảng dạy (TESOL/TEFL)', 'Teaching Certificate');
  req('bankAccountHolder', 'Chủ tài khoản ngân hàng', 'Bank Account Holder');
  req('bankAccountNo', 'Số tài khoản ngân hàng', 'Bank Account Number');
  req('bankName', 'Tên Ngân hàng', 'Bank Name');
  req('bankSwiftCode', 'Mã SWIFT/BIC', 'SWIFT/BIC Code');

  const cleanNo = sanitizeXmlSafeText(values?.contractNo || '').toUpperCase();
  if (cleanNo && Array.isArray(existingContracts)) {
    const dup = existingContracts.find(
      (c) =>
        !c?.isDeleted &&
        c?.status !== 'Deleted' &&
        c?.id !== editingContractId &&
        String(c?.contractNo || '').trim().toUpperCase() === cleanNo
    );
    if (dup) {
      errors.push(
        isEnglish
          ? `Contract No. ${values.contractNo} already exists`
          : `Số hợp đồng ${values.contractNo} đã tồn tại trên hệ thống`
      );
    }
  }

  const hVnd = Number(values?.hourlyRateVnd || 0);
  const hUsd = Number(values?.hourlyRateUsd || 0);
  const fx = Number(values?.usdExchangeRate || DEFAULT_USD_EXCHANGE_RATE);

  if (!(hVnd > 0)) {
    errors.push(
      isEnglish
        ? 'Hourly Gross Rate (VND) must be greater than 0'
        : 'Đơn giá thù lao theo giờ (VNĐ) phải lớn hơn 0'
    );
  }
  if (!(hUsd > 0)) {
    errors.push(
      isEnglish
        ? 'Equivalent Hourly Rate (USD) must be greater than 0'
        : 'Đơn giá tương đương (USD) phải lớn hơn 0'
    );
  }
  if (hVnd > 0 && hUsd > 0 && fx > 0) {
    const impliedVnd = hUsd * fx;
    const maxDiff = Math.max(12500, hVnd * 0.1);
    if (Math.abs(hVnd - impliedVnd) > maxDiff) {
      errors.push(
        isEnglish
          ? `VND rate (${formatNumberWithCommas(hVnd, 0)}) and USD rate (${hUsd} USD @ ${formatNumberWithCommas(fx, 0)}) do not match`
          : `Đơn giá VNĐ (${formatNumberWithCommas(hVnd, 0)}) và đơn giá USD (${hUsd} USD theo tỷ giá ${formatNumberWithCommas(fx, 0)}) đang lệch nhau`
      );
    }
  }

  if (Boolean(values?.hasBir2303) && !sanitizeXmlSafeText(values?.birForm2303No || '')) {
    errors.push(
      isEnglish
        ? 'Please enter BIR Form 2303 Registration Number (or switch to No BIR 2303 - 20% PIT)'
        : 'Vui lòng nhập mã số BIR Form 2303 (hoặc chuyển sang Không có BIR Form 2303 - Thuế 20%)'
    );
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export function formatSignedTimestampLabel(isoTimestamp, signerRoleLabel = '') {
  if (!isoTimestamp) return '';
  const d = new Date(isoTimestamp);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  const dmyHm = `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return signerRoleLabel
    ? `Digitally Signed (${signerRoleLabel}): ${dmyHm}`
    : `Digitally Signed: ${dmyHm}`;
}

/**
 * Dựng object dữ liệu trộn vào file Word Song Ngữ (`docxtemplater`) — đã làm sạch ký tự điều khiển XML 1.0
 */
export function buildBilingualContractMergeContext(contract = {}) {
  const signDateSource = contract.signDate || contract.startDate || new Date().toISOString().slice(0, 10);
  const signParts = parseFlexibleDateParts(signDateSource) || {
    day: 1,
    month: 1,
    year: new Date().getFullYear(),
  };

  const nat = mapNationalityBilingual(contract.nationalityVi || contract.nationality || 'Philippines');
  const nationalityVi = sanitizeXmlSafeText(contract.nationalityVi || nat.vi);
  const nationalityEn = sanitizeXmlSafeText(contract.nationalityEn || nat.en);

  const rawBir = sanitizeXmlSafeText(contract.birForm2303No || '');
  const hasBir = Boolean(contract.hasBir2303) && Boolean(rawBir);

  const hourlyVnd = Number(
    contract.hourlyRateVnd || (Number(contract.ratePerSession || 450000) / DEFAULT_SESSION_HOURS)
  );
  const usdRate = Number(contract.usdExchangeRate || DEFAULT_USD_EXCHANGE_RATE);
  const hourlyUsd = Number(
    contract.hourlyRateUsd || convertVndToUsd(hourlyVnd, usdRate)
  );

  const legalFullName = sanitizeXmlSafeText(contract.teacherFullName || contract.teacherName || '');
  const signUpperName = sanitizeXmlSafeText(
    contract.teacherSignatureName || toUpperAsciiName(legalFullName)
  );

  const hasDirectorSig = Boolean(contract.directorSignatureDataUrl);
  const hasTeacherSig = Boolean(contract.teacherSignatureDataUrl);

  const baseContext = {
    contract_no: sanitizeXmlSafeText(contract.contractNo || contract.id || ''),
    sign_day: String(signParts.day).padStart(2, '0'),
    sign_month: String(signParts.month).padStart(2, '0'),
    sign_year: String(signParts.year),
    sign_date_en: formatDateEnLong(signDateSource),
    party_a_rep_vi: sanitizeXmlSafeText(contract.partyARepVi || DEFAULT_PARTY_A_LEGAL_INFO.repVi),
    party_a_rep_en: sanitizeXmlSafeText(contract.partyARepEn || DEFAULT_PARTY_A_LEGAL_INFO.repEn),
    party_a_rep_sign_name: sanitizeXmlSafeText(
      contract.partyARepSignName || DEFAULT_PARTY_A_LEGAL_INFO.repSignName
    ),
    teacher_full_name: legalFullName,
    nationality_vi: nationalityVi,
    nationality_en: nationalityEn,
    passport_no: sanitizeXmlSafeText(contract.passportNo || ''),
    passport_issue_date_vi: formatDateViDmy(contract.passportIssueDate) || '—',
    passport_issue_date_en: formatDateEnLong(contract.passportIssueDate) || '—',
    bir_2303_no_vi: hasBir ? rawBir : 'Không có',
    bir_2303_no_en: hasBir ? rawBir : 'N/A',
    withholding_tax_rate: String(resolveWithholdingTaxRate(hasBir, rawBir, contract.withholdingTaxRate)),
    net_payout_rate: String(Math.max(0, 100 - resolveWithholdingTaxRate(hasBir, rawBir, contract.withholdingTaxRate))),
    residential_address: sanitizeXmlSafeText(contract.residentialAddress || ''),
    teaching_certificate: sanitizeXmlSafeText(contract.teachingCertificate || 'TESOL'),
    bank_account_holder: sanitizeXmlSafeText(contract.bankAccountHolder || signUpperName),
    bank_account_no: sanitizeXmlSafeText(contract.bankAccountNo || ''),
    bank_name: sanitizeXmlSafeText(contract.bankName || ''),
    bank_swift_code: sanitizeXmlSafeText(contract.bankSwiftCode || '').toUpperCase(),
    hourly_rate_vnd: formatNumberWithCommas(hourlyVnd, 0),
    hourly_rate_usd: formatNumberWithCommas(hourlyUsd, 2),
    term_months: String(Number(contract.termMonths || 12)),
    teacher_signature_name: signUpperName,
    party_a_signature_slot: hasDirectorSig ? SIG_ANCHOR_PARTY_A : '',
    party_b_signature_slot: hasTeacherSig ? SIG_ANCHOR_PARTY_B : '',
    party_a_signed_stamp: hasDirectorSig
      ? formatSignedTimestampLabel(contract.directorSignedAt, 'Party A')
      : '',
    party_b_signed_stamp: hasTeacherSig
      ? formatSignedTimestampLabel(contract.teacherSignedAt || contract.fullySignedAt, 'Party B')
      : '',
  };

  if (contract.customMergeValues && typeof contract.customMergeValues === 'object') {
    Object.entries(contract.customMergeValues).forEach(([k, v]) => {
      const cleanKey = String(k || '').trim();
      if (cleanKey && !(cleanKey in baseContext)) {
        baseContext[cleanKey] = sanitizeXmlSafeText(v);
      }
    });
  }

  return baseContext;
}

/**
 * Quét danh sách biến `{{...}}` từ chuỗi XML văn bản Word (hỗ trợ cả `<w:txbxContent><w:p>` lồng nhau)
 */
export function extractPlaceholdersFromXmlText(xmlText = '') {
  const rawXml = String(xmlText || '');
  // Chia đoạn theo mỗi thẻ đóng </w:p> để không bị kẹt khi có <w:txbxContent><w:p> lồng nhau
  const rawSegments = rawXml.split(/<\/w:p>/g);
  const paragraphs = [];

  rawSegments.forEach((seg) => {
    const tMatches = seg.match(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g) || [];
    const plain = tMatches
      .map((tTag) => tTag.replace(/^<w:t(?:\s[^>]*)?>/, '').replace(/<\/w:t>$/, ''))
      .join('');
    if (plain) paragraphs.push(plain);
  });

  const combinedText = paragraphs.length > 0 ? paragraphs.join('\n') : rawXml;
  const foundTags = new Set();
  const syntaxErrors = [];

  const validTagRegex = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;
  let m;
  while ((m = validTagRegex.exec(combinedText)) !== null) {
    foundTags.add(m[1]);
  }

  paragraphs.forEach((line, idx) => {
    const stripped = line.replace(/\{\{\s*[a-zA-Z0-9_]+\s*\}\}/g, '');
    if (stripped.includes('{{') || stripped.includes('}}')) {
      syntaxErrors.push(`Paragraph #${idx + 1}: Mismatched braces near "${line.slice(0, 70)}"`);
    }
  });

  const placeholders = Array.from(foundTags);
  const knownTags = placeholders.filter((t) => KNOWN_MERGE_TAG_SET.has(t));
  const customTags = placeholders.filter((t) => !KNOWN_MERGE_TAG_SET.has(t));

  return {
    valid: syntaxErrors.length === 0,
    placeholders,
    knownTags,
    customTags,
    syntaxErrors,
  };
}

/**
 * Chuỗi chuẩn hóa bất biến phục vụ băm SHA-256 & kiểm tra chống TOCTOU khi ký 2 bên
 */
export function buildCanonicalContractIntegrityString(contract = {}) {
  const customSrc =
    contract.customMergeValues && typeof contract.customMergeValues === 'object'
      ? contract.customMergeValues
      : {};
  const sortedCustom = {};
  Object.keys(customSrc)
    .sort()
    .forEach((k) => {
      sortedCustom[k] = String(customSrc[k] ?? '');
    });

  const ordered = {
    id: contract.id || '',
    templateId: contract.templateId || DEFAULT_OFFICIAL_CONTRACT_TEMPLATE.id,
    contractNo: contract.contractNo || '',
    teacherId: contract.teacherId || '',
    teacherFullName: contract.teacherFullName || '',
    passportNo: contract.passportNo || '',
    passportIssueDate: contract.passportIssueDate || '',
    hasBir2303: Boolean(contract.hasBir2303),
    birForm2303No: contract.birForm2303No || '',
    withholdingTaxRate:
      contract.withholdingTaxRate !== undefined && contract.withholdingTaxRate !== null
        ? Number(contract.withholdingTaxRate)
        : 20,
    residentialAddress: contract.residentialAddress || '',
    bankAccountHolder: contract.bankAccountHolder || '',
    bankAccountNo: contract.bankAccountNo || '',
    bankName: contract.bankName || '',
    bankSwiftCode: contract.bankSwiftCode || '',
    hourlyRateVnd: Number(contract.hourlyRateVnd || 0),
    hourlyRateUsd: Number(contract.hourlyRateUsd || 0),
    ratePerSession: Number(contract.ratePerSession || 0),
    signDate: contract.signDate || '',
    termMonths: Number(contract.termMonths || 12),
    customMergeValues: sortedCustom,
    directorSignedBy: contract.directorSignedBy || '',
    directorSignedAt: contract.directorSignedAt || '',
  };
  return JSON.stringify(ordered);
}
