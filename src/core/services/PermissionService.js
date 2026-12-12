/**
 * Common RBAC Permission Service Class for all 6 Roles in ThiEducation ERP
 * Roles:
 * - admin: IT / System Administrator (Security, System Health, Config, Logs)
 * - director: Executive Director / CEO (Full Visibility, Staff KPI, Course Overview, Final Approvals)
 * - academic: Academic Coordinator / Giáo Vụ (Manage Teachers, Students, Courses, Schedules, Attendance, Tuition Reminders, Draft Payroll)
 * - teacher: Foreign Native Teacher (Check-in Class, Scoped Schedule/Classes, Student Profiles, Attendance & Per-Student Evaluation, Homework)
 * - accountant: Accountant / Kế Toán (Teacher Payroll, Academic Staff Payroll, Student Tuition Verification)
 * - student: Student / Học Viên (Personal Profile, Homework, Personal Evaluations, Enrolled Classes, Personal Tuition)
 */
export class PermissionService {
  static ROLES = {
    ADMIN: 'admin',
    DIRECTOR: 'director',
    ACADEMIC: 'academic',
    TEACHER: 'teacher',
    LESSON_PLANNER: 'lesson_planner',
    ACCOUNTANT: 'accountant',
    STUDENT: 'student',
  };

  static ROLE_METADATA = {
    admin: { color: 'red', label: 'IT Quản Trị Hệ Thống (System Admin)', shortLabel: 'IT ADMIN', shortLabelEn: 'IT ADMIN' },
    director: { color: 'purple', label: 'Giám Đốc Điều Hành (Director)', shortLabel: 'DIRECTOR', shortLabelEn: 'DIRECTOR' },
    academic: { color: 'cyan', label: 'Giáo Vụ Đào Tạo (Academic)', shortLabel: 'GIÁO VỤ', shortLabelEn: 'ACADEMIC' },
    teacher: { color: 'blue', label: 'Giáo Viên Bản Xứ (Native Teacher)', shortLabel: 'GIÁO VIÊN', shortLabelEn: 'TEACHER' },
    lesson_planner: { color: 'geekblue', label: 'Chuyên Viên Soạn Giáo Án', shortLabel: 'SOẠN GIÁO ÁN', shortLabelEn: 'LESSON PLANNER' },
    accountant: { color: 'gold', label: 'Kế Toán Tài Chính (Accountant)', shortLabel: 'KẾ TOÁN', shortLabelEn: 'ACCOUNTANT' },
    student: { color: 'green', label: 'Học Viên (Student)', shortLabel: 'HỌC VIÊN', shortLabelEn: 'STUDENT' },
  };

  static canAccessModule(role, moduleKey) {
    const accessMatrix = {
      dashboard: ['admin', 'director', 'academic', 'teacher', 'accountant', 'student', 'lesson_planner'],
      lessonPlans: ['admin', 'director', 'academic', 'lesson_planner'],
      classroom: ['admin', 'director', 'academic', 'teacher', 'student'],
      courses: ['admin', 'director', 'academic', 'teacher', 'student'],
      students: ['admin', 'director', 'academic', 'teacher', 'accountant'],
      coursesManage: ['admin', 'director', 'academic'],
      materials: ['admin', 'director', 'academic', 'teacher', 'student'],
      exercises: ['admin', 'director', 'academic', 'teacher', 'student'],
      lessonQa: ['admin', 'director', 'academic', 'teacher', 'student', 'lesson_planner'],
      preClassPrep: ['admin', 'director', 'academic', 'teacher'],
      materialsManage: ['admin', 'director', 'academic'],
      curriculum: ['admin', 'director', 'academic', 'teacher'],
      curriculumManage: ['admin', 'director', 'academic'],
      schedules: ['admin', 'director', 'academic', 'teacher', 'student'],
      zoomSync: ['admin', 'director', 'academic'],
      attendance: ['admin', 'director', 'academic', 'teacher', 'student'],
      contracts: ['admin', 'director', 'academic', 'teacher', 'accountant'],
      tuition: ['admin', 'director', 'academic', 'accountant', 'student'],
      users: ['admin', 'director', 'academic'],
      profile: ['admin', 'director', 'academic', 'teacher', 'accountant', 'student', 'lesson_planner'],
    };
    return (accessMatrix[moduleKey] || []).includes(role);
  }

  /**
   * Kiểm tra phân quyền tập trung theo từng URL + Query String (?tab=...) + Hành động (:action = new / edit)
   * Trả về { allowed: boolean, reason: string, requiredRoles: string[] }
   */
  static canAccessRoutePath(role, pathname = '/', search = '') {
    if (!role) return { allowed: false, reason: 'UNAUTHENTICATED', requiredRoles: [] };

    const cleanPath = String(pathname || '/').replace(/\/+$/, '') || '/';
    const segments = cleanPath.substring(1).split('/').filter(Boolean);
    const rootSlug = segments[0] || 'dashboard';
    const subSegment1 = segments[1] || '';
    const subSegment2 = segments[2] || '';

    // 1. Chốt chặn các URL khởi tạo mới hoặc chỉnh sửa nhạy cảm (:action === 'new' | 'create' | 'edit')
    if (rootSlug === 'courses-classes') {
      if (subSegment1 === 'new' || subSegment1 === 'create' || subSegment1 === 'edit' || subSegment2 === 'edit') {
        const ok = this.canManageCourses(role);
        return {
          allowed: ok,
          reason: ok ? 'OK' : 'COURSE_WRITE_FORBIDDEN',
          requiredRoles: ['admin', 'director', 'academic'],
        };
      }
      return {
        allowed: this.canAccessModule(role, 'courses'),
        reason: 'OK',
        requiredRoles: ['admin', 'director', 'academic', 'teacher', 'student'],
      };
    }

    if (rootSlug === 'curriculum-levels') {
      if (subSegment1 === 'new' || subSegment1 === 'create' || subSegment1 === 'edit' || subSegment2 === 'edit') {
        const ok = this.canManageCurriculum(role);
        return {
          allowed: ok,
          reason: ok ? 'OK' : 'CURRICULUM_WRITE_FORBIDDEN',
          requiredRoles: ['admin', 'director', 'academic'],
        };
      }
      return {
        allowed: this.canAccessModule(role, 'curriculum'),
        reason: 'OK',
        requiredRoles: ['admin', 'director', 'academic', 'teacher'],
      };
    }

    if (rootSlug === 'user-management') {
      const ok = this.canManageUsers(role);
      return {
        allowed: ok,
        reason: ok ? 'OK' : 'USER_MANAGEMENT_FORBIDDEN',
        requiredRoles: ['admin', 'director', 'academic'],
      };
    }

    // Map rootSlug sang moduleKey chuẩn
    const slugToModule = {
      dashboard: 'dashboard',
      classroom: 'classroom',
      'courses-classes': 'courses',
      students: 'students',
      'learning-materials': 'materials',
      'english-exercises': 'exercises',
      'lesson-qa': 'lessonQa',
      'lesson-plans': 'lessonPlans',
      'pre-class-prep': 'preClassPrep',
      'zoom-schedules': 'schedules',
      'zoom-sync': 'zoomSync',
      'class-attendance-evaluation': 'attendance',
      'contracts-payroll': 'contracts',
      'tuition-fees': 'tuition',
      'my-profile': 'profile',
    };
    const moduleKey = slugToModule[rootSlug] || 'dashboard';
    const ok = this.canAccessModule(role, moduleKey);
    return {
      allowed: ok,
      reason: ok ? 'OK' : 'MODULE_ACCESS_FORBIDDEN',
      requiredRoles: [],
    };
  }

  static canManageCourses(role) {
    return ['admin', 'director', 'academic'].includes(role);
  }

  static canManageMaterials(role) {
    return ['admin', 'director', 'academic'].includes(role);
  }

  static canManageUsers(role) {
    return ['admin', 'director', 'academic'].includes(role);
  }

  static canManageCurriculum(role) {
    return ['admin', 'director', 'academic'].includes(role);
  }

  /**
   * Chỉ duy nhất IT Admin có quyền cấu hình Công tắc điều hướng môi trường Zoom (DEV <-> PROD) & cài đặt hệ thống Zoom
   */
  static canManageZoomRouterSettings(role) {
    return role === 'admin';
  }

  /**
   * Quyền Liên kết Lớp học với Phòng Zoom tại màn hình Chi Tiết Lớp Học: Admin, Giáo vụ, Giám đốc
   */
  static canLinkClassWithZoom(role) {
    return ['admin', 'director', 'academic'].includes(role);
  }

  /**
   * Quyền upload & cập nhật ảnh đại diện lên Google Drive:
   * - Admin, Giám đốc (Director) và Giáo vụ (Academic) có quyền cập nhật cho các tài khoản quản lý
   * - Bất kỳ người dùng nào thuộc 6 Roles đều được phép tự cập nhật / cắt lại ảnh đại diện của chính mình
   */
  static canUploadAvatar(actor, target = null) {
    const actorRole = typeof actor === 'object' ? actor?.role : actor;
    if ([this.ROLES.ADMIN, this.ROLES.DIRECTOR, this.ROLES.ACADEMIC].includes(actorRole)) {
      return true;
    }
    if (typeof actor === 'object' && target && typeof target === 'object') {
      if (actor.id && target.id && actor.id === target.id) return true;
      if (actor.email && target.email && actor.email.toLowerCase() === target.email.toLowerCase()) return true;
    }
    return false;
  }

  /**
   * Quyền chỉnh sửa các trường nghiệp vụ nhạy cảm (Đơn giá lương giờ, Trạng thái học phí, Cấp độ, Lớp học, KPI):
   * - Chỉ Admin, Giám đốc và Giáo vụ được chỉnh sửa
   * - Giáo viên / Học viên / Kế toán khi tự sửa Profile cá nhân (/my-profile/edit) sẽ thấy các trường này ở chế độ Read-Only
   */
  static canEditSensitiveFields(actorRole) {
    const role = typeof actorRole === 'object' ? actorRole?.role : actorRole;
    return [this.ROLES.ADMIN, this.ROLES.DIRECTOR, this.ROLES.ACADEMIC].includes(role);
  }

  /**
   * Danh sách các vai trò (roles) mà actorRole được phép tạo mới / đăng ký
   * - Admin: Toàn quyền tạo Giám đốc, Admin, Giáo vụ, Giáo viên, Kế toán, Học viên
   * - Giám đốc: Được tạo Giáo vụ, Giáo viên, Học viên
   * - Giáo vụ: Được tạo Giáo viên, Học viên
   */
  static getAllowedCreatableRoles(actorRole) {
    if (actorRole === this.ROLES.ADMIN) {
      return [
        this.ROLES.DIRECTOR,
        this.ROLES.ADMIN,
        this.ROLES.ACADEMIC,
        this.ROLES.TEACHER,
        this.ROLES.LESSON_PLANNER,
        this.ROLES.ACCOUNTANT,
        this.ROLES.STUDENT,
      ];
    }
    if (actorRole === this.ROLES.DIRECTOR) {
      return [
        this.ROLES.ACADEMIC,
        this.ROLES.TEACHER,
        this.ROLES.LESSON_PLANNER,
        this.ROLES.STUDENT,
      ];
    }
    if (actorRole === this.ROLES.ACADEMIC) {
      return [
        this.ROLES.TEACHER,
        this.ROLES.LESSON_PLANNER,
        this.ROLES.STUDENT,
      ];
    }
    return [];
  }

  /**
   * Kiểm tra quyền XÓA tài khoản người dùng:
   * - admin: Xoá được tất cả ngoại trừ tài khoản của mình (và Root Admin)
   * - director: Xoá được Giáo vụ (academic), Giáo viên (teacher), Học viên (student)
   * - academic: Xoá được Học viên (student)
   */
  static canDeleteUser(actor, target) {
    if (!actor || !target) return false;
    const actorRole = typeof actor === 'object' ? actor.role : actor;
    const targetRole = typeof target === 'object' ? target.role : target;

    // Không được xóa chính mình
    if (typeof actor === 'object' && typeof target === 'object') {
      if (actor.id && target.id && actor.id === target.id) return false;
      if (actor.email && target.email && actor.email.toLowerCase() === target.email.toLowerCase()) return false;
    }

    // Root Admin bất khả xâm phạm
    if (typeof target === 'object') {
      if (target.isRootAdmin || target.id === 'ADM001' || target.email === 'phamquocbao87@gmail.com') {
        return false;
      }
    }

    if (actorRole === this.ROLES.ADMIN) return true;
    if (actorRole === this.ROLES.DIRECTOR) {
      return [this.ROLES.ACADEMIC, this.ROLES.TEACHER, this.ROLES.LESSON_PLANNER, this.ROLES.STUDENT].includes(targetRole);
    }
    if (actorRole === this.ROLES.ACADEMIC) {
      return targetRole === this.ROLES.STUDENT;
    }
    return false;
  }

  /**
   * Kiểm tra quyền KÍCH HOẠT / KHÓA (Toggle Status) tài khoản:
   * - admin: Kích hoạt/khóa tất cả ngoại trừ tài khoản của mình (và Root Admin)
   * - director: Kích hoạt/khóa Giáo vụ (academic), Giáo viên (teacher), Học viên (student)
   * - academic: Kích hoạt/khóa Giáo viên (teacher), Học viên (student)
   */
  static canChangeUserStatus(actor, target) {
    if (!actor || !target) return false;
    const actorRole = typeof actor === 'object' ? actor.role : actor;
    const targetRole = typeof target === 'object' ? target.role : target;

    // Không được tự khóa/vô hiệu hóa chính mình
    if (typeof actor === 'object' && typeof target === 'object') {
      if (actor.id && target.id && actor.id === target.id) return false;
      if (actor.email && target.email && actor.email.toLowerCase() === target.email.toLowerCase()) return false;
    }

    // Root Admin bất khả xâm phạm
    if (typeof target === 'object') {
      if (target.isRootAdmin || target.id === 'ADM001' || target.email === 'phamquocbao87@gmail.com') {
        return false;
      }
    }

    if (actorRole === this.ROLES.ADMIN) return true;
    if (actorRole === this.ROLES.DIRECTOR) {
      return [this.ROLES.ACADEMIC, this.ROLES.TEACHER, this.ROLES.LESSON_PLANNER, this.ROLES.STUDENT].includes(targetRole);
    }
    if (actorRole === this.ROLES.ACADEMIC) {
      return [this.ROLES.TEACHER, this.ROLES.LESSON_PLANNER, this.ROLES.STUDENT].includes(targetRole);
    }
    return false;
  }

  /**
   * Kiểm tra quyền CHỈNH SỬA thông tin hồ sơ (Edit Profile):
   * - Người dùng luôn có quyền xem/sửa hồ sơ của chính mình
   * - admin: Sửa được tất cả
   * - director: Sửa được Giáo vụ (academic), Giáo viên (teacher), Học viên (student)
   * - academic: Sửa được Giáo viên (teacher), Học viên (student)
   */
  static canEditUser(actor, target) {
    if (!actor || !target) return false;
    const actorRole = typeof actor === 'object' ? actor.role : actor;
    const targetRole = typeof target === 'object' ? target.role : target;

    // Được sửa chính mình
    if (typeof actor === 'object' && typeof target === 'object') {
      if (actor.id && target.id && actor.id === target.id) return true;
      if (actor.email && target.email && actor.email.toLowerCase() === target.email.toLowerCase()) return true;
    }

    if (actorRole === this.ROLES.ADMIN) return true;
    if (actorRole === this.ROLES.DIRECTOR) {
      return [this.ROLES.ACADEMIC, this.ROLES.TEACHER, this.ROLES.LESSON_PLANNER, this.ROLES.STUDENT].includes(targetRole);
    }
    if (actorRole === this.ROLES.ACADEMIC) {
      return [this.ROLES.TEACHER, this.ROLES.LESSON_PLANNER, this.ROLES.STUDENT].includes(targetRole);
    }
    return false;
  }

  static canManageContracts(role) {
    return ['director', 'academic', 'admin'].includes(role);
  }

  /**
   * Độc quyền IT Admin (`admin`) được Upload / Cập nhật / Xóa Mẫu Hợp đồng Word gốc trong Kho Mẫu
   */
  static canManageContractTemplates(role) {
    return role === 'admin';
  }

  /**
   * Giám đốc (`director`) và IT Admin (`admin`) có quyền Review, Trả về hoặc Duyệt & Ký Bên A
   */
  static canApproveAndSignContract(role) {
    return ['director', 'admin'].includes(role);
  }

  /**
   * Giáo viên (`teacher`) chỉ được ký Bên B trên đúng hợp đồng của mình sau khi Giám đốc đã ký (`DIRECTOR_SIGNED`)
   */
  static canCounterSignOwnContract(user, contract) {
    if (!user || !contract) return false;
    const role = String(user.role || '').toLowerCase();
    const myId = String(user.id || user.code || '').trim();
    return (
      role === 'teacher' &&
      myId !== '' &&
      myId === String(contract.teacherId || '').trim() &&
      contract.status === 'DIRECTOR_SIGNED'
    );
  }

  static canReviewTeacherPayroll(role) {
    return ['academic', 'admin'].includes(role);
  }

  static canApprovePayroll(role) {
    return ['director', 'admin'].includes(role);
  }

  static canDisbursePayroll(role) {
    return ['accountant', 'admin'].includes(role);
  }

  static canViewStaffPayroll(role) {
    return ['director', 'accountant', 'admin'].includes(role);
  }

  static canManageCoursesAndSchedules(role) {
    return ['academic', 'director'].includes(role);
  }

  static canCheckInClass(role) {
    return ['teacher', 'academic'].includes(role);
  }

  static canTakeClassroomAttendance(role) {
    return role === this.ROLES.TEACHER;
  }

  static canViewClassroom(user, cls) {
    if (!user || !cls || cls.isDeleted || cls.status === 'Deleted') return false;
    return ['admin', 'director', 'academic'].includes(user.role)
      || (user.role === 'teacher' && cls.teacherId === user.id)
      || (user.role === 'student' && (cls.studentIds || []).includes(user.id));
  }

  static canEvaluateStudents(role) {
    return ['teacher', 'academic', 'director', 'admin'].includes(role);
  }

  static canUnlockSessionEvaluation(role) {
    return ['academic', 'director', 'admin'].includes(role);
  }

  static canRequestEvaluationUnlock(role) {
    return role === this.ROLES.TEACHER;
  }

  static canManageTuition(role) {
    return ['admin', 'director', 'academic'].includes(role);
  }

  static canConfirmTuitionPayment(role) {
    return ['admin', 'director', 'academic'].includes(role);
  }

  static canSendTuitionReminder(role) {
    return ['admin', 'director', 'academic'].includes(role);
  }

  static canUploadTuitionEvidence(role) {
    return ['admin', 'director', 'academic', 'student'].includes(role);
  }

  static canViewTuitionAudit(role) {
    return ['admin', 'director', 'academic', 'accountant'].includes(role);
  }

  static canAccessLessonPlanVault(role) {
    return ['admin', 'director', 'academic', 'lesson_planner', 'teacher'].includes(role);
  }

  static canManageOfficialLessonTemplates(role) {
    return ['admin', 'director', 'academic', 'lesson_planner'].includes(role);
  }

  static canSavePersonalLessonTemplate(role) {
    return ['admin', 'director', 'academic', 'lesson_planner', 'teacher'].includes(role);
  }
}

