# INFRA-20261208-01 — Khôi Phục `https://erp.lakeducation.edu.vn` Qua Project Firebase Hosting Độc Lập (`lakeducation-portal`) & Đóng Băng 100% `bk.lakeducation.edu.vn`

## 1. Phân Loại & Bối Cảnh Nghiệp Vụ
- **Mã Task:** `INFRA-20261208-01` (`BUG_FIX` / `INFRASTRUCTURE_RECOVERY`)
- **Nguyên nhân gốc (`Root-Cause`):** Dịch vụ Firebase Hosting CDN trên project gốc `lakeducation` (`36575839783`) bị Google khóa ở cấp Project (`HTTP 404 Site Not Found` trên cả `lakeducation.web.app`, `lakeducation-erp-portal.web.app` và `erp.lakeducation.edu.vn`), trong khi 3 dịch vụ lõi trên `lakeducation` gồm Cloud Firestore (`lakeducationdb`), Firebase Authentication (`/__/auth/handler` `HTTP 200`) và Cloud Storage vẫn `100% HEALTHY`.
- **Giải pháp Phương Án A (Đã được Sếp Bảo phê duyệt):**
  1. Khởi tạo Project Firebase Hosting độc lập mới **`lakeducation-portal`** trên tài khoản `vnthietbigarage@gmail.com` với 2 Hosting sites:
     - `lakeducation-portal` (target `landing` -> `dist/landing`)
     - `lakeducation-erp` (target `erp` -> `dist/erp`)
  2. Khóa cứng chống hiểu lầm Phishing ngay từ bản deploy đầu tiên: mọi truy cập từ `lakeducation-erp.web.app` / `lakeducation-erp.firebaseapp.com` redirect `0ms` về `https://erp.lakeducation.edu.vn`, kèm `<meta name="robots" content="noindex, nofollow" />` và `X-Robots-Tag: noindex, nofollow`.
  3. Nối thêm (`append`) `lakeducation-portal.web.app`, `lakeducation-portal.firebaseapp.com`, `lakeducation-erp.web.app`, `lakeducation-erp.firebaseapp.com` vào `authorizedDomains` của Firebase Auth trên project `lakeducation` (bảo toàn 100% 15 domain cũ, trong đó có `erp.lakeducation.edu.vn` và `bk.lakeducation.edu.vn`).
  4. **Đóng băng tuyệt đối `https://bk.lakeducation.edu.vn` (`lakeducation-backup`):** Không chạy bất kỳ lệnh cấu hình, DNS hay deploy nào lên `lakeducation-backup` trong suốt quá trình cắt chuyển.
  5. Gỡ custom domain `erp.lakeducation.edu.vn` khỏi site cũ `lakeducation/sites/lakeducation-erp-portal`, đăng ký vào site mới `lakeducation-portal/sites/lakeducation-erp`, cập nhật bản ghi DNS riêng của `erp` trên Cloudflare (`CDP 9236` — `DNS Only` đám mây xám) và chờ kích hoạt SSL `CERT_ACTIVE` + `HOST_ACTIVE`.

## 2. Đánh Giá Tác Động 4 Chiều (`Rule 02` — Impact & Chesterton's Fence Guard)
1. **Tệp thay đổi (Phạm vi hẹp — chỉ cấu hình định tuyến tên miền & Multi-Hosting):**
   - `.firebaserc`: Đổi alias `"prod"` sang `"lakeducation-portal"` (targets: `landing` -> `lakeducation-portal`, `erp` -> `lakeducation-erp`), giữ `"prod-core": "lakeducation"` cho tham chiếu DB/Rules gốc.
   - `src/core/config/siteConfig.js`, `src/main.erp.jsx`, `vite.erp.config.js`, `vite.landing.config.js`: Bổ sung `lakeducation-erp.web.app` / `lakeducation-erp.firebaseapp.com` và `lakeducation-portal.web.app` / `lakeducation-portal.firebaseapp.com` vào `isProductionErpDomain()`, `isProductionLandingDomain()` và `enforceCanonicalDomain()` (giữ lại cả domain cũ `lakeducation-erp-portal.*` để tương thích ngược 100%).
   - `scripts/verify_deployment_safety.mjs` & `scripts/pre_deploy_hook_guard.mjs`: Cập nhật kiểm toán Multi-Hosting khớp `prod -> lakeducation-portal` trong khi vẫn khóa cứng mọi lệnh đẩy `firestore:rules` lên `lakeducation` (`prod-core` / `default`).
   - `AGENTS.md`: Cập nhật dòng Firebase Project Hosting tầng 1 (`lakeducation-portal` Hosting + `lakeducation` DB/Auth thật).
2. **Bảo toàn 100% chức năng hiện hữu (`Zero Regression`):**
   - Không chạm bất kỳ module nghiệp vụ nào trong `src/modules/*`, không chạm `firestore.rules`, không chạm `bk.lakeducation.edu.vn` (`lakeducation-backup`).

## 3. Ma Trận Kiểm Thử 5 Trục Thực Tế (5-Axis Real Test Matrix)
1. **Trục 1 — Nhị Phân & Bundle Thật:** Build thật cả 3 gói `dist`, `dist/landing`, `dist/erp`; kiểm tra tệp HTML/JS sinh ra chứa script inline redirect `0ms` chống Phishing cho cả `lakeducation-erp.web.app` và `lakeducation-erp-portal.web.app`.
2. **Trục 2 — Mạng, DNS, SSL & Domain Topology:**
   - Xác minh `verify_deployment_safety.mjs` đạt `100% PASS` cho toàn bộ 12 kịch bản tên miền (Localhost/Dev -> `lakeducation-dev`; `erp.lakeducation.edu.vn` / `lakeducation-erp.web.app` / `bk.lakeducation.edu.vn` -> `lakeducation` `lakeducationdb`).
   - Xác minh `https://erp.lakeducation.edu.vn/login` trả về `HTTP 200`, chứng chỉ SSL hợp lệ, và `https://lakeducation-erp.web.app/login` redirect `0ms` về `https://erp.lakeducation.edu.vn/login`.
   - Xác minh `https://bk.lakeducation.edu.vn/login` giữ nguyên `HTTP 200` không gián đoạn trong và sau khi cắt chuyển.
3. **Trục 3 — Phân Quyền 7 Roles RBAC & Firebase Auth:**
   - Xác minh `authorizedDomains` của project `lakeducation` giữ đủ 15 domain cũ + 4 domain mới của `lakeducation-portal`.
   - Kiểm thử đủ `7 Roles` trên `https://dev.lakeducation.edu.vn` và kiểm thử giao diện đăng nhập 2 Tab (`LAK Account` + `Google Workspace`) kết nối `lakeducationdb` trên `https://erp.lakeducation.edu.vn` (0 thao tác ghi dữ liệu test vào DB thật).
4. **Trục 4 — Thiết Bị Kép Responsive (`1366px` & `390px`):**
   - Assert `Zero Overflow-X` (`scrollWidth <= innerWidth`), `0` lỗi Console/PageError, hiển thị đúng version chân trang và Schema.org `EducationalOrganization` trên cả Desktop `1366×860` và Mobile `390×844`.
5. **Trục 5 — Dọn Rác 100% (`Zero Residue Teardown`):**
   - Toàn bộ dữ liệu kiểm thử trên `lakeducation-dev` được xóa sạch `100%`; `0` byte ghi vào `lakeducationdb` Production.
