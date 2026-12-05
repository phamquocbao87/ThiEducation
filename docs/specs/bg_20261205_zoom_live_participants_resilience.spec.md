# SPEC: Chống Xóa Trắng Danh Sách Người Đang Học Do Webhook `meeting.started` Trễ & Bổ Sung Đồng Bộ Live Participants Từ Zoom Metrics API

- **Mã tài liệu:** `BG-20261205-04`
- **Phân loại:** `BUG_FIX`
- **Nguồn phát hiện:** Ca học thực tế tối Thứ Bảy `05/12/2026` (`20:12`) tại lớp `LH002` (`WP03 G5 Ms. Maj/357 7:20-9:20 pm` — Zoom ID `965 4583 7709`)
- **Trạng thái:** APPROVED & VERIFIED — PASS 100% E2E (`50/50` MASTER DEPLOY GATE • Hash `e01fc68c526c...`)

---

## 1. Triệu Chứng & Phân Tích Nguyên Nhân Gốc Rễ (`Forensic Root-Cause`)

1. **Diễn biến thực tế trên Production (`05/12/2026`):**
   - `19:10:31` (`12:10:31Z`): Phòng Zoom `96545837709` (`uuid: VoOrXe6+SRiHmNZDHTpeIg==`) mở. Cloud Function `lakZoomWebhook` bị Cold Start nên gói `meeting.started` đầu tiên vượt ngưỡng 3s và được Zoom đưa vào hàng đợi retry sau ~25 phút.
   - `19:15:36` $\rightarrow$ `19:23:29`: Container đã ấm, nhận đủ `13` sự kiện `meeting.participant_joined` và ghi đủ 13 người lên `classes/LH002.zoomLiveState`.
   - `19:35:45` (`12:35:45.876Z`): Zoom gửi lại gói retry `meeting.started` của cùng phiên `VoOrXe6+SRiHmNZDHTpeIg==`. Hàm `handleIncomingZoomWebhookEvent` (`zoom-sync-service/src/services/zoomRealtimeEventService.ts`) ghi đè vô điều kiện `liveParticipantCount: 0, activeParticipants: []`, xóa sạch cả 13 thành viên đang học.
   - `20:09:18` (`13:09:18Z`): Khi Admin bấm liên kết lại phòng qua `POST /link-class`, API chỉ đọc `/meetings/96545837709` mà chưa gọi `GET /metrics/meetings/96545837709/participants?type=live` để khôi phục danh sách đang ngồi trong phòng.
2. **Rủi ro phụ liên quan (`join_before_host: true`):**
   - Mọi phòng Zoom của LAK đều bật `join_before_host: true`. Khi học viên vào phòng trước Host 5–10 phút, thời điểm Host mở phòng làm Zoom bắn `meeting.started` sau các gói `participant_joined` của học viên, cũng gây hiện tượng xóa trắng tương tự nếu không bảo toàn/đối chiếu Metrics API.

---

## 2. Thiết Kế Giải Pháp Đúng Kiến Trúc 5 Lớp (`Rule 01` & `Rule 02`)

### 2.1. Backend Cloud Functions (`zoom-sync-service` — `lakZoomWebhook` & `lakZoomApi`)
1. **`ZoomOAuthClient.fetchLiveMeetingParticipants(meetingId)` (`src/clients/zoomOAuthClient.ts`):**
   - Gọi `GET /meetings/{cleanId}` kết hợp `GET /metrics/meetings/{cleanId}/participants?type=live&page_size=100`.
   - Lọc chính xác những thành viên đang còn trong phòng (`!p.leave_time && String(p.status || '').toLowerCase() !== 'left'`), khử trùng lặp theo `participant_uuid || user_id || user_name` (nếu học viên rớt mạng vào lại, dòng cũ có `leave_time` bị loại, dòng mới chưa có `leave_time` được giữ).
   - Trả về `{ isLiveOnZoom, currentMeetingUuid, startedAt, activeParticipants, liveParticipantCount }`.
2. **`handleIncomingZoomWebhookEvent` (`src/services/zoomRealtimeEventService.ts`):**
   - Tại nhánh `eventType === 'meeting.started'`:
     - Nếu `obj.uuid && prevLive.currentMeetingUuid === obj.uuid && prevLive.isLiveOnZoom` (gói retry đến trễ của cùng phiên đang mở) **HOẶC** phòng đang có người vào trước giờ Host (`join_before_host`): **TUYỆT ĐỐI KHÔNG XÓA TRẮNG** `prevLive.activeParticipants` và `prevLive.recentLeaves`.
     - Tự động gọi `reconcileLiveParticipantsFromZoomApi(zoomMeetingId, prevLive, obj.uuid)` để hợp nhất (merge) danh sách người đang trong phòng từ Zoom Live Metrics API + danh sách hiện có, đảm bảo không mất bất kỳ ai.
   - Bổ sung hàm dùng chung `syncLiveParticipantsForClasses(targets, filterClassId?)` phục vụ cả `/link-class` và endpoint làm mới chủ động.
3. **Endpoints trên `lakZoomApi` (`src/index.ts`):**
   - **`POST /link-class`:** Ngay sau khi lưu `zoomConfig`, tự động gọi đồng bộ Live Participants cho `classId` vừa nối (nếu phòng Zoom đang mở giữa giờ thì lên danh sách người online ngay lập tức).
   - **`POST /sync-live-participants`:** Cho phép đồng bộ tức thì 1 lớp (`{ classId }`) hoặc toàn bộ các lớp đã nối Zoom (`{}`), trả về tổng số người đang online thực tế từ Zoom Cloud.

### 2.2. Frontend LAK Education ERP (`src/modules/zoom-sync` & `src/shared/components`)
1. **`ZoomLiveMonitorModuleService.syncLiveParticipants({ classId, targetEnv, actorId, actorRole })`:** Gọi `POST /sync-live-participants`.
2. **`useZoomSyncController.js` & `ZoomLiveMonitorPanel.jsx` (`/zoom-sync?tab=live`):**
   - Bổ sung nút **`🔄 Đồng Bộ Người Đang Online` / `🔄 Sync Live Participants`** ở đầu bảng Giám sát Live (và nút làm mới nhanh trên từng thẻ lớp đang mở) để Giáo vụ / Giám đốc / Admin có thể đối soát trực tiếp với Zoom Cloud bất cứ lúc nào chỉ với 1 chạm (`0ms` cập nhật qua Firestore `onSnapshot`).
3. **`ClassroomZoomLinkTab.jsx` (`/classroom/:classId?tab=zoom-link`):**
   - Hiển thị khung trạng thái Live hiện tại của phòng ngay trong Tab Liên Kết Zoom kèm nút **`🔄 Làm mới danh sách đang online` / `🔄 Refresh Live Roster`** (`data-testid="btn-refresh-zoom-live-participants"`).

---

## 3. Ma Trận Kiểm Thử 5 Trục Thực Tế (`5-Axis Real Test Matrix`)

| Trục | Nội Dung Kiểm Thử | Tiêu Chuẩn PASS |
| :--- | :--- | :--- |
| **1. Unit & Webhook Retry Logic** | Giả lập chuỗi sự kiện: `participant_joined` (3 học viên) $\rightarrow$ gói retry `meeting.started` đến muộn cùng `uuid` $\rightarrow$ kiểm tra khử trùng lặp khi học viên thoát ra vào lại (`leave_time` vs `in_meeting`). | `activeParticipants` giữ nguyên đủ 100% người đang học, không bị reset về `0`; phiên mới khác `uuid` mới làm sạch phiên cũ. |
| **2. Live API & Cross-Origin** | Gọi thật `POST /sync-live-participants` trên `lakZoomApi` cho `LH002` (`96545837709`) từ cả `dev.lakeducation.edu.vn` và `bk.lakeducation.edu.vn`. | HTTP `200 OK`, khớp số người thực tế trên Zoom Live Metrics API. |
| **3. Phân Quyền 7 Roles RBAC** | Kiểm tra `ZoomRoomLiveSection` và `/classroom/LH002`: Giáo vụ/GV/Admin thấy danh sách tên trong phòng; Học viên (`student`) **chỉ thấy nhãn phòng đang mở**, ẩn 100% tên bạn học & log rời sớm (PII Guard). | `0%` rò rỉ danh sách tên Zoom sang tài khoản Học viên. |
| **4. Thiết Bị Kép Responsive** | Kiểm tra `/zoom-sync?tab=live` & `/classroom/LH002?tab=zoom-link` trên Desktop (`1366×850`) và Mobile (`390×844`). | `Zero Overflow-X` (`scrollWidth <= innerWidth`), nút bấm cao $\ge 36\text{–}40\text{px}$ song ngữ VI/EN. |
| **5. Zero-Residue Teardown** | Mọi test giả lập chỉ chạy trên tài liệu tạm hoặc đọc đối soát an toàn, dọn sạch 100% trong `finally`. | `0%` dữ liệu test tồn đọng trên DEV & PROD. |
