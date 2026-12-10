# Đặc Tả BA & Ma Trận Kiểm Thử 5 Trục — `FT-20261208-01`

- **Mã Task:** `FT-20261208-01`
- **Phân loại:** `NEW_FEATURE` (Theo chỉ đạo trực tiếp của Sếp Bảo: *"những lỗi về zoom cực kỳ nghiêm trọng tôi cần bạn theo dõi ghi log tránh bug về sau, cần ghi rõ log zoom"*)
- **Phân hệ ảnh hưởng:**
  1. Backend Cloud Functions (`zoom-sync-service`: `zoomAuditLogService.ts`, `index.ts`, `zoomRecordingStreamService.ts`, `zoomRealtimeEventService.ts`)
  2. Firestore Security Rules (`firestore.rules` & `firestore.prod.stage2b.rules` — collection `zoom_audit_logs`)
  3. Frontend Shared Observability UI (`src/shared/models/zoomAuditLog.model.js`, `src/shared/services/ZoomAuditLogClientService.js`, `src/shared/components/ZoomAuditLogPanel.jsx`, `src/shared/components/ZoomAuditLogDrawer.jsx`, gắn vào `AdminZoomRouterConfigCard.jsx`, `ClassroomZoomLinkTab.jsx`, `SchedulePage.jsx` và `src/core/i18n/locales/{en,vi}.js`)
- **Ngày phát hành:** `08/12/2026`

---

## 1. Mục Tiêu Nghiệp Vụ & Kiến Trúc Ghi Log Kép (`Dual-Channel Structured Zoom Telemetry`)

Để mọi sự cố Zoom (mất chữ ký Webhook, phòng chưa liên kết lớp `UNASSIGNED`, đứt luồng tải MP4 sang Google Drive, sai lệch kích thước byte, lệch cấu hình `DUAL_MIRROR`) đều được phát hiện **tức thì (0 giây)** và truy vết đầy đủ 100% nguyên nhân gốc, hệ thống triển khai **3 lớp giám sát tự động**:

1. **Lớp 1 — Cloud Structured Logging (`domain: "LAK_ZOOM_AUDIT"`):**
   - Ghi JSON có cấu trúc chuẩn Google Cloud Logging (`severity: INFO | WARNING | ERROR`) kèm `traceId`, `category`, `eventType`, `stage`, `status`, `zoomMeetingId`, `zoomMeetingUuid`, `classId`, `routingMode`, `sourceEnvMatched`, `targetEnvs`, `driveFileId`, `sizeBytes`, `durationMs`, `errorCode`, `errorDetail`.
2. **Lớp 2 — Sổ Cái Nhật Ký Bền Vững `zoom_audit_logs` & API `GET /lakZoomApi/logs`:**
   - Lưu từng mốc sự kiện quan trọng vào collection `zoom_audit_logs` trên đúng môi trường đích (`prod` & `dev` khi `DUAL_MIRROR`; chỉ `dev` khi thao tác từ `x-lak-target-env: dev`).
   - Ghi rõ toàn bộ vòng đời:
     - `WEBHOOK_SIGNATURE`: Chặn gói tin sai chữ ký HMAC (`INVALID_ZOOM_SIGNATURE` — `ERROR`).
     - `MEETING_LIFECYCLE`: Mở/đóng phòng học (`meeting.started`, `meeting.ended`) — ghi rõ khớp lớp nào hoặc phòng chưa gán lớp (`WARN`).
     - `PARTICIPANT_EVENT`: Cảnh báo học viên rời phòng giữa giờ (`WARN`).
     - `RECORDING_SYNC`: Đủ các chặng `RECORDING_SYNC_COMPLETED` (`INFO` — ghi rõ `sizeBytes`, `driveFileId`, `recDocId`, `reusedExistingDriveFile`, `durationMs`, `sourceEnvMatched`), `FRAGMENT_SKIPPED` (`INFO` — đoạn nháp `< 10p & < 25MB`), `CLASS_UNASSIGNED` (`WARN` — phòng chưa liên kết lớp), và `RECORDING_SYNC_FAILED` (`ERROR` — mã lỗi cụ thể `DRIVE_SESSION_INIT_FAILED`, `ZOOM_DOWNLOAD_STREAM_FAILED`, `DRIVE_CHUNK_PUT_FAILED`, `BYTE_MISMATCH`, v.v.).
     - `CLASS_LINK` / `ROOM_PROVISION` / `ROUTER_CONFIG` / `LIVE_METRICS_SYNC`: Ghi vết người thực hiện (`actorId`, `actorRole`), thời gian và kết quả.
3. **Lớp 3 — Báo Động Chuông Realtime (`0s` Alert) & Bảng Tra Cứu Log Zoom Trực Quan Trên Giao Diện:**
   - Ngay khi xảy ra `RECORDING_SYNC_FAILED` (`ERROR`) hoặc bản ghi thật $\ge 10$ phút bị rơi vào `CLASS_UNASSIGNED` (`WARN`), tự động bắn chuông thông báo `notifications` tới `['ROLE:admin', 'ROLE:director', 'ROLE:academic']` dẫn tới `/zoom-schedules?zoomLogs=1`.
   - Giao diện tra cứu Log Zoom (lọc theo Mức độ `ERROR / WARN / INFO`, Nhóm sự kiện, Lớp học, Tìm kiếm từ khóa `%like%`, xem chi tiết từng bản ghi & Xuất Excel `.xlsx`) được tích hợp gọn không làm rối Sidebar tại:
     - **Trang chủ IT Admin (`/dashboard` $\rightarrow$ `AdminZoomRouterConfigCard`)**: Nút mở `ZoomAuditLogDrawer` kèm huy hiệu đếm số lỗi/cảnh báo.
     - **Lịch Học Trực Tuyến (`/zoom-schedules` — chỉ hiển thị cho `admin`, `director`, `academic`)**: Nút **`Nhật Ký Zoom / Zoom Logs`** (hỗ trợ mở tự động qua `?zoomLogs=1`).
     - **Chi Tiết Lớp Học (`/classroom/:classId?tab=zoom-link` — chỉ hiển thị cho `admin`, `director`, `academic`)**: Khung nhật ký tự động lọc riêng các sự kiện Zoom của đúng lớp học đó.

---

## 2. Đánh Giá Tác Động 4 Chiều (`Rule 02`) & Ma Trận Phân Quyền 7 Roles (`Rule 04`)

- **Phân quyền 7 Roles (`firestore.rules` & `lakZoomApi/logs` & UI):**
  - `admin`, `director`, `academic`: Được phép xem, lọc và xuất Excel `zoom_audit_logs`.
  - `teacher`, `student`, `lesson_planner`, `accountant`: **Chặn cứng `403 FORBIDDEN`** ở cả `firestore.rules` (`allow read: if isManager()`), API `GET /lakZoomApi/logs` (xác thực role từ bảng `users`) và ẩn `100%` nút xem Log trên giao diện.
- **Chuẩn UI/UX (`Rule 03` & `Rule 07`):**
  - Song ngữ sạch `100%` (`EN` / `VI`) qua `src/core/i18n/locales/{en,vi}.js` + `useLanguage()`, ẩn toàn bộ từ khóa hạ tầng thô (`Firestore`, `JSON`, `Payload`, `TipTap`) khỏi giao diện người dùng.
  - Mọi mốc thời gian hiển thị theo chuẩn **Giờ Mỹ 12h** (`DD/MM/YYYY • h:mm:ss AM/PM`) bọc `whiteSpace: 'nowrap'`, tuyệt đối không xuất hiện chuỗi giờ 24h (`13:00..23:59`).
  - Tìm kiếm hai chiều qua `searchUtils.js` (`matchesSearchQuery`), Drawer trên DEV/Localhost nằm dưới `.lak-local-development-banner` (`top: 26px`), đạt `Zero Overflow-X` trên cả Desktop `1366px` và Mobile `390px`.
- **An toàn vận hành (`Fail-Safe Logging`):**
  - Mọi lệnh ghi `zoom_audit_logs` được bọc `try / catch` không ném ngoại lệ ngược ra luồng chính, đảm bảo kể cả khi ghi log phụ trợ gặp chậm trễ mạng thì luồng tải video chính vẫn hoàn tất 100%.

---

## 3. Ma Trận Kiểm Thử 5 Trục Thực Tế (`5-Axis Real Test Matrix`)

| Trục Kiểm Thử | Nội Dung Kiểm Chứng Cụ Thể | Tiêu Chuẩn PASS |
| :--- | :--- | :--- |
| **Trục 1 — Dữ Liệu Thực & Xuất File Nhị Phân (`.xlsx`)** | Ghi và đọc bản ghi `zoom_audit_logs` thật từ `lakZoomApi/logs`, kiểm tra bộ lọc `ERROR / WARN / INFO`, mở chi tiết Trace và xuất tệp nhị phân Excel `.xlsx` thật. | Đầy đủ trường `traceId`, `zoomMeetingId`, `classId`, `stage`, `status`, `errorCode`, thời gian chuẩn 12h AM/PM; tải file `.xlsx` > 0 bytes hợp lệ. |
| **Trục 2 — Mạng, CORS & Cô Lập Môi Trường (`DEV` vs `PROD`)** | Gọi `GET /lakZoomApi/logs?env=dev` và `env=prod` kèm header `x-lak-target-env`, `x-lak-actor-id`, `x-lak-actor-role`. | CORS `HTTP 200`, dữ liệu `dev` tuyệt đối không ghi tràn sang `prod`. |
| **Trục 3 — Phân Quyền 7 Roles RBAC & Emulator Rules** | Kiểm tra `zoom_audit_logs` trên Firestore Emulator + API `/logs` + UI cho đủ 7 Roles (`ADM001`, `DIR505`, `ACA404`, `GV830`, `LP001`, `ACC330`, `HV311`). | `admin`, `director`, `academic` đọc `200 OK`; `teacher`, `lesson_planner`, `accountant`, `student` bị chặn `403` trên cả Firestore Rules, REST API và ẩn 100% nút UI. |
| **Trục 4 — Thiết Bị Kép Responsive (`1366px` & `390px`)** | Kiểm thử Playwright headless (`--headless=new`, `domcontentloaded`) mở `ZoomAuditLogDrawer` trên `/dashboard`, `/zoom-schedules?zoomLogs=1` và khung Log lớp tại `/classroom/LH007?tab=zoom-link` ở cả `EN` & `VI`. | `Zero Overflow-X` (`scrollWidth <= innerWidth`), `0` giờ 24h, `0` từ ngữ hạ tầng thô, nút bấm Mobile $\ge 40\text{px}$, Drawer không bị đè bởi DEV banner `26px`. |
| **Trục 5 — Dọn Rác 100% (`Zero Residue Teardown`)** | Mọi bản ghi log kiểm thử gắn tiền tố `[TEST:FT-20261208-01:...]` được xóa sạch `100%` trong khối `finally:`. | `verify_dev_zero_residue.mjs` xác nhận `0` tài liệu test tồn đọng. |

