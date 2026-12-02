# BA SPECIFICATION: CHUYỂN ĐỔI AN TOÀN 2 PHA `firestore.rules` 7 ROLES TRÊN PRODUCTION (`lakeducation`)

- **Mã Đặc Tả:** `SPEC_PROD_FIRESTORE_RULES_2PHASE_CUTOVER`
- **Phân Loại:** `INFRA_SECURITY` / `NEW_FEATURE`
- **Ngày Lập:** `02/12/2026`
- **Phạm Vi Ảnh Hưởng:**
  - `firestore.prod.stage2a.rules`, `firestore.prod.stage2b.rules`, `docs/security/prod_firestore_rules_original.rules`
  - `scripts/restore_firestore_rules.mjs`, `scripts/pre_deploy_hook_guard.mjs`, `scripts/migrations/backfill_prod_auth_profiles.mjs`
  - `zoom-sync-service/src/` (nâng cấp từ Web Client SDK sang Firebase Admin SDK)
  - `../hosting-store/functions/src/controllers/devAuthBridgeController.ts` (Rate-limiting + Lockout + Bcrypt Self-Healing)
  - `src/core/components/SessionTokenUpgradeModal.jsx`, `src/core/context/AuthContext.jsx`, `src/modules/dashboard/components/AdminAuthCoverageCard.jsx`

---

## 1. Mục Tiêu Nghiệp Vụ & Ràng Buộc Bất Biến
1. **Không Đổi Mật Khẩu Người Dùng Thật:** Tuyệt đối không ghi đè mật khẩu của bất kỳ tài khoản nào trong `14` tài khoản Firebase Auth sẵn có và `71` hồ sơ `users` trên Production (`lakeducation`).
2. **Không Văng Khỏi Màn Hình Đang Làm Việc (Phương án A):** Các trình duyệt giữ phiên cũ (`lak_authenticated_user_id` nhưng chưa có `auth.currentUser`) hiển thị hộp xác thực mật khẩu ngay tại chỗ (`SessionTokenUpgradeModal`), giữ nguyên URL, DOM và mọi bản nháp đang gõ.
3. **Không Làm Gãy Dịch Vụ Ngầm (`zoom-sync-service`):** Chuyển toàn bộ kết nối Firestore của `zoom-sync-service` sang `firebase-admin` để hoạt động độc lập với client rules.
4. **Cổng Chặn An Toàn & Rollback 1 Lệnh (`< 60s`):**
   - Chặn cứng lệnh `firebase deploy --only firestore:rules --project prod` trong `pre_deploy_hook_guard.mjs` nếu chưa mở chốt cắt chuyển Phase 2.
   - Hỗ trợ khôi phục 1 lệnh `node scripts/restore_firestore_rules.mjs --project prod` về ruleset gốc `ebac6c2c-de50-4446-8b78-dab69e1991a0`.

---

## 2. Ma Trận Kiểm Thử Thực Tế 5 Trục (5-Axis Real Test Matrix)

| Trục | Kịch Bản Kiểm Thử Thực Tế | Tiêu Chí Đạt (Expected) |
| :--- | :--- | :--- |
| **Trục 1 — Dữ Liệu Thật & Backup** | Sao lưu toàn bộ 21 collections + subcollections của `lakeducationdb` (PROD) trước Phase 1; nạp cấu trúc 71 hồ sơ thật vào Emulator | Snapshot JSON đầy đủ, kiểm chứng `0` thay đổi mật khẩu trên PROD |
| **Trục 2 — Mạng, Auth & Rate-Limit** | Gọi `/auth/login` sai mật khẩu liên tiếp > ngưỡng cho phép; đăng nhập đúng mật khẩu bằng Plaintext vs Bcrypt | Chặn `429 Too Many Requests` khi vượt ngưỡng; tự nâng cấp hash Bcrypt mà không đổi mật khẩu gốc |
| **Trục 3 — Phân Quyền 7 Roles (`Stage 2a` & `Stage 2b`)** | Mô phỏng cả 7 vai trò (`admin`, `director`, `academic`, `teacher`, `lesson_planner`, `accountant`, `student`) + khách ẩn danh + user bị khóa trên Emulator với `stage2a` & `stage2b` | `Stage 2a` chặn 100% ẩn danh; `Stage 2b` cô lập chính xác lương/hợp đồng/học phí/PII cho đủ 7 vai trò |
| **Trục 4 — Thiết Bị Kép Responsive (`1366px` & `390px`)** | Kiểm tra `SessionTokenUpgradeModal` và `AdminAuthCoverageCard` trên Desktop `1366×850` và Mobile `390×844` (VI & EN) | `Zero Overflow-X`, giữ nguyên nội dung form bên dưới sau khi xác thực xong, dịch 100% EN |
| **Trục 5 — Bền Vững, Rollback & Dọn Rác (`Zero Residue`)** | Diễn tập đổi ruleset & rollback 1 lệnh trên DEV; chạy `backfill_prod_auth_profiles.mjs --dry-run` rồi `--apply`; dọn sạch dữ liệu test | `31/31` active users trên PROD có `uid` + `security_profiles`, `0` mismatch, `remainingTestDocs === 0` |
