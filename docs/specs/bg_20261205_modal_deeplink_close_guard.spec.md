# SPEC: Sửa Dứt Điểm Lỗi Kẹt Đóng Modal/Drawer Qua Deep-Link (`LessonPlanEditorModal`, `ClassFormDrawer`, `ClassRosterDrawer`) & Chuẩn Hóa 62 Form Toàn Hệ Thống

- **Mã tài liệu:** `BG-20261205-02` & `BG-20261205-03`
- **Phân loại:** `BUG_FIX`
- **Nguồn phát hiện:** Báo cáo thực tế từ người dùng & Sếp Bảo ngày `05/12/2026` (*"form soạn giáo án thỉnh thoảng không đóng được + kiểm tra toàn bộ các form còn lại"*)
- **Trạng thái:** APPROVED & VERIFIED — PASS 100% E2E (`49/49` MASTER DEPLOY GATE • Hash `ed653bb80263...`)

---

## 1. Kết Quả Kiểm Toán Toàn Hệ Thống (62 Modals/Drawers & Toàn Bộ Deep-Link Hooks)

Qua quét tự động toàn bộ `62` thẻ `<Modal>` / `<Drawer>` và mọi hook `useSearchParams` / `useLocation` / `useEffect` trong `src/`:

### 1.1. Lỗi Gốc P0 (`BG-20261205-02`): Kẹt cứng 100% không đóng được `LessonPlanEditorModal` tại `/lesson-plans?classId=...&session=...`
- **Vị trí:** [`src/modules/lesson-plans/hooks/useLessonPlansController.js`](../../src/modules/lesson-plans/hooks/useLessonPlansController.js) (dòng `113–126` và `164`).
- **Nguyên nhân gốc rễ:**
  1. Khi đi vào từ Dashboard Chuyên viên Giáo án (`[Soạn Ngay]` / `[Mở Soạn Buổi X]` tại `LessonPlannerOverviewPanel.jsx`) hoặc từ Chuông thông báo (`ClassroomRealtimeService.js:663`), URL mang query `?classId=<id>&session=<idx>`.
  2. `closeEditor()` (bấm `Hủy`, nút `X`, phím `ESC`, click backdrop) và `handleSavePlan()` (bấm `Lưu Giáo Án`) chỉ gọi `setEditingClass(null)` mà **không xóa `classId`/`session` khỏi `searchParams`**.
  3. `useEffect` đặt `editingClass` ngay trong dependency array `[classes, searchParams, editingClass, openEditor]`. Ngay khi `editingClass` về `null`, `useEffect` chạy lại ở microtask kế tiếp (`< 1ms`), thấy `qClassId` vẫn còn trên URL nên gọi `openEditor(...)` ép mở lại Modal vô hạn.
- **Điểm liên đới cùng Component (`LessonPlanEditorModal`):**
  1. Tại [`src/modules/classroom/components/LessonPlanEditorModal.jsx`](../../src/modules/classroom/components/LessonPlanEditorModal.jsx): `<Form>` chưa bật `scrollToFirstError`, khiến khi cuộn xuống cuối form (Tài liệu / LAK Hub / Ghi chú GV) mà quên điền `lessonTitle` ở đầu form, bấm `Lưu Giáo Án` bị chặn validate ngầm ngoài tầm nhìn.
  2. Tại [`src/modules/classroom/ClassroomPage.jsx`](../../src/modules/classroom/ClassroomPage.jsx): `<LessonPlanEditorModal>` chưa được truyền `conflictBanner` và `onReloadConflict` khi xảy ra xung đột phiên bản (`expectedUpdatedAt`) như trên `LessonPlansPage`.

### 1.2. Lỗi Đồng Dạng P1 Phát Hiện Khi Quét Toàn Hệ Thống (`BG-20261205-03`): Tự bật mở lại `ClassFormDrawer` / `ClassRosterDrawer` tại `/courses-classes?classId=...&action=edit|roster`
- **Vị trí:** [`src/modules/courses/CoursesPage.jsx`](../../src/modules/courses/CoursesPage.jsx) (dòng `89–115`, `385`, `407`).
- **Nguyên nhân gốc rễ:**
  - `NotificationService` trong `useCoursesController.js` (dòng `395`, `439`) tạo deep-link `/courses-classes?tab=classes&classId=<id>&action=roster` (hoặc `action=edit`).
  - `useEffect` trên `CoursesPage.jsx` phụ thuộc vào `[searchParams, allClasses, ...]` nhưng **không dọn `classId` và `action` khỏi `searchParams`** sau khi mở hoặc đóng Drawer.
  - Khi người dùng bấm **Lưu Thay Đổi** trên `ClassFormDrawer` (`handleUpdateClass` cập nhật mảng `classes` mới) hoặc duyệt/xóa học viên/giáo viên làm `allClasses` thay đổi tham chiếu sau khi đóng Drawer, `useEffect` kích hoạt lại và **tự bật mở lại `ClassFormDrawer` / `ClassRosterDrawer` ngoài ý muốn**.

### 1.3. Các Form Deep-Link & 60 Modal/Drawer Còn Lại (Đã Xác Nhận An Toàn)
- `ExercisesPage.jsx` (`?playAssignmentId=...`): Đã gọi `setSearchParams({}, { replace: true })` ngay khi tiêu thụ query.
- `StudentPortalPanel.jsx` (`?openReader=1`): Đã gọi `navigate('/dashboard', { replace: true })` trong `onClose` và `useEffect` chỉ phụ thuộc `[location.search, location.key]`.
- `LandingPage.jsx` (`?require_login=true`): Đã xóa `require_login` qua `window.history.replaceState`.
- Toàn bộ `62/62` `<Modal>` (`onCancel`) và `<Drawer>` (`onClose`) khớp 100% tên prop giữa component con và component cha.

---

## 2. Thiết Kế Giải Pháp Đúng Kiến Trúc 5 Lớp (`Rule 01` & `Rule 02`)

1. **`src/modules/lesson-plans/hooks/useLessonPlansController.js`:**
   - Bổ sung hàm `clearDeepLinkParams()` xóa sạch `classId` và `session` khỏi `searchParams` với `{ replace: true }` (bảo toàn `tab` và các query hệ thống như `qcTest` nếu có).
   - Trong `useEffect` nhận diện deep-link `?classId=...`:
     - Loại bỏ `editingClass` khỏi dependency array để tuyệt đối không bao giờ kích hoạt ngược khi đóng Modal.
     - Ngay khi tìm thấy lớp `target` và mở `openEditor(target, qSession)` (hoặc khi đã tải xong danh sách lớp mà `qClassId` không tồn tại), gọi ngay `clearDeepLinkParams()` để tiêu thụ one-shot deep-link (nhờ vậy nếu sau khi đóng, người dùng bấm lại chính thông báo đó một lần nữa, URL lại thay đổi và mở lại chính xác 100%).
   - Trong `closeEditor()` và sau khi lưu thành công ở `handleSavePlan()`: gọi thêm `clearDeepLinkParams()` như chốt chặn kép an toàn.
   - Khi khởi tạo `sessionFilter`: không khóa cứng bộ lọc danh sách bên dưới vào `session` của deep-link sau khi đóng Modal (chỉ lọc theo `classId` nếu cần xem lớp đó, để người dùng thấy đầy đủ mọi buổi học của lớp sau khi đóng form).
2. **`src/modules/classroom/components/LessonPlanEditorModal.jsx`:**
   - Bật `scrollToFirstError` trên `<Form>` để tự động cuộn mượt lên trường báo lỗi đầu tiên nếu người dùng bấm `Lưu Giáo Án` khi thiếu tiêu đề.
3. **`src/modules/classroom/ClassroomPage.jsx`:**
   - Bổ sung state `planConflictBanner` và truyền `conflictBanner` + `onReloadConflict` vào `<LessonPlanEditorModal>`, đồng thời reset sạch khi đóng/mở Modal.
4. **`src/modules/courses/CoursesPage.jsx`:**
   - Sử dụng `[searchParams, setSearchParams] = useSearchParams()`.
   - Ngay sau khi `useEffect` tiêu thụ `classId` & `action` để mở `ClassRosterDrawer` hoặc `ClassFormDrawer` (và trong `onClose` / `onCancel`), xóa sạch `classId` và `action` khỏi `searchParams` với `{ replace: true }` (giữ nguyên `tab`), chấm dứt hoàn toàn hiện tượng tự bật lại Drawer sau khi lưu hoặc cập nhật danh sách lớp.

---

## 3. Ma Trận Kiểm Thử 5 Trục Thực Tế (`5-Axis Real Test Matrix`)

| Trục | Nội Dung Kiểm Thử | Tiêu Chuẩn PASS |
| :--- | :--- | :--- |
| **1. Luồng Đóng / Lưu Thực Tế** | Kiểm thử đủ các thao tác đóng: nút `Hủy / Cancel`, nút `X` góc phải, phím `Escape`, và bấm `Lưu Giáo Án` thật trên `/lesson-plans?classId=LH004&session=11`, `/classroom/LH004?tab=curriculum`, `/dashboard` (GV), và `/courses-classes?tab=classes&classId=LH004&action=edit\|roster`. | `100%` Modal/Drawer biến mất hoàn toàn (`is_visible() == False`), không bị bật ngược lại sau `800ms`. |
| **2. URL State & Deep-Link Lặp Lại** | Kiểm tra `page.url` ngay sau khi mở/đóng deep-link và thử điều hướng lại cùng deep-link lần 2. | Query tạm (`classId`, `session`, `action`) được dọn sạch khỏi thanh địa chỉ; mở lại deep-link lần 2 vẫn lên đúng lớp/buổi. |
| **3. Phân Quyền 7 Roles RBAC** | Kiểm thử trên `LP001` (`lesson_planner`), `GV952` (`teacher`), `ACA101` (`academic`), `ADM001` (`admin`). | Đúng phạm vi dữ liệu từng vai trò; `GV952` & `LP001` ẩn 100% học phí, Zalo, SĐT phụ huynh. |
| **4. Responsive Desktop & Mobile** | Kiểm tra trên Desktop (`1366×850`) và Mobile (`390×844`). | `scrollWidth <= innerWidth` (`Zero Overflow-X`), nút bấm trên Mobile $\ge 38\text{–}40\text{px}$. |
| **5. Zero-Residue Teardown** | Khi test thao tác `Lưu Giáo Án` hoặc `Lưu Lớp Học`, lưu bản sao gốc và khôi phục trong `finally` (hoặc kiểm chứng không để lại dữ liệu rác). | `0%` dữ liệu rác trên Firestore sau khi kết thúc suite. |
