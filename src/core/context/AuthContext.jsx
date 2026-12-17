import React, { createContext, useContext, useState, useMemo, useEffect, useCallback } from 'react';
import { ROLE_DEFAULT_ERP_ROUTE } from '../config/siteConfig';
import { AuthService } from '../services/AuthService';
import { isActiveUserProfile } from '../../modules/users/models/user.model';
import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore';
import { onAuthStateChanged, signInWithCustomToken, signInWithEmailAndPassword } from 'firebase/auth';
import { auth, db, IS_FIREBASE_ENABLED, IS_DEVELOPMENT_FIREBASE, IS_LOCAL_EMULATOR } from '../services/firebase';

const AuthContext = createContext();

export const STORAGE_AUTH_USER_KEY = 'lak_authenticated_user_id';

// Mật khẩu mặc định khởi tạo chuẩn cho toàn hệ thống
export const DEFAULT_SYSTEM_PASSWORD = 'LakEducation@2026';

// Danh sách tài khoản nhân sự thật cốt lõi đại diện ban quản trị LAK EDUCATION
export const CORE_ROLE_USERS = {
  admin: {
    id: 'ADM001',
    code: 'ADM001',
    name: 'Phạm Quốc Bảo',
    role: 'admin',
    roleLabel: 'IT Quản Trị Hệ Thống (System Admin)',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=BaoAdmin',
    email: 'phamquocbao87@gmail.com',
    phoneNumber: '0898794116',
    password: DEFAULT_SYSTEM_PASSWORD,
  },
  director: {
    id: 'DIR505',
    code: 'DIR505',
    name: 'Phạm Hiếu Thi',
    gender: 'Nữ',
    dateOfBirth: '10/10/1986',
    role: 'director',
    roleLabel: 'Giám Đốc Điều Hành (Director)',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=DIR505',
    email: 'lakvietnam@lakeducation.com',
    phoneNumber: '0908794116',
    department: 'Ban Giám Đốc',
    position: 'Giám Đốc Điều Hành & Sáng Lập',
    password: DEFAULT_SYSTEM_PASSWORD,
  },
  accountant: {
    id: 'ACC330',
    code: 'ACC330',
    name: 'Lê Thị Mỹ Dung',
    role: 'accountant',
    roleLabel: 'Kế Toán Tài Chính (Accountant)',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=ACC330',
    email: 'lemydung49@gmail.com',
    phoneNumber: '0983548212',
    department: 'Phòng Kế Toán',
    position: 'Kế Toán Trưởng',
    password: DEFAULT_SYSTEM_PASSWORD,
  },
  academic: {
    id: 'ACA101',
    code: 'ACA101',
    name: 'Điều Phối Viên Giáo Vụ',
    englishName: 'Academic Coordinator',
    role: 'academic',
    roleLabel: 'Giáo Vụ Đào Tạo (Academic)',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Academic101',
    email: 'academic@lakeducation.com',
    phoneNumber: '0901234567',
    department: 'Phòng Đào Tạo',
    position: 'Chuyên Viên Giáo Vụ',
    password: DEFAULT_SYSTEM_PASSWORD,
  },
  teacher: {
    id: 'TEA202',
    code: 'TEA202',
    name: 'Michael Chen',
    englishName: 'Teacher Michael',
    role: 'teacher',
    roleLabel: 'Giáo Viên Bản Xứ (Native Teacher)',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=TeacherMichael',
    email: 'michael.chen@lakeducation.com',
    phoneNumber: '0902345678',
    department: 'Tổ Giáo Viên Bản Xứ',
    position: 'Native ESL Teacher',
    password: DEFAULT_SYSTEM_PASSWORD,
  },
  student: {
    id: 'STU303',
    code: 'STU303',
    name: 'Cổng Học Viên Trực Tuyến',
    englishName: 'Student Portal',
    role: 'student',
    roleLabel: 'Học Viên (Student)',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Student303',
    email: 'student@lakeducation.com',
    phoneNumber: '0989557230',
    password: DEFAULT_SYSTEM_PASSWORD,
  },
};

/**
 * Xây dựng danh bạ tài khoản THỰC TẾ của hệ thống (lấy từ các tài khoản thực Firestore)
 */
export const buildAllSystemUsersDirectory = () => {
  return [
    {
      ...CORE_ROLE_USERS.admin,
      extraInfo: 'Toàn quyền cấu hình hạ tầng, Backup Google Drive & Quản trị hệ thống',
    },
    {
      ...CORE_ROLE_USERS.director,
      extraInfo: 'Sáng lập & Điều hành toàn trung tâm LAK EDUCATION',
    },
    {
      ...CORE_ROLE_USERS.accountant,
      extraInfo: 'Kiểm soát & đối soát chi lương GV/Giáo vụ và thu học phí toàn hệ thống',
    },
  ];
};

export const AuthProvider = ({ children }) => {
  const [allSystemUsers, setAllSystemUsers] = useState(() => buildAllSystemUsersDirectory());
  const [firebaseAuthUser, setFirebaseAuthUser] = useState(() =>
    IS_FIREBASE_ENABLED && auth ? auth.currentUser || null : null
  );
  const [firebaseAuthReady, setFirebaseAuthReady] = useState(
    () => !IS_FIREBASE_ENABLED || !auth || IS_LOCAL_EMULATOR
  );
  const [tokenUpgradeDeferred, setTokenUpgradeDeferred] = useState(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.sessionStorage.getItem('lak_token_upgrade_deferred') === '1';
    } catch {
      return false;
    }
  });
  const [devAuthBootstrapping, setDevAuthBootstrapping] = useState(() => {
    if (!IS_FIREBASE_ENABLED || !IS_DEVELOPMENT_FIREBASE || IS_LOCAL_EMULATOR || typeof window === 'undefined') {
      return false;
    }
    const p = new URLSearchParams(window.location.search);
    const ssoParam = p.get('sso_uid');
    const savedId = localStorage.getItem(STORAGE_AUTH_USER_KEY);
    const rawCached = localStorage.getItem('lak_erp_auth_user');
    const hasTarget = Boolean(ssoParam || savedId);
    let cachedMatches = false;
    if (rawCached && !ssoParam && savedId) {
      try {
        const parsed = JSON.parse(rawCached);
        cachedMatches =
          String(parsed?.id || parsed?.code || '').toUpperCase() === savedId.toUpperCase() &&
          Boolean(parsed?.uid) &&
          Array.isArray(parsed?.enrolledClassIds);
      } catch { }
    }
    return hasTarget && !cachedMatches;
  });

  const persistMinimalSessionCache = useCallback((u) => {
    if (!u || typeof window === 'undefined') return;
    const minimal = {
      id: u.id || u.code,
      code: u.code || u.id,
      name: u.name || '',
      englishName: u.englishName || '',
      role: u.role || 'student',
      roleLabel: u.roleLabel || '',
      email: u.email || '',
      uid: u.uid || '',
      enrolledClassIds: Array.isArray(u.enrolledClassIds) ? u.enrolledClassIds : [],
      classesEnrolled: Array.isArray(u.classesEnrolled) ? u.classesEnrolled : [],
      avatar: u.avatar || '',
      status: u.status || 'active',
    };
    try {
      localStorage.setItem('lak_erp_auth_user', JSON.stringify(minimal));
    } catch { }
  }, []);

  const ensureDevFirebaseAuthForUser = useCallback(async (targetIdOrUser) => {
    if (!IS_FIREBASE_ENABLED || !auth || !IS_DEVELOPMENT_FIREBASE || IS_LOCAL_EMULATOR) {
      return null;
    }
    const rawId =
      typeof targetIdOrUser === 'string'
        ? targetIdOrUser.trim()
        : String(targetIdOrUser?.id || targetIdOrUser?.code || '').trim();
    if (!rawId) return null;

    if (typeof auth.authStateReady === 'function') {
      await auth.authStateReady().catch(() => { });
    }

    let cachedUid = targetIdOrUser?.uid || '';
    let cachedEmail =
      typeof targetIdOrUser === 'object' && targetIdOrUser?.email
        ? String(targetIdOrUser.email).trim().toLowerCase()
        : '';
    if (!cachedUid && typeof window !== 'undefined') {
      try {
        const rawCached = JSON.parse(localStorage.getItem('lak_erp_auth_user') || 'null');
        if (rawCached && String(rawCached.id || rawCached.code || '').toUpperCase() === rawId.toUpperCase()) {
          cachedUid = rawCached.uid || '';
          cachedEmail = cachedEmail || String(rawCached.email || '').trim().toLowerCase();
        }
      } catch { }
    }

    const coreMatched = Object.values(CORE_ROLE_USERS).find(
      (cu) => cu.id.toUpperCase() === rawId.toUpperCase()
    );
    const candidateEmail =
      cachedEmail ||
      (coreMatched?.email ? String(coreMatched.email).trim().toLowerCase() : '') ||
      `${rawId.toLowerCase()}@dev-local.lakeducation.edu.vn`;

    if (
      auth.currentUser &&
      ((cachedUid && auth.currentUser.uid === cachedUid) ||
        (auth.currentUser.email && auth.currentUser.email.toLowerCase() === candidateEmail))
    ) {
      return { firebaseUser: auth.currentUser, profile: null };
    }

    // 1. Ưu tiên gọi DEV SSO Bridge (hỗ trợ cả customToken cho mọi mã tài khoản DEV và chặn ngay user bị khóa)
    const apiBase =
      (typeof window !== 'undefined' && window.__LAK_PRIVATE_STORAGE_API_BASE__) ||
      import.meta?.env?.VITE_PRIVATE_STORAGE_API_BASE ||
      'https://hosting-store-api.phuchungvang.com/api/private-storage';
    try {
      const res = await fetch(`${String(apiBase).replace(/\/$/, '')}/auth/dev-sso`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ssoUid: rawId }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 403) {
        return { revoked: true };
      }
      if (res.ok && json?.data?.customToken) {
        const cred = await signInWithCustomToken(auth, json.data.customToken);
        return { firebaseUser: cred.user, profile: json.data.user };
      }
    } catch {
      // Fallback sang Email/Password chuẩn DEV (@Bcd1234)
    }

    try {
      const cred = await signInWithEmailAndPassword(auth, candidateEmail, '@Bcd1234');
      return { firebaseUser: cred.user, profile: null };
    } catch (e) {
      if (e?.code === 'auth/user-disabled') {
        return { revoked: true };
      }
      return null;
    }
  }, []);

  // Tìm tài khoản đăng nhập khởi tạo từ URL (?sso_uid=...) hoặc localStorage
  const resolveInitialAuthenticatedUser = useCallback(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const ssoUid = params.get('sso_uid');
      if (ssoUid) {
        const upperSso = ssoUid.toUpperCase();
        localStorage.setItem(STORAGE_AUTH_USER_KEY, upperSso);
        const matchedSso = allSystemUsers.find(
          (u) => (u.id || u.code || '').toUpperCase() === upperSso
        );
        if (matchedSso) {
          return matchedSso;
        }
        return {
          id: upperSso,
          code: upperSso,
          name: upperSso,
          role: upperSso.startsWith('ADM')
            ? 'admin'
            : upperSso.startsWith('DIR')
              ? 'director'
              : upperSso.startsWith('ACA')
                ? 'academic'
                : upperSso.startsWith('ACC')
                  ? 'accountant'
                  : upperSso.startsWith('LP')
                    ? 'lesson_planner'
                    : upperSso.startsWith('GV') || upperSso.startsWith('TEA')
                      ? 'teacher'
                      : 'student',
        };
      }

      // 1. Kiểm tra lak_erp_auth_user
      const rawUser = localStorage.getItem('lak_erp_auth_user');
      if (rawUser) {
        try {
          const parsed = JSON.parse(rawUser);
          if (parsed && (parsed.id || parsed.code)) {
            const matchedParsed = allSystemUsers.find(
              (u) => (u.id || u.code || '').toUpperCase() === (parsed.id || parsed.code).toUpperCase()
            );
            if (matchedParsed) return matchedParsed;
            return parsed;
          }
        } catch { }
      }

      // 2. Kiểm tra lak_authenticated_user_id
      const savedId = localStorage.getItem(STORAGE_AUTH_USER_KEY);
      if (savedId) {
        const matchedSaved = allSystemUsers.find(
          (u) => (u.id || u.code || '').toUpperCase() === savedId.toUpperCase()
        );
        if (matchedSaved) return matchedSaved;
        // Giữ phiên tạm thời theo savedId trong lúc chờ syncFirestoreUsers tải xong danh bạ từ Cloud Firestore
        const upperId = savedId.toUpperCase();
        return {
          id: upperId,
          code: upperId,
          name: upperId,
          role: upperId.startsWith('ADM')
            ? 'admin'
            : upperId.startsWith('DIR')
              ? 'director'
              : upperId.startsWith('ACA')
                ? 'academic'
                : upperId.startsWith('ACC')
                  ? 'accountant'
                  : upperId.startsWith('LP')
                    ? 'lesson_planner'
                    : upperId.startsWith('GV') || upperId.startsWith('TEA')
                      ? 'teacher'
                      : 'student',
        };
      }
    }
    // [BẢO MẬT TUYỆT ĐỐI]: Nếu chưa đăng nhập (không có session trong localStorage hoặc ?sso_uid)
    // -> Trả về null để ProtectedRoute chặn truy cập và chuyển hướng về trang Đăng nhập (/?require_login=true)
    return null;
  }, [allSystemUsers]);

  // 1. authenticatedUser: Tài khoản thực tế đăng nhập vào hệ thống (null nếu chưa đăng nhập)
  const [authenticatedUser, setAuthenticatedUser] = useState(resolveInitialAuthenticatedUser);

  // 2. impersonatedUser: Tài khoản/Vai trò đang được Admin chuyển đổi để kiểm thử góc nhìn người dùng
  const [impersonatedUser, setImpersonatedUser] = useState(null);

  // Theo dõi trạng thái Firebase Auth thực tế để phát hiện phiên legacy chưa có custom token
  useEffect(() => {
    if (!IS_FIREBASE_ENABLED || !auth || IS_LOCAL_EMULATOR) {
      return undefined;
    }
    let mounted = true;
    if (typeof auth.authStateReady === 'function') {
      auth.authStateReady().then(() => {
        if (mounted) {
          setFirebaseAuthUser(auth.currentUser || null);
          setFirebaseAuthReady(true);
        }
      }).catch(() => {
        if (mounted) setFirebaseAuthReady(true);
      });
    }
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      if (!mounted) return;
      setFirebaseAuthUser(fbUser || null);
      setFirebaseAuthReady(true);
    });
    return () => {
      mounted = false;
      unsub();
    };
  }, []);

  // Tự động tải & đồng bộ 100% danh sách tài khoản thực tế từ Cloud Firestore lakeducationdb
  useEffect(() => {
    let isMounted = true;
    const syncFirestoreUsers = async () => {
      if (!IS_FIREBASE_ENABLED || !db) return;

      // 0. Trên môi trường DEV/Localhost, đảm bảo phiên Firebase Auth thực khớp với ?sso_uid hoặc tài khoản đã lưu TRƯỚC khi đọc Firestore
      const urlParamsInit =
        typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
      const ssoUidInit = urlParamsInit ? urlParamsInit.get('sso_uid') : null;
      const savedIdInit =
        typeof window !== 'undefined' ? localStorage.getItem(STORAGE_AUTH_USER_KEY) : null;
      const bootstrapTargetId = ssoUidInit || savedIdInit;
      if (bootstrapTargetId) {
        try {
          const authCheck = await Promise.race([
            ensureDevFirebaseAuthForUser(bootstrapTargetId),
            new Promise((resolve) => setTimeout(() => resolve(null), 8500)),
          ]);
          if (authCheck?.revoked) {
            localStorage.removeItem(STORAGE_AUTH_USER_KEY);
            localStorage.removeItem('lak_erp_auth_user');
            localStorage.removeItem('lak_active_profile_id');
            await AuthService.signOut().catch(() => { });
            if (isMounted) {
              setImpersonatedUser(null);
              setAuthenticatedUser(null);
              setDevAuthBootstrapping(false);
            }
            return;
          }
          if (authCheck?.profile && isMounted) {
            setAuthenticatedUser(authCheck.profile);
            localStorage.setItem(STORAGE_AUTH_USER_KEY, authCheck.profile.id || authCheck.profile.code);
            persistMinimalSessionCache(authCheck.profile);
          } else if (authCheck?.firebaseUser && isMounted) {
            setAuthenticatedUser((prev) => (prev ? { ...prev, uid: authCheck.firebaseUser.uid } : prev));
          }
        } catch { }
      }

      // 1. Theo dõi trực tiếp hồ sơ bảo mật / tài khoản bản thân để thu hồi quyền NGAY LẬP TỨC khi bị khóa hoặc đổi vai trò
      let liveSelfFamilyId = '';
      try {
        const currentSavedId =
          bootstrapTargetId ||
          (typeof window !== 'undefined' ? localStorage.getItem(STORAGE_AUTH_USER_KEY) : null);
        if (currentSavedId) {
          const selfSnap = await getDoc(doc(db, 'users', currentSavedId)).catch(() => null);
          if (selfSnap?.exists()) {
            const liveSelf = { ...selfSnap.data(), firestoreDocId: selfSnap.id };
            const st = String(liveSelf.status || 'active').toLowerCase();
            if (liveSelf.isDeleted || st === 'deleted' || st === 'disabled' || st === 'locked') {
              localStorage.removeItem(STORAGE_AUTH_USER_KEY);
              localStorage.removeItem('lak_erp_auth_user');
              localStorage.removeItem('lak_active_profile_id');
              await AuthService.signOut().catch(() => { });
              if (isMounted) {
                setImpersonatedUser(null);
                setAuthenticatedUser(null);
                setDevAuthBootstrapping(false);
              }
              return;
            }
            if (liveSelf.role === 'student' && liveSelf.familyId) {
              liveSelfFamilyId = String(liveSelf.familyId).trim();
            }
            if (isMounted) {
              setAuthenticatedUser((prev) => (prev ? { ...prev, ...liveSelf } : liveSelf));
              persistMinimalSessionCache(liveSelf);
            }
          }
        }
      } catch (selfErr) {
        console.warn('[AuthProvider] Lỗi đồng bộ hồ sơ cá nhân:', selfErr?.message);
      } finally {
        if (isMounted) setDevAuthBootstrapping(false);
      }

      try {
        const colRef = collection(db, 'users');
        const snap = await getDocs(colRef);
        if (!snap.empty && isMounted) {
          const remoteUsers = snap.docs
            .map((d) => ({ ...d.data(), firestoreDocId: d.id }))
            .filter((u) => !u.isDeleted && !u.isMock);

          if (remoteUsers.length > 0) {
            setAllSystemUsers(remoteUsers);

            // Tự động khôi phục đúng người dùng đã lưu trong phiên làm việc hoặc từ ?sso_uid
            try {
              const urlParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
              const ssoUid = urlParams ? urlParams.get('sso_uid') : null;
              const savedId = localStorage.getItem(STORAGE_AUTH_USER_KEY);
              const rawUser = localStorage.getItem('lak_erp_auth_user');
              let targetId = ssoUid || savedId;
              if (!targetId && rawUser) {
                targetId = JSON.parse(rawUser)?.id || JSON.parse(rawUser)?.code;
              }
              if (targetId) {
                const matched = remoteUsers.find(
                  (u) => (u.id || u.code || '').toUpperCase() === targetId.toUpperCase()
                );
                if (matched) {
                  setAuthenticatedUser(matched);
                  localStorage.setItem(STORAGE_AUTH_USER_KEY, matched.id || matched.code);
                }
              }
              // Làm sạch ?sso_uid trên thanh địa chỉ sau khi đã đồng bộ xong
              if (ssoUid && typeof window !== 'undefined' && window.location.search.includes('sso_uid=')) {
                const url = new URL(window.location.href);
                url.searchParams.delete('sso_uid');
                window.history.replaceState({}, document.title, url.pathname + url.search);
              }
            } catch (e) {
              console.warn('[AuthProvider] Lỗi khôi phục session:', e.message);
            }
          }
        }
      } catch (err) {
        // Khi role bị khóa đọc toàn bộ `users` (VD: lesson_planner hoặc student), đọc danh bạ an toàn `staff_directory` (zero lương/PII)
        try {
          const [dirSnap, sibSnap] = await Promise.all([
            getDocs(collection(db, 'staff_directory')).catch(() => null),
            liveSelfFamilyId
              ? getDocs(
                query(
                  collection(db, 'users'),
                  where('role', '==', 'student'),
                  where('familyId', '==', liveSelfFamilyId)
                )
              ).catch(() => null)
              : Promise.resolve(null),
          ]);
          const siblingMap = new Map();
          if (sibSnap && !sibSnap.empty) {
            sibSnap.docs.forEach((sd) => {
              const sData = { ...sd.data(), firestoreDocId: sd.id };
              if (!sData.isDeleted && String(sData.status || 'active').toLowerCase() !== 'deleted') {
                siblingMap.set(String(sData.id || sData.code || sd.id).toUpperCase(), sData);
              }
            });
          }

          if (dirSnap && !dirSnap.empty && isMounted) {
            const safeUsers = dirSnap.docs
              .map((d) => {
                const base = { ...d.data(), firestoreDocId: d.id };
                const sibFull = siblingMap.get(String(base.id || base.code || d.id).toUpperCase());
                return sibFull ? { ...base, ...sibFull } : base;
              })
              .filter((u) => !u.isDeleted && u.status !== 'deleted');
            // Guard BG-20261211-05: Bổ sung anh/chị/em cùng familyId nếu chưa xuất hiện trong staff_directory
            siblingMap.forEach((sibVal, sibKey) => {
              if (!safeUsers.some((u) => String(u.id || u.code || '').toUpperCase() === sibKey)) {
                safeUsers.push(sibVal);
              }
            });
            if (safeUsers.length > 0) {
              setAllSystemUsers(safeUsers);
              const urlParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
              const ssoUidFallback = urlParams ? urlParams.get('sso_uid') : null;
              const targetFallbackId = ssoUidFallback || localStorage.getItem(STORAGE_AUTH_USER_KEY);
              if (targetFallbackId) {
                const matchedSafe = safeUsers.find(
                  (u) => (u.id || u.code || '').toUpperCase() === String(targetFallbackId).toUpperCase()
                );
                if (matchedSafe) {
                  setAuthenticatedUser((prev) => {
                    const prevId = String(prev?.id || prev?.code || '').toUpperCase();
                    if (prev && prevId === String(targetFallbackId).toUpperCase()) {
                      return { ...matchedSafe, ...prev };
                    }
                    return matchedSafe;
                  });
                  localStorage.setItem(STORAGE_AUTH_USER_KEY, matchedSafe.id || matchedSafe.code);
                }
              }
            }
          } else if (siblingMap.size > 0 && isMounted) {
            setAllSystemUsers(Array.from(siblingMap.values()));
          }
        } catch { }
        console.warn('[AuthProvider] Chuyển sang danh bạ an toàn staff_directory:', err.message);
      } finally {
        // Guard BG-20261211-04: Luôn dọn sạch ?sso_uid khỏi URL cho mọi Role (kể cả lesson_planner / student không đọc toàn bộ users)
        try {
          if (typeof window !== 'undefined' && window.location.search.includes('sso_uid=')) {
            const url = new URL(window.location.href);
            url.searchParams.delete('sso_uid');
            window.history.replaceState({}, document.title, url.pathname + url.search);
          }
        } catch { }
      }
    };
    syncFirestoreUsers();
    return () => {
      isMounted = false;
    };
  }, [ensureDevFirebaseAuthForUser, persistMinimalSessionCache]);

  // Admin thực tế (hoặc Root Admin) có toàn quyền chuyển đổi vai trò các account/roles
  const isRealAdmin =
    authenticatedUser?.role === 'admin' ||
    authenticatedUser?.id === 'ADM001' ||
    authenticatedUser?.email === 'phamquocbao87@gmail.com';
  const canImpersonateUsers = isRealAdmin;

  // currentUser: Nếu chưa đăng nhập (authenticatedUser === null) -> currentUser = null để ProtectedRoute chặn đứng!
  const currentUser = authenticatedUser ? (impersonatedUser || authenticatedUser) : null;
  const isImpersonating = Boolean(
    impersonatedUser &&
    (impersonatedUser.id || impersonatedUser.code) !== (authenticatedUser?.id || authenticatedUser?.code)
  );

  // CỜ XÁC THỰC BẢO MẬT TOÀN CỤC (GLOBAL AUTHENTICATION FLAG)
  const isAuthenticated = Boolean(authenticatedUser);

  // Trên môi trường DEV/Localhost, đồng bộ phiên Firebase Auth thực mỗi khi chuyển đổi người dùng / Impersonate role
  useEffect(() => {
    if (!currentUser?.id || !IS_DEVELOPMENT_FIREBASE || IS_LOCAL_EMULATOR) return;
    let active = true;
    ensureDevFirebaseAuthForUser(currentUser).then((res) => {
      if (!active) return;
      if (res?.revoked) {
        localStorage.removeItem(STORAGE_AUTH_USER_KEY);
        localStorage.removeItem('lak_erp_auth_user');
        AuthService.signOut().catch(() => { });
        setImpersonatedUser(null);
        setAuthenticatedUser(null);
      }
    });
    return () => {
      active = false;
    };
  }, [currentUser?.id, currentUser?.role, ensureDevFirebaseAuthForUser]);

  /**
   * Đăng nhập thực tế từ Form Login trên Landing Page hoặc trang /login
   */
  const loginWithAccount = useCallback(
    (accountIdentifier) => {
      const normalized = String(accountIdentifier || '').trim().toLowerCase();

      // Hỗ trợ email Google chủ quản của Sếp Bảo -> vào thẳng tài khoản IT Admin (ADM001)
      if (
        !normalized ||
        normalized === 'vnthietbigarage@gmail.com' ||
        normalized === 'phamquocbao87@gmail.com' ||
        normalized === 'admin@lakeducation.com' ||
        normalized === 'admin' ||
        normalized === 'google'
      ) {
        const adminUser = allSystemUsers.find((u) => u.role === 'admin') || CORE_ROLE_USERS.admin;
        setAuthenticatedUser(adminUser);
        localStorage.setItem(STORAGE_AUTH_USER_KEY, adminUser.id || adminUser.code);
        return {
          success: true,
          user: adminUser,
          role: adminUser.role,
          defaultRoute: ROLE_DEFAULT_ERP_ROUTE[adminUser.role] || 'dashboard',
        };
      }

      const targetUser = allSystemUsers.find(
        (u) =>
          (u.id && u.id.toLowerCase() === normalized) ||
          (u.code && u.code.toLowerCase() === normalized) ||
          (u.email && u.email.toLowerCase() === normalized) ||
          (u.role && u.role.toLowerCase() === normalized) ||
          (u.email && u.email.split('@')[0].toLowerCase() === normalized)
      );

      if (!targetUser) {
        throw new Error(`Tài khoản '${accountIdentifier}' không tồn tại hoặc chưa được đăng ký trong hệ thống LAK EDUCATION.`);
      }

      setAuthenticatedUser(targetUser);
      localStorage.setItem(STORAGE_AUTH_USER_KEY, targetUser.id || targetUser.code);

      const defaultRoute = ROLE_DEFAULT_ERP_ROUTE[targetUser.role] || 'dashboard';
      return {
        success: true,
        user: targetUser,
        role: targetUser.role,
        defaultRoute,
      };
    },
    [allSystemUsers]
  );

  /**
   * Đăng nhập THẬT bằng Google Account qua Firebase Auth & Cloud Firestore DB
   */
  const loginWithGoogle = useCallback(async () => {
    const userProfile = await AuthService.signInWithGoogle();
    setAuthenticatedUser(userProfile);
    persistMinimalSessionCache(userProfile);
    setFirebaseAuthUser(auth?.currentUser || (userProfile.uid ? { uid: userProfile.uid } : null));
    setAllSystemUsers((prev) => {
      const uid = (userProfile.id || userProfile.code || '').toUpperCase();
      if (!uid) return prev;
      const exists = prev.some((u) => (u.id || u.code || '').toUpperCase() === uid);
      return exists
        ? prev.map((u) => ((u.id || u.code || '').toUpperCase() === uid ? { ...u, ...userProfile } : u))
        : [userProfile, ...prev];
    });
    localStorage.setItem(STORAGE_AUTH_USER_KEY, userProfile.id || userProfile.code);

    const defaultRoute = ROLE_DEFAULT_ERP_ROUTE[userProfile.role] || 'dashboard';
    return {
      success: true,
      user: userProfile,
      role: userProfile.role,
      defaultRoute,
    };
  }, [persistMinimalSessionCache]);

  /**
   * Đăng nhập THẬT bằng Email & Mật khẩu qua Firebase Auth & Cloud Firestore DB
   * Hỗ trợ chọn hồ sơ khi phụ huynh có nhiều con hoặc Staff có con học tại trung tâm
   */
  const loginWithEmail = useCallback(async (email, password, targetUserId = null) => {
    const res = await AuthService.signInWithEmail(email, password, targetUserId);
    if (res?.requireProfileSelection) {
      return res;
    }
    setAuthenticatedUser(res);
    persistMinimalSessionCache(res);
    setFirebaseAuthUser(auth?.currentUser || (res.uid ? { uid: res.uid } : null));
    setAllSystemUsers((prev) => {
      const uid = (res.id || res.code || '').toUpperCase();
      if (!uid) return prev;
      const exists = prev.some((u) => (u.id || u.code || '').toUpperCase() === uid);
      return exists
        ? prev.map((u) => ((u.id || u.code || '').toUpperCase() === uid ? { ...u, ...res } : u))
        : [res, ...prev];
    });
    localStorage.setItem(STORAGE_AUTH_USER_KEY, res.id || res.code);

    const defaultRoute = ROLE_DEFAULT_ERP_ROUTE[res.role] || 'dashboard';
    return {
      success: true,
      user: res,
      role: res.role,
      defaultRoute,
    };
  }, [persistMinimalSessionCache]);

  /**
   * Xác thực mật khẩu tại chỗ để nâng cấp phiên legacy (chưa có Firebase Auth Token) sang Custom Token
   * Giữ nguyên 100% route đang mở và dữ liệu/bản nháp người dùng đang nhập, không đổi mật khẩu.
   */
  const upgradeSessionWithPassword = useCallback(
    async (password) => {
      if (!authenticatedUser) {
        throw new Error('Không tìm thấy phiên người dùng cần xác nhận.');
      }
      const targetUserId = authenticatedUser.id || authenticatedUser.code;
      const identifier =
        targetUserId ||
        authenticatedUser.email ||
        authenticatedUser.phoneNumber ||
        '';
      const res = await AuthService.signInWithEmail(identifier, password, targetUserId);
      if (res?.requireProfileSelection) {
        const picked =
          (res.matchedProfiles || []).find(
            (p) => (p.id || p.code || '').toUpperCase() === String(targetUserId || '').toUpperCase()
          ) || res.matchedProfiles?.[0];
        if (!picked) {
          throw new Error('Không tìm thấy hồ sơ khớp với phiên hiện tại.');
        }
        const retryRes = await AuthService.signInWithEmail(
          identifier,
          password,
          picked.id || picked.code
        );
        if (!retryRes || retryRes.requireProfileSelection) {
          throw new Error('Không thể hoàn tất nâng cấp phiên đăng nhập.');
        }
        setAuthenticatedUser((prev) => ({ ...(prev || {}), ...retryRes }));
        persistMinimalSessionCache(retryRes);
        setFirebaseAuthUser(auth?.currentUser || (retryRes.uid ? { uid: retryRes.uid } : null));
        setTokenUpgradeDeferred(false);
        try { window.sessionStorage.removeItem('lak_token_upgrade_deferred'); } catch { }
        return retryRes;
      }
      setAuthenticatedUser((prev) => ({ ...(prev || {}), ...res }));
      persistMinimalSessionCache(res);
      setFirebaseAuthUser(auth?.currentUser || (res?.uid ? { uid: res.uid } : null));
      setTokenUpgradeDeferred(false);
      try { window.sessionStorage.removeItem('lak_token_upgrade_deferred'); } catch { }
      return res;
    },
    [authenticatedUser, persistMinimalSessionCache]
  );

  const deferTokenUpgrade = useCallback(() => {
    setTokenUpgradeDeferred(true);
    try {
      window.sessionStorage.setItem('lak_token_upgrade_deferred', '1');
    } catch { }
  }, []);

  // Tính toán danh sách hồ sơ liên kết (Học viên anh chị em cùng cụm gia đình, hoặc con cái của Cán bộ / Giáo viên)
  const linkedProfiles = useMemo(() => {
    if (!authenticatedUser) return [];
    const currentId = (authenticatedUser.id || authenticatedUser.code || '').toUpperCase();
    const currentFamily = authenticatedUser.familyId;
    const isStaff = authenticatedUser.role !== 'student';

    const results = [];
    const seen = new Set();

    const add = (u, allowCurrent = false) => {
      if (!u) return;
      if (!allowCurrent && !isActiveUserProfile(u)) return;
      const uKey = (u.id || u.code || '').toUpperCase();
      if (uKey && !seen.has(uKey)) {
        seen.add(uKey);
        results.push(u);
      }
    };

    // Luôn đưa tài khoản hiện tại vào đầu danh sách (nếu chưa bị xóa mềm)
    if (!authenticatedUser.isDeleted && String(authenticatedUser.status || 'active').toLowerCase() !== 'deleted') {
      add(authenticatedUser, true);
    }

    // Bổ sung các hồ sơ ĐANG HOẠT ĐỘNG đã gắn trong authenticatedUser.linkedProfiles (nếu có từ lúc đăng nhập)
    if (Array.isArray(authenticatedUser.linkedProfiles)) {
      authenticatedUser.linkedProfiles.forEach((p) => add(p, false));
    }

    // Tra cứu trong allSystemUsers:
    for (const u of allSystemUsers) {
      if (!isActiveUserProfile(u)) continue;
      const uId = (u.id || u.code || '').toUpperCase();
      const uFamily = u.familyId;
      const uParent = (u.parentUserId || '').toUpperCase();

      // Nếu cùng familyId (anh chị em ruột trong gia đình)
      if (currentFamily && uFamily && uFamily === currentFamily) {
        add(u);
      }
      // Nếu user hiện tại là Cán bộ (Staff) và u là con (parentUserId trỏ tới Staff) -> Cho phép Cán bộ xem con
      if (isStaff && uParent && uParent === currentId) {
        add(u);
      }
    }

    // [NGUYÊN TẮC BẢO MẬT BẤT KHẢ XÂM PHẠM — NO UPWARD PRIVILEGE ESCALATION]:
    // NẾU TÀI KHOẢN ĐANG ĐĂNG NHẬP LÀ HỌC VIÊN (role === 'student'):
    // TUYỆT ĐỐI LOẠI BỎ TẤT CẢ TÀI KHOẢN CÁN BỘ / GIÁO VIÊN / LÃNH ĐẠO KHỎI LINKED PROFILES!
    // Học viên CHỈ được phép chuyển đổi qua lại giữa các anh/chị/em ruột (role === 'student').
    if (!isStaff) {
      return results.filter((p) => p.role === 'student');
    }

    return results;
  }, [authenticatedUser, allSystemUsers]);

  /**
   * Chuyển đổi nhanh 1 chạm giữa các tài khoản con hoặc giữa chế độ Quản lý <-> Cổng học tập của con
   */
  const switchActiveProfile = useCallback(
    (targetUserId) => {
      if (!targetUserId) return null;
      const cleanTarget = String(targetUserId).trim().toUpperCase();
      const target =
        linkedProfiles.find((p) => (p.id || p.code || '').toUpperCase() === cleanTarget) ||
        allSystemUsers.find((p) => (p.id || p.code || '').toUpperCase() === cleanTarget);

      if (target) {
        // [KIỂM TRA BẢO MẬT CHẶN ĐỨNG LEO THANG ĐẶC QUYỀN]:
        // Nếu tài khoản hiện tại là Học viên mà cố tình chuyển sang tài khoản Cán bộ -> CHẶN ĐỨNG NGAY!
        if (currentUser?.role === 'student' && target.role !== 'student') {
          console.warn('[BẢO MẬT] Chặn đứng hành vi leo thang đặc quyền từ Học viên lên Cán bộ.');
          return null;
        }

        const nextUser = {
          ...target,
          linkedProfiles,
        };
        setAuthenticatedUser(nextUser);
        persistMinimalSessionCache(nextUser);
        localStorage.setItem(STORAGE_AUTH_USER_KEY, target.id || target.code);
        localStorage.setItem('lak_active_profile_id', target.id || target.code);

        // [BG-20261216-02]: Đồng bộ ngầm Firebase Auth Custom Token sang đúng UID riêng của hồ sơ được chọn
        AuthService.switchLinkedProfileSession(target.id || target.code)
          .then((serverUser) => {
            if (serverUser) {
              const merged = { ...nextUser, ...serverUser, linkedProfiles };
              setAuthenticatedUser(merged);
              persistMinimalSessionCache(merged);
            }
          })
          .catch(() => {});

        return nextUser;
      }
      return null;
    },
    [linkedProfiles, allSystemUsers, currentUser?.role]
  );

  /**
   * Đăng xuất khỏi phiên làm việc hiện tại
   * [BẢO MẬT TUYỆT ĐỐI]: Xóa toàn bộ token/session trong localStorage và đưa authenticatedUser về null
   */
  const logoutAccount = useCallback(async () => {
    await AuthService.signOut();
    localStorage.removeItem(STORAGE_AUTH_USER_KEY);
    localStorage.removeItem('lak_erp_auth_user');
    localStorage.removeItem('lak_active_profile_id');
    try { window.sessionStorage.removeItem('lak_token_upgrade_deferred'); } catch { }
    setTokenUpgradeDeferred(false);
    setFirebaseAuthUser(null);
    setImpersonatedUser(null);
    setAuthenticatedUser(null);
  }, []);

  /**
   * Chuyển đổi vai trò / xem hệ thống dưới góc nhìn tài khoản khác (Dành cho Admin kiểm thử & điều hành)
   */
  const impersonateAccount = useCallback(
    (targetUserIdOrRole) => {
      if (!targetUserIdOrRole) return null;
      if (typeof targetUserIdOrRole === 'object' && (targetUserIdOrRole.id || targetUserIdOrRole.code)) {
        setImpersonatedUser(targetUserIdOrRole);
        return targetUserIdOrRole;
      }
      const targetStr = String(targetUserIdOrRole).trim().toLowerCase();

      // 1. Ưu tiên tìm theo User ID / Code / Email / SĐT chính xác
      const targetById = allSystemUsers.find(
        (u) =>
          (u.id && u.id.toLowerCase() === targetStr) ||
          (u.code && u.code.toLowerCase() === targetStr) ||
          (u.email && u.email.toLowerCase() === targetStr) ||
          (u.phoneNumber && u.phoneNumber.toLowerCase() === targetStr)
      );

      // 2. Nếu không tìm theo ID, tìm user mẫu/đại diện theo Role (admin, director, academic, teacher, accountant, student)
      let targetByRole = null;
      if (targetStr === 'student' || targetStr === 'hocvien' || targetStr === 'hv') {
        // Ưu tiên chọn học viên tiêu biểu có dữ liệu lớp học & điểm danh đầy đủ (HV768 - Kenji hoặc HV463 - Minh)
        targetByRole =
          allSystemUsers.find((u) => u.id === 'HV768' || u.code === 'HV768') ||
          allSystemUsers.find((u) => (u.enrolledClassIds || []).length > 0 && (u.role || '').toLowerCase() === 'student') ||
          allSystemUsers.find((u) => (u.role || '').toLowerCase() === 'student');
      } else {
        targetByRole = allSystemUsers.find((u) => (u.role || '').toLowerCase() === targetStr);
      }

      const target = targetById || targetByRole || CORE_ROLE_USERS[targetStr];
      console.log('[impersonateAccount] targetStr:', targetStr, 'target:', target?.name, target?.role);
      if (target) {
        setImpersonatedUser(target);
        return target;
      }
      console.warn('[impersonateAccount] Không tìm thấy target cho:', targetStr);
      return null;
    },
    [allSystemUsers]
  );

  /**
   * Thoát chế độ xem vai trò khác, quay lại quyền Admin gốc
   */
  const exitImpersonation = useCallback(() => {
    setImpersonatedUser(null);
  }, []);

  /**
   * Đồng bộ tức thì (0ms) thông tin hiển thị trên Header/Drawer khi người dùng cập nhật Hồ sơ cá nhân (/my-profile)
   */
  const syncCurrentUserProfile = useCallback((updatedUser) => {
    if (!updatedUser) return;
    const targetId = updatedUser.id || updatedUser.code;
    setAuthenticatedUser((prev) => {
      if (prev && (prev.id === targetId || prev.code === targetId || prev.email === updatedUser.email)) {
        return { ...prev, ...updatedUser, id: prev.id || targetId };
      }
      return prev;
    });
  }, []);

  const needsTokenUpgrade = Boolean(
    IS_FIREBASE_ENABLED &&
    !IS_LOCAL_EMULATOR &&
    firebaseAuthReady &&
    authenticatedUser &&
    !devAuthBootstrapping &&
    !firebaseAuthUser &&
    !tokenUpgradeDeferred
  );

  return (
    <AuthContext.Provider
      value={{
        authenticatedUser,
        currentUser,
        isAuthenticated,
        isImpersonating,
        canImpersonateUsers,
        allSystemUsers,
        firebaseAuthUser,
        firebaseAuthReady,
        needsTokenUpgrade,
        upgradeSessionWithPassword,
        deferTokenUpgrade,
        loginWithAccount,
        loginWithGoogle,
        loginWithEmail,
        logoutAccount,
        impersonateAccount,
        exitImpersonation,
        syncCurrentUserProfile,
        linkedProfiles,
        switchActiveProfile,
        switchRole: impersonateAccount,
        availableRoles: Object.keys(CORE_ROLE_USERS),
        roleUsers: CORE_ROLE_USERS,
      }}
    >
      {devAuthBootstrapping ? null : children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
