# BA Spec: BUG-20261202-03 — Sửa Lỗi Thanh Tiến Độ & Nút Hoàn Thành Đọc Bài Bị Tụt/Reset Khi Đọc Sau Giờ Học

- **Mã Task:** `BUG-20261202-03`
- **Loại:** `BUG_FIX`
- **Phân hệ ảnh hưởng:** `src/modules/lesson-reader/` (`useActiveReadingTimer.js`, `LessonBookReaderModal.jsx`, `LessonOverviewCompactCard.jsx`)
- **Môi trường tái hiện:** PROD (`lakeducation` — tài khoản `HV891` Billy & `HV361` Edison lớp `LH002` WP03) & DEV (`http://localhost:3000` sau khi sync 1-to-1 từ PROD).

---

## 1. Mô Tả Lỗi & Kết Quả Tái Hiện Thực Tế Trên DEV
- Trên lớp `LH002` (`WP03`), `SESSION_10` bắt đầu lúc `19:20 VN` ngày `2026-12-01` (`sessionStartMs = 1796127600000`).
- Tài khoản **Billy (`HV891`)** có `preClassActiveSeconds = 3s`, `postClassActiveSeconds = 278s`, `totalActiveSeconds = 281s` (`04:41` / yêu cầu `01:52`), đã xem `3/3` tài liệu (`303s`) và cuộn `100%`.
- Khi tái hiện trên DEV (`http://localhost:3000/dashboard` bằng `HV891`):
  1. Dashboard (`LessonOverviewCompactCard`) hiển thị: `Pre-class reading goal: 3s / 1m 52s` (`3%`).
  2. Mở `LessonBookReaderModal`: đồng hồ tổng ở trên hiển thị `04:43`, nhưng thẻ tiến độ ở dưới hiển thị `5s / 1m 52s`.
  3. Đọc thêm 6 giây: thẻ tiến độ tăng lên `11s / 1m 52s`.
  4. Ngay khi bấm **Hoàn thành** (hoặc khi Heartbeat 30s flush): `LessonReadingTrackerService.recordReadingProgress` lưu delta mới vào `postClassActiveSeconds` (vì `nowMs > sessionStartMs`), trả về `preClassActiveSeconds = 3`. Hook `useActiveReadingTimer` gán lại `basePreSeconds = 3` và trừ `sessionDeltaSeconds` về `0`, làm thanh tiến độ **tụt/reset ngược về `3s–5s / 1m 52s` (`3%`)** trong khi đồng hồ tổng vẫn là `04:51`.
  5. Nút **Hoàn thành** (`handleConfirmFinished`) kiểm tra `timer.preClassSeconds >= timer.minRequiredSeconds` (`3 >= 112` $\rightarrow$ sai) nên báo học viên phải đọc thêm `1m 49s` dù đã đọc tổng cộng gần 5 phút.

---

## 2. Yêu Cầu Nghiệp Vụ & Ràng Buộc Bất Biến
1. **Giữ nguyên 100% luật đánh giá Pre-Class vs Post-Class:**
   - Không sửa logic phân tách `preClassActiveSeconds` / `postClassActiveSeconds` trong `LessonReadingTrackerService.js`.
   - Không sửa công thức `evaluatePrepStatus` trong `lessonReader.model.js`.
2. **Timer & Thanh tiến độ tăng đơn điệu, tuyệt đối không tụt/reset khi flush:**
   - Khi đang đọc sau giờ học (`nowMs > sessionStartMs`), `sessionDeltaSeconds` phải được cộng live vào `effectivePostSeconds` (thay vì `effectivePreSeconds`).
   - Thanh tiến độ trong `LessonBookReaderModal` và `LessonOverviewCompactCard` khi ở trạng thái đọc sau giờ (`isPostClassSession` hoặc `postClassActiveSeconds > 0 && preClassActiveSeconds < minRequiredSeconds`) phải phản ánh tiến độ theo `totalSeconds / minRequiredSeconds` (hiển thị rõ đã đọc tổng cộng bao nhiêu phút/giây, kèm chú thích tách biệt trước/sau giờ nếu có).
3. **Thông báo nút "Hoàn thành" chính xác theo ngữ cảnh:**
   - Đạt mốc trước giờ (`preClassSeconds >= minRequiredSeconds`): giữ nguyên thông báo hoàn thành đọc chuẩn bị bài trước giờ học.
   - Đạt mốc sau giờ (`isPostClassSession && totalSeconds >= minRequiredSeconds`): thông báo đã ghi nhận hoàn thành đọc ôn tập bài sau giờ học (không báo thiếu thời gian sai sự thật).
4. **Song ngữ VI/EN & Responsive Kép:** Hỗ trợ đầy đủ cả tiếng Việt và tiếng Anh trên Desktop (`1366×840`) & Mobile (`390×844`) với `Zero Overflow-X`.

---

## 3. Ma Trận Kiểm Thử 5 Trục Thực Tế
| Trục | Kịch bản kiểm thử | Kết quả kỳ vọng |
| :--- | :--- | :--- |
| **1. State & Timer Monotonicity** | Đăng nhập `HV891` trên DEV, mở Reader Session 10, đọc 6s rồi bấm Hoàn thành / chờ flush | `progressPercent` giữ nguyên `100%`, hiển thị `04:51 / 01:52`, không tụt về `3s / 3%`; toast báo hoàn thành ôn tập sau giờ học |
| **2. Dashboard Overview Sync** | Kiểm tra `LessonOverviewCompactCard` trên `/dashboard` của `HV891` | Thanh tiến độ hiển thị tổng thời gian (`4m 41s+ / 1m 52s`, `100%`), không hiện `3s / 1m 52s` |
| **3. Pre-Class Regression** | Học viên đọc buổi chưa bắt đầu (`nowMs <= sessionStartMs`) | `effectivePreSeconds` tăng bình thường, lưu vào `preClassActiveSeconds`, đạt `PREPARED` như cũ |
| **4. Dual-Device & Bilingual** | Kiểm tra trên Desktop (`1366×840`) & Mobile (`390×844`), VI & EN | `scrollWidth <= innerWidth`, nhãn tiếng Việt/Anh đầy đủ, không sót text cứng |
| **5. Zero-Residue Teardown** | Sau khi test trên DEV, khôi phục / giữ sạch dữ liệu hoặc đảm bảo không tạo rác | Không ảnh hưởng dữ liệu PROD; `npm run build:ci` & `npm run test:deploy-gate` đạt 100% PASS |
