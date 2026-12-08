/* global __APP_VERSION__, __BUILD_TIME__ */
import { MODULE_SLUGS } from '../../shared/utils/slug.js';

export const APP_VERSION =
  typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.2.1';
export const APP_BUILD_TIME =
  typeof __BUILD_TIME__ !== 'undefined' ? __BUILD_TIME__ : '2026110801v';
export const APP_BUILD_VERSION_LABEL = `Version ${APP_VERSION} • build ${APP_BUILD_TIME}`;

export const SITE_DOMAINS = {
  LANDING_PRODUCTION: 'https://lakeducation.edu.vn',
  ERP_PRODUCTION: 'https://erp.lakeducation.edu.vn',
  LANDING_PRODUCTION_FIREBASE: 'https://lakeducation-portal.web.app',
  ERP_PRODUCTION_FIREBASE: 'https://lakeducation-erp.web.app',
  LANDING_BACKUP: 'https://lakeducation-backup.web.app',
  ERP_BACKUP: 'https://lakeducation-backup-erp.web.app',
  LANDING_DEV: 'https://lakeducation-dev.web.app',
  ERP_DEV: 'https://lakeducation-dev-erp.web.app',
};

/**
 * Ánh xạ từng Role sang Màn hình ERP mặc định ngay sau khi Đăng nhập thành công
 */
export const ROLE_DEFAULT_ERP_ROUTE = {
  admin: MODULE_SLUGS.dashboard, // /dashboard (System Health, Backup & Cut-off)
  director: MODULE_SLUGS.dashboard, // /dashboard (Executive Director Overview)
  academic: MODULE_SLUGS.dashboard, // /dashboard (Academic Operations Hub)
  teacher: MODULE_SLUGS.dashboard, // /dashboard (Native Teacher Workspace & Zoom Check-in)
  lesson_planner: MODULE_SLUGS.lessonPlans, // /lesson-plans (Chuyên viên soạn giáo án & Q&A)
  accountant: MODULE_SLUGS.contracts, // /contracts-and-payroll (Đối soát Lương & Tài chính)
  student: MODULE_SLUGS.dashboard, // /dashboard (Student Portal: Bài tập, Lịch học & Học phí)
};

export const ROLE_WORKSPACE_DESCRIPTIONS = {
  vi: {
    admin: 'Trung tâm Quản trị Kỹ thuật IT, Backup Google Drive & Giả lập kiểm tra 16 tài khoản',
    director: 'Bảng Điều hành Giám đốc (520 Học viên, 68 Giáo viên, Khóa học & Tài chính)',
    academic: 'Trung tâm Điều phối Giáo vụ (Khóa học, Thời khóa biểu, Điểm danh & Học phí)',
    teacher: 'Cổng Giảng dạy Giáo viên Bản xứ (Lịch dạy cá nhân, Check-in Zoom & Đánh giá HV)',
    lesson_planner: 'Cổng Chuyên viên Soạn Giáo Án (Quản lý giáo án 100% lớp, Tài liệu tham khảo & Q&A)',
    accountant: 'Trung tâm Kiểm soát Tài chính & Kế toán (Đối soát Bảng lương GV/Giáo vụ & Học phí)',
    student: 'Cổng Học tập Học viên (Hồ sơ cá nhân, Bài tập về nhà, Nhận xét GV & Học phí)',
  },
  en: {
    admin: 'IT System Administration, Google Drive Backup & 16-Account Inspector',
    director: 'Executive Director Dashboard (520 Students, 68 Teachers, Courses & Finance)',
    academic: 'Academic Operations Hub (Courses, Schedules, Attendance & Tuition)',
    teacher: 'Native Teacher Portal (Personal Timetable, Zoom Check-in & Student Evaluations)',
    lesson_planner: 'Lesson Planner Workspace (All-Class Lesson Plans, Private Materials & Student Q&A)',
    accountant: 'Finance & Accounting Control (Teacher/Staff Payroll & Tuition Reconciliation)',
    student: 'Student Learning Portal (Personal Profile, Homework, Teacher Feedback & Tuition)',
  },
};

/**
 * Kiểm tra xem ứng dụng đang chạy trên tên miền Production (lakeducation.edu.vn) hay Localhost
 */
export const isProductionLandingDomain = () => {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  return (
    host === 'lakeducation.edu.vn' ||
    host === 'www.lakeducation.edu.vn' ||
    host === 'lakeducation.com' ||
    host === 'lakeducation-portal.web.app' ||
    host === 'lakeducation-portal.firebaseapp.com' ||
    host === 'lakeducation.web.app' ||
    host === 'lakeducation.firebaseapp.com'
  );
};

export const isProductionErpDomain = () => {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  return (
    host === 'erp.lakeducation.edu.vn' ||
    host === 'erp.lakeducation.com' ||
    host === 'lakeducation-erp.web.app' ||
    host === 'lakeducation-erp.firebaseapp.com' ||
    host === 'lakeducation-erp-portal.web.app' ||
    host === 'lakeducation-erp-portal.firebaseapp.com'
  );
};

export const isDevLandingDomain = () => {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  return host === 'lakeducation-dev.web.app' || host === 'lakeducation-dev.firebaseapp.com';
};

export const isDevErpDomain = () => {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  return (
    host === 'lakeducation-dev-erp.web.app' ||
    host === 'lakeducation-dev-erp.firebaseapp.com' ||
    host === 'dev.lakeducation.edu.vn'
  );
};

export const isBackupLandingDomain = () => {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  return (
    host === 'lakeducation-backup.web.app' ||
    host === 'lakeducation-backup.firebaseapp.com'
  );
};

export const isBackupErpDomain = () => {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  return (
    host === 'lakeducation-backup-erp.web.app' ||
    host === 'lakeducation-backup-erp.firebaseapp.com' ||
    host === 'bk.lakeducation.edu.vn' ||
    host === 'erp-bk.lakeducation.edu.vn'
  );
};

/**
 * Ép chuyển hướng 0ms từ tên miền phụ Firebase (web.app / firebaseapp.com) về tên miền thương hiệu chính thức
 * Triệt tiêu hoàn toàn việc người dùng hoặc bot Google truy cập form trên web.app
 */
export const enforceCanonicalDomain = () => {
  if (typeof window === 'undefined') return;
  const host = window.location.hostname;

  // Nếu đang ở cổng ERP trên web.app hoặc firebaseapp.com của Production
  if (
    host === 'lakeducation-erp.web.app' ||
    host === 'lakeducation-erp.firebaseapp.com' ||
    host === 'lakeducation-erp-portal.web.app' ||
    host === 'lakeducation-erp-portal.firebaseapp.com'
  ) {
    const target = `${SITE_DOMAINS.ERP_PRODUCTION}${window.location.pathname}${window.location.search}${window.location.hash}`;
    window.location.replace(target);
    return;
  }

  // Nếu đang ở Landing Page trên web.app hoặc firebaseapp.com của Production
  if (
    host === 'lakeducation-portal.web.app' ||
    host === 'lakeducation-portal.firebaseapp.com' ||
    host === 'lakeducation.web.app' ||
    host === 'lakeducation.firebaseapp.com'
  ) {
    const target = `${SITE_DOMAINS.LANDING_PRODUCTION}${window.location.pathname}${window.location.search}${window.location.hash}`;
    window.location.replace(target);
    return;
  }
};

/**
 * Tạo đường dẫn đích sau khi người dùng Login thành công trên Landing Page
 * - Luôn chuyển hướng sang https://erp.lakeducation.edu.vn/<route>?sso_uid=<id>&lang=<lang>
 * - Nếu đang ở trên domain dev lakeducation-dev.web.app -> Chuyển hướng sang https://lakeducation-dev-erp.web.app/<route>?sso_uid=<id>&lang=<lang>
 * - Nếu đang ở trên localhost (hoặc cùng domain) -> Trả về path nội bộ /<route>
 * - Hỗ trợ Deep Linking & Intended Redirect: nếu có `redirectPath`, ưu tiên chuyển thẳng vào path đó
 */
export const resolveErpTargetAfterLogin = (user, lang = 'en', redirectPath = null) => {
  const defaultSlug = ROLE_DEFAULT_ERP_ROUTE[user?.role] || MODULE_SLUGS.dashboard;

  // Chuẩn hóa redirectPath nếu có (loại trừ /, /login, /home, /landing)
  let effectivePath = redirectPath ? String(redirectPath).trim() : null;
  if (effectivePath && ['/', '/login', '/landing', '/home'].includes(effectivePath)) {
    effectivePath = null;
  }
  const cleanPath = effectivePath
    ? (effectivePath.startsWith('/') ? effectivePath.substring(1) : effectivePath)
    : defaultSlug;

  if (isProductionLandingDomain()) {
    const params = new URLSearchParams({
      sso_uid: user.id || user.code,
      lang,
    });
    // Luôn ưu tiên tên miền thương hiệu chính thức https://erp.lakeducation.edu.vn
    const erpBase = SITE_DOMAINS.ERP_PRODUCTION;
    const delimiter = cleanPath.includes('?') ? '&' : '?';

    return {
      isExternalRedirect: true,
      url: `${erpBase}/${cleanPath}${delimiter}${params.toString()}`,
      path: `/${cleanPath}`,
    };
  }

  if (isBackupLandingDomain()) {
    const params = new URLSearchParams({
      sso_uid: user.id || user.code,
      lang,
    });
    const delimiter = cleanPath.includes('?') ? '&' : '?';
    return {
      isExternalRedirect: true,
      url: `${SITE_DOMAINS.ERP_BACKUP}/${cleanPath}${delimiter}${params.toString()}`,
      path: `/${cleanPath}`,
    };
  }

  if (isDevLandingDomain()) {
    const params = new URLSearchParams({
      sso_uid: user.id || user.code,
      lang,
    });
    const delimiter = cleanPath.includes('?') ? '&' : '?';
    return {
      isExternalRedirect: true,
      url: `${SITE_DOMAINS.ERP_DEV}/${cleanPath}${delimiter}${params.toString()}`,
      path: `/${cleanPath}`,
    };
  }

  return {
    isExternalRedirect: false,
    url: `/${cleanPath}`,
    path: `/${cleanPath}`,
  };
};

