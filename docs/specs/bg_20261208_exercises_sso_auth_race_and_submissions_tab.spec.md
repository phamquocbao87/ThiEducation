# Đặc Tả BA & Ma Trận Kiểm Thử 5 Trục — `BG-20261208-01`
**Tên hạng mục:** Sửa Triệt Để Lỗi Trống Danh Sách Bài Tập & Bài Nộp (`0` rows) Khi Chuyển Tài Khoản `?sso_uid=GV830` / Cold-Start Auth Trên `/english-exercises` + Hỗ Trợ Deep-Link `?tab=submissions`  
**Phân loại:** `BUG_FIX` (`BG-20261208-01`)  
**Ngày phát hành:** `08/12/2026`

---

## 1. Phân Tích Nguyên Nhân Gốc Rễ (`Root-Cause Forensics`)
Khi mở `http://localhost:3000/english-exercises?sso_uid=GV830` sau 10 phút nghỉ (Cloud Function `/auth/dev-sso` cold-start `~4.2s > 3.5s`) hoặc chuyển trực tiếp từ phiên `HV311` (`student`) sang `GV830` (`teacher`):
1. **Race Condition tại `AuthContext.jsx` (dòng 390) & `ExercisesPage.jsx` (dòng 101–136):**
   - `Promise.race` tại `AuthContext.jsx` cắt timeout ở `3500ms`, hạ `devAuthBootstrapping = false` trong khi `signInWithCustomToken('GV830')` vẫn đang chạy ngầm (`auth.currentUser` lúc đó vẫn là `null` hoặc token cũ của `HV311`).
   - `ExercisesPage.load()` kích hoạt ngay với `currentUser = GV830` nhưng gửi JWT rỗng/`HV311` lên Firestore $\rightarrow$ `ExerciseAttemptService.getAll()` bị `firestore.rules` chặn `403 PERMISSION_DENIED` $\rightarrow$ `Promise.all` hủy toàn bộ 5 mảng về `[]` (`Exercise Bank 0`, `Student Submissions 0`).
   - Khoảng `600ms` sau khi `signInWithCustomToken('GV830')` hoàn tất và `firebaseAuthUser.uid` đổi sang `GV830`, `ExercisesPage.load()` **không chạy lại** vì thiếu `firebaseAuthUser?.uid` trong dependency array của `useCallback`!
2. **Thiếu `await auth.authStateReady()` & lỗi so sánh `assignedBy` trong `ExerciseAttemptService.scope`:**
   - 3 service (`ExerciseAuthoringService`, `ExerciseAssignmentService`, `ExerciseAttemptService`) chưa `await auth.authStateReady()`.
   - `ExerciseAttemptService.scope` so sánh `a.assignedBy === user.id` (trong khi `a.assignedBy` lưu tên `"Teacher Aira"`, còn mã `"GV830"` nằm ở `a.assignedById`).
3. **Trải nghiệm mở thẳng Bài Học Viên Đã Làm:**
   - Mở `/english-exercises?sso_uid=GV830` mặc định đứng ở Tab 1 (`Kho Bài Tập`), chưa hỗ trợ `?tab=submissions` để nhảy thẳng vào Tab 2 (`Quản Lý Bài Nộp`), và nhãn số lượng bài nộp `GRADED` dùng màu xám mờ dễ bị bỏ qua.

---

## 2. Giải Pháp Sửa Chữa Triệt Để
1. **`src/core/context/AuthContext.jsx`:** Nâng ngưỡng chờ `ensureDevFirebaseAuthForUser` lên `8500ms` để bao trọn thời gian cold-start của Cloud Function `/auth/dev-sso`.
2. **`src/modules/exercises/ExercisesPage.jsx`:**
   - Đưa `firebaseAuthUser?.uid` và `firebaseAuthReady` vào dependency của `load()` để tự động tải lại dữ liệu ngay khoảnh khắc token Firebase Auth chuyển xong sang `GV830` (kể cả khi mạng trễ > `8.5s`).
   - Tách `Promise.allSettled` an toàn giữa các nguồn dữ liệu để một truy vấn phụ chậm/lỗi không bao giờ xóa trắng toàn bộ trang.
   - Hỗ trợ `?tab=submissions` trên URL (đồng bộ 2 chiều với `authorActiveTab`), làm nổi bật huy hiệu tổng số bài nộp màu xanh dương khi `> 0`, và làm sạch ký tự `**` thô ở dòng mô tả ngắn trong `Exercise Bank`.
3. **`ExerciseAuthoringService.js`, `ExerciseAssignmentService.js`, `ExerciseAttemptService.js`:**
   - Bổ sung `await auth.authStateReady()` trước mọi truy vấn `getDocs`.
   - Sửa `ExerciseAttemptService.scope` khớp đầy đủ `a.assignedById === uid || a.assignedBy === uid` và `c.teacherId === uid || c.teacherName === user.englishName || c.teacherName === user.name`.

---

## 3. Ma Trận Kiểm Thử 5 Trục
- **Trục 1 (Dữ liệu thật):** Kiểm chứng bài nộp thật của `HV311` (`Kelvin`, `100/100`) hiển thị đầy đủ trên `GV830` (`Teacher Aira`).
- **Trục 2 (Mạng & Cold-Start Delay Simulation):** Giả lập `/auth/dev-sso` trễ `4500ms` trong Playwright khi chuyển từ `HV311` $\rightarrow$ `GV830`, khẳng định sau khi token về `GV830` bảng tự động nạp đủ `Exercise Bank (1)` & `Student Submissions (1)` (`Kelvin • 100 pts`).
- **Trục 3 (7-Role RBAC):** `GV830` chỉ thấy bài nộp lớp `WP05` (`LH007`), không thấy bài lớp giáo viên khác, ẩn 100% Học phí/SĐT/Zalo.
- **Trục 4 (Responsive Desktop 1366px & Mobile 390px):** `Zero Overflow-X` ở cả `EN` và `VI`.
- **Trục 5 (Zero Residue):** `0` dữ liệu rác phát sinh.
