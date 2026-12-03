# BA Spec: Tab 5 User Feedback — Inline Multi-Session Roadmap for Lesson Planner & Teacher Session Handover Notes (`FB-20261203-02`)

## 1. Mục tiêu nghiệp vụ (Business Objectives)
Thực hiện trọn gói 2 yêu cầu phản hồi thực tế của người dùng tại **Thẻ 5**:
1. **Role Soạn giáo án (`lesson_planner`) trên `/lesson-plans`:**
   - Sổ trực tiếp khung **Session Roadmaps & Lesson Plans** (`ClassroomCurriculumPanel`) ngay bên dưới thẻ lớp học (mặc định mở sẵn lớp đầu tiên hoặc lớp đang lọc), tự động hiển thị nội dung bài học của buổi hôm đó (`Lesson Objectives & Phonics`, `Student Pre-Class Reading`, `Homework & Practice Tasks`) kèm thanh chuyển sang các buổi/ngày khác (`Session 1..N`), lọc `All / Planned / Unplanned` và nút soạn/thêm buổi mới giống hệt Role Giáo vụ (`academic`).
2. **Ghi chú bàn giao buổi dạy của Giáo viên (`Teacher Session Note`):**
   - Giáo viên (`teacher`) ghi chú nhanh trên từng buổi học (ví dụ: đang dạy đến slide nào của bài học, học viên nào cần đặc biệt chú ý...) và bấm lưu để thông báo ngay cho **Admin** & **Giáo vụ** qua chuông thông báo Realtime.
   - Cho phép **`admin`**, **`director`**, **`academic`**, **`teacher`** (lớp mình dạy) và **`lesson_planner`** xem ghi chú này để nắm tiến độ slide soạn bài buổi tiếp theo.
   - **Bảo mật tuyệt đối:** Chặn cứng `403 PERMISSION_DENIED` ở tầng Firestore Rules (`teacher_session_notes`) và ẩn 100% UI đối với **Học viên (`student`)** và **Kế toán (`accountant`)**.

## 2. Cấu trúc dữ liệu (`teacher_session_notes` trên `lakeducationdb`)
- Document ID: `${classId}__${sessionIndex}` (VD: `LH002__2`)
- Schema:
  - `id`: `string` (`${classId}__${sessionIndex}`)
  - `classId`: `string`
  - `className`: `string`
  - `teacherId`: `string` (ID giáo viên phụ trách lớp, dùng để kiểm tra quyền đọc/ghi của `teacher` trong Firestore Rules)
  - `sessionIndex`: `number`
  - `sessionDate`: `string`
  - `noteText`: `string`
  - `updatedById`: `string`
  - `updatedByName`: `string`
  - `updatedByRole`: `string`
  - `updatedAt`: `string` (ISO timestamp)

## 3. Ma trận phân quyền 7 Roles RBAC
- `teacher`: Đọc & ghi `teacher_session_notes` của lớp mình dạy (`teacherId == myUserId()`); bị chặn `403` với lớp của giáo viên khác.
- `admin`, `director`, `academic`: Đọc & ghi `teacher_session_notes` của mọi lớp; nhận thông báo chuông Realtime (`TEACHER_SESSION_NOTE`).
- `lesson_planner`: Xem khung `Session Roadmaps & Lesson Plans` đa buổi trực tiếp trên `/lesson-plans`; chỉ đọc (`read-only`) `teacher_session_notes` để nắm tiến độ slide.
- `student`, `accountant`: Bị chặn cứng `403` trên `teacher_session_notes`; ẩn 100% UI.

## 4. Ma trận Test Case 5 Trục (5-Axis Test Matrix)
1. **Trục Logic & Unit (`scripts/test_tab5_teacher_note_and_planner.mjs`):**
   - Kiểm tra tạo ID chuẩn `${classId}__${sessionIndex}`, validate nội dung ghi chú, chặn `student` gọi lưu/đọc, và sinh đúng `targetKeys: ['ROLE:academic', 'ROLE:admin', 'ROLE:director']` cho thông báo chuông.
2. **Trục Firestore Rules Emulator (`test_full_firestore_rules.py`):**
   - `tch` tạo/sửa `teacher_session_notes/CLS_01__1` -> `200`.
   - `tch_other` đọc/ghi `teacher_session_notes/CLS_01__1` -> `403`.
   - `aca`, `adm`, `lp` đọc `teacher_session_notes/CLS_01__1` -> `200`; `lp` ghi -> `403`.
   - `stu`, `acc` đọc `teacher_session_notes/CLS_01__1` -> `403`.
3. **Trục Phân quyền & Tương tác E2E (`http://localhost:3000`):**
   - `LP001` vào `/lesson-plans` thấy khung `Session Roadmaps & Lesson Plans` sổ trực tiếp nội dung buổi học + chuyển đổi giữa các `Session` + thấy ghi chú tiến độ slide của Giáo viên, `0` console/page error.
   - `GV952` lưu ghi chú buổi học -> `ACA404` / `ADM001` thấy ghi chú; `HV768` hoàn toàn không thấy mục ghi chú nội bộ.
4. **Trục Thiết bị kép & Layout (`1366px` & `390px`):**
   - `Zero Overflow-X` trên cả Desktop và Mobile (`qc_layout_auditor.py` + kiểm tra trực quan ảnh chụp màn hình).
5. **Trục Dọn rác & Master Deploy Gate (`Zero-Residue Teardown`):**
   - Xóa sạch document test `teacher_session_notes` và `notifications` trong khối `finally`; `npm run test:deploy-gate` đạt **36/36 PASS**.
