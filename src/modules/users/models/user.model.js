/**
 * Domain Models, Schema & Enums for Users & RBAC Module — LAK EDUCATION (lakeducation.com)
 */

export const USER_ROLES = {
  ADMIN: 'admin',
  DIRECTOR: 'director',
  ACADEMIC: 'academic',
  TEACHER: 'teacher',
  LESSON_PLANNER: 'lesson_planner',
  ACCOUNTANT: 'accountant',
  STUDENT: 'student',
};

export const USER_STATUS = {
  ACTIVE: 'active',
  DISABLED: 'disabled',
  DELETED: 'deleted',
  PENDING: 'pending',
};

export const AUDIT_ACTIONS = {
  CREATE_USER: 'CREATE_USER',
  ACTIVATE_USER: 'ACTIVATE_USER',
  DISABLE_USER: 'DISABLE_USER',
  UPDATE_USER: 'UPDATE_USER',
  DELETE_USER: 'DELETE_USER',
  LOGIN_SUCCESS: 'LOGIN_SUCCESS',
  LOGIN_REJECTED: 'LOGIN_REJECTED',
};

export const ROLE_LABELS = {
  vi: {
    admin: 'IT Quản Trị Hệ Thống (System Admin)',
    director: 'Giám Đốc Điều Hành (Director)',
    academic: 'Giáo Vụ Đào Tạo (Academic)',
    teacher: 'Giáo Viên (Teacher)',
    lesson_planner: 'Chuyên Viên Soạn Giáo Án',
    accountant: 'Kế Toán Tài Chính (Accountant)',
    student: 'Học Viên (Student)',
  },
  en: {
    admin: 'IT System Administrator',
    director: 'Executive Director',
    academic: 'Academic Coordinator',
    teacher: 'Teacher',
    lesson_planner: 'Lesson Planner',
    accountant: 'Finance & Accountant',
    student: 'Student / Learner',
  },
};

export const ROLE_COLORS = {
  admin: 'red',
  director: 'purple',
  academic: 'cyan',
  teacher: 'blue',
  lesson_planner: 'geekblue',
  accountant: 'gold',
  student: 'green',
};

export const STATUS_LABELS = {
  vi: {
    active: 'Đang Hoạt Động',
    disabled: 'Đã Khóa / Vô Hiệu',
    deleted: 'Đã Xóa (Lưu trữ)',
    pending: 'Chờ Kích Hoạt',
  },
  en: {
    active: 'Active',
    disabled: 'Disabled',
    deleted: 'Deleted (Archived)',
    pending: 'Pending',
  },
};

/**
 * Kiểm tra xem một địa chỉ email có phải là tài khoản Gmail hay không
 */
export const isGmailAddress = (email) => {
  if (!email) return false;
  const clean = String(email).trim().toLowerCase();
  return clean.endsWith('@gmail.com') || clean.endsWith('@googlemail.com');
};

/**
 * Tự động phân loại phương thức đăng nhập theo chuẩn hệ thống:
 * - Email là Gmail: Hỗ trợ cả 2 phương thức ['google', 'password']
 * - Email công vụ / Non-Gmail: CHỈ hỗ trợ mật khẩu ['password']
 */
export const resolveAuthProvidersByEmail = (email) => {
  if (!email) return ['password'];
  return isGmailAddress(email) ? ['google', 'password'] : ['password'];
};

/**
 * Chuẩn hóa số điện thoại đồng nhất 100% giữa Frontend & Backend:
 * - Loại bỏ khoảng trắng, dấu chấm, gạch ngang, ngoặc đơn
 * - Tự động quy đổi đầu số Việt Nam `+84...`, `84...`, `0084...` về `0...`
 *   (VD: "+84 914 555 167", "84-914-555-167", "0914.555.167" -> "0914555167")
 * - Giữ nguyên mã quốc gia cho đầu số quốc tế khác (VD: Philippines +63...)
 */
export const normalizePhoneNumber = (phone) => {
  if (!phone) return '';
  const digits = String(phone).trim().replace(/\D+/g, '');
  if (!digits) return '';
  if (digits.startsWith('0084') && digits.length >= 12 && digits.length <= 14) {
    return `0${digits.slice(4)}`;
  }
  if (digits.startsWith('84') && digits.length >= 10 && digits.length <= 12) {
    return `0${digits.slice(2)}`;
  }
  return digits;
};

/**
 * Chuẩn hóa Họ tên học viên về chữ thường ASCII không dấu, gom khoảng trắng thừa
 * để so sánh chống tạo đúp cùng 1 học viên (VD: "  Nguyễn Văn Khôi Nguyên " === "nguyen van khoi nguyen")
 */
export const normalizeComparableStudentName = (name) => {
  if (!name) return '';
  let text = String(name).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  text = text.replace(/đ/g, 'd').replace(/Đ/g, 'D');
  return text.toLowerCase().replace(/\s+/g, ' ').trim();
};

/**
 * Chuẩn hóa Ngày sinh về DD/MM/YYYY để so khớp chính xác (VD: "2013-09-21", "21-9-2013" -> "21/09/2013")
 */
export const normalizeComparableDateOfBirth = (dob) => {
  if (!dob) return '';
  const raw = String(dob).trim();
  if (!raw) return '';
  const isoMatch = raw.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (isoMatch) {
    return `${isoMatch[3].padStart(2, '0')}/${isoMatch[2].padStart(2, '0')}/${isoMatch[1]}`;
  }
  const dmyMatch = raw.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (dmyMatch) {
    return `${dmyMatch[1].padStart(2, '0')}/${dmyMatch[2].padStart(2, '0')}/${dmyMatch[3]}`;
  }
  return raw;
};

/**
 * Kiểm tra hồ sơ người dùng có đang ở trạng thái Hoạt động hợp lệ (không bị xóa mềm / khóa)
 */
export const isActiveUserProfile = (u) => {
  if (!u || u.isDeleted || u.isMock) return false;
  const st = String(u.status || USER_STATUS.ACTIVE).trim().toLowerCase();
  return st === USER_STATUS.ACTIVE;
};

/**
 * Lọc phòng thủ danh sách hồ sơ đăng nhập / chuyển đổi: chỉ giữ các hồ sơ Active và khử trùng lặp mã ID
 */
export const filterActiveLoginProfiles = (profiles = []) => {
  if (!Array.isArray(profiles)) return [];
  const seen = new Set();
  const activeList = [];
  for (const p of profiles) {
    if (!isActiveUserProfile(p)) continue;
    const key = String(p.id || p.code || p.firestoreDocId || '').trim().toUpperCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    activeList.push(p);
  }
  return activeList;
};

const SENSITIVE_AUDIT_KEYS = new Set([
  'password',
  'newpassword',
  'oldpassword',
  'confirmpassword',
  'rawpasswordforprovision',
  'ixlpassword',
]);

/**
 * Che mật khẩu & thông tin xác thực nhạy cảm trước khi lưu vào user_audit_logs
 */
export const redactSensitiveAuditData = (obj) => {
  if (obj === null || obj === undefined) return null;
  if (typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(redactSensitiveAuditData);

  const clean = {};
  for (const [key, val] of Object.entries(obj)) {
    if (val === undefined) continue;
    if (SENSITIVE_AUDIT_KEYS.has(String(key).toLowerCase())) {
      clean[key] = val ? '[REDACTED]' : '';
    } else {
      clean[key] = typeof val === 'object' && val !== null ? redactSensitiveAuditData(val) : val;
    }
  }
  return clean;
};

/**
 * Phân loại toàn diện các trường hợp trùng lặp khi Tạo / Cập nhật Học viên & Người dùng (BG-20261216-02):
 * 1. Cùng SĐT chính + Trùng Họ tên học viên (không phân biệt dấu/hoa thường) -> exactSameChildOnSamePhone (CHẶN CỨNG)
 * 2. Cùng SĐT chính + Khác Họ tên học viên -> siblingsOnSamePhone (CHO PHÉP anh/chị/em cùng gia đình + dùng chung Email phụ huynh)
 * 3. Khác SĐT chính + Trùng cả Họ tên LẪN Ngày sinh -> sameNameAndDobDifferentPhone (CẢNH BÁO VÀNG yêu cầu xác nhận)
 * 4. Trùng Email với Cán bộ/GV hoặc Học viên khác gia đình (khác SĐT chính) -> emailConflictUser (CHẶN CỨNG)
 */
export const classifyStudentDuplicateCandidates = ({
  name = '',
  email = '',
  phoneNumber = '',
  dateOfBirth = '',
  targetRole = USER_ROLES.STUDENT,
  existingUsers = [],
  excludeUserId = null,
} = {}) => {
  const cleanEmail = email ? String(email).trim().toLowerCase() : '';
  const cleanPhone = normalizePhoneNumber(phoneNumber);
  const comparableName = normalizeComparableStudentName(name);
  const comparableDob = normalizeComparableDateOfBirth(dateOfBirth);
  const exclude = excludeUserId ? String(excludeUserId).trim().toUpperCase() : null;
  const targetIsStudent = String(targetRole || '').trim().toLowerCase() === USER_ROLES.STUDENT;

  let exactSameChildOnSamePhone = null;
  let emailConflictUser = null;
  const siblingsOnSamePhone = [];
  const sameNameAndDobDifferentPhone = [];

  for (const u of existingUsers || []) {
    if (!u || u.isDeleted || u.isMock) continue;
    const uStatus = String(u.status || USER_STATUS.ACTIVE).trim().toLowerCase();
    if (uStatus === USER_STATUS.DELETED) continue;

    const uId = String(u.id || u.code || u.firestoreDocId || '').trim().toUpperCase();
    if (exclude && uId === exclude) continue;

    const existingIsStudent = String(u.role || '').trim().toLowerCase() === USER_ROLES.STUDENT;
    const existingPhone = normalizePhoneNumber(u.phoneNumber);
    const existingName = normalizeComparableStudentName(u.name);
    const existingDob = normalizeComparableDateOfBirth(u.dateOfBirth);
    const existingEmail = u.email ? String(u.email).trim().toLowerCase() : '';

    const isSamePrimaryPhone = Boolean(cleanPhone && existingPhone && cleanPhone === existingPhone);
    const isSameComparableName = Boolean(comparableName && existingName && comparableName === existingName);

    if (targetIsStudent && existingIsStudent) {
      if (isSamePrimaryPhone && isSameComparableName) {
        if (!exactSameChildOnSamePhone) exactSameChildOnSamePhone = u;
      } else if (isSamePrimaryPhone) {
        siblingsOnSamePhone.push(u);
      } else if (isSameComparableName && comparableDob && existingDob && comparableDob === existingDob) {
        sameNameAndDobDifferentPhone.push(u);
      }
    }

    if (cleanEmail && existingEmail && cleanEmail === existingEmail) {
      const isAllowedSharedParentEmailForSibling =
        targetIsStudent &&
        existingIsStudent &&
        isSamePrimaryPhone &&
        !isSameComparableName;
      if (!isAllowedSharedParentEmailForSibling && !emailConflictUser) {
        emailConflictUser = u;
      }
    }
  }

  return {
    exactSameChildOnSamePhone,
    siblingsOnSamePhone,
    sameNameAndDobDifferentPhone,
    emailConflictUser,
  };
};

/**
 * Nhận diện loại định danh người dùng nhập vào ô Đăng nhập:
 * - 'email': Chứa ký tự '@'
 * - 'phone': Bắt đầu bằng '0' hoặc '+', chứa chữ số (độ dài >= 8)
 * - 'code': Khớp tiền tố ID tài khoản (ADM, DIR, ACA, GV, ACC, HV...)
 * - 'unknown'
 */
export const detectLoginIdentifierType = (input) => {
  if (!input) return 'unknown';
  const clean = String(input).trim();
  if (clean.includes('@')) return 'email';
  const normalizedPhone = normalizePhoneNumber(clean);
  if (/^(\+?84|0)[35789]\d{8}$/.test(normalizedPhone) || /^(\+?\d{8,14})$/.test(normalizedPhone)) {
    return 'phone';
  }
  if (/^(ADM|DIR|ACA|GV|ACC|HV|LP)\d+$/i.test(clean)) {
    return 'code';
  }
  return 'unknown';
};

/**
 * Chuyển đổi Họ và Tên tiếng Việt thành Tên Tiếng Anh (English Name) không dấu chuẩn quốc tế
 * Ví dụ: "Bảo Thư" -> "Bao Thu", "Nguyễn Minh Tuấn" -> "Nguyen Minh Tuan"
 */
export const toEnglishName = (name) => {
  if (!name) return '';
  let text = String(name).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  text = text.replace(/đ/g, 'd').replace(/Đ/g, 'D');
  return text.trim();
};

/**
 * Tạo mã định danh Cụm Gia Đình chuẩn từ SĐT chính
 * Ví dụ: "0989557230" -> "FAM_0989557230"
 */
export const generateFamilyId = (phone) => {
  const clean = normalizePhoneNumber(phone);
  if (!clean) return '';
  return `FAM_${clean}`;
};

export const TUITION_STATUS = {
  PAID: 'Đã đóng đủ',
  PARTIAL: 'Còn nợ đợt 2',
  PENDING: 'Chờ đối soát',
  UNPAID: 'Chưa hoàn thành',
  SCHOLARSHIP: 'Học bổng / Miễn giảm',
};

export const TUITION_STATUS_CONFIG = {
  'Đã đóng đủ': { color: 'green', labelEn: 'Paid in Full' },
  'Còn nợ đợt 2': { color: 'orange', labelEn: 'Installment 2 Due' },
  'Chờ đối soát': { color: 'gold', labelEn: 'Pending Verification' },
  'Chưa hoàn thành': { color: 'red', labelEn: 'Unpaid / Overdue' },
  'Học bổng / Miễn giảm': { color: 'purple', labelEn: 'Scholarship / Waived' },
};

export const NATIONALITY_OPTIONS = [
  { value: 'Việt Nam', labelVi: '🇻🇳 Việt Nam', labelEn: '🇻🇳 Vietnam', flag: '🇻🇳' },
  { value: 'Philippines', labelVi: '🇵🇭 Philippines', labelEn: '🇵🇭 Philippines', flag: '🇵🇭' },
  { value: 'Ấn Độ', labelVi: '🇮🇳 Ấn Độ', labelEn: '🇮🇳 India', flag: '🇮🇳' },
  { value: 'Vương Quốc Anh', labelVi: '🇬🇧 Vương Quốc Anh', labelEn: '🇬🇧 United Kingdom', flag: '🇬🇧' },
  { value: 'Hoa Kỳ', labelVi: '🇺🇸 Hoa Kỳ', labelEn: '🇺🇸 United States', flag: '🇺🇸' },
  { value: 'Nhật Bản', labelVi: '🇯🇵 Nhật Bản', labelEn: '🇯🇵 Japan', flag: '🇯🇵' },
];




