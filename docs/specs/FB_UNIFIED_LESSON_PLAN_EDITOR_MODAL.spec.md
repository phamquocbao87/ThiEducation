# BA Spec: Unify `/lesson-plans` & `/classroom/:classId` Lesson Plan Editor (`FB-20261202-01`)

- **Loại yêu cầu:** `USER_FEEDBACK`
- **Ngày tạo:** 2026-12-02

## 1. Mục tiêu
- Màn hình soạn giáo án tại `/lesson-plans` và `/classroom/:classId` (VD: `/classroom/LH002`) **bản chất là 1 component dùng chung** (`LessonPlanEditorModal` tại `src/modules/classroom/components/LessonPlanEditorModal.jsx`).
- Khi mở soạn giáo án cho một lớp từ `/lesson-plans` (nếu không truyền `?session=` hoặc bộ lọc buổi cụ thể), mặc định chọn **buổi học hiện tại / kế tiếp theo thời khóa biểu (`findClassSession(cls)`)** — ví dụ `Author Lesson Plan: Session 13` giống `/classroom/LH002`, thay vì mở cứng Buổi `1`.
- Giữ nguyên khả năng đính kèm **Tài liệu lớp học chia sẻ (`MaterialService`) + Kho Tài Liệu Riêng Tư (`lesson_planner_materials`)** và cơ chế **cảnh báo xung đột ghi đè (`conflictBanner` + `Reload Latest`)** ngay bên trong `LessonPlanEditorModal`.

## 2. Ma trận kiểm thử (`FB-20261202-01`)
1. Mở `/lesson-plans` dưới tài khoản `LP001` hoặc `ADM001`, bấm `Edit Plans / Mở giáo án` trên lớp `LH002` -> mở chính xác `LessonPlanEditorModal` (`[data-testid="lesson-plan-modal-title"]` chứa `Author Lesson Plan:` / `Soạn Giáo Án:`), có đầy đủ: `[data-testid="btn-template-wonders"]`, `[data-testid="select-schedule-session"]`, `[data-testid="input-lesson-plan-unit-week"]`, `[data-testid="input-lesson-plan-title"]`, `[data-testid="lesson-objectives-editor"]`, `[data-testid="input-reading-lesson-goals"]`, `[data-testid="input-writing-lesson-goals"]`, và `[data-testid="btn-save-lesson-plan"]`.
2. Mặc định chọn buổi hợp lệ khớp `findClassSession(LH002)` (không bị kẹt Buổi `1` nếu lớp đang ở Buổi `13`).
3. Kiểm tra không vỡ `/classroom/LH002?tab=curriculum` khi bấm `[data-testid="btn-open-lesson-editor"]`.
4. Kiểm tra `0` `pageerror`, `0` `overflow-x` trên Desktop `1366x840` và Mobile `390x844`.
