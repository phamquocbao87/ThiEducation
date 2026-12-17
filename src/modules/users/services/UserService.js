import {
  collection,
  doc,
  setDoc,
  getDocs,
  getDoc,
  updateDoc,
  deleteDoc,
  runTransaction,
} from 'firebase/firestore';
import { auth, db, IS_FIREBASE_ENABLED } from '../../../core/services/firebase';
import { BaseModuleService } from '../../../shared/services/BaseModuleService';
import { PermissionService } from '../../../core/services/PermissionService';
import { UserAuditService } from './UserAuditService';
import {
  USER_ROLES,
  USER_STATUS,
  AUDIT_ACTIONS,
  ROLE_LABELS,
  resolveAuthProvidersByEmail,
  normalizePhoneNumber,
  normalizeComparableStudentName,
  classifyStudentDuplicateCandidates,
  isActiveUserProfile,
  toEnglishName,
  generateFamilyId,
} from '../models/user.model';
import { buildAllSystemUsersDirectory } from '../../../core/context/AuthContext';
import { DriveStorageService } from '../../../core/services/DriveStorageService';
import { PasswordHashService } from '../../../core/services/PasswordHashService';

/**
 * Loại bỏ triệt để các trường có giá trị undefined trước khi ghi vào Firestore (hỗ trợ đệ quy)
 */
const sanitizeFirestoreData = (obj) => {
  if (obj === null || obj === undefined) return null;
  if (typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(sanitizeFirestoreData);

  const clean = {};
  for (const [key, val] of Object.entries(obj)) {
    if (val !== undefined) {
      clean[key] = typeof val === 'object' && val !== null ? sanitizeFirestoreData(val) : val;
    }
  }
  return clean;
};

export class UserService extends BaseModuleService {
  static COLLECTION_NAME = 'users';
  static STAFF_DIRECTORY_COLLECTION = 'staff_directory';
  static SECURITY_PROFILES_COLLECTION = 'security_profiles';

  /**
   * Đồng bộ hồ sơ hiển thị an toàn sang `staff_directory/{userId}`
   * (TUYỆT ĐỐI KHÔNG chứa lương, SĐT, mật khẩu, học phí hay tài khoản IXL)
   * và đồng bộ `security_profiles/{uid}` (nếu đã có Firebase UID).
   */
  static async syncPublicDirectoryAndSecurityProfile(userRecord) {
    if (!IS_FIREBASE_ENABLED || !db || !userRecord) return;
    const userId = String(userRecord.id || userRecord.code || userRecord.firestoreDocId || '').trim();
    if (!userId) return;

    const nowIso = new Date().toISOString();
    const isActive =
      !userRecord.isDeleted &&
      userRecord.status !== USER_STATUS.DELETED &&
      userRecord.status !== USER_STATUS.DISABLED &&
      String(userRecord.status || 'active').toLowerCase() === 'active';

    const directoryEntry = sanitizeFirestoreData({
      id: userId,
      code: userRecord.code || userId,
      name: userRecord.name || userId,
      englishName: userRecord.englishName || '',
      role: userRecord.role || USER_ROLES.STUDENT,
      roleLabel: userRecord.roleLabel || ROLE_LABELS.vi[userRecord.role] || '',
      status: isActive ? 'active' : (userRecord.status || 'disabled'),
      isDeleted: Boolean(userRecord.isDeleted),
      avatar: DriveStorageService.formatAvatarUrl(userRecord.avatar, 200) || '',
      updatedAt: nowIso,
    });

    try {
      await setDoc(doc(db, this.STAFF_DIRECTORY_COLLECTION, userId), directoryEntry, { merge: true });
    } catch (err) {
      console.warn('[UserService.syncPublicDirectory] Warn:', err.message);
    }

    if (userRecord.uid) {
      try {
        const secRef = doc(db, this.SECURITY_PROFILES_COLLECTION, String(userRecord.uid));
        // [BG-20261216-02]: Chống ghi đè nhầm security_profiles/{legacySharedUid} đang thuộc về anh/chị/em hoặc hồ sơ mới khác
        const existingSec = await getDoc(secRef).catch(() => null);
        const existingSecOwner = existingSec?.exists()
          ? String(existingSec.data()?.userId || '').trim().toUpperCase()
          : '';
        const canSafelySyncSecDoc = !existingSecOwner || existingSecOwner === userId.toUpperCase();

        if (canSafelySyncSecDoc) {
          await setDoc(
            secRef,
            sanitizeFirestoreData({
              uid: String(userRecord.uid),
              userId,
              code: userRecord.code || userId,
              email: String(userRecord.email || '').trim().toLowerCase(),
              name: userRecord.name || userId,
              englishName: userRecord.englishName || '',
              role: userRecord.role || USER_ROLES.STUDENT,
              status: isActive ? 'active' : (userRecord.isDeleted ? 'deleted' : 'disabled'),
              enrolledClassIds: Array.isArray(userRecord.enrolledClassIds) ? userRecord.enrolledClassIds : [],
              updatedAt: nowIso,
            }),
            { merge: true }
          );
        }
      } catch (err) {
        console.warn('[UserService.syncSecurityProfile] Warn:', err.message);
      }
    }

    // Best-effort sync to server identity provider (creates Firebase Auth + security_profiles on DEV/PROD when API available)
    try {
      const apiBase =
        (typeof window !== 'undefined' && window.__LAK_PRIVATE_STORAGE_API_BASE__) ||
        import.meta?.env?.VITE_PRIVATE_STORAGE_API_BASE ||
        'https://hosting-store-api.phuchungvang.com/api/private-storage';
      if (apiBase) {
        const idToken = await auth?.currentUser?.getIdToken?.().catch(() => '');
        if (idToken) {
          await fetch(`${String(apiBase).replace(/\/$/, '')}/auth/provision-user`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({
              userId,
              email: userRecord.email || '',
              name: userRecord.name || userId,
              role: userRecord.role || USER_ROLES.STUDENT,
              status: isActive ? 'active' : (userRecord.isDeleted ? 'deleted' : 'disabled'),
              isDeleted: Boolean(userRecord.isDeleted),
              password: userRecord.rawPasswordForProvision || undefined,
            }),
          }).catch(() => { });
        }
      }
    } catch {
      // Non-blocking fallback when local/emulator does not run backend API
    }
  }

  /**
   * Lấy danh sách toàn bộ Users trong hệ thống (Đọc Firestore, fallback bộ nhớ)
   */
  static async getAllUsers() {
    let firestoreUsers = [];

    if (IS_FIREBASE_ENABLED && db) {
      try {
        const colRef = collection(db, this.COLLECTION_NAME);
        const snap = await getDocs(colRef);
        if (!snap.empty) {
          const rawDocs = snap.docs.map((d) => ({ ...d.data(), firestoreDocId: d.id }));
          const seen = new Set();
          firestoreUsers = rawDocs.filter((u) => {
            if (u.isDeleted || u.isMock) return false;
            const key = u.id || u.code || u.firestoreDocId;
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
          });
        }
      } catch (err) {
        console.warn('[UserService] Lỗi đọc Firestore, dùng danh bạ hệ thống:', err.message);
      }
    }

    if (firestoreUsers.length > 0) {
      return firestoreUsers;
    }

    // Fallback nếu chưa seed lên Firestore
    const defaultDirectory = buildAllSystemUsersDirectory();
    return defaultDirectory.map((u) => ({
      ...u,
      status: u.status || USER_STATUS.ACTIVE,
      authProviders: u.authProviders || ['google', 'password'],
      createdAt: u.createdAt || '2026-11-05T00:00:00.000Z',
    }));
  }

  /**
   * Lấy danh sách người dùng theo vai trò (Role), loại trừ các tài khoản đã xóa mềm
   */
  static async getUsersByRole(role) {
    if (!role) return [];
    const all = await this.getAllUsers();
    return all.filter((u) => u.role === role && !u.isDeleted && u.status !== USER_STATUS.DELETED && u.status !== 'deleted');
  }

  /**
   * Lấy chi tiết thông tin của một người dùng theo ID / Mã Code
   */
  static async getUserById(userId) {
    if (!userId) return null;
    const cleanId = String(userId).trim();

    // 1. Tìm trong Firestore lakeducationdb
    if (IS_FIREBASE_ENABLED && db) {
      try {
        const defaultDirectory = buildAllSystemUsersDirectory();
        const matchedDefault = defaultDirectory.find(
          (u) =>
            u.id?.toLowerCase() === cleanId.toLowerCase() ||
            u.code?.toLowerCase() === cleanId.toLowerCase()
        );

        const docRef = doc(db, this.COLLECTION_NAME, cleanId);
        const snap = await getDoc(docRef);
        if (snap.exists()) {
          const data = snap.data();
          return {
            ...(matchedDefault || {}),
            ...data,
            avatar: DriveStorageService.formatAvatarUrl(data.avatar || matchedDefault?.avatar, 400),
            firestoreDocId: snap.id,
            authProviders: data.authProviders || resolveAuthProvidersByEmail(data.email || matchedDefault?.email),
          };
        }

        // Query tìm theo field 'code' hoặc 'id' nếu doc ID khác
        const colRef = collection(db, this.COLLECTION_NAME);
        const qCode = query(colRef, where('code', '==', cleanId));
        const snapCode = await getDocs(qCode);
        if (!snapCode.empty) {
          const data = snapCode.docs[0].data();
          return {
            ...(matchedDefault || {}),
            ...data,
            avatar: DriveStorageService.formatAvatarUrl(data.avatar || matchedDefault?.avatar, 400),
            firestoreDocId: snapCode.docs[0].id,
            authProviders: data.authProviders || resolveAuthProvidersByEmail(data.email || matchedDefault?.email),
          };
        }
      } catch (err) {
        console.warn('[UserService.getUserById] Lỗi đọc Firestore:', err.message);
      }
    }

    // 2. Fallback tìm trong danh bạ hệ thống
    const defaultDirectory = buildAllSystemUsersDirectory();
    const matched = defaultDirectory.find(
      (u) =>
        u.id?.toLowerCase() === cleanId.toLowerCase() ||
        u.code?.toLowerCase() === cleanId.toLowerCase()
    );
    if (matched) {
      return {
        ...matched,
        authProviders: resolveAuthProvidersByEmail(matched.email),
      };
    }

    return null;
  }

  /**
   * Kiểm tra trùng lặp Email và Số điện thoại (SĐT chính & SĐT phụ) giữa các tài khoản:
   * - Staff / Teacher: SĐT và Email bắt buộc duy nhất 100%.
   * - Student: Được phép chia sẻ SĐT phụ huynh với anh/chị/em trong cùng 1 gia đình (cùng familyId).
   * - SĐT chính và SĐT phụ trên cùng 1 tài khoản không được trùng nhau.
   */
  static async checkDuplicateContact({
    name = '',
    dateOfBirth = '',
    confirmDistinctSameNameDob = false,
    email,
    phoneNumber,
    secondaryPhone = '',
    familyId = null,
    targetRole = null,
    excludeUserId = null,
    actorUser = null,
  }) {
    if (!IS_FIREBASE_ENABLED || !db) return;

    const makeValidationErr = (msg) => {
      const e = new Error(msg);
      e.isDuplicateValidationError = true;
      return e;
    };

    try {
      const cleanEmail = email ? String(email).trim().toLowerCase() : '';
      const cleanPhone = normalizePhoneNumber(phoneNumber);
      const cleanSecondary = normalizePhoneNumber(secondaryPhone);
      const exclude = excludeUserId ? String(excludeUserId).trim().toUpperCase() : null;

      // 1. Không cho trùng SĐT chính và SĐT phụ trên cùng 1 tài khoản
      if (cleanPhone && cleanSecondary && cleanPhone === cleanSecondary) {
        throw makeValidationErr('Số điện thoại phụ không được trùng với số điện thoại chính.');
      }

      const colRef = collection(db, this.COLLECTION_NAME);
      const snap = await getDocs(colRef);
      if (snap.empty) return;

      const rawUsers = snap.docs.map((d) => ({ ...d.data(), firestoreDocId: d.id }));

      // 2. Phân loại toàn diện Học viên trùng cùng 1 bé / Anh chị em cùng nhà / Trùng Họ tên + Ngày sinh khác SĐT / Trùng Email
      const {
        exactSameChildOnSamePhone,
        sameNameAndDobDifferentPhone,
        emailConflictUser,
      } = classifyStudentDuplicateCandidates({
        name,
        email: cleanEmail,
        phoneNumber: cleanPhone,
        dateOfBirth,
        targetRole,
        existingUsers: rawUsers,
        excludeUserId: exclude,
      });

      if (exactSameChildOnSamePhone) {
        const dupCode = exactSameChildOnSamePhone.code || exactSameChildOnSamePhone.id || exactSameChildOnSamePhone.firestoreDocId;
        const dupClass = exactSameChildOnSamePhone.className || (exactSameChildOnSamePhone.enrolledClassIds || []).join(', ');
        const dupCreator = exactSameChildOnSamePhone.createdByName || exactSameChildOnSamePhone.createdBy || 'Giáo vụ';
        throw makeValidationErr(
          `Học viên '${exactSameChildOnSamePhone.name}' (Mã ${dupCode}${dupClass ? ` — Lớp ${dupClass}` : ''}) với SĐT phụ huynh '${cleanPhone}' đã tồn tại trên hệ thống (do ${dupCreator} tạo). Vui lòng mở hồ sơ ${dupCode} thay vì tạo trùng.`
        );
      }

      if (emailConflictUser) {
        throw makeValidationErr(
          `Địa chỉ email '${cleanEmail}' đã được đăng ký cho tài khoản ${emailConflictUser.name} (${emailConflictUser.code || emailConflictUser.id} - ${emailConflictUser.roleLabel || emailConflictUser.role}). Mỗi gia đình/tài khoản phải dùng địa chỉ email riêng biệt.`
        );
      }

      if (sameNameAndDobDifferentPhone.length > 0 && !confirmDistinctSameNameDob) {
        const dup = sameNameAndDobDifferentPhone[0];
        const dupCode = dup.code || dup.id || dup.firestoreDocId;
        throw makeValidationErr(
          `Phát hiện học viên trùng cả Họ tên và Ngày sinh (${dup.dateOfBirth}): ${dup.name} (Mã ${dupCode} — SĐT ${dup.phoneNumber}). Vui lòng kiểm tra xem có phải cùng 1 bé đăng ký SĐT Bố/Mẹ khác nhau, hoặc tick xác nhận đây là 2 học viên khác nhau.`
        );
      }

      // 3. Kiểm tra bảo mật Số điện thoại CHÍNH đối với tài khoản Cán bộ / Giáo viên
      for (const u of rawUsers) {
        if (u.isDeleted || u.isMock || String(u.status || '').toLowerCase() === 'deleted') continue;
        const uId = (u.id || u.code || u.firestoreDocId || '').toUpperCase();
        if (exclude && uId === exclude) continue;

        const existingPhone = normalizePhoneNumber(u.phoneNumber);
        if (cleanPhone && existingPhone && existingPhone === cleanPhone) {
          const targetIsStudent = String(targetRole || '').toLowerCase() === USER_ROLES.STUDENT.toLowerCase();
          const existingIsStudent = String(u.role || '').toLowerCase() === USER_ROLES.STUDENT.toLowerCase();
          if (targetIsStudent && existingIsStudent) {
            continue;
          }

          if (u.role !== USER_ROLES.STUDENT) {
            const actorId = (actorUser?.id || actorUser?.code || '').toUpperCase();
            const targetStaffId = (u.id || u.code || '').toUpperCase();
            const isActorTheStaffMember = Boolean(actorId && actorId === targetStaffId);
            const isActorAdmin = actorUser?.role === 'admin' || actorId === 'ADM001';

            if (!isActorTheStaffMember && !isActorAdmin) {
              UserAuditService.logAction({
                actor: actorUser || { id: 'ANONYMOUS', name: 'Unknown', role: 'unknown' },
                action: AUDIT_ACTIONS.SECURITY_ALERT || 'SECURITY_ALERT',
                target: u,
                description: `CẢNH BÁO BẢO MẬT: Người dùng '${actorUser?.name || 'Unknown'}' (${actorUser?.role || 'unknown'}) cố tình dùng Số điện thoại của Cán bộ '${u.name}' (${u.roleLabel || u.role}) để tạo/sửa tài khoản. Hệ thống đã chặn đứng.`,
              }).catch(() => { });

              throw makeValidationErr(
                `CẢNH BÁO BẢO MẬT: Số điện thoại '${cleanPhone}' thuộc về Cán bộ/Lãnh đạo ${u.name} (${u.roleLabel || u.role}). Bạn không có quyền sử dụng số điện thoại của Cán bộ khác để đăng ký tài khoản.`
              );
            }

            if (targetIsStudent) {
              continue;
            }
          }

          throw makeValidationErr(
            `Số điện thoại chính '${cleanPhone}' đã được đăng ký cho tài khoản ${u.name} (${u.code || u.id} - ${u.roleLabel || u.role}). Mỗi tài khoản cán bộ/giáo viên phải có số điện thoại riêng biệt.`
          );
        }
      }
    } catch (err) {
      if (
        err?.isDuplicateValidationError ||
        (err.message &&
          (err.message.includes('đã được đăng ký') ||
            err.message.includes('đã tồn tại trên hệ thống') ||
            err.message.includes('trùng cả Họ tên và Ngày sinh') ||
            err.message.includes('Số điện thoại phụ không được trùng') ||
            err.message.includes('CẢNH BÁO BẢO MẬT')))
      ) {
        throw err;
      }
      console.warn('[UserService.checkDuplicateContact] Lỗi kiểm tra trùng:', err.message);
    }
  }

  /**
   * Lấy danh sách thành viên cùng một Cụm Gia Đình (Family Cluster)
   */
  static async getFamilyMembers(familyId) {
    if (!familyId || !IS_FIREBASE_ENABLED || !db) return [];
    try {
      const colRef = collection(db, this.COLLECTION_NAME);
      const snap = await getDocs(colRef);
      if (snap.empty) return [];
      return snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((u) => !u.isDeleted && !u.isMock && u.familyId === familyId);
    } catch (err) {
      console.error('[UserService.getFamilyMembers Error]:', err);
      return [];
    }
  }

  /**
   * Tìm kiếm tất cả học viên liên kết với SĐT của phụ huynh (tìm trên cả SĐT chính & SĐT phụ)
   */
  static async findStudentsByParentPhone(phone) {
    const clean = normalizePhoneNumber(phone);
    if (!clean || !IS_FIREBASE_ENABLED || !db) return [];
    try {
      const colRef = collection(db, this.COLLECTION_NAME);
      const snap = await getDocs(colRef);
      if (snap.empty) return [];
      return snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((u) => {
          if (u.isDeleted || u.isMock || u.role !== USER_ROLES.STUDENT) return false;
          const p1 = normalizePhoneNumber(u.phoneNumber);
          const p2 = normalizePhoneNumber(u.secondaryPhone);
          return p1 === clean || p2 === clean;
        });
    } catch (err) {
      console.error('[UserService.findStudentsByParentPhone Error]:', err);
      return [];
    }
  }

  /**
   * Đồng bộ danh sách học viên ghi danh vào bộ lưu trữ Lớp học (Cloud Firestore `classes`)
   */
  static async syncStudentClasses(studentId, enrolledClassIds = []) {
    if (!studentId) return;
    const targetId = String(studentId).trim();
    const targetClassIds = Array.isArray(enrolledClassIds) ? enrolledClassIds : [];

    if (IS_FIREBASE_ENABLED && db) {
      try {
        const colRef = collection(db, 'classes');
        const snap = await getDocs(colRef);
        if (!snap.empty) {
          for (const docSnap of snap.docs) {
            const cls = docSnap.data();
            const clsDocId = docSnap.id;
            const currentStudentIds = Array.isArray(cls.studentIds) ? [...cls.studentIds] : [];
            const studentSet = new Set(currentStudentIds);
            const isEnrolled = targetClassIds.includes(clsDocId) || targetClassIds.includes(cls.id);

            let changed = false;
            if (isEnrolled && !studentSet.has(targetId)) {
              studentSet.add(targetId);
              changed = true;
            } else if (!isEnrolled && studentSet.has(targetId)) {
              studentSet.delete(targetId);
              changed = true;
            }

            if (changed) {
              const updatedList = Array.from(studentSet);
              await setDoc(doc(db, 'classes', clsDocId), {
                studentIds: updatedList,
                totalStudents: updatedList.length,
                updatedAt: new Date().toISOString(),
              }, { merge: true });
            }
          }
        }
      } catch (e) {
        console.warn('[UserService.syncStudentClasses] Firestore sync error:', e.message);
      }
    }
  }

  /**
   * Tạo / Đăng ký Người dùng mới với kiểm tra RBAC nghiêm ngặt:
   * - Admin: Toàn quyền tạo Giám đốc, Admin, Giáo vụ, Giáo viên, Kế toán, Học viên
   * - Giáo vụ: CHỈ được tạo Giáo vụ, Giáo viên, Học viên (CẤM tạo Admin hoặc Giám đốc)
   *
   * QUY TẮC NGHIỆP VỤ BẮT BUỘC:
   * 1. Director, Admin, Academic, Teacher, Accountant: Bắt buộc có Email
   * 2. Student: Cho phép không có Email nhưng bắt buộc phải có Số điện thoại (1 trong 2 trường)
   * 3. Số điện thoại và Email không được trùng giữa các tài khoản
   */
  static async createUser(actorUser, userData) {
    if (!actorUser) {
      throw new Error('Bạn cần đăng nhập để thực hiện chức năng này.');
    }

    const targetRole = userData.role || USER_ROLES.STUDENT;
    const allowedRoles = PermissionService.getAllowedCreatableRoles(actorUser.role);

    if (!allowedRoles.includes(targetRole)) {
      throw new Error(
        `Vai trò '${actorUser.role}' không được phép tạo tài khoản có vai trò '${targetRole}'.`
      );
    }

    const cleanEmail = userData.email ? String(userData.email).trim().toLowerCase() : '';
    const cleanPhone = normalizePhoneNumber(userData.phoneNumber);
    const cleanSecondaryPhone = normalizePhoneNumber(userData.secondaryPhone);
    const cleanEnglishName = userData.englishName?.trim() || toEnglishName(userData.name) || '';

    // Tự động tìm cụm gia đình của anh/chị/em đã có sẵn trong hệ thống qua SĐT chính hoặc SĐT phụ
    let targetFamilyId = userData.familyId;
    if (targetRole === USER_ROLES.STUDENT && !targetFamilyId) {
      const existingSiblings = [
        ...(await this.findStudentsByParentPhone(cleanPhone)),
        ...(cleanSecondaryPhone ? await this.findStudentsByParentPhone(cleanSecondaryPhone) : []),
      ];
      const matchedWithFamily = existingSiblings.find((s) => s.familyId);
      if (matchedWithFamily && matchedWithFamily.familyId) {
        targetFamilyId = matchedWithFamily.familyId;
      } else if (existingSiblings.length > 0) {
        targetFamilyId = generateFamilyId(existingSiblings[0].phoneNumber || cleanPhone);
      } else {
        targetFamilyId = generateFamilyId(cleanPhone);
      }
    } else if (!targetFamilyId && targetRole === USER_ROLES.STUDENT) {
      targetFamilyId = generateFamilyId(cleanPhone);
    }
    const parentUserId = userData.parentUserId || '';

    // 1. Số điện thoại là BẮT BUỘC cho tất cả các tài khoản
    if (!cleanPhone) {
      throw new Error('Số điện thoại là thông tin bắt buộc đối với tất cả các tài khoản.');
    }

    // 2. Tên Tiếng Anh (English Name) là BẮT BUỘC cho tất cả các tài khoản
    if (!cleanEnglishName) {
      throw new Error('Tên tiếng Anh (English Name) là thông tin bắt buộc.');
    }

    // 3. Kiểm tra điều kiện bắt buộc Email theo vai trò (Cán bộ/GV bắt buộc có email, Học viên không bắt buộc)
    if (targetRole !== USER_ROLES.STUDENT) {
      if (!cleanEmail) {
        throw new Error(
          `Tài khoản vai trò '${ROLE_LABELS.vi[targetRole] || targetRole}' bắt buộc phải có địa chỉ Email để vận hành công vụ.`
        );
      }
    }

    // 4. Kiểm tra tính duy nhất (chặn đúp cùng 1 bé, cho phép anh/chị/em cùng cụm gia đình)
    await this.checkDuplicateContact({
      name: userData.name,
      dateOfBirth: userData.dateOfBirth,
      confirmDistinctSameNameDob: Boolean(userData.confirmDistinctSameNameDob),
      email: cleanEmail,
      phoneNumber: cleanPhone,
      secondaryPhone: cleanSecondaryPhone,
      familyId: targetFamilyId,
      targetRole,
      actorUser,
    });

    // Sinh mã tự động chống trùng lặp 100% (Guard BG-20261211-03: Cấm ghi đè hồ sơ user đang tồn tại)
    const explicitCode = String(userData.code || userData.id || '').trim();
    let userCode = explicitCode;
    if (!userCode) {
      if (targetRole === USER_ROLES.LESSON_PLANNER) {
        if (!IS_FIREBASE_ENABLED || !db) throw new Error('Không thể cấp mã chuyên viên khi chưa kết nối dữ liệu.');
        const counterRef = doc(db, 'system_counters', 'lesson_planner');
        const nextCode = await runTransaction(db, async (tx) => {
          const counter = await tx.get(counterRef);
          let number = Number(counter.data()?.last || 0) + 1;
          let candidate = `LP${String(number).padStart(3, '0')}`;
          for (let probe = 0; probe < 25; probe++) {
            const candidateSnap = await tx.get(doc(db, this.COLLECTION_NAME, candidate));
            if (!candidateSnap.exists()) break;
            number += 1;
            candidate = `LP${String(number).padStart(3, '0')}`;
          }
          tx.set(counterRef, { last: number }, { merge: true });
          return candidate;
        });
        userCode = nextCode;
      } else {
        userCode = await this.allocateUniqueUserCode(targetRole);
      }
    }
    const userId = userCode;

    const newUser = {
      ...userData,
      password: PasswordHashService.hashPassword(userData.password || 'LakEducation@2026'),
      id: userId,
      code: userCode,
      name: userData.name?.trim(),
      englishName: cleanEnglishName,
      email: cleanEmail,
      phoneNumber: cleanPhone,
      secondaryPhone: cleanSecondaryPhone || '',
      parentPhone: userData.parentPhone || cleanPhone,
      tuitionStatus: userData.tuitionStatus || 'Chờ đối soát',
      enrolledClassIds: userData.enrolledClassIds || [],
      ixlUsername: userData.ixlUsername ? String(userData.ixlUsername).trim() : '',
      ixlPassword: userData.ixlPassword ? String(userData.ixlPassword).trim() : '',
      ixlSigninUrl: userData.ixlSigninUrl ? String(userData.ixlSigninUrl).trim() : '',
      familyId: targetFamilyId || '',
      parentUserId: parentUserId || '',
      role: targetRole,
      roleLabel: ROLE_LABELS.vi[targetRole] || targetRole,
      status: userData.status || USER_STATUS.ACTIVE,
      authProviders: resolveAuthProvidersByEmail(cleanEmail),
      avatar:
        userData.avatar ||
        `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(userCode)}`,
      extraInfo: userData.extraInfo || '',
      createdBy: actorUser.id || actorUser.code || 'SYSTEM',
      createdByName: actorUser.name || 'Quản trị viên',
      updatedBy: actorUser.id || actorUser.code || 'SYSTEM',
      updatedByName: actorUser.name || 'Quản trị viên',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    delete newUser.confirmDistinctSameNameDob;

    // 3. Lưu vào Cloud Firestore lakeducationdb (Guard BG-20261211-03 & BG-20261216-02: Khóa Transaction + chống Race tạo đúp cùng 1 bé)
    if (IS_FIREBASE_ENABLED && db) {
      try {
        const docRef = doc(db, this.COLLECTION_NAME, userId);
        const sanitizedRecord = sanitizeFirestoreData(newUser);
        await runTransaction(db, async (tx) => {
          const existingSnap = await tx.get(docRef);
          if (existingSnap.exists()) {
            throw new Error(`Mã tài khoản '${userId}' đã tồn tại trên hệ thống, từ chối ghi đè dữ liệu gốc.`);
          }
          tx.set(docRef, sanitizedRecord);
        });

        // [CONCURRENT DUPLICATE RACE GUARD]: Nếu 2 phiên Giáo vụ bấm Tạo cùng 1 bé ở cùng mili-giây,
        // giữ lại duy nhất bản ghi có khóa thời gian (createdAt + id) nhỏ nhất và tự động thu hồi bản đúp.
        if (targetRole === USER_ROLES.STUDENT && cleanPhone && newUser.name) {
          const targetCompName = normalizeComparableStudentName(newUser.name);
          const raceSnap = await getDocs(collection(db, this.COLLECTION_NAME));
          const sameChildActives = raceSnap.docs
            .map((d) => ({ docId: d.id, ...d.data() }))
            .filter(
              (u) =>
                isActiveUserProfile(u) &&
                String(u.role || '').toLowerCase() === USER_ROLES.STUDENT &&
                normalizePhoneNumber(u.phoneNumber) === cleanPhone &&
                normalizeComparableStudentName(u.name) === targetCompName
            )
            .sort((a, b) =>
              `${a.createdAt || ''}::${a.docId}`.localeCompare(`${b.createdAt || ''}::${b.docId}`)
            );

          if (sameChildActives.length > 1 && sameChildActives[0].docId !== userId) {
            const winner = sameChildActives[0];
            await updateDoc(docRef, {
              isDeleted: true,
              status: USER_STATUS.DELETED,
              deletedAt: new Date().toISOString(),
              deletedBy: 'SYSTEM_DEDUP_GUARD',
              deletedByRole: actorUser.role || 'system',
              deleteReason: `Auto-rollback concurrent duplicate of ${winner.code || winner.docId}`,
            });
            throw new Error(
              `Học viên '${winner.name}' (Mã ${winner.code || winner.docId}) với SĐT '${cleanPhone}' vừa được tạo đồng thời. Hệ thống đã chặn bản trùng.`
            );
          }
        }
        await this.syncPublicDirectoryAndSecurityProfile({
          ...newUser,
          rawPasswordForProvision: userData.password || 'LakEducation@2026',
        });

        // Đồng bộ familyId cho các anh chị em cùng cụm nếu chưa có hoặc khác mã
        if (targetRole === USER_ROLES.STUDENT && targetFamilyId) {
          try {
            const siblingsToSync = [
              ...(await this.findStudentsByParentPhone(cleanPhone)),
              ...(cleanSecondaryPhone ? await this.findStudentsByParentPhone(cleanSecondaryPhone) : []),
            ];
            for (const s of siblingsToSync) {
              const sDocId = s.firestoreDocId || s.id || s.code;
              if (sDocId && sDocId !== userId && s.familyId !== targetFamilyId) {
                await setDoc(doc(db, this.COLLECTION_NAME, sDocId), { familyId: targetFamilyId }, { merge: true });
              }
            }
          } catch (syncErr) {
            console.warn('[UserService.createUser] Lỗi đồng bộ familyId anh chị em:', syncErr.message);
          }
        }
      } catch (err) {
        console.error('[UserService] Lỗi lưu Firestore:', err.message);
        throw new Error(`Lỗi lưu vào Cloud Firestore: ${err.message}`);
      }
    }

    // 4. Tự động ghi nhật ký Audit Log
    await UserAuditService.logAction({
      actor: actorUser,
      action: AUDIT_ACTIONS.CREATE_USER,
      target: newUser,
      description: `${actorUser.name} (${actorUser.role}) đã tạo tài khoản mới: ${newUser.name} (${newUser.code} - ${newUser.roleLabel})`,
      changes: { newRecord: newUser },
    });

    // 5. Đồng bộ ghi danh vào các lớp học thực tế
    if (targetRole === USER_ROLES.STUDENT && Array.isArray(userData.enrolledClassIds)) {
      await this.syncStudentClasses(userId, userData.enrolledClassIds);
    }

    return newUser;
  }

  /**
   * Kích hoạt hoặc Vô hiệu hóa (Disable) tài khoản theo ma trận RBAC:
   * - Admin: Đổi trạng thái mọi tài khoản ngoại trừ chính mình & Root Admin
   * - Giám đốc: Đổi trạng thái Giáo vụ & Học viên
   * - Giáo vụ: Chỉ đổi trạng thái Học viên
   */
  static async toggleUserStatus(actorUser, targetUser, newStatus) {
    if (!actorUser) {
      throw new Error('Bạn cần đăng nhập để thực hiện chức năng này.');
    }

    if (!PermissionService.canChangeUserStatus(actorUser, targetUser)) {
      throw new Error('Bạn không có quyền thay đổi trạng thái hoạt động của tài khoản này.');
    }

    const targetDocId = targetUser.firestoreDocId || targetUser.id || targetUser.code;
    const previousStatus = targetUser.status || USER_STATUS.ACTIVE;
    const action =
      newStatus === USER_STATUS.ACTIVE
        ? AUDIT_ACTIONS.ACTIVATE_USER
        : AUDIT_ACTIONS.DISABLE_USER;

    // 1. Cập nhật Firestore lakeducationdb
    if (IS_FIREBASE_ENABLED && db) {
      try {
        const docRef = doc(db, this.COLLECTION_NAME, targetDocId);
        await updateDoc(docRef, {
          status: newStatus,
          updatedAt: new Date().toISOString(),
          updatedBy: actorUser.name || actorUser.id,
        });
        await this.syncPublicDirectoryAndSecurityProfile({ ...targetUser, id: targetDocId, status: newStatus });
      } catch (err) {
        console.warn('[UserService] Lỗi cập nhật Firestore, ghi nhận thay đổi local:', err.message);
      }
    }

    // 2. Tự động ghi nhật ký Audit Log
    await UserAuditService.logAction({
      actor: actorUser,
      action,
      target: targetUser,
      description: `${actorUser.name} (${actorUser.role}) đã ${newStatus === USER_STATUS.ACTIVE ? 'KÍCH HOẠT' : 'KHÓA / VÔ HIỆU HÓA'} tài khoản ${targetUser.name} (${targetUser.code || targetUser.id})`,
      changes: { previousStatus, newStatus },
    });

    return { ...targetUser, status: newStatus };
  }

  /**
   * Xóa MỀM (Soft-Delete) tài khoản người dùng:
   * - KHÔNG XÓA DỮ LIỆU KHỎI DATABASE: Đặt cờ isDeleted = true, lưu thời gian, người xóa và lý do xóa.
   * - Bắt buộc nhập lý do xóa để đảm bảo tính minh bạch & kiểm toán nghiệp vụ.
   * - Tuân thủ ma trận RBAC: Admin (trừ chính mình & Root Admin), Director (xóa Academic, Student), Academic (xóa Student).
   */
  static async deleteUser(actorUser, targetUser, deleteReason = '') {
    if (!actorUser) {
      throw new Error('Bạn cần đăng nhập để thực hiện chức năng này.');
    }

    if (!PermissionService.canDeleteUser(actorUser, targetUser)) {
      throw new Error('Bạn không có quyền xóa tài khoản này.');
    }

    const cleanReason = String(deleteReason || '').trim();
    if (!cleanReason) {
      throw new Error('Vui lòng nhập lý do xóa tài khoản để lưu vết kiểm toán.');
    }

    const targetDocId = targetUser.firestoreDocId || targetUser.id || targetUser.code;
    const now = new Date().toISOString();

    const softDeletePayload = {
      isDeleted: true,
      deletedAt: now,
      deletedBy: actorUser.name || actorUser.id,
      deletedByRole: actorUser.role,
      deletedByEmail: actorUser.email || '',
      deleteReason: cleanReason,
      status: USER_STATUS.DELETED,
      updatedAt: now,
    };

    if (targetUser.role === 'student') {
      softDeletePayload.enrolledClassIds = [];
      softDeletePayload.classesEnrolled = [];
      softDeletePayload.className = '';
    }

    // 1. Cập nhật cờ xóa mềm (Soft-delete flag) trên Cloud Firestore lakeducationdb
    if (IS_FIREBASE_ENABLED && db) {
      try {
        const docRef = doc(db, this.COLLECTION_NAME, targetDocId);
        await updateDoc(docRef, softDeletePayload);
        await this.syncPublicDirectoryAndSecurityProfile({ ...targetUser, id: targetDocId, ...softDeletePayload });

        // [BIDIRECTIONAL CONSISTENCY]: Gỡ học viên đã xóa khỏi tất cả danh sách studentIds của các lớp
        if (targetUser.role === 'student') {
          await this.syncStudentClasses(targetDocId, []);
        }
      } catch (err) {
        console.error('[UserService.deleteUser] Lỗi cập nhật cờ xóa Firestore:', err.message);
        throw new Error(`Lỗi cập nhật Firestore: ${err.message}`);
      }
    }

    // 2. Ghi nhật ký kiểm toán Audit Log chi tiết kèm lý do
    await UserAuditService.logAction({
      actor: actorUser,
      action: AUDIT_ACTIONS.DELETE_USER,
      target: targetUser,
      description: `${actorUser.name} (${actorUser.role}) đã XÓA (Soft-Delete) tài khoản ${targetUser.name} (${targetUser.code || targetUser.id}). Lý do: "${cleanReason}"`,
      changes: {
        isDeleted: true,
        deleteReason: cleanReason,
        previousStatus: targetUser.status,
      },
    });

    return {
      success: true,
      id: targetUser.id,
      code: targetUser.code,
      isDeleted: true,
      deleteReason: cleanReason,
    };
  }

  /**
   * Cập nhật thông tin chi tiết hồ sơ tài khoản (Edit User Profile):
   * - Admin: Sửa được mọi tài khoản (họ tên, email, sđt, role, avatar, ghi chú...)
   * - Giám đốc: Sửa được Giáo vụ và Học sinh
   * - Giáo vụ: Sửa được Học sinh
   * - Người dùng: Sửa được thông tin cá nhân của chính mình
   */
  static async updateUserProfile(actorUser, targetUser, updateData) {
    if (!actorUser) {
      throw new Error('Bạn cần đăng nhập để thực hiện chức năng này.');
    }

    if (!PermissionService.canEditUser(actorUser, targetUser)) {
      throw new Error('Bạn không có quyền chỉnh sửa tài khoản này.');
    }

    const targetDocId = targetUser.firestoreDocId || targetUser.id || targetUser.code;

    const rawEmail = updateData.email !== undefined ? updateData.email : targetUser.email;
    const cleanEmail = rawEmail ? String(rawEmail).trim().toLowerCase() : '';
    const rawPhone = updateData.phoneNumber !== undefined ? updateData.phoneNumber : targetUser.phoneNumber;
    const cleanPhone = normalizePhoneNumber(rawPhone);
    const rawSecondary = updateData.secondaryPhone !== undefined ? updateData.secondaryPhone : targetUser.secondaryPhone;
    const cleanSecondaryPhone = normalizePhoneNumber(rawSecondary);
    const rawEnglishName = updateData.englishName !== undefined ? updateData.englishName : (targetUser.englishName || toEnglishName(updateData.name || targetUser.name));
    const cleanEnglishName = rawEnglishName?.trim() || toEnglishName(updateData.name || targetUser.name);
    const targetRole = updateData.role || targetUser.role;
    const targetFamilyId = updateData.familyId !== undefined ? updateData.familyId : (targetUser.familyId || (targetRole === USER_ROLES.STUDENT ? generateFamilyId(cleanPhone) : ''));
    const parentUserId = updateData.parentUserId !== undefined ? updateData.parentUserId : (targetUser.parentUserId || '');

    // 1. Số điện thoại là BẮT BUỘC cho tất cả các tài khoản khi cập nhật
    if (!cleanPhone) {
      throw new Error('Số điện thoại là thông tin bắt buộc đối với tất cả các tài khoản.');
    }

    // 2. Tên Tiếng Anh (English Name) là BẮT BUỘC cho tất cả các tài khoản
    if (!cleanEnglishName) {
      throw new Error('Tên tiếng Anh (English Name) là thông tin bắt buộc.');
    }

    // 3. Kiểm tra điều kiện bắt buộc Email theo vai trò (Cán bộ/GV bắt buộc có email, Học viên không bắt buộc)
    if (targetRole !== USER_ROLES.STUDENT) {
      if (!cleanEmail) {
        throw new Error(
          `Tài khoản vai trò '${ROLE_LABELS.vi[targetRole] || targetRole}' bắt buộc phải có địa chỉ Email để vận hành công vụ.`
        );
      }
    }

    // 4. Kiểm tra trùng lặp với tài khoản khác (cho phép chung familyId)
    await this.checkDuplicateContact({
      name: updateData.name !== undefined ? updateData.name : targetUser.name,
      dateOfBirth: updateData.dateOfBirth !== undefined ? updateData.dateOfBirth : targetUser.dateOfBirth,
      confirmDistinctSameNameDob: Boolean(updateData.confirmDistinctSameNameDob ?? true),
      email: cleanEmail,
      phoneNumber: cleanPhone,
      secondaryPhone: cleanSecondaryPhone,
      familyId: targetFamilyId,
      targetRole,
      excludeUserId: targetUser.id || targetUser.code,
      actorUser,
    });

    const updatedUser = {
      ...targetUser,
      ...updateData,
      name: updateData.name?.trim() || targetUser.name,
      englishName: cleanEnglishName,
      email: cleanEmail,
      authProviders: resolveAuthProvidersByEmail(cleanEmail),
      phoneNumber: cleanPhone,
      secondaryPhone: cleanSecondaryPhone || '',
      familyId: targetFamilyId || '',
      parentUserId: parentUserId || '',
      ixlUsername:
        updateData.ixlUsername !== undefined
          ? String(updateData.ixlUsername || '').trim()
          : (targetUser.ixlUsername || ''),
      ixlPassword:
        updateData.ixlPassword !== undefined
          ? String(updateData.ixlPassword || '').trim()
          : (targetUser.ixlPassword || ''),
      ixlSigninUrl:
        updateData.ixlSigninUrl !== undefined
          ? String(updateData.ixlSigninUrl || '').trim()
          : (targetUser.ixlSigninUrl || ''),
      extraInfo: updateData.extraInfo !== undefined ? updateData.extraInfo : (targetUser.extraInfo || ''),
      avatar: updateData.avatar || targetUser.avatar,
      updatedAt: new Date().toISOString(),
      updatedBy: actorUser.id || actorUser.code || 'SYSTEM',
      updatedByName: actorUser.name || 'Quản trị viên',
    };

    // Chỉ Admin mới được phép thay đổi Role
    if (actorUser.role === USER_ROLES.ADMIN && updateData.role && updateData.role !== targetUser.role) {
      updatedUser.role = updateData.role;
      updatedUser.roleLabel = ROLE_LABELS.vi[updateData.role] || updateData.role;
    }

    // Cho phép đổi trạng thái nếu có quyền
    if (updateData.status && updateData.status !== targetUser.status) {
      if (PermissionService.canChangeUserStatus(actorUser, targetUser)) {
        updatedUser.status = updateData.status;
      }
    }

    // Đồng bộ mật khẩu mới nếu có cập nhật (tự động băm Bcrypt)
    if (updateData.password && String(updateData.password).trim()) {
      updatedUser.password = PasswordHashService.hashPassword(String(updateData.password).trim());
    } else if (updateData.newPassword && String(updateData.newPassword).trim()) {
      updatedUser.password = PasswordHashService.hashPassword(String(updateData.newPassword).trim());
    }
    delete updatedUser.newPassword;
    delete updatedUser.confirmDistinctSameNameDob;

    // 1. Cập nhật Firestore (loại bỏ triệt để các trường undefined)
    const cleanPayload = sanitizeFirestoreData(updatedUser);
    if (IS_FIREBASE_ENABLED && db) {
      try {
        const docRef = doc(db, this.COLLECTION_NAME, targetDocId);
        await setDoc(docRef, cleanPayload, { merge: true });
        const rawPwd = updateData.password || updateData.newPassword || undefined;
        await this.syncPublicDirectoryAndSecurityProfile({
          ...cleanPayload,
          ...(rawPwd ? { rawPasswordForProvision: String(rawPwd).trim() } : {}),
        });
      } catch (err) {
        console.error('[UserService.updateUserProfile] Lỗi cập nhật Firestore:', err.message);
        throw new Error(`Lỗi lưu Firestore: ${err.message}`);
      }
    }

    // 2. Ghi nhật ký kiểm toán Audit Log
    await UserAuditService.logAction({
      actor: actorUser,
      action: AUDIT_ACTIONS.UPDATE_USER,
      target: updatedUser,
      description: `${actorUser.name} (${actorUser.role}) đã CẬP NHẬT HỒ SƠ của ${updatedUser.name} (${updatedUser.code || updatedUser.id})`,
      changes: updateData,
    });

    // 3. Đồng bộ danh sách học viên ghi danh vào các lớp học thực tế
    if (targetRole === USER_ROLES.STUDENT && Array.isArray(updateData.enrolledClassIds)) {
      await this.syncStudentClasses(targetUser.id || targetUser.code, updateData.enrolledClassIds);
    }

    return updatedUser;
  }

  /**
   * Cập nhật ảnh đại diện người dùng sau khi đã upload lên Google Drive:
   * - Chỉ Giáo vụ, Giám đốc và Admin mới có quyền thực hiện
   * - Lưu URL ảnh và fileId của Google Drive vào Firestore lakeducationdb
   * - Tự động ghi nhật ký Audit Log
   */
  static async updateAvatar(actorUser, targetUser, avatarUrl, fileMetadata = {}) {
    if (!actorUser) {
      throw new Error('Bạn cần đăng nhập để thực hiện chức năng này.');
    }

    if (!PermissionService.canUploadAvatar(actorUser.role)) {
      throw new Error('Chỉ có Giáo vụ, Giám đốc và Admin mới có quyền cập nhật ảnh đại diện.');
    }

    const targetDocId = targetUser.firestoreDocId || targetUser.id || targetUser.code;
    const now = new Date().toISOString();
    const cleanAvatarUrl = DriveStorageService.formatAvatarUrl(avatarUrl, 400);
    const cleanOriginalUrl = fileMetadata.avatarOriginal || targetUser.avatarOriginal || cleanAvatarUrl;

    const updatedUser = {
      ...targetUser,
      avatar: cleanAvatarUrl, // Hình đã crop chuẩn khung tròn để hiển thị trên toàn hệ thống
      avatarOriginal: cleanOriginalUrl, // Hình đầy đủ nguyên vẹn (Full Original)
      avatarCropData: fileMetadata.avatarCropData || targetUser.avatarCropData || null, // Metadata crop (zoom, pan, rotation)
      avatarDriveFileId: fileMetadata.id || fileMetadata.cropFileId || targetUser.avatarDriveFileId || '',
      avatarOriginalDriveFileId: fileMetadata.originalFileId || targetUser.avatarOriginalDriveFileId || '',
      updatedAt: now,
      updatedBy: actorUser.name || actorUser.id,
    };

    // 1. Cập nhật Firestore
    if (IS_FIREBASE_ENABLED && db) {
      try {
        const docRef = doc(db, this.COLLECTION_NAME, targetDocId);
        await setDoc(docRef, sanitizeFirestoreData(updatedUser), { merge: true });
      } catch (err) {
        console.error('[UserService.updateAvatar] Lỗi lưu Firestore:', err.message);
        throw new Error(`Lỗi cập nhật ảnh vào Firestore: ${err.message}`);
      }
    }

    // 2. Ghi nhật ký kiểm toán Audit Log
    await UserAuditService.logAction({
      actor: actorUser,
      action: AUDIT_ACTIONS.UPDATE_USER,
      target: updatedUser,
      description: `${actorUser.name} (${actorUser.role}) đã CẬP NHẬT ẢNH ĐẠI DIỆN cho ${updatedUser.name} (${updatedUser.code || updatedUser.id}) [Đầy đủ & Đã crop]`,
      changes: {
        avatar: cleanAvatarUrl,
        avatarOriginal: cleanOriginalUrl,
        driveFileId: fileMetadata.id || '',
      },
    });

    return updatedUser;
  }

  /**
   * Tự động sinh mã nhân sự / học viên theo Role
   */
  static generateUserCode(role, fourDigits = false) {
    const randomNum = fourDigits
      ? Math.floor(1000 + Math.random() * 9000)
      : Math.floor(100 + Math.random() * 900);
    switch (role) {
      case USER_ROLES.ADMIN:
        return `ADM${randomNum}`;
      case USER_ROLES.DIRECTOR:
        return `DIR${randomNum}`;
      case USER_ROLES.ACADEMIC:
        return `ACA${randomNum}`;
      case USER_ROLES.TEACHER:
        return `GV${randomNum}`;
      case USER_ROLES.ACCOUNTANT:
        return `ACC${randomNum}`;
      case USER_ROLES.STUDENT:
      default:
        return `HV${randomNum}`;
    }
  }

  /**
   * Cấp phát mã người dùng duy nhất đã đối chiếu trực tiếp trên Cloud Firestore `users`
   * (Guard BG-20261211-03: Chống đụng độ xác suất cao khi kho HV100..HV999 có 520+ học viên)
   */
  static async allocateUniqueUserCode(role) {
    if (!IS_FIREBASE_ENABLED || !db) {
      return this.generateUserCode(role);
    }
    for (let attempt = 0; attempt < 40; attempt++) {
      const useFourDigits = attempt >= 18;
      const candidate = this.generateUserCode(role, useFourDigits);
      try {
        const snap = await getDoc(doc(db, this.COLLECTION_NAME, candidate));
        if (!snap.exists()) {
          return candidate;
        }
      } catch {
        // Fallback sang danh sách hiện có nếu getDoc lẻ gặp trở ngại
        break;
      }
    }
    const allSnap = await getDocs(collection(db, this.COLLECTION_NAME)).catch(() => null);
    const usedIds = new Set(allSnap ? allSnap.docs.map((d) => String(d.id).toUpperCase()) : []);
    for (let i = 0; i < 200; i++) {
      const candidate = this.generateUserCode(role, i >= 50);
      if (!usedIds.has(candidate.toUpperCase())) {
        return candidate;
      }
    }
    throw new Error('Không thể cấp phát mã tài khoản mới không trùng lặp. Vui lòng thử lại.');
  }

  /**
   * Đồng bộ toàn bộ tài khoản mẫu (với Admin mặc định phamquocbao87@gmail.com) lên Firestore
   */
  static async seedInitialUsersToFirestore(actorUser) {
    if (!IS_FIREBASE_ENABLED || !db) return { success: false, count: 0 };

    const initialUsers = buildAllSystemUsersDirectory();
    let seededCount = 0;

    for (const u of initialUsers) {
      const docRef = doc(db, this.COLLECTION_NAME, u.id);
      const docSnap = await getDoc(docRef);
      if (!docSnap.exists()) {
        const payload = {
          ...u,
          status: USER_STATUS.ACTIVE,
          authProviders: ['google', 'password'],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        await setDoc(docRef, payload);
        seededCount++;
      }
    }

    if (seededCount > 0 && actorUser) {
      await UserAuditService.logAction({
        actor: actorUser,
        action: AUDIT_ACTIONS.UPDATE_USER,
        target: { code: 'ALL', name: 'Database Seed', role: 'admin' },
        description: `${actorUser.name} đã đồng bộ ${seededCount} tài khoản mẫu lên Cloud Firestore lakeducationdb`,
      });
    }

    return { success: true, count: seededCount };
  }
}

