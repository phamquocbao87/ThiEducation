# BUG_20261202_tiptap_eval_session_switch — Đặc Tả BA & Ma Trận Kiểm Thử Lỗi Mất/Đảo Pha Nhận Xét TipTap v3 Khi Chuyển Buổi Đánh Giá

- **Phân loại:** `BUG_FIX`
- **Ngày phát hành:** 02/12/2026
- **Môi trường xử lý:** Localhost / DEV (`lakeducation-dev`, `http://localhost:3000`). **Không deploy hoặc chỉnh sửa dữ liệu PROD.**
- **Phân hệ liên quan:** `classroom`, `curriculum`, `shared` (`ClassroomRealtimeService`, `BaseRichTextEditor`).

---

## 1. Mô Tả Triệu Chứng & Tái Hiện Thực Tế
1. Mở `/classroom/LH002?tab=evaluation` (cả trên PROD `bk.lakeducation.edu.vn` lẫn DEV `localhost:3000` -> `lakeducation-dev`):
   - Dù Firestore `session_evaluations` có đủ nhận xét (`12/12` ở Buổi 7 `01/12/2026` trên PROD; `10/10` ở Buổi 3, 4, 5, 6 trên DEV), ngay khi vừa mở trang hoặc khi chọn qua lại nhiều buổi học trong **`Chọn Buổi Học Cần Đánh Giá:`**, nhận xét của học viên bị mất trắng hoặc chập chờn đảo pha giữa các buổi (`1 -> 2 -> 8 -> 2 -> 8 -> 0 -> 10 -> 0`).
   - Tại Buổi 1 (`17/11/2026`), dữ liệu bị tách thành 2 doc theo lịch cũ (`LIVE_LH002_1794916800000` chứa `presence`) và lịch mới (`LIVE_LH002_1794918000000` thiếu `presence`), khiến bảng chính mất trạng thái `ONLINE` dù Dropdown gộp đủ.

---

## 2. Nguyên Nhân Gốc Rễ (Root Cause)
1. **Sai API TipTap v3 (`@tiptap/core@3.33.0`):**
   - `editor.commands.setContent(value, false)` truyền boolean `false` thay vì `{ emitUpdate: false }`, khiến `emitUpdate` mặc định là `true` và tự phát sự kiện `onUpdate` giả.
   - `editor.setEditable(!disabled)` mặc định `emitUpdate = true`, tự phát `onUpdate('')` lúc mount và khi bật/tắt khóa `>18h`.
   - `onUpdate` giả ghi đè `localEditsRef.current[studentId] = { comment: '' }` trong `SessionEvaluationPanel` trước khi `onSnapshot` trả về, khiến nhánh bảo vệ nháp vứt bỏ dữ liệu Firestore thật.
2. **Duplicate extension & vòng lặp sync TipTap:**
   - Cả 4 editor TipTap (`SimpleEvaluationEditor`, `SimpleObjectivesEditor`, `CurriculumRichEditor`, `BaseRichTextEditor`) đều khai báo trùng `Underline` với `@tiptap/starter-kit@^3.33.0`, chưa dùng `onChangeRef`, `lastEmittedHtmlRef` và guard `editor.view?.composing` cho bộ gõ IME tiếng Việt.
3. **Đọc 1 doc đơn lẻ khi đổi buổi:**
   - `useClassroomController` dùng `subscribeSession(sessionId)` chỉ đọc 1 document ID duy nhất, không hợp nhất doc cũ từ `scheduleHistory` như dropdown `getSessionEvalStatus`.

---

## 3. Phạm Vi Sửa Đổi & Đánh Giá Tác Động (Rule 02)
- `src/modules/classroom/components/SimpleEvaluationEditor.jsx`
- `src/modules/classroom/components/SimpleObjectivesEditor.jsx`
- `src/modules/curriculum/components/CurriculumRichEditor.jsx`
- `src/shared/components/controls/BaseRichTextEditor.jsx` *(giữ 100% tương thích props)*
- `src/shared/services/ClassroomRealtimeService.js` *(thêm `subscribeSessionWithHistoryMerge`, giữ nguyên `subscribeSession`)*
- `src/modules/classroom/hooks/useClassroomController.js`
- `src/modules/classroom/ClassroomPage.jsx`
- `src/modules/classroom/components/SessionEvaluationModal.jsx`

---

## 4. Ma Trận Test Case 5 Trục + Kịch Bản TipTap Toàn Diện

| Mã TC | Trục Kiểm Thử | Nội Dung Kiểm Thử | Tiêu Chuẩn PASS |
| :--- | :--- | :--- | :--- |
| **TC-01** | Đổi buổi liên tục & Khởi tạo (`LH002`) | Mở trang đầu tiên & chọn liên tiếp `Buổi 1 -> Buổi 2 -> Buổi 3 -> Buổi 4 -> Buổi 5 -> Buổi 1 -> Buổi 3 -> Buổi 5` | `100%` nhận xét & sao trong `.ProseMirror` khớp Firestore sau mọi lần chuyển; `0` lỗi `[tiptap warn]: Duplicate extension` |
| **TC-02** | Gộp doc `scheduleHistory` | Chọn Buổi 1 (`17/11/2026` có doc cũ `1794916800000` & mới `1794918000000`) | Hiển thị đủ trạng thái `Online` từ doc cũ kết hợp nhận xét từ doc mới |
| **TC-03** | Gõ phím IME/Unicode + Tick 4.5s + Con trỏ | Click vùng nhập, gõ tiếng Việt có dấu + markdown `*tốt*` + Enter qua `4.5s`, gõ nối thêm | `0` mất chữ, `0` nhảy con trỏ, không nuốt khoảng trắng |
| **TC-04** | Toolbar, Snippets, Quick Tags & Clear + F5 | Dùng `B/I/U`, Bullet/Ordered List, inline Snippet, external Quick Tag, `Clear`, Lưu & `F5`, rồi khôi phục trong `finally` | Lưu đúng HTML & bền vững qua `F5`; dữ liệu test được khôi phục sạch `100%` |
| **TC-05** | Khóa `>18h` $\leftrightarrow$ Mở khóa `18h` | Xem buổi khóa (`disabled=true`), Manager bấm `Mở khóa 18h` (`disabled=false`), gõ tiếp | Nhận xét cũ còn nguyên `100%`, cho phép gõ ngay lập tức |
| **TC-06** | Responsive Mobile (`390×844`) | Chuyển nhiều buổi & gõ phím trên card Mobile `SimpleEvaluationEditor` | `scrollWidth <= 390` (`Zero Overflow-X`), hiển thị & nhập liệu chuẩn |
| **TC-07** | Impact 3 Editor TipTap còn lại | Test mở/nhập/đổi buổi/hủy trên `SimpleObjectivesEditor`, `CurriculumRichEditor`, `BaseRichTextEditor` | Dữ liệu nạp đúng, gõ không mất chữ, `0` lỗi console / duplicate warning |
