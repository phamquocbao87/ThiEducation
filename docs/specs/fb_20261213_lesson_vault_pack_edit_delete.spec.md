# BA Spec & 5-Axis Test Matrix — `FB-20261213-01`
# Inline Edit & Delete Lesson Plan Templates in Bulk Apply Lesson Plan Pack & Vault Picker

- **Task ID:** `FB-20261213-01`
- **Category:** `USER_FEEDBACK`
- **Date:** `2026-12-13`
- **Status:** Approved & In Implementation
- **Related Spec:** [`docs/specs/ft_20261206_lesson_plan_vault.spec.md`](./ft_20261206_lesson_plan_vault.spec.md)

---

## 1. Bối Cảnh & Yêu Cầu Người Dùng
- Từ phản hồi thực tế của Giáo viên (`GV952` — Teacher Maj) tại lớp `WP03 G5 Ms. Maj/357 7:20-9:20 pm` (`LH002`):
  - Khi mở **`Bulk Apply Lesson Plan Pack`** (`BulkApplyLessonVaultModal`), danh sách `1️⃣ Select Templates in Order:` chỉ có Checkbox chọn mẫu, **không có nút Edit / Delete** và **không hiển thị huy hiệu phân biệt `🏛️ Official` vs `👤 Personal`**.
  - Thực tế Production có 4 bản ghi trong `lesson_plan_templates`: 1 mẫu `OFFICIAL` (`G5-U1W1-L1` do `ACA545` tạo) và 3 mẫu `PERSONAL` (`G5-U1W1-L1`, `G5-U1W1-L2`, `G5-U1W1-L3` do `GV952` tạo).
  - Do `teacher` bị chặn khỏi `/lesson-plans?tab=vault` (`PermissionService.canAccessModule`), Giáo viên tạo mẫu `PERSONAL` xong không có bất kỳ giao diện nào trên toàn hệ thống để Sửa hoặc Xóa mẫu cá nhân của mình; đồng thời Giáo vụ/Lesson Planner/Director/Admin đứng tại màn hình Lớp học cũng cần Sửa/Xóa trực tiếp ngay trong hộp thoại Pack/Picker.

---

## 2. Yêu Cầu Nghiệp Vụ & Phân Quyền 7 Roles (`Rule 04`)

### 2.1. Quy tắc phạm vi mẫu (3 Scopes) & Phân quyền 7 Roles (`canEditOrDeleteTemplate`, `canShareTemplate`)
- **`OFFICIAL` (`🏛️ Official`):** Mẫu Chuẩn Trung Tâm. Mọi giáo viên cùng cấp độ đều thấy & áp dụng được; chỉ `admin`/`director`/`academic`/`lesson_planner` được Sửa/Xóa.
- **`SHARED` (`🌐 Shared` — Phương án A):** Mẫu dùng chung cấp độ do Giáo viên chia sẻ (`ownerTeacherId = actorId`). **Mọi giáo viên dạy cùng cấp độ** (VD: Ms. Aira `GV830` lớp `WP05 G5`) đều thấy và áp dụng sang lớp mình được; **chỉ tác giả `ownerTeacherId === actorId` hoặc `admin`/`director`/`academic`/`lesson_planner` mới được Sửa/Xóa** (GV khác chỉ đọc & áp dụng + tăng `usageCount + 1`, bị chặn `403` nếu sửa/xóa).
- **`PERSONAL` (`👤 Personal`):** Mẫu cá nhân riêng tư. Chỉ đúng `ownerTeacherId === actorId` và `admin`/`director`/`academic`/`lesson_planner` mới thấy/sửa/xóa; GV khác bị chặn `403`.
- **Nút 1 chạm Share / Promote ngay trong `Bulk Apply Pack` & `Choose from Vault`:**
  - `teacher` sở hữu mẫu `PERSONAL` có thể bấm 1 chạm **`Share to Level`** (`SHARED`) để mở chia sẻ cho các cô dạy cùng cấp độ.
  - `admin`/`director`/`academic`/`lesson_planner` có thể bấm 1 chạm **`Promote to Official`** (`OFFICIAL`) ngay trên mẫu `PERSONAL`/`SHARED`.
- **`student`, `accountant`:** Bị chặn `403` hoàn toàn khỏi `lesson_plan_templates` và mọi hộp thoại Lesson Plan Vault.

### 2.2. Nâng cấp trình soạn thảo WYSIWYG cho phần Edit mẫu
- Đưa `SimpleObjectivesEditor` (+ `parseObjectivesList`) lên `src/shared/components/SimpleObjectivesEditor.jsx` (giữ re-export tại `src/modules/classroom/components/SimpleObjectivesEditor.jsx` theo `Rule 02`).
- Thay `<TextArea>` thuần ở ô `Lesson Objectives & Phonics` trong `LessonPlanTemplateFormModal.jsx` bằng `<SimpleObjectivesEditor />` (có thanh định dạng **B / I / U / Bullet / Numbered List / Phím tắt 1 chạm**), hiển thị chữ in đậm thật thay vì lộ thẻ HTML `<strong>READING</strong>` thô.

### 2.2. Tính toàn vẹn dữ liệu & trải nghiệm `0ms`
1. **Không sửa `firestore.rules`:** Rule `/lesson_plan_templates/{templateId}` hiện tại đã khớp 100% ma trận 7 Roles trên.
2. **Xóa mềm an toàn:** Gọi `LessonPlanVaultService.softDeleteTemplate(tpl.id, currentUser)` (`isDeleted: true`); xác nhận rõ **không ảnh hưởng** tới các buổi học đã áp dụng giáo án trước đó (`classes.lessonPlans`).
3. **Cập nhật tức thì `0ms`:**
   - Sửa xong: cập nhật `allTemplates`, giữ nguyên trạng thái tick trong `selectedIds`, sắp xếp lại theo `sortTemplatesPedagogically`, cập nhật cột `2️⃣ Session Mapping Preview` ngay lập tức.
   - Xóa xong: gỡ khỏi `allTemplates` và `selectedIds`, tính lại `mappingRows` & `actionableCount` ngay lập tức.
   - Bắn callback `onTemplatesChanged` ra `ClassroomCurriculumPanel` (tăng `vaultRefreshTick` để `QuickSessionTemplateBar` đồng bộ) và `LessonPlansPage` (`loadVaultTemplates()`).
4. **Cảnh báo trùng mã mềm (non-blocking):** Trong `LessonPlanTemplateFormModal` (chế độ tạo mới) và `SaveSessionToVaultModal`, hiển thị cảnh báo nhẹ nếu `code` + `curriculumLevel` đã tồn tại trong danh sách mẫu hiện có (giúp hạn chế tạo trùng `G5-U1W1-L1` x2).
5. **Chống xung đột UI:**
   - Đổi container dòng trong `BulkApplyLessonVaultModal` từ `<label>` sang `<div>` tách vùng Checkbox và cụm nút Edit/Delete (`e.stopPropagation()`).
   - Đặt `zIndex={1200}` cho `LessonPlanTemplateFormModal` khi mở lồng trên modal Pack/Picker (`zIndex={1100}`) và `zIndex={1200}` cho `Popconfirm`.
   - Bảo toàn nhãn `attachedMaterials` kiểu `PRIVATE_VAULT` khi chỉnh sửa từ `ClassroomCurriculumPanel` (merge fallback option từ `materialRows` vào `combinedMaterialPool`).

---

## 3. Phạm Vi File Thay Đổi (`Rule 01` & `Rule 02`)
- `src/shared/lesson-vault/lessonPlanVault.model.js`: Thêm pure helpers `canEditOrDeleteTemplate(template, actor)` và `findDuplicateCodeTemplates(templates, { curriculumLevel, code, excludeId })`.
- `src/shared/lesson-vault/LessonPlanTemplateFormModal.jsx`: Đưa từ `src/modules/lesson-plans/components/` lên `src/shared/lesson-vault/`, thêm prop `zIndex`, `existingTemplates` (cảnh báo trùng mã mềm), và fallback option cho `attachedMaterials` (`PRIVATE_VAULT`).
- `src/shared/lesson-vault/index.js`: Export `LessonPlanTemplateFormModal`.
- `src/modules/lesson-plans/components/LessonPlanTemplateFormModal.jsx`: Giữ re-export mỏng 1 dòng về `../../../shared/lesson-vault/LessonPlanTemplateFormModal` để đảm bảo 100% tương thích ngược.
- `src/shared/lesson-vault/BulkApplyLessonVaultModal.jsx`: Thêm huy hiệu `🏛️ Official` / `👤 Personal`, nút `Edit` (`btn-bulk-edit-template-<id>`) & `Delete` (`btn-bulk-delete-template-<id>`) theo quyền, modal edit lồng `zIndex={1200}`, cập nhật `0ms` + `onTemplatesChanged`.
- `src/shared/lesson-vault/LessonPlanVaultPickerModal.jsx`: Thêm đồng bộ nút `Edit` (`btn-picker-edit-template-<id>`) & `Delete` (`btn-picker-delete-template-<id>`) theo quyền, cập nhật `0ms` + `onTemplatesChanged`.
- `src/shared/lesson-vault/SaveSessionToVaultModal.jsx`: Hiển thị cảnh báo mềm nếu trùng `code` + `curriculumLevel`.
- `src/modules/classroom/components/ClassroomCurriculumPanel.jsx` & `src/modules/lesson-plans/LessonPlansPage.jsx`: Nối `onTemplatesChanged` để làm mới đồng bộ không cần F5.

---

## 4. Ma Trận Kiểm Thử 5 Trục (`5-Axis Real Test Matrix`)

| Trục | Tiêu Chí Kiểm Thử Thực Tế (`PASS`) |
| :--- | :--- |
| **1. Model & Pure Logic (`node --test`)** | `canEditOrDeleteTemplate` & `findDuplicateCodeTemplates` PASS 100% cho đủ 7 roles (`admin/director/academic/lesson_planner/teacher/accountant/student`) và cả 2 scope (`OFFICIAL`/`PERSONAL`). |
| **2. Chức năng & Tương tác UI thực tế (DEV `localhost:3000`)** | Mở `Bulk Apply Lesson Plan Pack` & `Choose from Vault`: Edit mẫu cập nhật tiêu đề `0ms` ở cả danh sách trái lẫn `2️⃣ Session Mapping Preview`, giữ bền qua F5; Delete mẫu biến mất `0ms`, bỏ tick khỏi `selectedIds`, giữ bền qua F5, không làm mất giáo án buổi học đã áp; click Edit/Delete không làm nhảy Checkbox; Form Edit nằm trên (`zIndex={1200}`) không bị che. |
| **3. Phân quyền 7 Roles RBAC** | `teacher` (`GV952`) chỉ thấy nút Edit/Delete trên mẫu `PERSONAL` của chính mình, ẩn trên mẫu `OFFICIAL`; `academic` (`ACA545`/`ACA404`) & `lesson_planner` (`LP001`) thấy và thực thi được trên cả `OFFICIAL` và `PERSONAL`; `teacher` khác (`GV830`) không thấy/sửa/xóa được `PERSONAL` của `GV952`; `student`/`accountant` bị chặn `403`. |
| **4. Responsive & Song Ngữ (`EN`/`VI`)** | Desktop `1366px` & Mobile `390px`: `Zero Overflow-X`, nút bấm Mobile cao `>= 40px`, 0 nhãn tiếng Việt lọt khi ở chế độ `EN` và ngược lại. |
| **5. Zero Test-Data Residue Teardown** | Toàn bộ template `[TEST:FB-20261213-01:...]` được xóa cứng sạch 100% trong `finally:` trên Firestore DEV; 4 mẫu gốc đồng bộ từ PROD nguyên vẹn 100%. |
