# BA Spec: Fix `lesson_planner` Banner Leak & Build Lesson Planner Dashboard Overview (`BUG-20261202-02`)

- **Loại yêu cầu:** `BUG_FIX` + Role Workspace Completion (`lesson_planner`)
- **Mức độ ảnh hưởng:** Role `lesson_planner` (ví dụ `LP001` — Hồng Nguyễn) khi truy cập `/dashboard`
- **Ngày tạo:** 2026-12-02

---

## 1. Mô tả lỗi & Nguyên nhân gốc rễ
Khi người dùng có vai trò `lesson_planner` truy cập `/dashboard`:
1. `useDashboardController.js` dùng `ROLE_BANNERS[role] || ROLE_BANNERS.director`, trong khi `ROLE_BANNERS` (`dashboard.model.js`) và `banners` (`vi.js`, `en.js`) thiếu định nghĩa cho `lesson_planner`.
2. Hệ quả: Banner của Giám đốc (`Bảng Điều Hành Giám Đốc (Executive Director Dashboard)` và mô tả giả `520 Học viên, 68 Giáo viên bản xứ... Thu học phí - Chi lương`) bị hiển thị nhầm cho Chuyên viên Soạn Giáo Án.
3. Phần thân `/dashboard` của `lesson_planner` mới chỉ có 1 nút bấm dẫn sang `/lesson-plans`, thiếu bảng tổng quan tiến độ giáo án từng lớp, cảnh báo ca dạy `< 24h`, và câu hỏi học viên mới (`/lesson-qa`).

---

## 2. Yêu cầu kỹ thuật & Phân quyền RBAC 7 Roles
1. **Banner & Fallback an toàn:**
   - Định nghĩa `ROLE_BANNERS.lesson_planner` và `ROLE_BANNERS.default` trong `src/modules/dashboard/models/dashboard.model.js`.
   - Đổi fallback tại `src/modules/dashboard/hooks/useDashboardController.js` thành `ROLE_BANNERS[role] || ROLE_BANNERS.default` — **cấm** fallback về `ROLE_BANNERS.director`.
   - Bổ sung `banners.lesson_plannerTitle` và `banners.lesson_plannerDesc` vào `src/core/i18n/locales/vi.js` và `en.js`.
2. **Panel tổng quan chuyên biệt cho `lesson_planner` (`LessonPlannerOverviewPanel.jsx` + `DashboardDataService.getLessonPlannerOverviewData`):**
   - Chỉ đọc dữ liệu thuộc phạm vi được phép của `lesson_planner`: `classes` (`lessonPlans`, lịch học, số buổi), `lesson_questions` (qua `LessonQaManagementService.getScopedQaDataset`), và `lesson_planner_materials` (qua `LessonPlanMaterialService.listMaterials`).
   - Tuyệt đối không truy vấn/hiển thị bất kỳ dữ liệu nào thuộc `tuitions`, `payrolls`, `contracts`, `staff_payrolls`, `session_evaluations`, `curriculum_levels`, hay chuỗi `"520 Học viên"`, `"68 Giáo viên"`.
   - Hiển thị 4 thẻ KPI: Lớp đang theo dõi, Tiến độ giáo án (`ready/total` + `%`), Ca học `< 24h` thiếu giáo án, Hỏi đáp & Tài liệu riêng.
   - Tái sử dụng `DashboardNewQuestionsPreviewCard` (`userRole="lesson_planner"`) dẫn sang `/lesson-qa`.
   - Hiển thị danh sách ca dạy `< 24h` cần soạn gấp (nút `Soạn Ngay → /lesson-plans?classId=...&session=...`) và bảng/thẻ tiến độ từng lớp (`Progress` + nút `Mở Giáo Án → /lesson-plans?classId=...`).
   - Đáp ứng Mobile-First (Desktop `1366x840`, Mobile `390x844`, `zero overflow-x`, nút bấm `>= 36-40px`).

---

## 3. Ma trận kiểm thử 5 trục (`BUG-20261202-02`)
1. **Tải dữ liệu thật (DEV mirror PROD):** Chạy với `LP001` (`Hồng Nguyễn`, `hongttn@gmail.com`) trên dữ liệu thật gồm 6 lớp từ DEV Firestore.
2. **RBAC & Cô lập:** Đảm bảo không có lỗi `PERMISSION_DENIED` khi mở `/dashboard` dưới quyền `lesson_planner` (bao gồm DEV strict `firestore.rules` và Emulator Stage 2b), đồng thời assert không lộ text Giám đốc (`Bảng Điều Hành Giám Đốc`, `520`, `68`, `Thu học phí`, `Chi lương`).
3. **Song ngữ VI/EN:** Kiểm tra banner & toàn bộ nhãn `LessonPlannerOverviewPanel` ở cả tiếng Anh (`en`) và tiếng Việt (`vi`).
4. **Responsive Desktop & Mobile:** Assert `scrollWidth <= max_width + 1` trên `1366px` và `390px`.
5. **Impact Regression:** Kiểm tra banner của `director`, `admin`, `academic`, `teacher`, `accountant`, `student` vẫn hiển thị bình thường; chạy đầy đủ `npm run test:deploy-gate` qua `qc-test-integrator`.
