# ĐẶC TẢ BA & MA TRẬN KIỂM THỬ 5 TRỤC + 22 KỊCH BẢN STRESS TEST (`BG-20261216-02`)

- **Mã tác vụ:** `BG-20261216-02`
- **Phân loại:** `BUG_FIX` + `SECURITY & DATA INTEGRITY HARDENING`
- **Phạm vi tác động:**
  - **Backend Auth Bridge (`hosting-store/functions`):** `src/controllers/devAuthBridgeController.ts`, `src/controllers/privateStorageController.ts`
  - **Frontend ERP (`ThiEducation`):** `src/modules/users/models/user.model.js`, `src/modules/users/services/UserService.js`, `src/modules/users/services/UserAuditService.js`, `src/modules/users/UserRegistrationPage.jsx`, `src/core/services/AuthService.js`, `src/core/context/AuthContext.jsx`, `src/modules/landing/components/SystemLoginModal.jsx`, `src/ErpApp.jsx`
- **Ngày ban hành:** `2026-12-16`

---

## 1. BỐI CẢNH & NGUYÊN NHÂN GỐC RỄ (ROOT-CAUSE ANALYSIS)

1. **Sự cố thực tế trên Production (`0914555167` — Học viên `Nguyen Van Khoi Nguyen / Andy`):**
   - Hai Giáo vụ (`ACA404` Diễm Quỳnh & `ACA371` Ngọc Vân) vô tình tạo trùng hồ sơ cùng 1 bé (`HV248` & `HV377`), sau đó đã xóa mềm (`isDeleted: true, status: 'deleted'`) cả 2 bản trùng và tạo lại bản chuẩn `HV991` (`status: 'active'`, lớp `LH007`).
   - Khi đăng nhập `0914555167` / `555167`, Backend `/api/private-storage/auth/login` (`devAuthBridgeController.ts`) chưa lọc bỏ các bản ghi `isDeleted: true` / `status !== 'active'` ở bước gom `candidates`, khiến cả 3 bản ghi cùng khớp mật khẩu và bật bảng **`Select Child / Profile`** hiển thị luôn cả 2 tài khoản đã xóa (`HV248`, `HV377`).
2. **Các lỗ hổng kiến trúc liên đới được phát hiện & xử lý đồng bộ:**
   - **Xung đột `uid` dùng chung khi cùng Email phụ huynh:** `1 Email = 1 Firebase Auth UID` khiến `HV377` (đã xóa) và `HV991` (mới), hoặc 2 anh chị em ruột dùng chung Email mẹ bị trỏ chung 1 `uid` và ghi đè `security_profiles/{uid}` lẫn nhau.
   - **Thiếu chốt chặn tạo trùng cùng 1 học viên & khóa nhầm Email của anh chị em ruột:** `UserService.checkDuplicateContact` chưa chặn 2 Giáo vụ tạo đúp cùng `(SĐT chính + Họ tên bé chuẩn hóa không dấu)`, chưa cảnh báo khi trùng `(Họ tên bé + Ngày sinh)` khác SĐT (SĐT Bố vs SĐT Mẹ), nhưng lại chặn không cho 2 anh chị em ruột khác tên dùng chung Email phụ huynh.
   - **Chuẩn hóa SĐT `+84` / `84` / `0`:** Frontend `normalizePhoneNumber` chưa đổi `+84...` / `84...` về `0...` khớp với Backend.
   - **Lộ mật khẩu chữ rõ trong `user_audit_logs`** khi `UPDATE_USER` đổi mật khẩu.
   - **Lỗi vỡ chữ dọc nút `Landing Page` (`L a n d i n g`)** trên Header trang Login ERP ở màn hình Mobile `390px` (`ErpApp.jsx`).

---

## 2. ĐẶC TẢ NGHIỆP VỤ & KỸ THUẬT BẤT BIẾN

### 2.1. Quy tắc 4 trường hợp khi Tạo / Cập nhật Học viên
1. **Cùng SĐT chính + Trùng Họ tên học viên (chuẩn hóa ASCII không dấu, không phân biệt hoa/thường) với hồ sơ `student` đang tồn tại (`!isDeleted`):**
   - **Trên UI (`UserRegistrationPage`):** Hiện khung cảnh báo **Đỏ** thời gian thực chỉ rõ mã `HV`, tên lớp, người tạo và nút **`[Mở Hồ Sơ HVxxx]`** (`/users/HVxxx`).
   - **Tại `UserService.checkDuplicateContact` / `createUser`:** **CHẶN CỨNG (`throw Error`)**, không cho sinh mã `HV` trùng (kể cả khi 2 request chạy gần đồng thời).
2. **Cùng SĐT chính + Khác Họ tên học viên (Anh / Chị / Em ruột cùng gia đình `FAM_<sđt>`):**
   - **Cho phép tạo bình thường**, tự gắn chung `familyId = FAM_<sđt>`, **cho phép chia sẻ cùng Email phụ huynh** giữa các anh/chị/em `student` có cùng SĐT chính (`cleanPhone`).
   - Vẫn **chặn cứng 100%** nếu Email đó đã thuộc về Cán bộ/Giáo viên (`role !== 'student'`) hoặc thuộc về Học viên của gia đình khác (khác SĐT chính).
3. **Khác SĐT chính + Trùng cả Họ tên học viên LẪN Ngày sinh (`dateOfBirth` khác rỗng):**
   - Hiện khung cảnh báo **Vàng** (phòng trường hợp 1 Giáo vụ nhập SĐT Bố, 1 Giáo vụ nhập SĐT Mẹ cho cùng 1 bé), yêu cầu Giáo vụ tick xác nhận `confirmDistinctSameNameDob: true` (*"Tôi đã kiểm tra, đây là 2 học viên khác nhau"*) trước khi cho lưu; nếu khác Ngày sinh (2 bé ngoài đời trùng họ tên) thì cho tạo thẳng bình thường.
4. **Hồ sơ cũ đã xóa mềm (`isDeleted: true || status === 'deleted'`):**
   - Bỏ qua hoàn toàn khi kiểm tra trùng để Giáo vụ tạo lại hồ sơ mới sạch bình thường.

### 2.2. Định danh Firebase Auth `uid` Độc lập 1-1 cho từng Mã Học viên
- Với `role === 'student'`, mỗi mã học viên (`HVxxx`) luôn được cấp định danh Firebase Auth riêng biệt theo synthetic auth email `${userId.toLowerCase()}@student-auth.lakeducation.edu.vn` (không gộp chung Auth user theo `email` liên lạc của phụ huynh), trong khi trường `users/{HVxxx}.email` vẫn giữ nguyên Gmail/Email thật của phụ huynh để đăng nhập Email/Google SSO và nhận thông báo.
- Nhờ đó:
  - Xóa mềm hay khóa `HV377` chỉ disable đúng `uid` riêng của `HV377`, **tuyệt đối không khóa hay ghi đè `security_profiles` của `HV991` hay của anh/chị/em cùng Email mẹ**.
  - 2 anh chị em đăng nhập học đồng thời trên 2 thiết bị có 2 `uid` và 2 `security_profiles/{uid}` độc lập 100%.
  - Khi bấm `Switch Child / Đổi Hồ Sơ` (`AuthContext.switchActiveProfile`), hệ thống đổi phiên Custom Token sang đúng `targetUserId` qua Auth Bridge (nếu có kết nối) để `request.auth.uid` khớp `activeUserId()` trên `firestore.rules`.

### 2.3. Quy tắc Ưu tiên Trạng thái khi Đăng nhập (`/auth/login` + `AuthService` + `SystemLoginModal`)
- Chỉ khớp định danh đăng nhập theo `email`, `id`/`code`, hoặc **`phoneNumber` chính** (cấm dùng `secondaryPhone` để đăng nhập).
- Phân nhóm bản ghi khớp định danh:
  1. `activeCandidates`: `!isDeleted && status === 'active'`
  2. `disabledCandidates`: `!isDeleted && status in ['disabled', 'locked']`
  3. `deletedCandidates`: `isDeleted || status === 'deleted'`
- Nếu `activeCandidates.length >= 1`: **CHỈ** kiểm tra mật khẩu trên `activeCandidates` (ẩn tuyệt đối `deleted` & `disabled`):
  - `verifiedActive.length === 1` $\rightarrow$ Cấp token **đăng nhập thẳng 100%** (VD ca `0914555167` vào thẳng `HV991`).
  - `verifiedActive.length > 1` $\rightarrow$ Trả `requireProfileSelection: true` chỉ gồm các hồ sơ `verifiedActive`.
  - `verifiedActive.length === 0` $\rightarrow$ Trả `401 Tài khoản hoặc mật khẩu không đúng` (kể cả mật khẩu nhập vào có trùng mật khẩu cũ của bản ghi đã xóa).
- Chỉ khi `activeCandidates.length === 0` mới xét mật khẩu trên `disabledCandidates` (`403 Đã khóa`) rồi `deletedCandidates` (`403 Đã xóa kèm lý do`).

### 2.4. Bảo mật Nhật ký Kiểm toán & Chuẩn Giao diện Mobile `390px`
- `UserAuditService`: Redact đệ quy mọi khóa `password`, `newPassword`, `rawPasswordForProvision`, `ixlPassword` thành `'[REDACTED]'`.
- `ErpApp.jsx`: Header cổng Login ERP không bao giờ bị vỡ chữ dọc (`L a n d i n g`) trên Mobile `<= 390px` (`Zero Overflow-X`, `whiteSpace: 'nowrap'`, chiều cao chạm $\ge 40\text{px}$).

---

## 3. MA TRẬN KIỂM THỬ 5 TRỤC & 22 KỊCH BẢN NORMAL + STRESS TEST

1. **Trục 1 — Dữ liệu thực & Toàn vẹn Transaction:** Test trực tiếp trên dữ liệu đồng bộ 1-to-1 từ PROD (`0914555167`: `HV248`, `HV377`, `HV991`) và 22 kịch bản tạo/sửa/khóa/xóa/đăng nhập thật trên `lakeducation-dev`.
2. **Trục 2 — Mạng, CORS & Auth Bridge API:** Kiểm chứng `POST /api/private-storage/auth/login`, `/auth/provision-user`, `/auth/sync-user`, `/auth/switch-profile` với đầy đủ header `Origin` & `x-lak-env`.
3. **Trục 3 — Phân quyền 7 Roles RBAC:** Kiểm chứng `admin`, `director`, `academic`, `teacher`, `lesson_planner`, `accountant`, `student`; chặn Giáo vụ mượn SĐT lãnh đạo; chặn Học viên leo thang đặc quyền sang Cán bộ; che mật khẩu trong `user_audit_logs`.
4. **Trục 4 — Responsive Desktop (`1366px`/`1440px`) & Mobile (`390px`):** `Zero Overflow-X`, `0` vỡ chữ dọc nút `Landing Page`, song ngữ `EN`/`VI` sạch 100%.
5. **Trục 5 — Dọn rác 100% (`Zero-Residue Teardown`):** Mọi bản ghi test `[TEST:BG20261216:...]` trên `users`, `staff_directory`, `security_profiles`, `user_audit_logs` và Firebase Auth DEV được xóa sạch `100%` trong `finally:`.
