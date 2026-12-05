# SPEC: Bổ Sung Nút `Remind Students` Cho Tài Khoản Giáo Viên (`teacher`) Trên Dashboard & `/pre-class-prep`

- **Mã tài liệu:** `UF-20261205-01` (`FB-20261205-01`)
- **Phân loại:** `USER_FEEDBACK`
- **Nguồn yêu cầu:** Bảng theo dõi Feedback dòng #11 (05/12/2026) — *"Muốn thêm nút Remind Students cho tài khoản GV, hiện tại chỉ có tài khoản giáo vụ có, nhờ anh check giúp em nhé"*
- **Trạng thái:** APPROVED & VERIFIED — PASS 100% PLAYWRIGHT E2E & MASTER DEPLOY GATE

---

## 1. Bóc Tách 1-to-1 Yêu Cầu Người Dùng & Hiện Trạng

| Mã điểm | Trang / Màn hình | Vai trò (`Role`) | Mô tả yêu cầu của User | Hiện trạng trước khi nâng cấp | File cần xử lý |
| :---: | :--- | :---: | :--- | :--- | :--- |
| **FB-11.1** | `/dashboard` (`TeacherWorkspacePanel` $\rightarrow$ `TeacherPreClassPrepCard`) | `teacher` | Thêm nút `Remind Students` ngay trên thẻ Báo cáo chuẩn bị bài trước giờ học giống tài khoản Giáo vụ | **Chưa đạt:** Thẻ của Giáo viên mới chỉ có nút `View Student List` và `Full Report`, chưa có nút nhắc nhở học viên ngoài thẻ lớp lẫn trong Drawer chi tiết học viên | `src/modules/dashboard/components/TeacherPreClassPrepCard.jsx`<br>`src/modules/dashboard/components/TeacherWorkspacePanel.jsx` |
| **FB-11.2** | `/pre-class-prep` (`PreClassPrepPage` & `PrepStudentTrackingList`) | `teacher` | Cho phép Giáo viên gửi nhắc cá nhân (`Remind` / `Remind Student to Read`) và nhắc hàng loạt (`Remind All`) cho học viên lớp mình phụ trách | **Chưa đạt:** `usePreClassPrepMonitor.js` đang giới hạn `canRemind = ['academic', 'director', 'admin']`, ẩn cột `Action` và nút `Remind All` với `teacher` | `src/modules/pre-class-prep/hooks/usePreClassPrepMonitor.js`<br>`src/modules/pre-class-prep/PreClassPrepPage.jsx`<br>`src/modules/pre-class-prep/services/PreClassPrepMonitorService.js` |
| **FB-11.3** | Chuông thông báo Học viên (`NotificationService` $\leftarrow$ `PreClassPrepReportService`) | `teacher` $\rightarrow$ `student` | Thông báo gửi tới Học viên hiển thị đúng tên & vai trò Giáo viên gửi nhắc | **Đạt một phần:** Firestore Rules đã cho phép `isTeacher()` tạo `notifications`, nhưng fallback `createdByName` đang ghi cứng `'Giáo Vụ Đào Tạo'` | `src/modules/lesson-reader/services/PreClassPrepReportService.js` |

---

## 2. Ma Trận Phân Quyền 7 Roles RBAC & Chốt Bảo Mật Bất Biến (`Rule 04`)

| Vai trò (`Role`) | Xem `/pre-class-prep` | Phạm vi Lớp & Học viên | Thấy SĐT Phụ huynh | Thấy Zalo / Học phí | Quyền gửi `Remind Student` / `Remind All` |
| :--- | :---: | :--- | :---: | :---: | :---: |
| `admin` | ✅ Có | Toàn trường | ✅ Có | ✅ Có | ✅ Toàn trường |
| `director` | ✅ Có | Toàn trường | ✅ Có | ✅ Có | ✅ Toàn trường |
| `academic` | ✅ Có | Toàn trường | ✅ Có | ✅ Có | ✅ Toàn trường |
| **`teacher`** | ✅ Có | **Chỉ lớp GV phụ trách (`teacherId === uid`)** | ❌ **Ẩn 100%** | ❌ **Ẩn 100%** | ✅ **Mở cho HV thuộc lớp GV phụ trách (In-App Notification 0ms)** |
| `lesson_planner` | ❌ Chặn 403 | Không truy cập | ❌ Ẩn 100% | ❌ Ẩn 100% | ❌ Không |
| `accountant` | ❌ Chặn 403 | Không truy cập | — | — | ❌ Không |
| `student` | ❌ Chặn 403 | Chỉ nhận thông báo nhắc của chính mình (`USER:<studentId>`) | ❌ Ẩn 100% | — | ❌ Không |

- **Bảo mật tầng Firestore (`firestore.rules`):** Collection `notifications/{notiId}` đã khai báo `allow create: if isActive() && request.resource.data.createdBy != 'spoof' && (request.resource.data.createdBy == myUserId() || ... || isTeacher() ...)`. Không cần nới lỏng bất kỳ rule nhạy cảm nào khác (`users`, `tuitions`, `payrolls`).
- **Bảo mật tầng Service (`PreClassPrepMonitorService`):** Khi `senderUser.role === 'teacher'`, chặn cứng ở tầng Service nếu `studentRow.teacherId` không thuộc lớp của Giáo viên đó.

---

## 3. Thiết Kế Giao Diện Song Ngữ VI/EN & Mobile-First (`Rule 03` & `Rule 07`)

1. **Ngoài `/dashboard` (`TeacherPreClassPrepCard.jsx`):**
   - Trên mỗi dòng lớp có học viên chưa hoàn thành chuẩn bị bài (`prepStatus !== PREPARED`):
     - Hiển thị nút chính màu tím `#7e22ce`:
       - EN: `Remind Students (N)` (khi đã gửi: `✓ Reminders Sent`)
       - VI: `Nhắc Học Viên (N)` (khi đã gửi: `✓ Đã Nhắc Cả Lớp`)
       - `data-testid="btn-teacher-remind-class-<classId>"`
     - Giữ nút `View Student List` / `Xem Danh Sách HV` (`data-testid="btn-teacher-inspect-prep-<classId>"`).
   - Trong Drawer `teacher-prep-detail-drawer`:
     - Nút nhắc nhanh toàn bộ học viên chưa đọc trong Drawer (`data-testid="btn-teacher-drawer-remind-all"`).
     - Nút nhắc từng học viên (`Remind Student` / `Nhắc Đọc Bài`, `data-testid="btn-teacher-remind-student-<studentId>"`) với phản hồi tức thì `0ms` (`Reminder Sent` / `Đã Nhắc`).
     - Trên Mobile (`<= 768px`): Hiển thị danh sách thẻ dọc `100% width`, nút bấm cao `>= 40px`, đảm bảo `Zero Overflow-X` trên `390×844`.
2. **Trên `/pre-class-prep` (`PreClassPrepPage.jsx` & `PrepStudentTrackingList.jsx`):**
   - Hiển thị nút `Remind All (N)` / `Nhắc Hàng Loạt (N)` (`data-testid="btn-prep-bulk-remind"`) kèm hộp thoại xác nhận.
   - Hiển thị cột `Action` / `Đôn Đốc` với nút `Remind` / `Nhắc Bài` (Desktop) và `Remind Student to Read` / `Gửi Nhắc Đọc Bài` (Mobile `minHeight: 40px`).
   - Giữ nguyên: **0 cột `Parent`**, **0 số điện thoại**, **0 chữ `Zalo`**, **0 bộ lọc Giáo viên khác**.

---

## 4. Đánh Giá Tác Động Liên Đới (`Impact Analysis`)

1. **Giáo vụ (`ACA404` / `ACA545`) & Giám đốc (`DIR505`):** Không ảnh hưởng tới `AcademicPreClassPrepMonitorCard.jsx` hay quyền xem SĐT phụ huynh, lọc giáo viên trên `/pre-class-prep`.
2. **Học viên (`HV196` / `HV253`):** Nhận thông báo `PRE_CLASS_PREP_REMINDER` bình thường qua `NotificationService` với `actionUrl: /dashboard?openReader=1&classId=...`; vẫn bị chặn `403` khi mở `/pre-class-prep`.
3. **Chuyên viên giáo án (`LP001`) & Kế toán (`ACC001`):** Vẫn bị chặn `403` trên `/pre-class-prep`, không phát sinh thay đổi.

---

## 5. Ma Trận Test Case 5 Trục Thực Tế

1. **Trục 1 — Luồng dữ liệu thực Firestore (`lakeducationdb`):** Giáo viên `GV952` bấm `Remind Students` ngoài `/dashboard` và `Remind` trên `/pre-class-prep` tạo thật document `notifications` có `type == 'PRE_CLASS_PREP_REMINDER'`, `createdBy == 'GV952'`, `createdByRole == 'teacher'`, trạng thái nút chuyển sang `Reminder Sent` / `Sent` tức thì `0ms`.
2. **Trục 2 — Điều hướng & Đồng bộ EN/VI:** Kiểm tra đầy đủ nhãn tiếng Anh (`Remind Students`, `Reminder Sent`, `Remind All`) và tiếng Việt (`Nhắc Học Viên`, `Đã Nhắc`, `Nhắc Hàng Loạt`), 0 chuỗi tiếng Việt lọt sang chế độ EN.
3. **Trục 3 — Phân quyền 7 Roles & PII/Zalo Guard:**
   - `GV952` (`teacher`): Chỉ thấy lớp mình dạy, có nút `Remind Students` & `Remind All`, **0% SĐT phụ huynh**, **0% nhãn Zalo**, **0% học phí**, **0 dropdown lọc GV khác**.
   - `ACA404` (`academic`): Vẫn thấy toàn trường + SĐT phụ huynh + `Remind Student`.
   - `HV196` (`student`) & `ACC001` (`accountant`): Bị chặn `403` tại `/pre-class-prep`.
4. **Trục 4 — Thiết bị kép Responsive (`1366×840` & `390×844`):** Assert `scrollWidth <= innerWidth` (`Zero Overflow-X`) trên cả `/dashboard`, Drawer `teacher-prep-detail-drawer` và `/pre-class-prep`; nút Mobile đạt chiều cao `>= 40px`.
5. **Trục 5 — Zero-Residue Teardown:** Khối `finally` xóa sạch 100% document `notifications` phát sinh trong quá trình kiểm thử và xác minh HTTP `404` sau khi xóa.
