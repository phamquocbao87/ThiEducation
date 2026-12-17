import {
  GoogleAuthProvider,
  signInWithPopup,
  signInWithCustomToken,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  collection,
  query,
  where,
  getDocs,
} from 'firebase/firestore';
import { auth, db, IS_FIREBASE_ENABLED, IS_DEVELOPMENT_FIREBASE, IS_LOCAL_EMULATOR } from './firebase';
import { PasswordHashService } from './PasswordHashService';
import { UserAuditService } from '../../modules/users/services/UserAuditService';
import {
  USER_ROLES,
  USER_STATUS,
  AUDIT_ACTIONS,
  resolveAuthProvidersByEmail,
  normalizePhoneNumber,
  detectLoginIdentifierType,
  isActiveUserProfile,
  filterActiveLoginProfiles,
} from '../../modules/users/models/user.model';
import { buildAllSystemUsersDirectory } from '../context/AuthContext';

export class AuthService {
  static USERS_COLLECTION = 'users';

  /**
   * Tra cứu thông tin người dùng đã được Đăng ký / Cấp tài khoản trước trong hệ thống:
   * Hỗ trợ tìm linh hoạt theo Email, Số điện thoại (dành cho Học viên) hoặc Mã ID.
   * -> Trả về user profile nếu đã đăng ký, hoặc null nếu người dùng CHƯA ĐƯỢC ĐĂNG KÝ.
   */
  static async findRegisteredUser(identifier, uid = null) {
    const rawInput = identifier ? String(identifier).trim() : '';
    const normalizedInput = rawInput.toLowerCase();
    const cleanPhone = normalizePhoneNumber(rawInput);
    const idType = detectLoginIdentifierType(rawInput);

    // 1. Tra cứu trong Cloud Firestore lakeducationdb (chỉ dùng fallback ADM001 khi chưa kết nối hoặc tìm không thấy ADM001 trên DB)
    if (IS_FIREBASE_ENABLED && db) {
      try {
        const colRef = collection(db, this.USERS_COLLECTION);

        // a) Query theo Firebase UID nếu đã từng liên kết
        if (uid) {
          const qUid = query(colRef, where('uid', '==', uid));
          const snapUid = await getDocs(qUid);
          if (!snapUid.empty) {
            const matchedDoc =
              snapUid.docs.find((d) => d.id.length <= 10 && !d.id.includes('-')) ||
              snapUid.docs[0];
            const data = matchedDoc.data();
            return {
              ...data,
              password: data.password || 'LakEducation@2026',
              authProviders: data.authProviders || resolveAuthProvidersByEmail(data.email),
              firestoreDocId: matchedDoc.id,
            };
          }
        }

        // b) Nếu là Số điện thoại -> Tra cứu DUY NHẤT theo Số điện thoại chính (phoneNumber)
        // [QUY TẮC BẮT BUỘC]: SĐT phụ (secondaryPhone) tuyệt đối không dùng để đăng nhập
        if (idType === 'phone' || cleanPhone.length >= 9) {
          const qPhone = query(colRef, where('phoneNumber', '==', cleanPhone));
          const snapPhone = await getDocs(qPhone);
          let matchedDoc = null;
          if (!snapPhone.empty) {
            const activeDocs = snapPhone.docs.filter((d) => !d.data().isDeleted && !d.data().isMock);
            if (activeDocs.length > 0) matchedDoc = activeDocs[0];
          }
          if (matchedDoc) {
            const data = matchedDoc.data();
            return {
              ...data,
              password: data.password || 'LakEducation@2026',
              authProviders: data.authProviders || resolveAuthProvidersByEmail(data.email),
              firestoreDocId: matchedDoc.id,
            };
          }
        }

        // c) Nếu là Email -> Tra cứu theo email chính xác
        if (idType === 'email' || normalizedInput.includes('@')) {
          const qEmail = query(colRef, where('email', '==', normalizedInput));
          const snapEmail = await getDocs(qEmail);
          if (!snapEmail.empty) {
            const activeDocs = snapEmail.docs.filter((d) => !d.data().isDeleted && !d.data().isMock);
            if (activeDocs.length > 0) {
              const matchedDoc = activeDocs[0];
              const data = matchedDoc.data();
              return {
                ...data,
                password: data.password || 'LakEducation@2026',
                authProviders: data.authProviders || resolveAuthProvidersByEmail(data.email),
                firestoreDocId: matchedDoc.id,
              };
            }
          }
        }

        // d) Nếu là Mã ID / Mã Code -> Tra cứu trực tiếp document ID hoặc field code
        if (idType === 'code' || rawInput.length <= 10) {
          const docRef = doc(db, this.USERS_COLLECTION, rawInput.toUpperCase());
          const snapCode = await getDoc(docRef);
          if (snapCode.exists()) {
            const data = snapCode.data();
            if (!data.isDeleted && !data.isMock) {
              return {
                ...data,
                password: data.password || 'LakEducation@2026',
                authProviders: data.authProviders || resolveAuthProvidersByEmail(data.email),
                firestoreDocId: snapCode.id,
              };
            }
          }
        }

        // e) Quét fallback trong trường hợp định dạng SĐT lưu có khoảng trắng
        const snapAll = await getDocs(colRef);
        if (!snapAll.empty) {
          for (const d of snapAll.docs) {
            const u = d.data();
            if (u.isDeleted || u.isMock) continue;
            const uPhone = normalizePhoneNumber(u.phoneNumber);
            const uEmail = (u.email || '').trim().toLowerCase();
            const uCode = (u.code || u.id || d.id || '').toUpperCase();

            if (
              (cleanPhone && cleanPhone.length >= 9 && uPhone === cleanPhone) ||
              (normalizedInput && uEmail === normalizedInput) ||
              (rawInput && uCode === rawInput.toUpperCase())
            ) {
              return {
                ...u,
                password: u.password || 'LakEducation@2026',
                authProviders: u.authProviders || resolveAuthProvidersByEmail(u.email),
                firestoreDocId: d.id,
              };
            }
          }
        }
      } catch (err) {
        console.warn('[AuthService.findRegisteredUser] Lỗi query Firestore:', err.message);
      }
    }

    // 3. Tra cứu trong Danh bạ hệ thống 16 tài khoản mẫu chuẩn
    try {
      const directory = buildAllSystemUsersDirectory();
      const matched = directory.find((u) => {
        const uEmail = u.email?.trim().toLowerCase();
        const uId = u.id?.trim().toLowerCase();
        return (
          (normalizedEmail && (uEmail === normalizedEmail || uId === normalizedEmail.split('@')[0])) ||
          (uid && u.uid === uid)
        );
      });

      if (matched) {
        return {
          ...matched,
          password: matched.password || 'LakEducation@2026',
          code: matched.code || matched.id,
          status: matched.status || USER_STATUS.ACTIVE,
          authProviders: resolveAuthProvidersByEmail(matched.email),
          firestoreDocId: matched.id,
        };
      }
    } catch (e) {
      console.warn('[AuthService.findRegisteredUser] Lỗi tra cứu danh bạ hệ thống:', e.message);
    }

    // KHÔNG TÌM THẤY -> Người dùng này chưa được cấp tài khoản
    return null;
  }

  /**
   * Tra cứu toàn bộ các tài khoản liên kết với định danh đăng nhập (Email, SĐT chính, SĐT phụ, Mã ID)
   * Trả về mảng danh sách người dùng phù hợp (phục vụ trường hợp Phụ huynh có nhiều con hoặc Staff có con học).
   */
  static async findRegisteredUsers(identifier) {
    const rawInput = identifier ? String(identifier).trim() : '';
    const normalizedInput = rawInput.toLowerCase();
    const cleanPhone = normalizePhoneNumber(rawInput);
    const results = [];
    const seenIds = new Set();

    const addProfile = (profile) => {
      const idKey = (profile.id || profile.code || profile.firestoreDocId || '').toUpperCase();
      if (idKey && !seenIds.has(idKey)) {
        seenIds.add(idKey);
        results.push({
          ...profile,
          password: profile.password || 'LakEducation@2026',
          authProviders: profile.authProviders || resolveAuthProvidersByEmail(profile.email),
        });
      }
    };

    const isRootAdmin =
      normalizedInput === 'phamquocbao87@gmail.com' ||
      normalizedInput === 'vnthietbigarage@gmail.com' ||
      normalizedInput === 'admin@lakeducation.com' ||
      normalizedInput === 'admin' ||
      cleanPhone === '0898794116';

    if (isRootAdmin) {
      const adminUser = await this.findRegisteredUser('ADM001');
      if (adminUser) addProfile(adminUser);
    }

    if (IS_FIREBASE_ENABLED && db) {
      try {
        const colRef = collection(db, this.USERS_COLLECTION);
        const snapAll = await getDocs(colRef);
        if (!snapAll.empty) {
          // Vòng 1: Tìm các tài khoản ĐANG HOẠT ĐỘNG khớp trực tiếp theo SĐT CHÍNH (phoneNumber), Email hoặc Mã ID
          // [QUY TẮC BẮT BUỘC — BG-20261216-02]: Loại bỏ cả tài khoản đã xóa mềm (isDeleted) LẪN bị tạm khóa (disabled); SĐT phụ KHÔNG dùng đăng nhập
          for (const d of snapAll.docs) {
            const u = d.data();
            if (!isActiveUserProfile(u)) continue;
            const uPhone1 = normalizePhoneNumber(u.phoneNumber);
            const uEmail = (u.email || '').trim().toLowerCase();
            const uCode = (u.code || u.id || d.id || '').toUpperCase();

            const isMatch =
              (cleanPhone && cleanPhone.length >= 9 && uPhone1 === cleanPhone) ||
              (normalizedInput && uEmail === normalizedInput) ||
              (rawInput && uCode === rawInput.toUpperCase());

            if (isMatch) {
              addProfile({ ...u, id: u.id || d.id, code: u.code || d.id, firestoreDocId: d.id });
            }
          }

          // Vòng 2: Mở rộng cụm gia đình (familyId) hoặc con cái liên kết với Cán bộ / Giáo viên
          // [NGUYÊN TẮC BẢO MẬT]: Chỉ mở rộng Cụm gia đình khi đăng nhập bằng SỐ ĐIỆN THOẠI (cleanPhone).
          // TUYỆT ĐỐI KHÔNG mở rộng khi đăng nhập bằng Email cá nhân/công vụ (tránh leak hồ sơ con cái vào email của cha mẹ).
          const isLoggingInWithPhone = Boolean(cleanPhone && cleanPhone.length >= 9 && !rawInput.includes('@'));

          if (isLoggingInWithPhone) {
            const familyIds = new Set();
            const parentUserIds = new Set();
            const parentPhones = new Set();
            for (const r of results) {
              if (r.familyId) familyIds.add(r.familyId);
              if (r.role !== USER_ROLES.STUDENT) {
                parentUserIds.add((r.id || r.code).toUpperCase());
                if (r.phoneNumber) parentPhones.add(normalizePhoneNumber(r.phoneNumber));
              }
            }

            for (const d of snapAll.docs) {
              const u = d.data();
              if (!isActiveUserProfile(u)) continue;
              const uFamily = u.familyId;
              const uParent = (u.parentUserId || '').toUpperCase();
              const uParentPhone = normalizePhoneNumber(u.parentPhone);
              const uPhone = normalizePhoneNumber(u.phoneNumber);

              if (
                (uFamily && familyIds.has(uFamily)) ||
                (uParent && parentUserIds.has(uParent)) ||
                (uParentPhone && parentPhones.has(uParentPhone)) ||
                (uPhone && parentPhones.has(uPhone) && u.role === USER_ROLES.STUDENT)
              ) {
                addProfile({ ...u, id: u.id || d.id, code: u.code || d.id, firestoreDocId: d.id });
              }
            }
          }
        }
      } catch (err) {
        console.warn('[AuthService.findRegisteredUsers] Lỗi query Firestore:', err.message);
      }
    }

    // Fallback nếu rỗng: tra cứu findRegisteredUser đơn lẻ
    if (results.length === 0) {
      const single = await this.findRegisteredUser(rawInput);
      if (single) addProfile(single);
    }

    return results;
  }

  /**
   * Đăng nhập 1 chạm bằng Google Account thật qua Firebase Auth & Kiểm tra Whitelist người dùng đã đăng ký
   */
  static async signInWithGoogle() {
    if (!IS_FIREBASE_ENABLED || !auth) {
      throw new Error('Firebase Auth chưa được khởi tạo.');
    }

    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });

    // 1. Mở cửa sổ Popup Google Sign-In chính chủ của Google
    const userCredential = await signInWithPopup(auth, provider);
    const firebaseUser = userCredential.user;
    const email = firebaseUser.email?.trim().toLowerCase();
    const uid = firebaseUser.uid;

    if (!email) {
      await signOut(auth);
      throw new Error('Không thể lấy được địa chỉ email từ tài khoản Google của bạn.');
    }

    // 2. TRA CỨU XEM TÀI KHOẢN ĐÃ ĐƯỢC ĐĂNG KÝ TRONG HỆ THỐNG CHƯA
    const registeredUser = await this.findRegisteredUser(email, uid);

    // [QUY TẮC CỐT LÕI]: NẾU CHƯA ĐƯỢC ĐĂNG KÝ -> CHẶN ĐỨNG & THOÁT PHIÊN NGAY LẬP TỨC!
    if (!registeredUser) {
      await signOut(auth);

      // Ghi nhận nhật ký từ chối truy cập trái phép
      await UserAuditService.logAction({
        actor: {
          id: 'UNREGISTERED',
          name: firebaseUser.displayName || email,
          email,
          role: 'guest',
        },
        action: AUDIT_ACTIONS.LOGIN_REJECTED,
        target: {
          id: 'UNREGISTERED',
          name: firebaseUser.displayName || email,
          email,
          role: 'guest',
        },
        description: `TỪ CHỐI TRUY CẬP: Tài khoản Google (${email}) chưa được Quản trị viên hoặc Giáo vụ cấp tài khoản trong hệ thống LAK EDUCATION.`,
      });

      throw new Error(
        `Tài khoản Google (${email}) chưa được đăng ký trong hệ thống LAK EDUCATION. Vui lòng liên hệ Giáo vụ hoặc Quản trị viên để được cấp tài khoản.`
      );
    }

    // 3. KIỂM TRA TRẠNG THÁI TÀI KHOẢN: ĐÃ XÓA HAY BỊ KHÓA
    if (registeredUser.isDeleted || registeredUser.status === USER_STATUS.DELETED) {
      await signOut(auth);
      await UserAuditService.logAction({
        actor: registeredUser,
        action: AUDIT_ACTIONS.LOGIN_REJECTED,
        target: registeredUser,
        description: `TỪ CHỐI ĐĂNG NHẬP: Tài khoản ${registeredUser.name} (${registeredUser.email}) đã bị XÓA (Soft-deleted). Lý do: "${registeredUser.deleteReason || 'Không có'}"`,
      });
      throw new Error(
        `Tài khoản của bạn đã bị xóa khỏi hệ thống. Lý do: "${registeredUser.deleteReason || 'Liên hệ Quản trị viên'}". Vui lòng liên hệ IT Admin.`
      );
    }

    if (registeredUser.status === USER_STATUS.DISABLED) {
      await signOut(auth);

      await UserAuditService.logAction({
        actor: registeredUser,
        action: AUDIT_ACTIONS.LOGIN_REJECTED,
        target: registeredUser,
        description: `TỪ CHỐI ĐĂNG NHẬP: Tài khoản ${registeredUser.name} (${registeredUser.email}) đang ở trạng thái BỊ KHÓA / VÔ HIỆU HÓA.`,
      });

      throw new Error('Tài khoản của bạn đã bị vô hiệu hóa hoặc tạm khóa. Vui lòng liên hệ IT Admin.');
    }

    // 3.5 KIỂM TRA PHƯƠNG THỨC: Chỉ tài khoản Gmail (@gmail.com) mới được đăng nhập bằng Google
    const isRootAdmin =
      email === 'phamquocbao87@gmail.com' ||
      email === 'vnthietbigarage@gmail.com' ||
      email === 'admin@lakeducation.com' ||
      registeredUser.isRootAdmin;

    const allowedProviders = registeredUser.authProviders || resolveAuthProvidersByEmail(registeredUser.email);
    if (!allowedProviders.includes('google') && !isRootAdmin) {
      await signOut(auth);
      await UserAuditService.logAction({
        actor: registeredUser,
        action: AUDIT_ACTIONS.LOGIN_REJECTED,
        target: registeredUser,
        description: `TỪ CHỐI ĐĂNG NHẬP: Tài khoản ${registeredUser.name} (${registeredUser.email}) không phải Gmail cá nhân, chỉ được phép đăng nhập bằng Email/Mật khẩu.`,
      });
      throw new Error(
        `Tài khoản (${registeredUser.email}) là email công vụ, không hỗ trợ đăng nhập qua Google. Vui lòng đăng nhập bằng Email và Mật khẩu.`
      );
    }

    // 4. HỢP LỆ -> CẬP NHẬT THÔNG TIN PHIÊN ĐĂNG NHẬP & LIÊN KẾT FIREBASE UID
    const docId = registeredUser.firestoreDocId || registeredUser.id || registeredUser.code;
    const updatedProfile = {
      ...registeredUser,
      uid,
      avatar:
        firebaseUser.photoURL ||
        registeredUser.avatar ||
        `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(docId)}`,
      lastLoginAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      authProviders: Array.from(new Set([...(registeredUser.authProviders || []), 'google'])),
    };

    if (IS_FIREBASE_ENABLED && db) {
      try {
        await setDoc(doc(db, this.USERS_COLLECTION, docId), updatedProfile, { merge: true });
      } catch (err) {
        console.warn('[AuthService.signInWithGoogle] Lỗi cập nhật Firestore:', err.message);
      }
    }

    // 5. GHI NHẬN NHẬT KÝ ĐĂNG NHẬP THÀNH CÔNG
    await UserAuditService.logAction({
      actor: updatedProfile,
      action: AUDIT_ACTIONS.LOGIN_SUCCESS,
      target: updatedProfile,
      description: `${updatedProfile.name} (${updatedProfile.email}) đã đăng nhập thành công qua Google Account`,
    });

    return updatedProfile;
  }

  /**
   * Đăng nhập đa năng bằng Email hoặc Số điện thoại (dành cho Học viên) kèm Mật khẩu
   * Hỗ trợ chọn hồ sơ khi phụ huynh có nhiều con hoặc Staff có con học cùng trung tâm
   */
  static async signInWithEmail(identifier, password, targetUserId = null) {
    const rawInput = String(identifier || '').trim();
    const cleanPassword = String(password || '').trim();

    if (!rawInput) {
      throw new Error('Vui lòng nhập Email hoặc Số điện thoại đăng nhập của bạn.');
    }
    if (!cleanPassword) {
      throw new Error('Vui lòng nhập mật khẩu.');
    }

    // 0. [SERVER-SIDE AUTH BRIDGE (DEV & PROD)]: Cho phép đăng nhập bằng cả Mã tài khoản (LP001), SĐT hoặc Email
    //    kèm xác thực mật khẩu Bcrypt trên server và cấp Firebase Custom Token + security_profiles tự động!
    if (IS_FIREBASE_ENABLED && auth && !IS_LOCAL_EMULATOR) {
      try {
        const apiBase =
          (typeof window !== 'undefined' && window.__LAK_PRIVATE_STORAGE_API_BASE__) ||
          import.meta?.env?.VITE_PRIVATE_STORAGE_API_BASE ||
          'https://hosting-store-api.phuchungvang.com/api/private-storage';
        const bridgeRes = await fetch(`${String(apiBase).replace(/\/$/, '')}/auth/login`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-lak-env': IS_DEVELOPMENT_FIREBASE ? 'dev' : 'prod',
          },
          body: JSON.stringify({
            identifier: rawInput,
            password: cleanPassword,
            targetUserId: targetUserId || undefined,
            env: IS_DEVELOPMENT_FIREBASE ? 'dev' : 'prod',
          }),
        });
        const bridgeJson = await bridgeRes.json().catch(() => null);
        if (bridgeJson) {
          if (!bridgeRes.ok && bridgeRes.status >= 400 && bridgeRes.status < 500) {
            const clientErr = new Error(bridgeJson.error || 'Tài khoản hoặc mật khẩu không đúng.');
            clientErr.isAuthBridgeClientError = true;
            clientErr.status = bridgeRes.status;
            throw clientErr;
          }
          if (bridgeRes.ok && bridgeJson.data?.requireProfileSelection) {
            // [BG-20261216-02]: Chốt lọc phòng thủ phía Client — loại sạch 100% hồ sơ đã xóa mềm hoặc tạm khóa
            const activeBridgeProfiles = filterActiveLoginProfiles(bridgeJson.data.matchedProfiles || []);
            if (activeBridgeProfiles.length === 1 && !targetUserId) {
              const onlyId = activeBridgeProfiles[0].id || activeBridgeProfiles[0].code;
              return await this.signInWithEmail(rawInput, cleanPassword, onlyId);
            }
            if (activeBridgeProfiles.length > 1) {
              return {
                requireProfileSelection: true,
                matchedProfiles: activeBridgeProfiles.map((p) => ({
                  ...p,
                  linkedProfiles: activeBridgeProfiles,
                })),
                identifier: rawInput,
                password: cleanPassword,
              };
            }
            const noActiveErr = new Error('Tài khoản của bạn đã bị xóa hoặc tạm khóa. Vui lòng liên hệ Quản trị viên.');
            noActiveErr.isAuthBridgeClientError = true;
            noActiveErr.status = 403;
            throw noActiveErr;
          }
          if (bridgeRes.ok && bridgeJson.data?.customToken && bridgeJson.data?.user) {
            const cred = await signInWithCustomToken(auth, bridgeJson.data.customToken);
            const resolvedUser = {
              ...bridgeJson.data.user,
              uid: cred.user.uid,
            };
            await UserAuditService.logAction({
              actor: resolvedUser,
              action: AUDIT_ACTIONS.LOGIN_SUCCESS,
              target: resolvedUser,
              description: `${resolvedUser.name} (${resolvedUser.code || resolvedUser.id}) đã đăng nhập thành công qua DEV Auth Bridge`,
            }).catch(() => {});
            return resolvedUser;
          }
        }
      } catch (bridgeErr) {
        if (
          bridgeErr?.isAuthBridgeClientError ||
          (bridgeErr?.message &&
            (bridgeErr.message.includes('không đúng') ||
              bridgeErr.message.includes('vô hiệu hóa') ||
              bridgeErr.message.includes('bị xóa') ||
              bridgeErr.message.includes('quá nhiều') ||
              bridgeErr.message.includes('chưa được đăng ký')))
        ) {
          throw bridgeErr;
        }
      }
    }

    // 0.1. [DIRECT FIREBASE AUTH FAST-PATH]: Nếu đăng nhập bằng Email và hệ thống dùng Firebase Auth + Firestore Rules chặt,
    //    đăng nhập Firebase Auth trước để có `request.auth`, sau đó đọc đúng hồ sơ cá nhân `security_profiles/{uid}` -> `users/{userId}`
    //    (giúp Student / Lesson Planner đăng nhập hợp lệ mà không cần quyền list toàn bộ collection `users`).
    const isDirectEmail = rawInput.includes('@');
    if (isDirectEmail && IS_FIREBASE_ENABLED && auth && db) {
      try {
        const directEmail = rawInput.toLowerCase();
        const directCred = await signInWithEmailAndPassword(auth, directEmail, cleanPassword);
        const fbUser = directCred.user;
        if (fbUser?.uid) {
          const secSnap = await getDoc(doc(db, 'security_profiles', fbUser.uid)).catch(() => null);
          const secData = secSnap?.exists() ? secSnap.data() : null;
          if (secData?.userId) {
            if (String(secData.status || '').toLowerCase() === 'deleted' || String(secData.status || '').toLowerCase() === 'disabled' || String(secData.status || '').toLowerCase() === 'locked') {
              await signOut(auth).catch(() => {});
              throw new Error('Tài khoản của bạn đã bị vô hiệu hóa hoặc xóa. Vui lòng liên hệ IT Admin.');
            }
            const selfUserSnap = await getDoc(doc(db, this.USERS_COLLECTION, String(secData.userId))).catch(() => null);
            const baseProfile = selfUserSnap?.exists()
              ? { ...selfUserSnap.data(), firestoreDocId: selfUserSnap.id }
              : {
                  id: secData.userId,
                  code: secData.code || secData.userId,
                  name: secData.name || secData.userId,
                  email: secData.email || directEmail,
                  role: secData.role || 'student',
                  status: secData.status || 'active',
                  uid: fbUser.uid,
                };
            if (baseProfile.isDeleted || baseProfile.status === USER_STATUS.DELETED || baseProfile.status === USER_STATUS.DISABLED) {
              await signOut(auth).catch(() => {});
              throw new Error('Tài khoản của bạn đã bị vô hiệu hóa hoặc xóa. Vui lòng liên hệ IT Admin.');
            }
            const nowIso = new Date().toISOString();
            const docId = baseProfile.firestoreDocId || baseProfile.id || baseProfile.code;
            setDoc(doc(db, this.USERS_COLLECTION, docId), { lastLoginAt: nowIso, uid: fbUser.uid }, { merge: true }).catch(() => {});
            const updatedDirect = { ...baseProfile, uid: fbUser.uid, lastLoginAt: nowIso, updatedAt: nowIso };
            await UserAuditService.logAction({
              actor: updatedDirect,
              action: AUDIT_ACTIONS.LOGIN_SUCCESS,
              target: updatedDirect,
              description: `${updatedDirect.name} (${updatedDirect.code || updatedDirect.id}) đã đăng nhập thành công bằng Email/Mật khẩu`,
            });
            return updatedDirect;
          }
        }
      } catch (directErr) {
        if (directErr?.message?.includes('vô hiệu hóa') || directErr?.message?.includes('đã bị xóa')) {
          throw directErr;
        }
        // Fallback sang tra cứu Firestore cho các tài khoản cũ chưa provision Auth (Production legacy)
      }
    }

    // 1. TRA CỨU TẤT CẢ TÀI KHOẢN KHỚP VỚI ĐỊNH DANH (SĐT 1, SĐT 2, Email, Mã ID)
    const matchedProfiles = await this.findRegisteredUsers(rawInput);

    if (!matchedProfiles || matchedProfiles.length === 0) {
      throw new Error(
        `Tài khoản '${rawInput}' chưa được đăng ký trong hệ thống LAK EDUCATION. Vui lòng liên hệ Giáo vụ hoặc Quản trị viên để được cấp tài khoản.`
      );
    }

    // 2. [NGUYÊN TẮC BẢO MẬT BẤT KHẢ XÂM PHẠM — ROLE-STRICT CREDENTIAL ISOLATION]:
    // CHỈ LỌC RA NHỮNG HỒ SƠ CÓ MẬT KHẨU KHỚP 100% VỚI MẬT KHẨU NGƯỜI DÙNG VỪA NHẬP (BCRYPT / DUAL-CHECK)!
    // Tuyệt đối không dùng some(): Mật khẩu của tài khoản Học viên KHÔNG BAO GIỜ được mở tài khoản Cán bộ/Giám đốc!
    const verifiedProfiles = matchedProfiles.filter((p) => {
      const stored = p.password || 'LakEducation@2026';
      return PasswordHashService.comparePassword(cleanPassword, stored);
    });

    if (verifiedProfiles.length === 0) {
      await UserAuditService.logAction({
        actor: {
          id: 'UNAUTHENTICATED',
          name: rawInput,
          email: rawInput,
          role: 'guest',
        },
        action: AUDIT_ACTIONS.LOGIN_REJECTED,
        target: { id: rawInput, name: rawInput },
        description: `TỪ CHỐI ĐĂNG NHẬP: Sai mật khẩu cho định danh '${rawInput}'`,
      });
      throw new Error('Tài khoản hoặc mật khẩu không đúng.');
    }

    // 2.1. NẾU CÓ NHIỀU HỒ SƠ CÙNG MẬT KHẨU HỢP LỆ (ví dụ anh em ruột được phụ huynh cấp chung mật khẩu)
    // Và người dùng chưa bấm chọn 1 hồ sơ cụ thể
    // Lưu ý: Nếu định danh là Email và chỉ có DUY NHẤT 1 hồ sơ khớp Email đó (VD Cán bộ), đăng nhập thẳng;
    // nếu có >= 2 anh chị em cùng dùng chung Email mẹ thì vẫn hiện bảng chọn hồ sơ!
    const exactEmailMatches = isDirectEmail
      ? verifiedProfiles.filter((p) => p.email && p.email.trim().toLowerCase() === rawInput.toLowerCase())
      : [];
    const exactEmailAccount = exactEmailMatches.length === 1 ? exactEmailMatches[0] : null;
    const effectiveCandidates = exactEmailMatches.length > 1 ? exactEmailMatches : verifiedProfiles;

    if (!targetUserId && effectiveCandidates.length > 1 && !exactEmailAccount) {
      return {
        requireProfileSelection: true,
        matchedProfiles: effectiveCandidates.map((p) => ({
          ...p,
          linkedProfiles: effectiveCandidates,
        })),
        identifier: rawInput,
        password: cleanPassword,
      };
    }

    // 3. XÁC ĐỊNH HỒ SƠ ĐƯỢN CHỌN (TỪ DANH SÁCH ĐÃ XÁC THỰC MẬT KHẨU)
    let registeredUser = exactEmailAccount || effectiveCandidates[0];
    if (targetUserId) {
      const chosen = verifiedProfiles.find((p) => (p.id || p.code) === targetUserId);
      if (!chosen) {
        throw new Error('Mật khẩu không khớp với tài khoản được chọn.');
      }
      registeredUser = chosen;
    }

    // 4. KIỂM TRA TRẠNG THÁI TÀI KHOẢN: ĐÃ XÓA HAY BỊ KHÓA
    if (registeredUser.isDeleted || registeredUser.status === USER_STATUS.DELETED) {
      throw new Error(
        `Tài khoản của bạn đã bị xóa khỏi hệ thống. Lý do: "${registeredUser.deleteReason || 'Liên hệ Quản trị viên'}". Vui lòng liên hệ IT Admin.`
      );
    }

    if (registeredUser.status === USER_STATUS.DISABLED) {
      throw new Error('Tài khoản của bạn đã bị vô hiệu hóa hoặc tạm khóa. Vui lòng liên hệ IT Admin.');
    }

    // 5. XÁC THỰC CHÉO MẬT KHẨU CỦA TÀI KHOẢN ĐÍCH
    const expectedPassword = registeredUser.password || 'LakEducation@2026';
    if (!PasswordHashService.comparePassword(cleanPassword, expectedPassword)) {
      await UserAuditService.logAction({
        actor: {
          id: registeredUser.id || registeredUser.code || 'UNAUTHENTICATED',
          name: registeredUser.name || rawInput,
          email: registeredUser.email || rawInput,
          role: registeredUser.role || 'guest',
        },
        action: AUDIT_ACTIONS.LOGIN_REJECTED,
        target: registeredUser,
        description: `TỪ CHỐI ĐĂNG NHẬP: Sai mật khẩu cho tài khoản ${registeredUser.name} (${rawInput})`,
      });
      throw new Error('Tài khoản hoặc mật khẩu không đúng.');
    }

    // [TỰ ĐỘNG NÂNG CẤP BẢO MẬT - SELF-HEALING MIGRATION]:
    // Nếu tài khoản này vẫn đang lưu mật khẩu Plaintext cũ -> Tự động băm Bcrypt và lưu đè lên Firestore ngay
    if (!PasswordHashService.isBcryptHash(registeredUser.password) && IS_FIREBASE_ENABLED && db) {
      try {
        const newHash = PasswordHashService.hashPassword(cleanPassword);
        const targetDocId = registeredUser.firestoreDocId || registeredUser.id || registeredUser.code;
        setDoc(doc(db, this.USERS_COLLECTION, targetDocId), { password: newHash }, { merge: true }).catch(() => {});
        registeredUser.password = newHash;
      } catch (err) {
        console.warn('[AuthService] Không thể tự động nâng cấp Bcrypt hash:', err.message);
      }
    }

    registeredUser.linkedProfiles = verifiedProfiles;

    // 4. MẬT KHẨU KHỚP -> ĐỒNG BỘ PHIÊN FIREBASE AUTH NẾU USER CÓ EMAIL
    let firebaseUser = null;
    const userEmail = registeredUser.email?.trim().toLowerCase();

    if (IS_FIREBASE_ENABLED && auth && userEmail) {
      try {
        const userCredential = await signInWithEmailAndPassword(auth, userEmail, cleanPassword);
        firebaseUser = userCredential.user;
      } catch (authError) {
        if (
          authError.code === 'auth/user-not-found' ||
          authError.code === 'auth/invalid-credential' ||
          authError.code === 'auth/invalid-login-credentials'
        ) {
          try {
            const newCred = await createUserWithEmailAndPassword(auth, userEmail, cleanPassword);
            firebaseUser = newCred.user;
          } catch {
            if (authError.code !== 'auth/user-not-found') {
              throw new Error('Không thể xác thực phiên Firebase Auth cho tài khoản này.');
            }
          }
        } else {
          throw new Error(this.mapAuthErrorMessage(authError.code) || 'Lỗi xác thực Firebase Auth.');
        }
      }
    }

    // 5. CẬP NHẬT THÔNG TIN PHIÊN ĐĂNG NHẬP & ĐỒNG BỘ UID THỰC
    const docId = registeredUser.firestoreDocId || registeredUser.id || registeredUser.code;
    const updatedProfile = {
      ...registeredUser,
      uid: firebaseUser?.uid || registeredUser.uid || '',
      lastLoginAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    if (IS_FIREBASE_ENABLED && db) {
      try {
        const patchData = { lastLoginAt: updatedProfile.lastLoginAt };
        if (firebaseUser?.uid && firebaseUser.uid !== registeredUser.uid) {
          patchData.uid = firebaseUser.uid;
        }
        await setDoc(doc(db, this.USERS_COLLECTION, docId), patchData, { merge: true });
      } catch (err) {
        console.warn('[AuthService.signInWithEmail] Lỗi cập nhật lastLoginAt:', err.message);
      }
    }

    // 6. GHI NHẬN AUDIT LOG THÀNH CÔNG
    const idType = detectLoginIdentifierType(rawInput);
    const loginMethodText = idType === 'phone' ? 'Số điện thoại' : (idType === 'code' ? 'Mã tài khoản' : 'Email/Mật khẩu');

    await UserAuditService.logAction({
      actor: updatedProfile,
      action: AUDIT_ACTIONS.LOGIN_SUCCESS,
      target: updatedProfile,
      description: `${updatedProfile.name} (${updatedProfile.code || updatedProfile.id}) đã đăng nhập thành công bằng ${loginMethodText}`,
    });

    return updatedProfile;
  }

  /**
   * Chuyển đổi phiên Firebase Auth Custom Token độc lập 1-1 sang hồ sơ anh/chị/em cùng gia đình (Switch Child / Đổi Hồ Sơ)
   */
  static async switchLinkedProfileSession(targetUserId) {
    if (!IS_FIREBASE_ENABLED || !auth || IS_LOCAL_EMULATOR || !targetUserId) return null;
    try {
      const idToken = await auth.currentUser?.getIdToken?.().catch(() => '');
      if (!idToken) return null;
      const apiBase =
        (typeof window !== 'undefined' && window.__LAK_PRIVATE_STORAGE_API_BASE__) ||
        import.meta?.env?.VITE_PRIVATE_STORAGE_API_BASE ||
        'https://hosting-store-api.phuchungvang.com/api/private-storage';
      const res = await fetch(`${String(apiBase).replace(/\/$/, '')}/auth/switch-profile`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
          'x-lak-env': IS_DEVELOPMENT_FIREBASE ? 'dev' : 'prod',
        },
        body: JSON.stringify({ targetUserId: String(targetUserId).trim() }),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.data?.customToken && json?.data?.user) {
        const cred = await signInWithCustomToken(auth, json.data.customToken);
        return { ...json.data.user, uid: cred.user.uid };
      }
    } catch (err) {
      console.warn('[AuthService.switchLinkedProfileSession] Fallback client switch:', err?.message);
    }
    return null;
  }

  /**
   * Đăng xuất khỏi Firebase Auth
   */
  static async signOut() {
    if (auth) {
      await signOut(auth);
    }
  }

  /**
   * Lắng nghe trạng thái Auth thay đổi
   */
  static onAuthStateChanged(callback) {
    if (!auth) return () => {};
    return onAuthStateChanged(auth, callback);
  }

  static mapAuthErrorMessage(code) {
    switch (code) {
      case 'auth/invalid-email':
        return 'Địa chỉ email không hợp lệ.';
      case 'auth/user-disabled':
        return 'Tài khoản này đã bị vô hiệu hóa.';
      case 'auth/user-not-found':
      case 'auth/wrong-password':
      case 'auth/invalid-credential':
        return 'Tài khoản hoặc mật khẩu không đúng.';
      case 'auth/popup-closed-by-user':
        return 'Bạn đã đóng cửa sổ đăng nhập Google trước khi hoàn tất.';
      case 'auth/cancelled-popup-request':
        return 'Yêu cầu đăng nhập đã bị hủy.';
      case 'auth/operation-not-allowed':
        return 'Phương thức đăng nhập Email/Mật khẩu chưa được bật trên Firebase Console (Authentication > Sign-in method).';
      case 'auth/network-request-failed':
        return 'Lỗi kết nối mạng. Vui lòng kiểm tra đường truyền.';
      default:
        return null;
    }
  }
}
