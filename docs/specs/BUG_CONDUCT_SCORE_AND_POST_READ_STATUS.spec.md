# BA Spec: BUG-20261202-04 — Sửa Điểm Đọc Bài (`ConductScoreService`) & Trạng Thái Hoàn Thành Sau Giờ Học (`evaluatePrepStatus`)

- **Mã Task:** `BUG-20261202-04`
- **Loại:** `BUG_FIX`
- **Phân hệ ảnh hưởng:** `src/modules/lesson-reader/` (`lessonReader.model.js`, `ConductScoreService.js`, `LessonOverviewCompactCard.jsx`)

---

## 1. Mô Tả Lỗi & Tái Hiện Thực Tế
- Học viên lớp `WP03` (`LH002`, ví dụ `HV801` Haide, `HV891` Billy) và `WP02` (`LH004`, ví dụ `HV463` Minh, `HV344` Sam) đã đọc đủ thời gian (`>= minRequiredSeconds`), cuộn `100%` và xem xong `3/3` tài liệu đính kèm sau giờ học, nhưng:
  1. `evaluatePrepStatus` trong `lessonReader.model.js` đặt nhánh `SKIMMED` (`doneMats > 0`) trước `lessonPostMet`, nên bị kẹt ở **`🟡 Reading In Progress` (`SKIMMED`, 58đ)** thay vì **`🔵 Reviewed After Class` (`POST_READ`)**.
  2. `ConductScoreService.js` quên truyền 4 tham số tài liệu đính kèm vào `evaluatePrepStatus` và chỉ chấm duy nhất 1 buổi `latestPlan`, khiến mục **`Pre-Class Lesson Reading (35%)`** của `HV801` tụt xuống **`40%`** dù `S5`, `S6`, `S7` đều đạt `100%` và `S10` đã đọc đủ + xem `3/3` tài liệu.

---

## 2. Yêu Cầu Sửa Lỗi
1. **`lessonReader.model.js` (`evaluatePrepStatus`):**
   - Khi `totalMats > 0`, kiểm tra `lessonPostMet` **trước** nhánh `SKIMMED`:
     - `lessonPostMet && allMaterialsDone` $\rightarrow$ `POST_READ`, `prepScore = 80`.
     - `lessonPostMet && !allMaterialsDone` $\rightarrow$ `POST_READ`, `prepScore = Math.round(40 + effectiveMatRatio * 35)` (`40..75`).
   - Giữ nguyên `PREPARED = 100` dành riêng cho đọc trước giờ (`lessonPreMet && allMaterialsDone`).
2. **`ConductScoreService.js` (`computeStudentConductSummary`):**
   - Truyền đầy đủ `materialsTotalCount`, `materialsCompletedCount`, `materialActiveSeconds` vào `evaluatePrepStatus`.
   - Tính trung bình trên tập các buổi READY có nhật ký đọc của học viên cùng buổi `latestPlan` hiện hành (nếu học viên chưa đọc buổi nào vẫn tính `0%` trên `latestPlan`).
3. **`LessonOverviewCompactCard.jsx`:**
   - Tính live `prepStatus` từ `evaluatePrepStatus` dựa trên `readingLog` + `lessonPrep.attachedMaterials` để các bản ghi cũ (`SKIMMED` trước khi sửa) hiển thị ngay `🔵 Reviewed After Class` trên Dashboard không cần chờ học viên mở lại Reader.

---

## 3. Ma Trận Kiểm Thử
1. `HV801` (Haide) trên `/dashboard`: badge Session 10 hiển thị `Reviewed After Class` (`POST_READ`), `Pre-Class Lesson Reading (35%)` hiển thị `>= 90%` (`95%`) thay vì `40%`.
2. `HV891` (Billy) & `HV463` (Minh): badge Session 10 hiển thị `Reviewed After Class`.
3. Học viên chưa đọc bài (`0` log): vẫn hiển thị `0%` và `Not Read Yet`.
4. `Zero Overflow-X` trên Desktop (`1366×840`) & Mobile (`390×844`), VI & EN.
