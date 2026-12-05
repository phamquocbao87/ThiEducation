# SPEC: Chuẩn Hóa Mốc Giờ Bắt Đầu Buổi Học (`sessionStartMs`) Theo Ngày Giáo Án (`lessonPrep.date`) Khi Ghi Nhận Đọc Trước Giờ

- **Mã tài liệu:** `BG-20261205-01`
- **Phân loại:** `BUG_FIX`
- **Nguồn phát hiện:** Phân tích thực tế hồ sơ đọc bài `READ_LH002_S10_HV801` của học viên `HV801 (Haide)` ngày `05/12/2026`
- **Trạng thái:** APPROVED & VERIFIED — PASS 100% UNIT + MASTER DEPLOY GATE

---

## 1. Triệu Chứng & Nguyên Nhân Gốc Rễ (`Root-Cause Analysis`)

1. **Triệu chứng thực tế:**
   - Học viên `HV801 (Haide)` mở đọc trước giáo án **Buổi 10** (`date: '2026-12-04'`) vào lúc `19:24` tối ngày `01/12/2026` (đọc sớm trước ngày dạy Buổi 10 tới 3 ngày, nhưng trùng vào khung giờ đang diễn ra ca dạy `19:20 - 21:20` của **Buổi 8** tối `01/12`).
   - Hệ thống ghi nhận `sessionStartMs = 2026-12-01T12:20:00.000Z` (mốc `19:20` của tối `01/12`) thay vì `2026-12-04T12:20:00.000Z` (mốc `19:20` của ngày `04/12`), khiến `nowMs > sessionStartMs` và cộng toàn bộ thời gian đọc vào `postClassActiveSeconds` (`POST_READ = 80%` thay vì `PREPARED = 100%`).
2. **Nguyên nhân gốc rễ trong mã nguồn:**
   - `StudentDashboardService._formatReadyPlan` (`src/modules/dashboard/services/StudentDashboardService.js`) chưa tính và gắn trường `sessionStartMs` từ `realPlan.date` + giờ bắt đầu lớp học.
   - Khi `lessonPrep.sessionStartMs` trống, `LessonReadingTrackerService.resolveEffectiveSessionStartMs` (`src/modules/lesson-reader/services/LessonReadingTrackerService.js`) rơi xuống fallback `findClassSession(classItem, Date.now())` — hàm này trả về ca học hiện tại/sắp tới gần nhất của lớp (ca tối `01/12`), không phải ngày thực tế của giáo án Buổi 10 (`04/12`).

---

## 2. Thiết Kế Giải Pháp Đúng Kiến Trúc (`Rule 01` & `Rule 02`)

1. **`src/shared/utils/classSessionUtils.js`:**
   - Bổ sung hàm thuần túy `resolveLessonPlanSessionStartMs(cls, lessonPrep, options = {})`:
     - **Ưu tiên 1 (`explicitDateOnly` hỗ trợ):** Nếu `lessonPrep.date` hợp lệ (`YYYY-MM-DD` hoặc `DD/MM/YYYY`), ghép chính xác ngày đó với `startTime` (`scheduleData.startTime` hoặc trích xuất từ `cls.schedule`, mặc định `19:00`) theo múi giờ gốc của lớp (`baseTimezoneOffset`, mặc định `UTC+7`).
     - **Ưu tiên 2:** Nếu `lessonPrep.sessionStartMs` đã có sẵn hợp lệ (`> 0`), trả về giá trị đó.
     - **Ưu tiên 3:** Nếu giáo án chưa điền `date` nhưng lớp có `startDate` và `sessionIndex`, tra cứu từ lịch chuẩn `generateClassSessionDates(cls, ...)`.
     - **Ưu tiên 4 (Fallback cuối):** Mới gọi `findClassSession(cls, now)?.start || null`.
2. **`src/modules/dashboard/services/StudentDashboardService.js`:**
   - Trong `_formatReadyPlan(realPlan, classItem)`, tính sẵn `sessionStartMs: resolveLessonPlanSessionStartMs(classItem, realPlan)`.
3. **`src/modules/lesson-reader/services/LessonReadingTrackerService.js`:**
   - Cập nhật `resolveEffectiveSessionStartMs` dùng `resolveLessonPlanSessionStartMs`.
   - Trong `recordReadingProgress` & `recordMaterialViewProgress`: Nếu giáo án có ngày tường minh (`explicitPlanStartMs`), ưu tiên mốc giờ của ngày giáo án đó thay vì giữ `base.sessionStartMs` cũ bị lệch ngày.

---

## 3. Đánh Giá Tác Động (`Impact Analysis`) & Ma Trận Kiểm Thử

- **Tương thích ngược 100%:** Các bản ghi lịch sử đã lưu `preClassActiveSeconds` / `postClassActiveSeconds` trên Firestore (`BUG-20261202-03`, `BUG-20261202-04`) giữ nguyên hiển thị, không bị xáo trộn.
- **Ma trận kiểm thử:**
  1. **Unit Test (`tests/lesson_reader/test_session_start_ms.mjs`):** Kiểm chứng đọc sớm giáo án tương lai ngay trong giờ học của buổi cũ vẫn tính `isBeforeSession = true` (`preClassActiveSeconds`, `100% PREPARED`); đọc sau giờ của đúng ngày giáo án tính `POST_READ`; hỗ trợ cả `YYYY-MM-DD`, `DD/MM/YYYY`, `UTC+7` / múi giờ tùy chỉnh và fallback khi không có `date`.
  2. **Cumulative E2E (`npm run test:deploy-gate`):** Toàn bộ `45/45` Test Cases (`BUG-20261202-03`, `BUG-20261202-04`, `FB-20261205-01`, `BG-20261205-01`...) đạt `100% PASS`.
