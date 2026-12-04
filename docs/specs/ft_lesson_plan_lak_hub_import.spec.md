# Đặc Tả BA & Ma Trận Kiểm Thử 5 Trục — Import Bài Tập & Game LAK Hub (IXL) Vào Giáo Án & Trình Chiếu Phòng Học (`FT-20261204-03`)

- **Mã tính năng:** `FT-20261204-03`
- **Phân loại:** `NEW_FEATURE` (Đã duyệt theo `implementation_plan_lesson_plan_lak_hub_import.md`)
- **Phạm vi tác động (`Rule 02`):** Tầng dùng chung `src/shared/practice-hub/`, `src/shared/models/classroom.model.js`, `src/shared/services/ClassroomRealtimeService.js`, `src/modules/classroom/components/LessonPlanEditorModal.jsx` & `ClassroomCurriculumPanel.jsx`. Tuyệt đối không import chéo trực tiếp giữa `modules/classroom` và `modules/exercises`.

---

## 1. Mục Tiêu Nghiệp Vụ & Quy Trình Sư Phạm

1. **Khi Soạn Giáo Án (`LessonPlanEditorModal` trên `/classroom/:id?tab=curriculum`, `/lesson-plans` & `/dashboard`):**
   - Cho phép đúng **4 vai trò (`admin`, `director`, `academic`, `teacher`)** bấm **`[+ Chọn Bài Tập / Game Từ LAK Hub]`** để mở bộ chọn Multi-Select 6 Chủ đề.
   - **Tự động lọc sẵn đúng cấp độ lớp học (`Auto Class Level`):** Suy ra cấp độ giáo trình của lớp đang soạn (VD lớp `LH004` thuộc khóa `WONDERS-G5` $\rightarrow$ tự động chọn sẵn `Wonders Lớp 5`, vẫn cho phép chuyển sang cấp độ khác nếu cần ôn tập).
   - Mỗi hoạt động đính kèm cho phép chọn nhanh chế độ sử dụng:
     - **`🎯 Chiếu trên lớp` (`IN_CLASS`):** Dùng trình chiếu tương tác trực tiếp trong ca dạy Zoom và cho học sinh tự ôn lại không giới hạn.
     - **`🏠 Bài về nhà` (`HOMEWORK`):** Khi Giáo án lưu ở trạng thái `🟢 Sẵn Sàng (READY)`, tự động đồng bộ chống trùng sang `exercises` + `exercise_assignments` cho đúng lớp đó.
2. **Trong Giờ Học & Sau Giờ Học (`ClassroomCurriculumPanel`):**
   - **GV / Giáo vụ / Giám đốc / Admin:** Bấm **`[▶️ Mở Chiếu Dạy Lớp]`** mở ngay `PracticeHubEmbedDrawer` (`92vw`) chạy Game 5 phân cảnh / Stepper từng câu ngay trong phòng học (`preview: true`, không sinh điểm rác).
   - **Học sinh (`student` — Chỉ khi Giáo án `🟢 READY`):** Thấy khối hoạt động của buổi học, bấm **`[🚀 Làm bài về nhà]`** (chấm điểm tự động đồng bộ thẳng về bảng *Quản Lý Bài Nộp*) hoặc **`[🎮 Ôn tập lại]`** (đối với bài chiếu trên lớp).

---

## 2. Ma Trận Phân Quyền 7 Roles & Chốt Bảo Toàn Dữ Liệu (`Rule 04`)

| Vai trò (`Role`) | Khối Import LAK Hub Trong `LessonPlanEditorModal` | Nút Trình Chiếu Trên `ClassroomCurriculumPanel` | Đồng Bộ `HOMEWORK` Sang `/english-exercises` | Quy Tắc Bảo Vệ Dữ Liệu |
| :--- | :---: | :---: | :---: | :--- |
| **`admin` / `director` / `academic`** | ✅ Hiển thị & Toàn quyền | ✅ `[▶️ Mở Chiếu Dạy Lớp]` | ✅ Tự động (Idempotent) | Toàn bộ các lớp |
| **`teacher`** | ✅ Chỉ lớp mình phụ trách | ✅ `[▶️ Mở Chiếu Dạy Lớp]` | ✅ Tự động (Chỉ lớp phụ trách) | Ẩn 100% Học phí & Zalo |
| **`lesson_planner`** | ❌ **Ẩn 100%** | ❌ | ❌ | **Preservation Guard:** Khi `LP001` lưu sửa giáo án, `buildLessonPlan` cưỡng chế giữ nguyên `previous.attachedHubActivities` của Giáo viên! |
| **`student`** | ❌ | ❌ (`[🚀 Làm bài về nhà]` / `[🎮 Ôn tập lại]`) | ❌ | Ẩn 100% buổi `DRAFT` |
| **`accountant`** | ❌ (`403`) | ❌ (`403`) | ❌ | Cô lập 100% khỏi học thuật |

---

## 3. Cơ Chế Khóa Định Danh Chống Trùng Tuyệt Đối (`Idempotent Homework Sync`)

- Mã bài tập tự sinh từ Giáo án: `ex_lp_${classId}_S${sessionIndex}_${lakSkillId}`
- Mã phân công lớp tự sinh từ Giáo án: `asg_lp_${classId}_S${sessionIndex}_${lakSkillId}`
- **Bảo đảm bất biến:**
  1. Lưu lại Giáo án `READY` nhiều lần liên tiếp vẫn ghi đè hợp nhất (`merge: true`) lên đúng cặp ID trên, giữ nguyên `createdAt` ban đầu và **không bao giờ sinh bản ghi trùng lặp**.
  2. Nếu Giáo án đang ở `DRAFT`, không phát bài về nhà cho học sinh; nếu gỡ mục `HOMEWORK` khỏi Giáo án hoặc chuyển sang `IN_CLASS`, bản ghi phân công tự động đánh dấu thu hồi (`isDeleted: true`).

---

## 4. Ma Trận Kiểm Thử Thực Tế 5 Trục (`5-Axis Real Test Matrix`)

1. **Trục 1 — Unit & Model Guard (`lessonHubActivity.model.test.js`):**
   - Kiểm chứng phân quyền đúng 4 roles (`admin, director, academic, teacher`), chặn `lesson_planner/student/accountant`, bảo toàn `previous.attachedHubActivities` khi `lesson_planner` lưu giáo án, sinh mã định danh chống trùng `ex_lp_...` / `asg_lp_...`.
2. **Trục 2 — Khép Kín SSO Trình Chiếu Phòng Học & Đồng Bộ Bài Về Nhà:**
   - `GV952` mở Soạn Giáo Án lớp `LH004` $\rightarrow$ tự lọc `Wonders Lớp 5` $\rightarrow$ đính kèm 1 Game (`IN_CLASS`) + 1 Kỹ năng (`HOMEWORK`) $\rightarrow$ Lưu `READY` **2 lần liên tiếp** $\rightarrow$ kiểm chứng chỉ có đúng **1** bản ghi giao bài được tạo $\rightarrow$ bấm **`[▶️ Mở Chiếu Dạy Lớp]`** mở mượt Game tương tác ngay trên `/classroom/LH004`.
3. **Trục 3 — Phân Quyền 7 Roles & Preservation Guard:**
   - `LP001` mở `LessonPlanEditorModal` trên `/lesson-plans` không thấy khối Import LAK Hub; khi sửa & lưu giáo án, 2 hoạt động của `GV952` được giữ nguyên 100%.
   - `HV196` (`Subin`) mở `/classroom/LH004?tab=curriculum` thấy đúng 2 hoạt động của buổi `READY` và mở làm bài về nhà thành công.
4. **Trục 4 — Song Ngữ `VI/EN` & Thiết Bị Kép (`1366×850` & `390×844`):**
   - `Zero Overflow-X` trên cả Modal Soạn Giáo Án, Modal Chọn LAK Hub con và Thẻ Giáo Án Phòng học.
5. **Trục 5 — Dọn Rác & Khôi Phục Snapshot Gốc (`Zero-Residue Teardown`):**
   - Khối `finally` khôi phục nguyên trạng Giáo án gốc của `LH004` và xóa cứng toàn bộ bản ghi `ex_lp_...` / `asg_lp_...` phát sinh khi test.
