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
5. **Kỷ Luật Kiểm Toán Thị Giác `Mid-Interaction` 16/16 Engine & Chống Mù Thị Giác Robot (`scripts/ixl-pipeline/qc_audit_all_16_engines_ux.py`):**
   - **Cấm chỉ chấm điểm ngầm (`Zero DOM-Only Blindness`):** Kịch bản Playwright tuyệt đối không được chỉ click theo `data-testid` rồi chờ `SmartScore` nhảy. Bắt buộc `assert` trực tiếp `getComputedStyle` (`backgroundColor`, `borderColor`), huy hiệu trạng thái (`data-pair-slot`, `data-active-selected`) và chụp + soi trực tiếp **16 ảnh ở trạng thái đang thao tác giữa chừng (`Mid-Interaction`)** của đủ **8 Practice Engines + 8 Game Families**.
   - **Tương tác 2 chiều & Hoán đổi 1-đối-1 chuẩn trẻ em (`Kid-First Bi-Directional UX`):** Các dạng ghép cặp (`PAIR_MATCHING`, `GRIDDLE_FLIP_MATCH`) bắt buộc hỗ trợ bấm chọn **cả 2 chiều (`Trái ↔ Phải`) + kéo-thả**, hoán đổi 1-đối-1 chống nối trùng, tô 4–6 màu cặp riêng biệt kèm huy hiệu `①..④` đối xứng 2 cột + đường nối SVG Bézier và phóng lớn thẻ hình Emoji `34px`. `SORT_BUCKETS` phải di chuyển thẻ đã xếp vào hẳn trong Giỏ kèm nút `✕` gỡ nhanh; `TYPED_RESPONSE` bắt buộc tắt `autoCapitalize="off" autoCorrect="off" spellCheck={false}`.
   - **Chặn tuyệt đối lộ Markdown thô (`Zero Raw Markdown Leak`) & Chống đè Banner DEV:** Mọi văn bản đề bài, thẻ đáp án, ví dụ mẫu, giải thích câu sai và sân khấu game bắt buộc đi qua `<RichInlineText>` (và `stripInlineMarkdown` cho giọng đọc TTS); quét DOM còn sót bất kỳ dấu `**` hoặc `` ` `` nào lập tức đánh `FAIL`. Trên ERP DEV/Localhost, mọi `.ant-drawer-content-wrapper` bắt buộc nằm dưới `.lak-local-development-banner` (`top: 26px`) để không bao giờ che nút đóng `×`.
6. **Bắt Buộc Test Full Quy Trình Khép Kín Đủ `7 Roles` Khi Kiểm Thử Bài Tập & Game (`Full 7-Role Closed-Loop Exercise E2E`):**
   - Cấm tuyệt đối chỉ test lẻ `Preview` hoặc chỉ test 1–2 vai trò. Bắt buộc chạy Playwright xuyên suốt luồng dữ liệu thật trên Desktop `1366px` & Mobile `390px`:
     1) **Giảng viên lớp dạy (`teacher` — VD `GV830`):** Tạo/chọn đề $\rightarrow$ `Preview` $\rightarrow$ **Giao bài (`Assign`)** đúng lớp phụ trách (ẩn 100% Học phí/SĐT/Zalo).
     2) **Học viên trong lớp (`student` — VD `HV311`):** Mở bài từ cả `/english-exercises` & `/dashboard` $\rightarrow$ làm từng câu (thử 2 chiều, **cố tình làm sai $\ge 1$ câu** kiểm tra giảng bài & làm bù) $\rightarrow$ **Nộp bài nhận Cúp kết quả** & khóa `1/1` lượt tức thì (`0ms`).
     3) **Giảng viên chấm bài (`Same-Context Switch` sang `?sso_uid=<teacher>&tab=submissions`):** Đổi phiên ngay trên cùng trình duyệt (không kẹt `0` dòng khi đổi JWT/cold-start) $\rightarrow$ thấy ngay `Auto Score`, mở **`Review`** chấm điểm / ghi **`Feedback`** và lưu.
     4) **Giáo vụ (`academic` — `ACA404`) & Giám đốc / IT Admin (`director` `DIR505` / `admin` `ADM001`):** Giám sát, đối soát toàn diện kho đề, điểm số và nhận xét bài nộp của mọi lớp & mọi giảng viên toàn trường.
     5) **Cô lập chéo & Chặn `403` đúng Ma trận `7 Roles`:** Giảng viên lớp khác (`GV952`) & Học viên lớp khác (`HV151`) không thấy bài lớp này; Chuyên viên giáo án (`LP001`) & Kế toán (`ACC330`) bị chặn `403` tại `/english-exercises` (`LP001` giữ nguyên bài tập GV khi lưu giáo án).
     6) **Dọn rác `100%` (`finally:`):** Xóa sạch đề test, phân công test và lượt làm test trên cả ERP & Hub.

---

### 💰 QUY CHUẨN BẢNG LƯƠNG GIÁO VIÊN NHÓM THEO GV & THƯỞNG CHUYÊN CẦN / TRỪ THEO TỪNG LỚP (`/contracts-payroll`)
1. **Dòng Cha Nhóm Theo Giáo Viên:** Gom gọn 1 Giáo viên = 1 dòng tổng hợp, luôn hiển thị trực tiếp các lớp giáo viên đang phụ trách (`Đang dạy: LH002, LH004...`) ngay cả khi đang thu gọn.
2. **Sổ Xuống Từng Hàng Theo Lớp (1 Lớp = 1 Hàng Riêng):** Giáo viên có bao nhiêu lớp đang dạy thì khi sổ xuống bắt buộc thể hiện bấy nhiêu hàng lớp học riêng biệt (Số buổi × Đơn giá, Thưởng chuyên cần lớp `+`, Khấu trừ theo lớp `-`, Thành tiền lớp và nút `[Thưởng / Trừ]` gắn đúng mã lớp `classId` vào `adjustmentSlips` & `auditLogs`).

---

### 💳 QUY CHUẨN TÍNH NỢ HỌC PHÍ HỌC VIÊN ĐẦU LỚP HỌC & ĐẦU HÀNG THÁNG (`/tuition-fees`)
1. **Mốc Phát Sinh Nợ Bất Biến (`Đầu Lớp Học` + `Ngày 01 Đầu Hàng Tháng`):**
   - Kỳ tháng khai giảng lớp (`month === startDate.ym`): Tính phát sinh nợ ngay từ **ngày Đầu lớp học (`startDate`)**.
   - Các tháng dương lịch tiếp theo khi lớp còn hoạt động (`month > startDate.ym`): Tự động tính phát sinh nợ mới vào **ngày `01` Đầu hàng tháng (`YYYY-MM-01`)**.
2. **Cộng Dồn Lũy Kế Tự Động & Khóa `0 đ` Kỳ Chưa Tới Hạn:**
   - Tự động cộng dồn mọi kỳ nợ đã tới hạn (từ tháng đầu lớp học đến ngày `01` đầu tháng hiện tại) vào `priorUnpaidDebt` & `totalOutstandingDebt` kể cả khi chưa tạo bản ghi Firestore.
   - Các tháng trước ngày mở lớp (`month < startDate.ym`) hoặc các tháng tương lai chưa tới ngày `01` đầu tháng (`now < YYYY-MM-01`) bắt buộc bằng **`0 đ` (`NOT_DUE_YET`)**.
3. **Phân Quyền Thu Phí & Bảo Mật:** Giáo vụ (`academic`), Giám đốc (`director`), Admin (`admin`) điều chỉnh học phí (`+/-`), quản lý/duyệt Top-Up (`IXL` / Học liệu), cài VietQR và tick `Đã đóng` / `Đóng 1 phần`; Kế toán (`accountant`) ở chế độ **Đối soát `Read-Only`**; Giáo viên (`teacher`) và Chuyên viên giáo án (`lesson_planner`) ẩn **100%** mọi thông tin học phí.



