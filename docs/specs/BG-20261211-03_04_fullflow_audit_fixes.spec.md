# Đặc Tả Kỹ Thuật & Ma Trận Kiểm Thử 5 Trục — `BG-20261211-03` & `BG-20261211-04`

- **Phát hiện từ:** Đợt Kiểm Thử Vận Hành Thực Tế Toàn Hệ Thống Đa Vai — Đa User (`7 Roles × 21 Tài Khoản`) trên `lakeducation-dev` (`11/12/2026`).
- **Phân loại:** `BUG_FIX` (Mức độ nghiêm trọng: **P0 — Chống ghi đè mất dữ liệu Học viên/Nhân sự & Khôi phục chuẩn SSO 7 Roles**).

---

## 1. Phân Tích Nguyên Nhân Gốc (`Root-Cause Analysis`)

### 1.1. `BG-20261211-03` — Trùng Mã Ngẫu Nhiên Ghi Đè Hồ Sơ Thật Trong `UserService.createUser` (P0 Data-Overwrite)
- **Hiện tượng thực tế bắt được trên DEV:** Khi Giáo vụ `ACA404` tạo liên tiếp 5 Học viên mới, hàm `UserService.generateUserCode('student')` sinh ngẫu nhiên mã `HV482` (`Math.floor(100 + Math.random() * 900)`) trùng với học viên thật đang tồn tại trên hệ thống là `HV482` (*Ha Thinh Gia Bao / Subin*). Ngay sau đó `setDoc(doc(db, 'users', userId), ...)` ghi đè thẳng lên `users/HV482` và `staff_directory/HV482` mà không kiểm tra sự tồn tại của bản ghi gốc.
- **Mức độ rủi ro Production:** Với quy mô **520 Học viên** trên tập `900` mã 3 chữ số (`HV100..HV999`), xác suất đụng mã đã tồn tại lên tới **`57.8%` mỗi lần đăng ký học viên mới**.
- **Giải pháp triệt để (5-Layer & Transaction Atomic Guard):**
  1. Bổ sung `UserService.allocateUniqueUserCode(role)` kiểm tra trực tiếp `getDoc(doc(db, 'users', candidate))` (thử ưu tiên mã 3 chữ số chưa dùng, tự mở rộng sang 4 chữ số `1000..9999` khi kho 3 chữ số đầy).
  2. Khóa cứng bước lưu mới bằng Firestore `runTransaction`: đọc `tx.get(docRef)` ngay trước `tx.set(docRef, ...)` — nếu `snap.exists()` thì tuyệt đối cấm ghi đè (tự thử cấp mã mới nếu mã tự sinh, hoặc báo lỗi rõ ràng nếu người dùng truyền cứng `userData.code` đã tồn tại).

### 1.2. `BG-20261211-04` — Kẹt Tham Số `?sso_uid=` Trên URL Với Vai Trò Không Được Đọc `users` (`lesson_planner`, `student`)
- **Nguyên nhân:** Trong `src/core/context/AuthContext.jsx`, đoạn xóa `?sso_uid=` khỏi `window.location.search` (`window.history.replaceState`) nằm bên trong khối `try { await getDocs(collection(db, 'users')); ... }`. Với các vai trò bị `firestore.rules` chặn đọc toàn bộ collection `users` (như `lesson_planner` và `student`), lệnh `getDocs(collection(db, 'users'))` ném `PERMISSION_DENIED` nhảy xuống `catch (err)` (đọc `staff_directory`), khiến `?sso_uid=` không bao giờ được dọn khỏi thanh địa chỉ.
- **Giải pháp triệt để (Chesterton's Fence Preserved):**
  - Giữ nguyên 100% logic nhánh `try` và nhánh `catch` (`staff_directory`).
  - Trong nhánh `catch`, bổ sung khôi phục fallback từ `safeUsers` nếu `authenticatedUser` chưa khớp `targetId`, và chuyển khối dọn sạch `?sso_uid=` trên URL sang `finally` để hoạt động đồng nhất cho đủ **7/7 Roles**.

### 1.3. `BG-20261211-05` — Mất Nút `Switch Child / Đổi Hồ Sơ` Của Anh Chị Em Cùng Gia Đình (`familyId`) Khi Khóa Quyền List `users`
- **Hiện tượng thực tế bắt được trên DEV:** Hai anh em ruột `HV_SIB1` & `HV_SIB2` cùng `familyId` đăng nhập nhưng nút **`Switch Child / Đổi Hồ Sơ`** trên thanh Header biến mất (`linkedProfiles.length === 1`).
- **Nguyên nhân gốc:** Để bảo vệ SĐT của các phụ huynh khác, `firestore.rules` chặn `student` gọi `getDocs(collection(db, 'users'))`, khiến `AuthContext.jsx` chuyển sang đọc `staff_directory` (nơi đã lọc bỏ `familyId = FAM_<sđt>` để không lộ SĐT cho Giáo viên bản xứ). Do thiếu truy vấn hẹp theo đúng `familyId` của chính học viên đang đăng nhập, `linkedProfiles` không tìm thấy hồ sơ anh/chị/em cùng nhà.
- **Giải pháp bảo mật tuyệt đối (`0%` lộ SĐT phụ huynh khác, `0%` lộ `FAM_<sđt>` cho GV):**
  1. Trong `firestore.rules` (`match /users/{userId}`): Cho phép `student` chỉ được đọc/truy vấn các document `role == 'student'` có `resource.data.familyId == activeFamilyId()` khi `activeFamilyId() != ''` (vẫn chặn `403` hoàn toàn nếu list toàn trường hoặc đọc học viên gia đình khác).
  2. Trong `AuthContext.jsx`: Khi `liveSelf.role === 'student' && liveSelf.familyId`, thực hiện truy vấn có điều kiện `query(collection(db, 'users'), where('role', '==', 'student'), where('familyId', '==', liveSelf.familyId))` và hợp nhất danh sách anh/chị/em vào `allSystemUsers` / `authenticatedUser.linkedProfiles`.

### 1.4. `BG-20261211-06` — Lỗi `PERMISSION_DENIED` Khi Học Viên Tự Gửi Yêu Cầu Đăng Ký Lớp (`handleRequestEnrollClass`)
- **Hiện tượng thực tế bắt được trên DEV:** Học viên gọi luồng tự đăng ký lớp (`requestEnrollClass`) bị ném lỗi `FirebaseError: Missing or insufficient permissions`.
- **Nguyên nhân gốc:** `firestore.rules` (`match /classes/{classId}`) chỉ cho phép `student` cập nhật đúng 2 trường `['pendingStudentRequests', 'updatedAt']`, nhưng `useCoursesController.handleRequestEnrollClass` lại gọi `ClassService.saveClass()` ghi đè toàn bộ object lớp học và quét `getDocs(collection(db, 'users'))` (vốn chỉ dành cho Quản lý).
- **Giải pháp triệt để (5-Layer):** Tách hàm chuyên biệt `ClassService.saveStudentPendingEnrollment(classId, pendingStudentRequests)` chỉ gọi `updateDoc(doc(db, 'classes', classId), { pendingStudentRequests, updatedAt })` khớp 1-to-1 với `firestore.rules` và cập nhật `useCoursesController.handleRequestEnrollClass`.

### 1.5. `BG-20261211-07` — Đơn Xin Nghỉ Phép Của Học Viên Bị Rớt Khỏi Firestore (`PERMISSION_DENIED` Bị Nuốt Ngầm Vào `localStorage`) & Mất Chuông Báo Kép Khi Giáo Vụ Duyệt Khác Máy
- **Hiện tượng thực tế bắt được trên DEV (Multi-Browser 3 Vai `HV -> Giáo vụ -> Giáo viên`):** Học viên gửi đơn xin nghỉ phép qua `AbsenceRequestService.createRequest`, Giáo vụ duyệt trên máy Giáo vụ, nhưng Giáo viên mở `/classroom/:classId` hoàn toàn không thấy `Excused Leave` của Học viên.
- **Nguyên nhân gốc (2 lỗi nối tiếp):**
  1. `AbsenceRequestService.createRequest` lưu trường `userId` nhưng thiếu `studentId`, trong khi `firestore.rules` (`match /class_absence_requests/{reqId}`) kiểm tra `request.resource.data.studentId == myUserId()` $\rightarrow$ Firestore trả `PERMISSION_DENIED`, bị khối `catch` nuốt ngầm vào `localStorage` trên máy Học viên.
  2. Khi Giáo vụ duyệt trên trình duyệt khác (`updateRequestStatus`), hàm chỉ tìm `targetRecord` trong `localStorage` của máy Giáo vụ (`targetRecord === null`), làm mất cả thông báo chuông kép gửi Học viên & Giáo viên.
- **Giải pháp triệt để (5-Layer & Multi-Device Safe):**
  1. Ghi đồng thời `studentId` & `userId` trong `AbsenceRequestService.createRequest`, chờ `auth.authStateReady()`, và trong `updateRequestStatus` đọc trực tiếp `getDoc(docRef)` từ Firestore để luôn có đủ `targetRecord` bắn chuông thông báo kép trên mọi thiết bị.
  2. Cập nhật `firestore.rules` (`match /class_absence_requests/{reqId}`) chấp nhận cả `studentId == activeUserId()` hoặc `userId == activeUserId()` (khóa chống sửa đơn của học viên khác).

---

## 2. Đánh Giá Tác Động 4 Chiều (`Impact & Chesterton's Fence Guard`)
1. **Data Inflow & Timer/Realtime Graph:** Không tạo thêm listener; `allocateUniqueUserCode` chỉ gọi `getDoc` O(1) khi bấm tạo user mới.
2. **Dirty Input Protection:** Không chạm vào bất kỳ state form hay `localEditsRef` nào.
3. **Bảo toàn code phòng thủ cũ:** Giữ nguyên `generateUserCode(role)`, `checkDuplicateContact`, `system_counters/lesson_planner` và `ensureDevFirebaseAuthForUser`.
4. **Cross-Module Consumers:** Tương thích ngược 100% với `/user-management`, `/students`, `/courses-classes` và mọi luồng SSO 1-Click.

---

## 3. Ma Trận Kiểm Thử 5 Trục (`5-Axis Real Test Matrix`)
1. **Trục 1 (Binary Payload):** Tạo user mới + tải avatar `.png` thật, hợp đồng `.docx` thật, học liệu `.pdf` thật & biên lai học phí `.png` thật lên Google Drive.
2. **Trục 2 (Network & Transaction):** Tạo hàng loạt tài khoản mới trên `lakeducation-dev` xác nhận 0% ghi đè user cũ (`users` tăng đúng `+N` bản ghi) & thử ép tạo trùng mã `ADM001` / `HV482` bị `runTransaction` chặn đứng.
3. **Trục 3 (7-Role RBAC):** Đăng nhập `?sso_uid=` thành công & sạch URL trên cả 7 Roles (`admin`, `director`, `academic`, `teacher`, `lesson_planner`, `accountant`, `student`).
4. **Trục 4 (Responsive 5 Viewports):** `1440px`, `1366px`, `1024px`, `768px`, `390px` đạt `Zero Overflow-X`.
5. **Trục 5 (Zero Residue):** `finally:` xóa sạch 100% bản ghi test trên Firestore DEV, Auth DEV, Hub DEV và Google Drive.
