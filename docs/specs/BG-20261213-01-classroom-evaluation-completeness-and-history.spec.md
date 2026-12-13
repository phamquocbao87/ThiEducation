# Đặc Tả BA & Kỹ Thuật — BG-20261213-01: Chuẩn Hóa Đếm Hoàn Tất Nhận Xét Buổi Học, Chống Buổi Ảo Lịch Sử & Bảo Vệ `classroom_live`

- **Mã Task:** `BG-20261213-01`
- **Phân loại:** `BUG_FIX` + `USER_FEEDBACK`
- **Ngày lập:** `13/12/2026`
- **Phạm vi Module:** `src/shared/utils/classSessionUtils.js`, `src/shared/services/ClassroomRealtimeService.js`, `src/modules/classroom/ClassroomPage.jsx`, `src/modules/classroom/components/SessionEvaluationModal.jsx`, `src/modules/classroom/components/EvaluationHistoryDrawer.jsx`
- **Tài liệu liên quan:** `AGENTS.md`, `GEMINI.md`, `docs/quality/BUG_REGISTRY.md`

---

## 1. Bối Cảnh & Phân Tích Nguyên Nhân Gốc (Root-Cause Analysis)

Phản hồi thực tế từ lớp **`LH007` (`WP05 G5 Ms. Aira/246 7:20-9:20 pm`)** trên Production (`13/12/2026`):
- Cô Aira (`GV830`) gửi ảnh chụp `Class Evaluation History` trên iPad (`bk.lakeducation.edu.vn`) hiển thị **`4 evaluated sessions`** và feedback đầy đủ của **Session 1 (`07/12/2026`)**, trong khi Giáo vụ Diễm Quỳnh (`ACA404`) kiểm tra **Session 3 (`11/12/2026`)** thấy **`0/11`** (trống hoàn toàn) và **Session 2 (`09/12/2026`)** thấy **`9/11`**.
- Đối soát dữ liệu thực tế PROD phát hiện **4 lỗi code** trực tiếp gây hiểu nhầm và làm lệch dữ liệu:

| # | Mã Lỗi | Vị Trí Code | Hiện Tượng Lỗi Thực Tế | Chuẩn Đúng Cần Sửa |
| :-: | :--- | :--- | :--- | :--- |
| **1** | **Retroactive Roster Drift** | `classSessionUtils.js` (`evaluateSessionFeedbackCompleteness`) | Luôn dùng `cls.studentIds` hiện tại (11 HS) để chấm tỷ lệ hoàn tất cho mọi buổi cũ trong quá khứ. Khi thêm HS mới giữa khóa (Anna/Lucky/Hellen 08/12, Claire 10/12, John 13/12), buổi cũ bị báo `Missing` oan → GV phải xin mở khóa Buổi 1 và điền nhầm feedback Buổi 3 vào Buổi 1. | Khi buổi học đã có snapshot điểm danh/sĩ số thực tế (`roster` hoặc `presence`), ưu tiên lấy đúng tập học viên của buổi đó (`roster` ∪ `presence` ∪ `studentEvaluations`); chỉ fallback về `cls.studentIds` khi buổi chưa có bản ghi điểm danh nào. |
| **2** | **Phantom History Session** | `EvaluationHistoryDrawer.jsx` (`allHistorySessions`) | Kiểm tra `Object.keys(currentEvaluations).length > 0` luôn `true` (do state khởi tạo sẵn `{ stars: 5, comment: '' }` cho mọi HS ở buổi tương lai), làm drawer đếm thừa 1 buổi ảo thành `4 evaluated sessions`. | Chỉ chèn thêm buổi hiện hành khi có ít nhất 1 học viên có nhận xét thực (`stripFeedbackHtml(comment).length > 0` hoặc `evaluatedAt` khác rỗng). |
| **3** | **Retroactive `classroom_live` Clobber** | `ClassroomRealtimeService.js` (`saveStudentEvaluation`, `saveAllEvaluations`) | Lưu đánh giá bù buổi cũ (Buổi 1 `07/12/2026`) ghi đè thẳng lên `classroom_live/LH007`, làm `classroom_live` bị lùi ngược về `2026-12-07` thay vì giữ buổi mới nhất `2026-12-11`. | Đọc `classroom_live/{classId}` trong transaction trước khi ghi; chỉ cập nhật `classroom_live` nếu chưa tồn tại, cùng `sessionId`, hoặc `targetStart >= existingLiveStart`. |
| **4** | **Unsaved QuickNote Count Leak** | `SessionEvaluationModal.jsx` (`liveSessionCompleteness`) | Đếm cả các ghi chú nhanh `"Late"` được pre-fill từ `quickNotes` (chưa lưu vào `studentEvaluations`) thành `Feedback: 4/10 present` trong khi dropdown & Firestore là `0/9`. | Chỉ tính các học viên đã có trong `attendance.studentEvaluations` hoặc đã được GV chủ động sửa trong `localEditsRef`; truyền đủ `roster` vào `sessionAttendance`. |

---

## 2. Đánh Giá Tác Động 4 Chiều (`Impact & Chesterton's Fence Guard`)

1. **Data Inflow & Realtime Graph:**
   - `PendingEvaluationTaskService.js` gọi `evaluateSessionFeedbackCompleteness(mergedDoc, rosterIds)` cho mọi lớp. Với fix #1, các buổi cũ đã hoàn tất trước khi thêm học viên mới sẽ không còn báo nhắc nhở đỏ oan trên Dashboard của GV/Giáo vụ.
2. **Dirty Input Protection (`localEditsRef`):**
   - Giữ nguyên 100% hàng rào `localEditsRef` tại `SessionEvaluationModal.jsx` (không xóa/đơn giản hóa bất kỳ guard nào).
3. **Backward Compatibility (`mergeSessionEvaluationDocs`):**
   - Bảo toàn `roster` khi hợp nhất 2 document cùng ngày/giờ học; khi buổi chưa điểm danh (`roster` rỗng & `presence` rỗng), giữ nguyên fallback `rosterIds`.
4. **7-Role RBAC & Firestore Rules:**
   - Không thay đổi `firestore.rules`. Giữ nguyên quyền `teacher` (ẩn học phí/Zalo/SĐT), `academic`/`director`/`admin` (xem & mở khóa), `student` (chỉ thấy đánh giá bản thân), `lesson_planner`/`accountant` (chặn đúng ma trận).

---

## 3. Ma Trận Kiểm Thử 5 Trục (`5-Axis Real Test Matrix`)

1. **Trục 1 — Unit & Model Logic (`scripts/test_classroom_model.mjs`):**
   - Kiểm chứng `evaluateSessionFeedbackCompleteness` với buổi cũ có `presence`/`roster` nhỏ hơn `cls.studentIds` hiện tại (HS mới thêm giữa khóa không làm buổi cũ thành `Missing`; HS vắng `OFFLINE` không tính vào `requiredCount`; buổi chưa có snapshot vẫn fallback về `rosterIds`).
   - Kiểm chứng `mergeSessionEvaluationDocs` bảo toàn `roster`.
2. **Trục 2 — Network & Firestore Transaction Guard:**
   - Kiểm chứng trên DEV (`lakeducation-dev`) khi lưu đánh giá bù Buổi 1 (`2026-12-07`), `classroom_live/LH007` giữ nguyên buổi mới nhất (`sessionStart >= existing`), không bị lùi ngược.
3. **Trục 3 — 7-Role RBAC Scoping:**
   - Kiểm chứng góc nhìn `GV830` (`teacher`) & `ACA404` (`academic`) trên `/classroom/LH007?tab=evaluation` khớp số liệu 100%.
4. **Trục 4 — Dual Viewport Responsive (Desktop `1366px` & iPad/Mobile `820px` / `390px`):**
   - Assert `Zero Overflow-X`, `EvaluationHistoryDrawer` hiển thị đúng `3 evaluated sessions` (không có buổi ảo thứ 4), dropdown hiển thị `Session 1: 11/11`, `Session 2: 10/10`, `Session 3: 0/9`, và thanh `Feedback` ở Buổi 3 khớp `0/9 present` (không đếm nhầm 4 `"Late"` quickNotes).
5. **Trục 5 — Zero Test-Data Residue:**
   - Mọi chỉnh sửa test trên DEV đều có snapshot & khôi phục sạch trong `finally:`.
