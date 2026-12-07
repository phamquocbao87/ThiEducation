# SPEC: Kho Giáo Án Mẫu Chuẩn & Tiện Ích Gán Nhanh 1 Chạm (`Master Lesson Plan Vault`)

- **Mã tài liệu:** `FT-20261206-01`
- **Phân loại:** `NEW_FEATURE`
- **Người phê duyệt:** Sếp Bảo (`06/12/2026` — Approved `implementation_plan.md`)
- **Trạng thái:** APPROVED & VERIFIED (Unit Tests `6/6 PASS` + Emulator `SEC-01..SEC-14 PASS` + 5-Axis Real Binary PDF E2E `100% PASS`)

---

## 1. Mục Tiêu Nghiệp Vụ & 5 Trụ Cột Chức Năng

1. **Kho Lưu Trữ Giáo Án Mẫu Chuẩn (`lesson_plan_templates` — `OFFICIAL` & `PERSONAL`):**
   - Lưu trữ tập trung toàn bộ cấu trúc 8 khối của một buổi học chuẩn McGraw-Hill Wonders / Cambridge / IELTS (`Pre-K → Grade 12`):
     1. Tiến độ `unitWeek` (`Unit 1 Week 1 Lesson 5`) + bộ chỉ số tự nhiên (`unitNumber`, `weekNumber`, `lessonNumber`, `orderIndex`)
     2. Chủ đề & câu hỏi trọng tâm `lessonTitle`
     3. Mục tiêu bài học & ngữ âm `objectives` (`READING` / `WRITING`)
     4. Mục tiêu chuẩn Wonders `readingLessonGoals` & `writingLessonGoals`
     5. Học sinh đọc chuẩn bị trước giờ học `studentPrep`
     6. Bài tập về nhà `homework`
     7. Tài liệu đính kèm kèm vị trí trang `attachedMaterials` (`pageLocation: "pp. 24 - 26, 86, 88 - 89"`, loại bỏ `100%` `isSessionRecording: true`, bảo toàn `PRIVATE_VAULT` ẩn khỏi học viên)
     8. Bài tập tương tác `attachedHubActivities`, `slideLink`, `teacherNotes`.
   - **Phân tầng phạm vi mẫu (`templateScope`):**
     - `OFFICIAL` (*Mẫu Chuẩn Trung Tâm*): Do `admin`, `director`, `academic`, `lesson_planner` khởi tạo, chỉnh sửa và duyệt nâng cấp.
     - `PERSONAL` (*Mẫu Cá Nhân Giáo Viên — `MY_TEMPLATE`*): Do `teacher` lưu trữ (`ownerTeacherId == user.id`), chỉ hiển thị cho chính Giáo viên đó và nhóm Quản lý/Giáo vụ/Lesson Planner (có nút 1 chạm **`⭐ Nâng lên Mẫu Chuẩn`**).

2. **Tiện ích 1 — Gán Nhanh 1 Chạm Hiển Thị Chi Tiết Ngay `0ms` (`QuickSessionTemplateBar`):**
   - Đặt trực tiếp tại khung buổi học trên `ClassroomCurriculumPanel` (hoạt động đồng nhất tại `/lesson-plans` và `/classroom/:classId?tab=curriculum`).
   - Tự động lọc sẵn danh sách mẫu khớp **Cấp độ (`curriculumLevel`)** của lớp hiện tại.
   - Mặc định công tắc trạng thái ở **`🟢 Ready (Visible)`** (học viên thấy ngay chi tiết như ảnh chụp), kèm công tắc gạt nhanh sang **`✏️ Draft`** nếu người soạn muốn lưu nháp trước.
   - Bấm **`Áp dụng ngay`**: giữ nguyên ngày dạy `date` theo Thời khóa biểu lớp đích, tự động đảm bảo quyền đọc PDF cho lớp đích (`ensureMaterialsSharedWithTargetClass`), đồng bộ bài tập về nhà LAK Hub, tắt cảnh báo 24h và **hiển thị ngay khung chi tiết buổi học trong `0ms`** kèm dấu vết nguồn gốc (`sourceTemplateId`, `sourceTemplateCode`, `sourceTemplateVersion`).

3. **Tiện ích 2 — Nạp Mẫu Vào Form Để Tùy Biến (`Copy from Vault to Editor`):**
   - Trong `LessonPlanEditorModal`, nút **`📚 Chọn từ Kho Giáo Án Mẫu`** mở hộp thoại `LessonPlanVaultPickerModal` (tìm kiếm 2 chiều không dấu `searchUtils.js`, xem trước thẻ chi tiết 2 cột) để đổ 100% nội dung vào form cho Giáo viên chỉnh sửa linh hoạt theo lớp rồi bấm Lưu.

4. **Tiện ích 3 — Đẩy Ngược Giáo Án Đã Soạn Vào Kho Mẫu (`Save Session to Vault` & `Import Class Roadmap`):**
   - Nút **`📥 Lưu vào Kho Mẫu`** trên từng buổi học đã soạn và ngay trong `LessonPlanEditorModal`.
   - Công cụ **`📦 Trích xuất Giáo Án Từ Lớp Hiện Có`** tại Tab `Kho Giáo Án Mẫu` (`/lesson-plans?tab=vault`) cho phép chọn lớp nguồn và trích xuất hàng loạt các buổi đã soạn (`Session 1..N`) vào Kho Mẫu chỉ với 1 click.

5. **Tiện ích 4 — Áp Lộ Trình Hàng Loạt Cho Lớp Mới Mở (`Bulk Apply Curriculum Pack`):**
   - Hộp thoại `BulkApplyLessonVaultModal` rải tự động danh sách bài mẫu đã chọn vào `Session 1..N` khớp đúng ngày TKB riêng của lớp đích, mặc định bật chốt an toàn **chỉ điền vào buổi đang trống (`onlyUnplanned = true`)** chống ghi đè nhầm.

---

## 2. Ma Trận Phân Quyền 7 Roles RBAC & Bảo Mật Firestore (`Rule 04`)

| Thao tác / Collection | `admin` | `director` | `academic` | `lesson_planner` | `teacher` | `accountant` | `student` |
| :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| Đọc `lesson_plan_templates` (`OFFICIAL`) | ✅ Toàn bộ | ✅ Toàn bộ | ✅ Toàn bộ | ✅ Toàn bộ | ✅ Cấp độ đang dạy | ❌ 403 | ❌ 403 |
| Tạo / Sửa / Xóa mềm `OFFICIAL` templates | ✅ | ✅ | ✅ | ✅ | ❌ 403 | ❌ 403 | ❌ 403 |
| Tạo / Sửa `PERSONAL` (`ownerTeacherId == self`) | ✅ | ✅ | ✅ | ✅ | ✅ (Của mình) | ❌ 403 | ❌ 403 |
| Gán 1 chạm / Áp hàng loạt vào `classes/{id}.lessonPlans` | ✅ | ✅ | ✅ | ✅ | ✅ (Lớp mình dạy) | ❌ 403 | ❌ 403 |
| Xem buổi học `READY` & Đọc sách tính giờ sau khi gán mẫu | ✅ | ✅ | ✅ | ✅ | ✅ (Lớp mình) | ❌ | ✅ (Lớp mình, ẩn `teacherNotes` & `PRIVATE_VAULT`) |

---

## 3. Ma Trận Kiểm Thử 5 Trục & Kiểm Thử Tác Động Liên Đới (`Impact Regression`)

1. **Trục 1 — Tệp nhị phân thật (`Real Binary Payload`):** Tạo tệp sách `.pdf` nhị phân thật tải lên Google Drive `06_CLASS_RECORDINGS_MATERIALS/2026`, đính kèm vào giáo án kèm ghim trang `pp. 24 - 26, 86, 88 - 89`, lưu vào Kho Mẫu và gán sang lớp đích; kiểm chứng Học viên lớp đích bấm `[👁️ Preview]` và mở `LessonBookReaderModal` xem tệp nhị phân thật thành công.
2. **Trục 2 — Đồng bộ Lịch TKB, Quyền Học Liệu & Hồi Quy Vệ Tinh:** Khi áp mẫu từ Lớp A sang Lớp B (khác lịch học), `date` của buổi học Lớp B khớp 100% TKB Lớp B; quyền xem sách PDF tự động cấp cho Lớp B; `isSessionRecording: true` bị lọc bỏ 100%.
3. **Trục 3 — Phân quyền 7 Roles trên Emulator & UI (`SEC-11`..`SEC-14`):** Kiểm chứng trên Firebase Auth + Firestore Emulator: `lesson_planner` tạo `OFFICIAL` `200` (vẫn `403` với `tuitions`/`payrolls`/`users`); `teacher` tạo `PERSONAL` `200` nhưng ghi `OFFICIAL` hoặc sửa mẫu của GV khác bị chặn `403`; `student` & `accountant` đọc/ghi `lesson_plan_templates` bị chặn `403`.
4. **Trục 4 — Thiết bị kép Responsive (`1366×850` & `390×844`):** `Zero Overflow-X`, 3 Tab trên `/lesson-plans` hiển thị gọn sạch không bị cắt `...`, nút di động $\ge 40\text{px}$, dịch sạch 100% nhãn VI/EN.
5. **Trục 5 — Zero-Residue Teardown:** Khối `finally` xóa sạch 100% tệp PDF test trên Google Drive (`HTTP 204`) và khôi phục/xóa toàn bộ document test trong `lesson_plan_templates`, `learning_materials`, `classes`, `notifications`.
