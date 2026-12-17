# BA Spec — `FB-20261217-01`: Tự Động Dời Ngày Lesson Plan Khi Có Lịch Nghỉ (`holidays`) & Hiển Thị Mốc / Thẻ Thông Báo Nghỉ Học Trên Timeline

> **Phân loại:** `USER_FEEDBACK` (liên kết tiếp nối `BG-20261215-01`)  
> **Ngày phát hành:** `2026-12-17`  
> **Phản hồi người dùng:** *"Dạ anh ơi, lớp WP02 có nghỉ học ngày hôm qua 16/12, cô có cập nhật lịch nghỉ rồi mà chỗ Lesson Plan vẫn hiện bài ạ. => Ảnh chỉnh lại cho chỗ này trống hoặc hiện tin nghỉ có được kh ạ"*  
> **Phương án chốt với Sếp Bảo:** **Phương án A** — Tự động dời ngày Lesson Plan (khi `isManualDate !== true`) + Chèn mốc/pill Ngày Nghỉ (`🎄 Off / Nghỉ`) xen kẽ đúng vị trí trên Timeline kèm thẻ Thông báo nghỉ học trống nội dung bài giảng.

---

## 1. Nguyên Nhân Gốc (Root Cause) Đã Tái Hiện Trên UAT (`LH004` — `WP02`)
1. `LH004` (`WP02`) có `holidays = [..., 'Off: 16/12/2026']`, `totalSessions = 12`, nhưng đã soạn đến `Session 19`.
2. `Session 14` được soạn ngày `15/12` (trước khi thêm `'Off: 16/12/2026'`) nên lưu cứng `lessonPlans['14'].date = '16/12/2026'` (`isManualDate: false`).
3. [ClassroomCurriculumPanel.jsx](../../src/modules/classroom/components/ClassroomCurriculumPanel.jsx) hiện:
   - Chỉ gọi `generateClassSessionDates(cls, totalSessionsCount)` với `totalSessionsCount = 12`, khiến `Session 13..19` mất ngày TKB (`selectedSched = undefined`).
   - Ưu tiên hiển thị ngày lưu cứng `realPlan.date` thay vì ngày TKB động sau khi trừ ngày nghỉ.
   - Chưa hiển thị mốc/thẻ thông báo ngày nghỉ học trên Timeline Lesson Plan.
4. [StudentDashboardService.js](../../src/modules/dashboard/services/StudentDashboardService.js) và `resolveLessonPlanSessionStartMs` trong [classSessionUtils.js](../../src/shared/utils/classSessionUtils.js) đọc thẳng `realPlan.date` kể cả khi ngày đó đã trở thành ngày nghỉ lễ của lớp.

---

## 2. Đánh Giá Tác Động 4 Chiều (4D Impact Assessment — Rule 02)

| Chiều Đánh Giá | File / Module Ảnh Hưởng | Mức Rủi Ro | Chiến Lược Kiểm Soát & Tương Thích Ngược |
| :--- | :--- | :---: | :--- |
| **1. Shared Pure Utils** | `src/shared/utils/classSessionUtils.js` | Trung bình | Giữ nguyên 100% chữ ký & hành vi các hàm cũ (`generateClassSessionDates`, `findClassSession`, `getClassHolidayMatch`). Thêm hàm mới: `generateClassHolidayDates`, `resolveEffectiveLessonPlanDate`, `syncAutoLessonPlanDatesForClass`. Trong `resolveLessonPlanSessionStartMs`, chỉ fallback sang `generateClassSessionDates` khi `!lessonPrep.isManualDate && isClassHolidayDate(cls, lessonPrep.date)`. |
| **2. Classroom & Lesson Plans UI** | `src/modules/classroom/components/ClassroomCurriculumPanel.jsx`, `src/modules/classroom/ClassroomPage.jsx` | Thấp–Trung bình | `ClassroomCurriculumPanel` dùng chung cho cả `/classroom/:classId` và `/lesson-plans`. Mở rộng `scheduleSessions` theo `Math.max(totalSessionsCount, maxPlanSessionIndex)`. Chèn pill `🎄 Off (DD/MM)` / `🎄 Nghỉ (DD/MM)` trong chế độ lọc `'all'` (không ảnh hưởng bộ đếm `Planned` / `Unplanned`). |
| **3. Student Dashboard & Book Reader** | `src/modules/dashboard/services/StudentDashboardService.js` | Thấp | `_formatReadyPlan` dùng `resolveEffectiveLessonPlanDate(classItem, realPlan)` giúp Dashboard học viên & Book Reader hiển thị đúng ngày đã dời (`18/12/2026`), không hiện bài vào ngày nghỉ `16/12/2026`. |
| **4. Class Holiday Persistence** | `src/modules/courses/services/ClassService.js` | Thấp | Khi `holidays` thay đổi trong `updateClass`, tự đồng bộ lại `lessonPlans[k].date` cho các giáo án tự động (`isManualDate !== true`), bảo toàn nguyên vẹn toàn bộ nội dung giáo án & không động vào giáo án đặt ngày thủ công (`isManualDate === true`). |
| **5. RBAC & Firestore Rules** | `firestore.rules`, `PermissionService.js` | Không đổi (0) | Không thêm collection, không sửa `firestore.rules`, giữ nguyên phân quyền 7 Roles. |

---

## 3. Đặc Tả Chi Tiết Giải Pháp (Phương Án A)

1. **Tầng Pure Utils (`src/shared/utils/classSessionUtils.js`):**
   - `generateClassHolidayDates(cls, totalCount, isEnglish)`: Trả về danh sách các ngày nghỉ học trùng lịch học của lớp trong khoảng từ `startDate` đến buổi cuối `effectiveTotal`, mỗi mục gồm `{ isHoliday: true, id, isoDate, date, shortDate, dateMs, dayOfWeek, dayName, holidayLabel, afterSessionIndex, nextSessionIndex }`.
   - `resolveEffectiveLessonPlanDate(cls, plan, scheduleSession = null)`:
     - Nếu `plan?.isManualDate === true`: giữ `plan.date || scheduleSession?.date || ''`.
     - Ngược lại (`isManualDate !== true`): ưu tiên `scheduleSession?.date`; nếu không truyền `scheduleSession` và `plan?.date` rơi vào ngày nghỉ (`isClassHolidayDate`) hoặc cần tra động, tự tra qua `generateClassSessionDates(cls, maxNeeded)`.
   - `resolveLessonPlanSessionStartMs(cls, lessonPrep, options)`: Nếu `!lessonPrep.isManualDate && isClassHolidayDate(cls, lessonPrep.date)`, bỏ qua `lessonPrep.date` cũ để rơi xuống nhánh `generateClassSessionDates` lấy đúng timestamp buổi đã dời.
   - `syncAutoLessonPlanDatesForClass(cls)`: Cập nhật lại trường `date` cho các `lessonPlans[k]` có `isManualDate !== true` theo lịch mới sau khi thay đổi `holidays`.

2. **Tầng UI Lesson Plans (`ClassroomCurriculumPanel.jsx` & `ClassroomPage.jsx`):**
   - Mở rộng số buổi sinh từ `generateClassSessionDates` lên `Math.max(totalSessionsCount, maxPlanSessionIndex)` để mọi buổi đã soạn (`Session 13..19`) luôn có ngày `(DD/MM)` trên pill & dropdown.
   - Chèn pill **Ngày Nghỉ** (`data-testid="holiday-pill-<YYYY-MM-DD>"`, nhãn `🎄 Off (16/12)` / `🎄 Nghỉ (16/12)`) đúng vị trí xen kẽ trên Timeline Carousel (giữa `Session 13 (14/12)` và `Session 14 (18/12)`) và trong Quick-Jump Select.
   - Khi bấm vào pill Ngày Nghỉ: hiển thị thẻ **Thông báo nghỉ học** (`data-testid="active-holiday-notice-card"`), **không hiển thị nội dung giáo án**, nêu rõ ngày nghỉ, lý do nghỉ song ngữ (`translateHolidayLabel`), thông tin buổi học đã được tự động dời sang buổi kế tiếp (`Session 14 • 18/12/2026`) và nút chuyển nhanh **`Jump to Session 14 (18/12/2026)`**.
   - Khi xem buổi học bình thường (`Session 14`):
     - Hiển thị ngày hiệu lực `18/12/2026` (kèm nhãn nhỏ `↪ Shifted from 16/12` / `↪ Dời từ 16/12` nếu `realPlan.date` trong DB là ngày nghỉ cũ).
     - Nếu giáo viên đặt ngày thủ công (`isManualDate === true`) trùng ngày nghỉ: hiển thị cảnh báo `<Alert type="warning">` nhắc điều chỉnh ngày.

3. **Tầng Student Dashboard (`StudentDashboardService.js`) & Lưu Lớp (`ClassService.js`):**
   - `_formatReadyPlan` dùng `resolveEffectiveLessonPlanDate(classItem, realPlan)`.
   - `ClassService.updateClass` gọi `syncAutoLessonPlanDatesForClass` khi `holidays` thay đổi.

---

## 4. Ma Trận Kiểm Thử 5 Trục (5-Axis Real Test Matrix)

1. **Trục 1 — Pure Unit Tests (`tests/schedules/test_class_holiday_exclusion.mjs`):**
   - `generateClassHolidayDates(LH004, 19, true)` trả về đúng mốc `16/12/2026` (`afterSessionIndex: 13`, `nextSessionIndex: 14`), `25/12/2026` (`afterSessionIndex: 16`), `01/01/2027` (`afterSessionIndex: 18`).
   - `resolveEffectiveLessonPlanDate` dời `Session 14` (`isManualDate: false`, `date: '16/12/2026'`) $\rightarrow$ `'18/12/2026'`, nhưng giữ nguyên nếu `isManualDate: true`.
   - `resolveLessonPlanSessionStartMs` cho `Session 14` trả về mốc `18/12/2026 19:20 VN` (không còn `16/12/2026`).
   - `syncAutoLessonPlanDatesForClass` cập nhật đúng `lessonPlans['14'].date = '18/12/2026'` và giữ nguyên nội dung/trạng thái.
2. **Trục 2 — Tương Thích Dữ Liệu Thật PROD (Synced trên DEV `LH004`):**
   - Không cần sửa thủ công DB `LH004` trên DEV, mở `/classroom/LH004?tab=curriculum` ngay lập tức thấy `🎄 Off (16/12)` giữa `Session 13 (14/12)` và `Session 14 (18/12)`.
3. **Trục 3 — Đa Vai Trò 7 Roles RBAC (`ACA404`, `GV952`, `HV257`, `LP001`):**
   - Giáo vụ, Giáo viên, Chuyên viên giáo án và Học viên đều thấy pill `🎄 Off (16/12)`, bấm vào thấy thẻ thông báo nghỉ (0 nội dung giáo án), bấm `Session 14` thấy ngày `18/12/2026`.
   - Kiểm tra Student Dashboard (`/dashboard` với `HV257`) không hiển thị ngày nghỉ `16/12/2026` cho `Session 14`.
4. **Trục 4 — Song Ngữ EN/VI & Responsive Desktop `1366px` / Mobile `390px`:**
   - Assert `Zero Overflow-X` (`scrollWidth <= innerWidth`), touch target $\ge 40\text{px}$ trên Mobile, nhãn song ngữ sạch 100% không lộ key i18n.
5. **Trục 5 — Zero Test-Data Residue & Cumulative Deploy Gate:**
   - Không tạo dữ liệu rác trên DEV; đăng ký Test ID `FB-20261217-01` vào `MASTER_DEPLOY_TEST_CASES.md`, `master_test_registry.json`, `qc_master_pre_post_deploy_suite.py`, chạy `npm run lint && npm run build:ci && npm run test:deploy-gate` đạt `100% PASS`.
