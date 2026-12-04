# GEMINI.md - KỶ LUẬT VẬN HÀNH & BẢO MẬT HỆ THỐNG LAK EDUCATION

## 🏛️ BỘ QUY TRÌNH HỘI CHẨN 3 BỘ PHẬN: BA - DEV - QC/AUDIT (MANDATORY TRI-PARTY GATEWAY)

> **Kỷ Luật Tối Thượng Của Hệ Thống (Chỉ Đạo Bất Biến Từ Sếp Bảo):**  
> 1. Mỗi chức năng mới (Function) và mỗi lỗi phát sinh (Bug) **BẮT BUỘC PHẢI GEN TÀI LIỆU ĐẶC TẢ BA & MA TRẬN TEST CASE THỰC TẾ** (`docs/specs/<feature_or_bug_id>.spec.md`) trước khi đụng vào code.  
> 2. **CẤM KIỂM THỬ HỜI HỢT / TEST GIẢ ĐỊNH:** Bắt buộc test kéo thả file nhị phân thật (`.mp4`, `.pdf`, `.xlsx` dung lượng thật), quét toàn bộ họ domain (`bk.lakeducation.edu.vn`, `dev.lakeducation.edu.vn`, `localhost`), cấm chỉ test nhập text/dán link URL.  
> 3. **AGENT TRỰC CHỜ TÍCH HỢP TEST CASE & CỔNG KHÓA CHỐT DEPLOY (`qc-test-integrator` — MANDATORY CUMULATIVE GATE):**  
>    - Ngay sau khi hoàn thành bất kỳ **(a) Chức năng mới (`NEW_FEATURE`)**, **(b) Phản hồi khách hàng (`USER_FEEDBACK`)**, hoặc **(c) Sửa lỗi (`BUG_FIX`)**, BẮT BUỘC bàn giao cho Agent **`qc-test-integrator`** (xem [`.agents/skills/qc-test-integrator/SKILL.md`](file:///Volumes/DATA/projects/ThiEducation/.agents/skills/qc-test-integrator/SKILL.md)) để:
>      1) Ghi nhận Test Case vào [`docs/quality/master_test_registry.json`](file:///Volumes/DATA/projects/ThiEducation/docs/quality/master_test_registry.json) & File Test Case Chung [`docs/quality/MASTER_DEPLOY_TEST_CASES.md`](file:///Volumes/DATA/projects/ThiEducation/docs/quality/MASTER_DEPLOY_TEST_CASES.md) qua `node scripts/register_test_case.mjs`.
>      2) Viết code kiểm thử tích hợp thực tế vào [`scripts/qc_master_pre_post_deploy_suite.py`](file:///Volumes/DATA/projects/ThiEducation/scripts/qc_master_pre_post_deploy_suite.py).
>      3) Chạy `npm run test:deploy-gate` (`scripts/run_master_deploy_gate.mjs`) đạt 100% PASS và đóng dấu SHA-256 mã nguồn `src/` vào `docs/quality/.deploy_gate_stamp.json`.
>    - Khi thực hiện lệnh Deploy, hệ thống bắt buộc chạy qua File Test Case Chung 1 lần nữa (`package.json` + `.agents/hooks.json` chặn cứng `firebase deploy` nếu `src/` thay đổi mà chưa PASS cổng kiểm thử chung).  
> 4. **NGAY SAU KHI DEPLOY:** Bắt buộc chạy kiểm thử Playwright E2E thực tế trên **CẢ HAI MÔI TRƯỜNG DEV VÀ PROD** (`python3 scripts/qc_master_pre_post_deploy_suite.py --base-url ...`) và **XÓA SẠCH 100% DỮ LIỆU TEST (Zero Test-Data Residue Teardown)** ngay sau khi hoàn tất.  
> 5. **CẤM BÁO CÁO "ĐÃ XONG" NẾU THIẾU BẰNG CHỨNG:** Tuyệt đối cấm báo cáo hoàn thành nếu chưa có Biên Bản Nghiệm Thu Kép đính kèm ảnh chụp màn hình chứng minh từ cả DEV và PROD.
> 6. **QUY TRÌNH CHUẨN 7 CỔNG CHO MỌI AGENT (`lak-dev-lifecycle`):** Trước khi bắt tay vào bất kỳ `NEW_FEATURE`, `BUG_FIX` hoặc `USER_FEEDBACK` nào, Agent bắt buộc đọc [`.agents/skills/lak-dev-lifecycle/SKILL.md`](file:///Volumes/DATA/projects/ThiEducation/.agents/skills/lak-dev-lifecycle/SKILL.md) và [`.agents/rules/08_feature_bug_feedback_lifecycle.md`](file:///Volumes/DATA/projects/ThiEducation/.agents/rules/08_feature_bug_feedback_lifecycle.md) (BA Spec $\rightarrow$ Cấu trúc 5 lớp Rule 01 $\rightarrow$ 7-Role RBAC & Firestore Rules $\rightarrow$ UI VI/EN & Giờ Mỹ 12h $\rightarrow$ Test nhị phân thật & Impact E2E $\rightarrow$ `qc-test-integrator` & `npm run test:deploy-gate` $\rightarrow$ Biên bản nghiệm thu).

---

### MA TRẬN KIỂM THỬ 5 TRỤC THỰC TẾ (5-AXIS REAL TEST MATRIX)
1. **Trục 1 — Nhị Phân & Tệp Thật (Binary Payload Axis):** Test tải tệp `.mp4`/`.pdf` thật, đo tiến trình `0% -> 100%`.
2. **Trục 2 — Mạng, CORS & Domain Topology (Network Axis):** Đảm bảo backend whitelist và client request khớp toàn bộ domain: `*.lakeducation.edu.vn`, `*.web.app`, `localhost`. Khi gọi Google Drive API, bắt buộc truyền header `Origin` để Google Drive trả về CORS cho client upload nhị phân.
3. **Trục 3 — Phân Quyền 6 Roles RBAC (Role Scoping Axis):** Kiểm tra tính cô lập dữ liệu (Học viên chỉ thấy lớp mình, GV bản xứ ẩn 100% học phí và link Zalo).

4. **Trục 4 — Thiết Bị Kép Responsive (Desktop & Mobile-First Axis):** Assert `Zero Overflow-X` trên cả 1366px và 390px, touch target >= 40px.
   - **Kỷ luật Playwright DOMContentLoaded:** Trên các ứng dụng có kết nối Firebase Realtime / WebSockets, TUYỆT ĐỐI CẤM dùng `wait_until='networkidle'` (gây treo timeout 40s). Bắt buộc 100% sử dụng `wait_until='domcontentloaded'` kết hợp `wait_for_timeout(...)` hoặc `wait_for_selector(...)`.
5. **Trục 5 — Dọn Rác 100% (Zero Residue Teardown):** Khối `finally` tự động xóa tệp test trên Drive và document test trên Firestore.

---

### 📚 QUY CHUẨN CẤU HÌNH LỚP HỌC ĐỘNG & TỰ CHỦ NHẬP TIẾN ĐỘ GIÁO ÁN
1. **Số Buổi Học Động (Default 12 Sessions x 2h):** Khi tạo/sửa Lớp học, `totalSessions` được nhập tự do, mặc định 12 buổi, mỗi buổi 2 giờ (`19:00 - 21:00`).
2. **Bỏ Áp Đặt Công Thức Máy Móc:** Dropdown Classroom chỉ hiển thị `Session X • DD/MM/YYYY: [Lesson Title]` (hoặc `[Unplanned]`), bỏ 100% chuỗi ép cứng `— Unit 1 Week 1 · Lesson 1`.
3. **Tự Chủ Giáo Án:** Form soạn giáo án để trống `unitWeek` và `lessonTitle` cho Giáo viên / Giáo vụ tự nhập theo tiến độ thực tế bài giảng của lớp.
4. **Cảnh Báo 24H:** Duy trì cảnh báo tự động trước 24h đối với ca dạy chưa hoàn thành giáo án (`Unplanned`).

5. **Đánh Giá 4 Kỹ Năng ELA & Tính Điểm Tự Động:** Trong bảng đánh giá buổi học và thẻ học viên, phân tách rõ Listening, Speaking, Reading, Writing (1-5 ⭐); tự động tính `stars = Math.round((L+S+R+W)/4)` và đồng bộ khi chọn nút nhanh.
6. **Bảo Toàn Trạng Thái Điểm Danh Buổi Cũ:** Không phụ thuộc state realtime của hôm nay; kiểm tra `item.presence || item.attendanceStatus || (item.stars || item.comment ? 'ONLINE' : undefined)` tránh rơi về `Unmarked`.
7. **Link Nhúng Video Google Drive > 100MB:** Chuẩn hóa 100% sang `https://drive.google.com/file/d/{fileId}/preview` chống cảnh báo virus scan.
8. **Cô Lập Video Lớp Học Riêng:** Lọc bỏ 100% `isSessionRecording: true` khỏi kho học liệu chung `/learning-materials`.

---

### 🎮 QUY CHUẨN QUÉT IXL CHẠY NGẦM, SỔ CÁI 5 TRẠNG THÁI, TRÌNH PHÁT ĐA PHÂN CẢNH & LƯU TRỮ DI ĐỘNG (`LakExerciseHub v3.0`)
1. **Cách Ly Profile Chrome IXL (`1-to-1 Isolation`):** Sử dụng độc quyền `/Users/baopqmac/.ixl_chrome_profile` (`CDP 9234`, `storage_state`: `/Users/baopqmac/.ixl_chrome_profile/ixl_storage_state.json`, thông tin đăng nhập lưu cục bộ tại `/Volumes/DATA/projects/ThiEducation/access.local.md`, mặc định chạy ngầm `--headless=new`).
2. **Sổ Cái 5 Trạng Thái Trung Thực (`data/pipeline/ixl_master_pipeline_ledger.json`):** Mọi kỹ năng và game từ `Pre-K → Grade 12` bắt buộc theo dõi qua 5 mốc: `01_UNSCANNED` $\rightarrow$ `02_SCANNED_SPEC` $\rightarrow$ `03_GENERATED_ON_HUB` $\rightarrow$ `04_AUDITED_VERIFIED` $\rightarrow$ `05_PUBLISHED_LIVE`. **CẤM TUYỆT ĐỐI** đóng dấu `04_AUDITED_VERIFIED` nếu chưa có hồ sơ bằng chứng đối chiếu trực tiếp từ phiên IXL chạy ngầm (`data/pipeline/evidence/<lakSkillId>.json`) và vượt qua kiểm thử Playwright E2E 5 trục (`scripts/ixl-pipeline/audit_with_ixl_evidence.py`).
3. **Kiến Trúc 2 Trình Phát Tách Biệt Chuẩn IXL (`Zero Google-Form Quiz List`):**
   - **Game tương tác (`activityKind === 'GAME'` $\rightarrow$ `MultiSceneGamePlayer`):** Bắt buộc vận hành qua **5 phân cảnh State-Machine thật** (`SPLASH` $\rightarrow$ `TUTORIAL` $\rightarrow$ `ACTIVE_STAGE` có 3 tim `❤️❤️❤️`, đồng hồ, vật thể sân khấu tương tác thuộc 8 họ game IXL/ABCya $\rightarrow$ `BONUS_MINIGAME` 30s $\rightarrow$ `TROPHY_RESULT`). Tuyệt đối cấm hiển thị game dưới dạng danh sách câu hỏi trắc nghiệm xếp dọc.
   - **Bài luyện kỹ năng (`activityKind === 'PRACTICE'` $\rightarrow$ `SkillPracticeStepper`):** Bắt buộc hiển thị **1 câu hỏi / màn hình (`1-Question-per-Screen`)**, có thẻ `Learn with an example` đầu bài, nút `Submit` xanh lá ngay dưới câu hỏi chấm qua `POST /practice-bridge/attempts/check-item` (0% lộ đáp án các câu chưa làm), cột `SmartScore (0 → 100)` nhảy tức thì và màn hình giải thích `Sorry, incorrect... / Remember / [Got it]` bắt buộc khi làm sai.
4. **Lưu Trữ Di Động Trên Google Drive (`07_LAK_EXERCISE_HUB_VAULT`):** Câu hỏi trong `activities_public` chỉ lưu đường dẫn tương đối (`logicalPath`), tuyệt đối không lưu cứng `driveFileId` hay URL `drive.google.com` để sẵn sàng chuyển Hosting trong 30 giây qua `VITE_MEDIA_STATIC_ORIGIN`.

---

### 💰 QUY CHUẨN BẢNG LƯƠNG GIÁO VIÊN NHÓM THEO GV & THƯỞNG CHUYÊN CẦN / TRỪ THEO TỪNG LỚP (`/contracts-payroll`)
1. **Dòng Cha Nhóm Theo Giáo Viên:** Gom gọn 1 Giáo viên = 1 dòng tổng hợp, luôn hiển thị trực tiếp các lớp giáo viên đang phụ trách (`Đang dạy: LH002, LH004...`) ngay cả khi đang thu gọn.
2. **Sổ Xuống Từng Hàng Theo Lớp (1 Lớp = 1 Hàng Riêng):** Giáo viên có bao nhiêu lớp đang dạy thì khi sổ xuống bắt buộc thể hiện bấy nhiêu hàng lớp học riêng biệt (Số buổi × Đơn giá, Thưởng chuyên cần lớp `+`, Khấu trừ theo lớp `-`, Thành tiền lớp và nút `[Thưởng / Trừ]` gắn đúng mã lớp `classId` vào `adjustmentSlips` & `auditLogs`).


