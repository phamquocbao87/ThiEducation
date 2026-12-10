# Đặc Tả BA & Ma Trận Kiểm Thử 5 Trục — `BG-20261208-03`

- **Mã Task / Bug:** `BG-20261208-03`
- **Phân loại:** `BUG_FIX` + `USER_FEEDBACK` (Phản hồi người dùng: *"lớp WP05 em không thấy record được up lên hệ thống ạ"*)
- **Phân hệ ảnh hưởng:** `zoom-sync-service` (`lakZoomWebhook` & `lakZoomApi` — `firestoreRouter.ts`, `zoomRecordingStreamService.ts`), Frontend Recording Subscription (`useClassroomController.js`, `useScheduleController.js`, `MaterialService.js`) & Dữ liệu Recording lớp `LH007` (`WP05 G5 Ms. Aira/246 7:20-9:20 pm`)
- **Ngày phát hành:** `08/12/2026`

---

## 1. Bóc Tách Phản Hồi Người Dùng & Chẩn Đoán Nguyên Nhân Gốc (`Root Cause Analysis`)

| Điểm Phản Hồi / Vấn Đề | Dữ Liệu Thực Tế Trên Production (`lakeducationdb`) & Zoom Cloud | Nguyên Nhân Gốc Kỹ Thuật (`Root Cause`) | Giải Pháp Xử Lý Dứt Điểm |
| :--- | :--- | :--- | :--- |
| **1. Lớp `WP05` (`LH007`) không thấy video record buổi 1 (`07/12/2026`) trên hệ thống** | - Lớp `LH007` (`WP05 G5 Ms. Aira/246 7:20-9:20 pm`) khai giảng tối `07/12/2026` (`19:13 – 21:29` giờ VN) trên phòng Zoom `919 6880 4675`.<br>- Trên Zoom Cloud có đầy đủ file MP4 `289.5 MB` (`135 phút`, `zoomMeetingUuid = "PIkjlQXcQfSaRp6/ZGK1Kw=="`) + AI Summary.<br>- Trên `learning_materials` đang có `0` bản ghi video cho `LH007`. | Trong chế độ `DUAL_MIRROR`, `resolveWebhookTargets()` & `resolveWriteTargetsForAction()` xếp mảng `targets = [dev, prod]` (`targets[0]` là `dbDev`). Khi `recording.completed` nổ lúc `21:42` (`07/12`), `syncSingleZoomMeetingRecordingToTargets()` chỉ tra bảng `classes` trên `targets[0].db` (`dbDev`). Tối `07/12`, lớp mới `LH007` mới tạo trên `dbProd` (`05/12`) chưa có trên `dbDev` $\rightarrow$ khớp lớp trả về `null`, đẩy nhầm vào `UNASSIGNED_PIkjlQXcQfSaRp6_ZGK1Kw__` (`NEEDS_MANUAL_ASSIGN`) và không stream video lên Google Drive. | 1) **Ưu tiên `prod` làm Source of Truth:** Khi danh sách `targets` có `prod` (`DUAL_MIRROR` / `PROD_ONLY`), đưa `prod` lên đầu (`targets[0] = prod`) VÀ hợp nhất tra cứu `classes` xuyên các `targets` (ưu tiên bản ghi lớp trên `prod`) để mọi lớp mở mới trên PROD luôn khớp `100%` ngay lập tức dù `dbDev` chưa kịp sync.<br>2) **Khôi phục bù ngay:** Chạy `POST /backfill-sync` cho UUID `PIkjlQXcQfSaRp6/ZGK1Kw==` để tải MP4 `289.5 MB` về Google Drive `06_CLASS_RECORDINGS_MATERIALS/2026` và gắn vào `LH007` trên cả PROD & DEV. |
| **2. Job `JOB_LH007_2026-12-07` bị treo vĩnh viễn ở `ENCODING_ON_ZOOM (8%)` và còn sót doc `UNASSIGNED_*`** | - `meeting.ended` lúc `21:29` tạo `JOB_LH007_2026-12-07` (`ENCODING_ON_ZOOM`, `8%`).<br>- Khi `recording.completed` rơi vào `UNASSIGNED_*` (hoặc ở các ca mở nhầm phòng ngắn `< 10 phút` như `JOB_LH004_2026-12-05` bị `SKIPPED_SHORT_FRAGMENT`), doc `JOB_<classId>_<date>` không được đóng/dọn, làm UI hiện mãi banner *"Đang chờ Zoom nén video..."* và khóa nút upload thủ công. | 1) Nhánh `NO_ELIGIBLE_MP4_ABOVE_THRESHOLD` (`SKIPPED_SHORT_FRAGMENT`) thoát sớm trước khi dọn job `ENCODING_ON_ZOOM` nếu buổi đó chưa có bản ghi hoàn tất.<br>2) Khi đồng bộ/backfill thành công một `zoomMeetingUuid`, hệ thống chưa tự động xóa doc mồ côi `UNASSIGNED_<safeUuidKey>` tương ứng trong `zoom_sync_jobs`. | 1) Khi `syncSingleZoomMeetingRecordingToTargets` hoàn tất (`COMPLETED`), tự động xóa doc `UNASSIGNED_<safeUuidKey>` (nếu có) trên toàn bộ `targets`.<br>2) Khi `NO_ELIGIBLE_MP4_ABOVE_THRESHOLD`, nếu trên `target` đang có `JOB_<classId>_<sessionDate>` ở trạng thái `ENCODING_ON_ZOOM` của đúng `zoomMeetingUuid` đó (hoặc chưa có bản ghi nào hoàn tất), tự động xóa job nháp `ENCODING_ON_ZOOM` để mở khóa UI ngay lập tức.<br>3) Dọn sạch job treo cũ `UNASSIGNED_PIkjlQXcQfSaRp6_ZGK1Kw__` và `JOB_LH004_2026-12-05`. |

---

## 2. Đánh Giá Tác Động 4 Chiều (`Impact & Chesterton's Fence Guard` — `Rule 02`)

1. **Data Inflow & Timer/Realtime Graph:**
   - Không thay đổi schema `learning_materials` hay `zoom_sync_jobs` mà UI ERP đang lắng nghe qua `onSnapshot` (`useScheduleController.js`, `useZoomSyncJobs.js`).
   - Giữ nguyên 100% cơ chế tái sử dụng chung 1 `driveFileId` giữa `prod` và `dev` (`allCrossEnvActiveMats`) để không tốn gấp đôi dung lượng Google Drive 2TB.
2. **Dirty Input Protection (`localEditsRef`):**
   - Không chạm vào bất kỳ form nhập liệu React nào trên `src/`. Bổ sung `await auth.authStateReady()` trong `MaterialService.getAllMaterials()` và đồng bộ `onSnapshot` (`isSessionRecording == true`) kèm `firebaseAuthReady` + `firebaseAuthUser?.uid` trong `useClassroomController.js` & `useScheduleController.js` (chặn sẵn cho `lesson_planner` theo `Rule 04`) để màn hình `/classroom/:classId` nạp video tin cậy 100% ngay cả khi cold-start Auth.
3. **Chesterton's Fence (Bảo toàn toàn bộ chốt an toàn cũ):**
   - Giữ nguyên chốt `PROD_WRITE_LOCKED` khi `routingMode === 'DEV_ONLY'`.
   - Giữ nguyên chốt lọc đoạn ghi nháp `< 10 phút` & `< 25 MB` (`SKIPPED_SHORT_FRAGMENT`).
   - Giữ nguyên chốt cô lập `sharedClassIds: [tCls.id]`, `sharedCourseIds: []`, `isSessionRecording: true` (ẩn 100% khỏi `lesson_planner` và khỏi kho học liệu chung `/learning-materials`).
   - Nếu `prod` có lớp mới mà `dev` chưa có lớp đó, vòng lặp ghi `learning_materials` vốn đã có chốt bảo vệ `if (!tCls) continue;` (dòng 591) và `broadcastJobState` chỉ ghi job vào các `target` thực sự có lớp `tCls`, tuyệt đối không sinh bản ghi mồ côi trên `dev`!
4. **Cross-Module Consumers:**
   - Kiểm tra hiển thị đồng bộ trên cả `/zoom-schedules` (Tab Lịch Tuần & Tab `📹 Tổng Hợp Recording`) và `/classroom/LH007` (Bảng `Tổng Hợp Recording Của Lớp`).

---

## 3. Ma Trận Kiểm Thử 5 Trục Thực Tế (`5-Axis Real Test Matrix`)

| Trục Kiểm Thử | Nội Dung Kiểm Chứng Cụ Thể | Tiêu Chuẩn PASS |
| :--- | :--- | :--- |
| **Trục 1 — Nhị Phân & Tệp Thật (`Binary Payload`)** | Stream thực tế tệp MP4 thật của buổi 1 lớp `WP05` (`289,539,814 bytes` ≈ `289.5 MB`) từ Zoom CDN sang Google Drive `06_CLASS_RECORDINGS_MATERIALS/2026` qua Resumable Upload 8MB chunks. | Tạo thành công `driveFileId` thật, khớp kích thước byte (`abs(driveSize - zoomSize) <= 1024`), URL chuẩn `/file/d/{fileId}/preview` trả `HTTP 200`. |
| **Trục 2 — Mạng, CORS & Domain Topology (`Network`)** | Kiểm tra `lakZoomApi` (`/status`, `/missing-recordings?env=prod`, `/backfill-sync`) và hiển thị trên `https://erp.lakeducation.edu.vn`, `https://bk.lakeducation.edu.vn`, `http://localhost:3000`. | API trả `HTTP 200`, `syncStatus` của `WP05 (07/12/2026)` chuyển từ `MISSING_NEEDS_SYNC` sang `ALREADY_SYNCED_AUTO`. |
| **Trục 3 — Phân Quyền 7 Roles RBAC (`Role Scoping`)** | Kiểm tra quyền xem bản ghi `rec_zoom_LH007_20261207_*`:<br>- Học viên lớp `WP05` (`HV311`), GV lớp `WP05` (`GV830`), Giáo vụ (`ACA404`), Giám đốc (`DIR505`), Admin (`ADM001`): thấy và mở xem được video.<br>- Học viên lớp khác (`HV151`), GV lớp khác (`GV952`): bị cô lập không thấy video `WP05`.<br>- `lesson_planner` (`LP001`): bị chặn `403` với `isSessionRecording: true`. | Đúng 100% ma trận phân quyền 7 Roles & cô lập lớp học theo `Rule 04`. |
| **Trục 4 — Thiết Bị Kép Responsive (`Desktop & Mobile-First`)** | Mở Playwright headless (`1366×850` & `390×844`, `wait_until='domcontentloaded'`) kiểm tra bảng Recording của lớp `WP05` (`LH007`) trên `/zoom-schedules` và `/classroom/LH007`. | `scrollWidth <= innerWidth` (`Zero Overflow-X`), hiển thị rõ `Session Recording - WP05 G5 Ms. Aira/246 7:20-9:20 pm (07/12/2026)`, không còn banner kẹt `ENCODING_ON_ZOOM (8%)`. |
| **Trục 5 — Dọn Rác 100% (`Zero Residue Teardown`)** | Xóa sạch mọi doc job treo `UNASSIGNED_PIkjlQXcQfSaRp6_ZGK1Kw__` và không để lại bất kỳ dữ liệu `[TEST:...]` nào trên cả `lakeducation-dev` và `lakeducation` trong khối `finally:`. | `verify_dev_zero_residue` xác nhận `0` bản ghi test tồn đọng. |
