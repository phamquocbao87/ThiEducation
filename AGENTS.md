# AGENTS.md — Master Rulebook for AI Agents & Developers in LAK EDUCATION

Hệ thống Quản trị Giáo dục **LAK EDUCATION** (`lakeducation.com` — Quy mô 520 Học viên & 68 Cán bộ/Giáo viên). Mọi AI Agent & Developer bắt buộc tuân thủ nghiêm ngặt tài liệu này.

> 📘 **Tài liệu liên kết chuyên sâu (On-Demand Progressive Reference):**
> - **Master Development Guideline:** [`docs/AI_AGENT_DEVELOPMENT_GUIDELINE.md`](file:///Volumes/DATA/projects/ThiEducation/docs/AI_AGENT_DEVELOPMENT_GUIDELINE.md)
> - **Bản lưu trữ toàn văn lịch sử chi tiết (126 KB Verbatim):** [`docs/AGENTS_FULL_HISTORICAL_REFERENCE.md`](file:///Volumes/DATA/projects/ThiEducation/docs/AGENTS_FULL_HISTORICAL_REFERENCE.md)
> - **Danh bạ tài khoản thật & 1-Click SSO Dev:** [`docs/LOCAL_DEV_ACCOUNTS.md`](file:///Volumes/DATA/projects/ThiEducation/docs/LOCAL_DEV_ACCOUNTS.md)
> - **Sổ cái lỗi phòng chống tái phát:** [`docs/quality/BUG_REGISTRY.md`](file:///Volumes/DATA/projects/ThiEducation/docs/quality/BUG_REGISTRY.md)
> - **Bộ 10 Rules chi tiết (`.agents/rules/`):** [`01_architecture`](file:///Volumes/DATA/projects/ThiEducation/.agents/rules/01_architecture_rules.md) • [`02_isolation`](file:///Volumes/DATA/projects/ThiEducation/.agents/rules/02_module_isolation_rules.md) • [`03_coding_standards`](file:///Volumes/DATA/projects/ThiEducation/.agents/rules/03_coding_standards.md) • [`04_rbac`](file:///Volumes/DATA/projects/ThiEducation/.agents/rules/04_business_roles_and_rbac.md) • [`05_class_ref`](file:///Volumes/DATA/projects/ThiEducation/.agents/rules/05_class_and_method_reference.md) • [`06_cloud_storage`](file:///Volumes/DATA/projects/ThiEducation/.agents/rules/06_cloud_and_storage_strategy.md) • [`07_qc_audit`](file:///Volumes/DATA/projects/ThiEducation/.agents/rules/07_qc_and_it_audit_protocol.md) • [`08_lifecycle`](file:///Volumes/DATA/projects/ThiEducation/.agents/rules/08_feature_bug_feedback_lifecycle.md) • [`09_tuition_billing`](file:///Volumes/DATA/projects/ThiEducation/.agents/rules/09_tuition_accrual_and_billing_invariants.md) • [`10_contracts_docx`](file:///Volumes/DATA/projects/ThiEducation/.agents/rules/10_teacher_contracts_and_docx_invariants.md)

---

## 🏛️ 0. QUY TRÌNH HỘI CHẨN 3 BỘ PHẬN: BA — DEV — QC/AUDIT (MANDATORY TRI-PARTY GATEWAY)

1. **Bắt buộc kích hoạt Skill vòng đời chuẩn:** Trước mọi task `NEW_FEATURE`, `BUG_FIX` hoặc `USER_FEEDBACK`, đọc ngay [`.agents/skills/lak-dev-lifecycle/SKILL.md`](file:///Volumes/DATA/projects/ThiEducation/.agents/skills/lak-dev-lifecycle/SKILL.md) và phát hành đặc tả `docs/specs/<task_id>.spec.md` kèm **Ma trận Test Case 5 Trục** trước khi sửa code.
2. **Đánh giá Tác động 4 Chiều & Hàng rào Chesterton (`Impact & Chesterton's Fence Guard`):**
   - Kiểm tra: (1) *Data Inflow & Timer/Realtime Graph*, (2) *Dirty Input Protection (`localEditsRef` $\ge 3.5\text{s}$)*, (3) *Cấm xóa/đơn giản hóa code phòng thủ cũ (`// Guard`, `// Tombstone`, `localEditsRef`)*, (4) *Cross-Module Consumers*.
   - Nếu sửa `src/core/`, `src/shared/`, `firestore.rules` hoặc schema dùng chung: bắt buộc đánh giá rủi ro hồi quy và xin xác nhận theo [`Rule 02`](file:///Volumes/DATA/projects/ThiEducation/.agents/rules/02_module_isolation_rules.md).
3. **Cấm kiểm thử giả định / Mock URL:** Mọi luồng upload/preview tệp bắt buộc test bằng tệp nhị phân thật (`.png`, `.pdf`, `.xlsx`, `.mp4`), kiểm tra CORS trên toàn họ domain (`erp.lakeducation.edu.vn`, `bk.lakeducation.edu.vn`, `dev.lakeducation.edu.vn`, `localhost:3000`).
4. **Cổng khóa chốt tích lũy `qc-test-integrator`:** Sau mỗi task, bắt buộc thực thi [`.agents/skills/qc-test-integrator/SKILL.md`](file:///Volumes/DATA/projects/ThiEducation/.agents/skills/qc-test-integrator/SKILL.md): đăng ký vào [`master_test_registry.json`](file:///Volumes/DATA/projects/ThiEducation/docs/quality/master_test_registry.json) & [`MASTER_DEPLOY_TEST_CASES.md`](file:///Volumes/DATA/projects/ThiEducation/docs/quality/MASTER_DEPLOY_TEST_CASES.md), thêm hàm assert vào [`qc_master_pre_post_deploy_suite.py`](file:///Volumes/DATA/projects/ThiEducation/scripts/qc_master_pre_post_deploy_suite.py), và chạy `npm run build:ci && npm run test:deploy-gate` đạt `100% PASS` (`.agents/hooks.json` chặn cứng `firebase deploy` nếu thiếu dấu chứng nhận SHA-256 tại `.deploy_gate_stamp.json`).

---

## 🏗️ 1. KIẾN TRÚC MODULE 5 LỚP TÁCH BIỆT & CÔ LẬP TUYỆT ĐỐI (`Rule 01` & `Rule 02`)

```text
src/
├── core/                       # Khung lõi: AuthContext (7 Roles), LanguageContext, AppLayout, PermissionService, DriveStorageService, Firebase
├── modules/<module_name>/      # Phân hệ độc lập (dashboard, courses, classroom, schedules, attendance, contracts, tuition, lesson-plans...)
│   ├── index.jsx               # [1] Public Entry Point duy nhất (chỉ export <Module>Page)
│   ├── <Module>Page.jsx        # [2] Khung bố cục mỏng (< 250 dòng), cấm nhồi nhét hàng nghìn dòng state/modal
│   ├── models/<module>.model.js# [3] Enum, hằng số, hàm tính toán thuần túy (test trực tiếp qua node --test)
│   ├── hooks/                  # [4] Controller Hook nối State <-> Service, bọc localEditsRef bảo vệ gõ phím
│   ├── services/               # [5] 1 Tính năng con = 1 Class riêng (extends BaseModuleService)
│   └── components/             # [6] 1 Tính năng con = 1 Component UI riêng (Tab, FilterBar, CardList, Modal, Drawer)
└── shared/                     # Tầng dùng chung: BaseModuleService, layout/, controls/, utils/ (scheduleUtils, classSessionUtils, searchUtils)
```

- **Cấm import chéo giữa các Module:** Chỉnh sửa Module A tuyệt đối không import trực tiếp file nội bộ của Module B và không tự ý sửa sang chức năng ngoài phạm vi được giao; thành phần dùng từ $\ge 2$ Module phải đặt tại `src/shared/`.

---

## ☁️ 2. HẠ TẦNG 3 TẦNG MULTI-HOSTING, DATABASE & GOOGLE DRIVE (`Rule 06`)

| Tầng Môi Trường | Firebase Project | Hosting Targets | Tên Miền Chính | Firestore & Auth | Quy Tắc Vận Hành |
| :--- | :--- | :--- | :--- | :---: | :--- |
| **1. PRODUCTION** | `lakeducation-portal` *(Hosting)*<br>`lakeducation` *(DB/Auth)* | `lakeducation-erp`<br>`lakeducation-portal` | `erp.lakeducation.edu.vn`<br>`lakeducation.edu.vn` | `lakeducationdb` (DB Thật) | 100% dữ liệu thật. Chỉ deploy bằng `npm run deploy:prod`. |
| **2. BACKUP PROD** | `lakeducation-backup` | `lakeducation-backup-erp`<br>`lakeducation-backup` | `bk.lakeducation.edu.vn` | `lakeducationdb` (DB Thật) | Dự phòng nóng nối thẳng DB thật; thuộc `authorizedDomains` của `lakeducation`. |
| **3. DEV SANDBOX** | `lakeducation-dev` | `lakeducation-dev-erp`<br>`lakeducation-dev` | `dev.lakeducation.edu.vn`<br>`http://localhost:3000` | `lakeducation-dev` (Sandbox) | Banner xanh lá đỉnh trang; mật khẩu DEV chuẩn `@Bcd1234`. Cấm chạm DB thật từ Localhost. |

- **Chống hiểu lầm Phishing trên `*.web.app`:** Giữ inline redirect `0ms` về canonical domain thương hiệu (`erp.lakeducation.edu.vn` / `lakeducation.edu.vn`), tách riêng Tab "Tài Khoản LAK" và Tab "Google Workspace SSO" (cấm đặt logo Google cạnh ô mật khẩu nội bộ), giữ Schema.org `EducationalOrganization`.
- **Google Drive Zero-Egress (`DriveStorageService` — `x-app-id: lakeducation_com`):** Lưu trữ đúng nhánh thư mục (`01_DATABASE_BACKUPS`, `03_TEACHER_CONTRACTS_PAYSLIPS`, `04_STUDENT_HOMEWORKS_PROFILES`, `05_TUITION_BILLS_INVOICES`, `06_CLASS_RECORDINGS_MATERIALS`, `07_LAK_EXERCISE_HUB_VAULT`). **Cấm tuyệt đối** lưu URL tạm `blob:...` vào Firestore; video Drive $> 100\text{MB}$ nhúng qua `/file/d/{fileId}/preview`.

---

## 🔐 3. MA TRẬN PHÂN QUYỀN 7 ROLES & QUYỀN RIÊNG TƯ BẤT BIẾN (`Rule 04`)

Hệ thống vận hành **100% dữ liệu thực tế** trên Firestore (đã gỡ bỏ hoàn toàn chế độ giả lập Impersonation & nhân sự mẫu; danh bạ thật gồm `ADM001`, `DIR505`, `ACC330`, `ACA404`, `ACA545`, `GV952`, `HV151..HV971`):

1. **IT Admin (`admin`) & Giám đốc (`director`):** Toàn quyền điều hành; `admin` độc quyền cấu hình hạ tầng/Zoom Router; không ai được khóa/xóa chính mình hoặc Root Admin `ADM001`.
2. **Giáo vụ (`academic`):** Quản lý khóa/lớp, lịch học, giáo viên, học viên (Active/Deactive được `teacher`, `lesson_planner`, `student`), duyệt đơn xin nghỉ, tạo/điều chỉnh thu học phí & Top-Up, dự thảo bảng lương GV.
3. **Giáo viên bản xứ (`teacher` — Strict Privacy Guards):**
   - **Ẩn 100% Học phí** (`Teacher Fee Privacy Guard` trên mọi màn hình & `403` Firestore).
   - **Ẩn 100% Zalo** (`Native Teacher Zalo Isolation Guard` — không hiện bất kỳ link/nút Zalo nào).
   - **Ẩn 100% SĐT phụ huynh/học viên** (che `familyId = FAM_<sđt>`, loại SĐT khỏi `searchFields`, liên hệ phụ huynh ngầm qua nút tự nhiên **`Message / Nhắn Tin`** tới Giáo vụ — cấm dán nhãn thô `🔒 Bị ẩn do phân quyền`).
   - Tab `Curriculum Levels` chỉ hiển thị đúng cấp độ đang giảng dạy (chặn cả deep-link cấp độ khác); phòng học mở sớm **15 phút** (`leadMinutes = 15`).
4. **Chuyên viên soạn giáo án (`lesson_planner`):** Đọc/soạn `lessonPlans` mọi lớp, quản lý kho tài liệu tham khảo riêng tư (`PRIVATE_SERVER_AUTH`, cấm mở quyền Drive `anyone`) và trả lời `lesson_questions`; **cấm tuyệt đối (`403`)** đọc bảng lương (`payrolls`, `staff_payrolls`), hợp đồng (`contracts`), học phí (`tuitions`), video ghi hình buổi học (`isSessionRecording: true`) và PII trong `users` (chỉ đọc `staff_directory`).
5. **Kế toán (`accountant`):** Đối soát & giải ngân lương GV/Giáo vụ; trên phân hệ Học phí (`/tuition-fees`) ở chế độ **Đối soát `Read-Only` 100%** (xem thẻ, bảng kê & biên lai; khóa `403` mọi thao tác sửa phí/tick thu tiền).
6. **Học viên & Phụ huynh (`student` — Scoping & Lock Guards):**
   - Chỉ thấy lớp mình ghi danh hoặc đang chờ duyệt; ẩn Tab `Curriculum Levels` (fallback `?tab=curriculum` về `classes`), ẩn 4 thẻ KPI quy mô toàn trường và nút `Student Management`.
   - Khóa ô chọn lớp ghi danh (`enrolledClassIds`) trên `/my-profile/edit` cả ở UI lẫn `handleSave` & `firestore.rules`.
   - Ẩn 100% SĐT phụ huynh khác, trạng thái học phí bạn cùng lớp, ghi chú nội bộ (`teacherNotes`, `student_notes`) và buổi học `DRAFT`.
   - Phòng học trực tuyến mở khóa trước giờ học đúng **10 phút** (`leadMinutes = 10`); hỗ trợ chuyển đổi nhanh anh/chị/em cùng `familyId` qua **`Switch Child / Đổi Hồ Sơ`**.

---

## 📚 4. QUY CHUẨN NGHIỆP VỤ CỐT LÕI CÁC PHÂN HỆ

1. **Đào tạo & Lớp học (`/courses-classes` — 3 Tab: `Classes` $\rightarrow$ `Courses` $\rightarrow$ `Curriculum`):**
   - Sắp xếp lớp thông minh qua `sortClassesSmartly`: Lớp `2-4-6` $\rightarrow$ `3-5-7` $\rightarrow$ `Daily` $\rightarrow$ `Cuối tuần`, tăng dần theo mã lớp.
   - 3 trạng thái đăng ký lớp của HV (`Chưa đăng ký` $\rightarrow$ `Chờ phê duyệt` khóa trùng lặp $\rightarrow$ `Đã duyệt` mở khóa link phòng học). Nhận diện động nền tảng phòng học qua `detectMeetingPlatform(url)` (cấm hardcode chữ `"Zoom"`).
2. **Phòng học trực tuyến, Giáo án & Đánh giá 4 Kỹ năng (`/classroom/:classId` & `/pre-class-prep`):**
   - Số buổi động (mặc định `12 buổi × 2h`), tự chủ nhập `unitWeek` & `lessonTitle`, cảnh báo trước **24h** ca dạy `Unplanned` (chỉ hiện tích cực trên cổng HV).
   - Tính mốc bắt đầu của buổi `sessionIndex` bất kỳ bắt buộc qua `resolveLessonPlanSessionStartMs(cls, plan)` (`plan.date + startTime` $\rightarrow$ lịch `sessionIndex`), cấm truyền `Date.now()` vào `findClassSession` làm lệch điểm chuẩn bị bài trước giờ học.
   - Đánh giá 4 kỹ năng ELA (`Listening, Speaking, Reading, Writing` 1–5 ⭐, tự tính `stars = Math.round((L+S+R+W)/4)`), khóa đánh giá khi ca học chưa diễn ra, mở cửa sổ hậu buổi học & chọn đánh giá bù (`Retroactive Session Selector`), không dùng câu nhận xét giả mặc định khi `comment` rỗng (hiện rõ `Teacher Feedback Callout` / `Đang cập nhật nhận xét` / `Vắng mặt`).
   - Cô lập tuyệt đối video ghi hình buổi học (`isSessionRecording: true`) theo đúng `sharedClassIds` (không gán tràn sang `sharedCourseIds` và lọc khỏi kho học liệu chung `/learning-materials`).
   - Luồng xin nghỉ phép 4 bước khép kín (`student` gửi đơn lý do tùy chọn $\rightarrow$ `academic` duyệt bắn chuông kép $\rightarrow$ `teacher` thấy `Excused Leave` $\rightarrow$ `AbsentStudentsAuditDrawer` không báo vắng oan trước giờ học) & Học bạ điện tử tính $P_{\text{goal}} = 40\% S_{\text{eval}} + 25\% S_{\text{att}} + 20\% S_{\text{hw}} + 15\% S_{\text{unit}}$.
3. **Hợp đồng Word Song ngữ & Bảng lương Giáo viên (`/contracts-payroll` — [`Rule 10`](file:///Volumes/DATA/projects/ThiEducation/.agents/rules/10_teacher_contracts_and_docx_invariants.md)):**
   - Gom 1 Giáo viên = 1 dòng tổng hợp hiện rõ các lớp đang dạy; sổ xuống tách riêng **1 Lớp = 1 Hàng** (Số buổi × Đơn giá, Thưởng chuyên cần lớp `+`, Khấu trừ lớp `-` gắn đúng `classId` vào `adjustmentSlips` & `auditLogs`).
   - Kho Mẫu `.docx` gốc độc quyền `admin` (`read` mở cho `teacher`/`accountant`); Điều 2.1 luôn hiển thị song song `VNĐ` & `USD tương đương` (chuẩn hóa `users.hourlyRate` 2h chống nhân đôi `200%` lương, khớp đúng kỳ `[startMonth, endMonth]`); vòng đời 5 bước ẩn nháp với GV và **khóa bất biến `100%`** khi `FULLY_SIGNED`.
4. **Học phí Học viên, Điều chỉnh, Top-Up & VietQR (`/tuition-fees` — [`Rule 09`](file:///Volumes/DATA/projects/ThiEducation/.agents/rules/09_tuition_accrual_and_billing_invariants.md)):**
   - **Tính nợ Đầu lớp học & Đầu hàng tháng:** Kỳ khai giảng (`month === startDate.ym`) phát sinh nợ ngay ngày `startDate`; các tháng tiếp theo (`month > startDate.ym`) tự động phát sinh nợ vào **ngày `01` Đầu hàng tháng (`YYYY-MM-01`)**.
   - Cộng dồn lũy kế tự động mọi kỳ đã tới hạn chưa đóng vào `priorUnpaidDebt` & `totalOutstandingDebt`; khóa **`0 đ` (`NOT_DUE_YET`)** cho các tháng trước mở lớp hoặc tháng tương lai chưa tới ngày `01`.
   - Hỗ trợ Điều chỉnh cá nhân (`+/-` `VNĐ`/`%`), Cửa hàng & Duyệt Top-Up 2 chiều (`IXL`, `Raz-Kids`, `Sách Wonders` — hợp nhất danh mục theo `id`), mã Napas VietQR động, tải biên lai nhị phân lên Drive `05_TUITION_BILLS_INVOICES`, và thu phí kép (`Tick Đã đóng` $\leftrightarrow$ `Chưa đóng` có lý do + `Đóng 1 phần`).
5. **Kho Bài Tập & Game Chuẩn IXL (`LakExerciseHub v3.0` — `16/16` Engines):**
   - Cách ly `.ixl_chrome_profile` (`CDP 9234`, chạy ngầm `--headless=new`), sổ cái 5 trạng thái (`01_UNSCANNED` $\rightarrow$ `05_PUBLISHED_LIVE`), tách riêng `MultiSceneGamePlayer` (5 phân cảnh thật, 8 họ game, cấm xếp câu hỏi kiểu Google Form) và `SkillPracticeStepper` (`1 câu/màn hình`, 8 dạng bài tập, chấm server-side `0%` lộ đáp án), lưu đường dẫn tương đối `logicalPath`.
   - Chuẩn UX trẻ em trên toàn bộ 16 Engine: dùng `<RichInlineText>` + `stripInlineMarkdown` (`0%` lộ dấu `**` hoặc `` ` `` trên giao diện & TTS), ghép cặp 2 chiều `Trái ↔ Phải` 4 màu + dây nối SVG + hoán đổi 1-đối-1 (`PairMatchingBoard` & `GriddleFlipMatchStage`), `SORT_BUCKETS` chuyển thẻ hẳn vào Giỏ kèm nút `✕`, và `TYPED_RESPONSE` khóa `autoCapitalize/autoCorrect/spellCheck`.

---

## 🎨 5. QUY CHUẨN CODE REACT, ĐA NGÔN NGỮ (`EN`/`VI`), GIỜ MỸ 12H & TÌM KIẾM (`Rule 03`)

1. **Song ngữ sạch 100% (`DEFAULT_LANGUAGE = 'en'`, thứ hai `'vi'`):** Tập trung nhãn tại `src/core/i18n/locales/{en,vi}.js` + `useLanguage()`; luôn đưa `[isEnglish]` vào dependency của `useMemo`; chặn lộ key thô i18n; ẩn hoàn toàn từ ngữ kỹ thuật hạ tầng (`Firestore`, `JSON`, `Payload`, `TipTap`) khỏi giao diện người dùng.
2. **Định dạng giờ Mỹ 12h & Quy đổi múi giờ ngầm:** Dùng `formatScheduleForViewer` / giờ 12h (`7:20 - 9:20pm`) bọc `whiteSpace: 'nowrap'` chống rớt chữ `pm`; lưu lịch sử đổi lịch vào `scheduleHistory`.
3. **Tìm kiếm tiếng Việt 2 chiều & Wildcard `%like%`:** Bắt buộc qua `searchUtils.js` / `BaseModuleService.searchByKeyword`, cấm dùng `.toLowerCase().includes(...)` thuần.
4. **An toàn Realtime & Firestore:** Loại sạch `undefined` trước khi ghi Firestore; thông báo chuông dùng `where('targetKeys', 'array-contains-any', ...)` + `limit(20)` (tạm dừng listener khi ẩn tab $> 5$ phút); cô lập trạng thái pending theo từng item (`pendingChanges[id]`) chống giật layout (`Zero-Jitter Grid`).
5. **An toàn chuyển phiên Auth & Scoping ID (`BG-20261208-01`):** Mọi Hook tải Firestore theo role bắt buộc chờ `firebaseAuthReady`, đưa `firebaseAuthUser?.uid` vào dependency của `load()`, dùng `Promise.allSettled` cho đa truy vấn và `await auth.authStateReady()` trong Service; hàm `scope()` bắt buộc so khớp trường mã `*Id` (`assignedById`, `createdBy`, `teacherId`) với `user.id || user.code`.

---

## 🧪 6. KỶ LUẬT PHÒNG QC, BỘ ĐO 8 CHỈ SỐ LAYOUT & DỌN RÁC 100% (`Rule 07`)

1. **Playwright E2E Chạy Ngầm Kép:** Mặc định `100%` `headless=True` (`args=['--headless=new']`), `wait_until='domcontentloaded'` (tuyệt đối cấm `networkidle`), đăng nhập ERP qua `/dashboard?sso_uid=<UID>` và `await auth.authStateReady()` trong Service để bảo toàn trạng thái qua F5.
2. **Bộ Kiểm Toán Kỹ Thuật Layout & Thị Giác Tương Tác Bắt Buộc (`scripts/qc_layout_auditor.py` & `qc_audit_all_16_engines_ux.py`):**
   - `Zero Overflow-X` (`scrollWidth <= innerWidth` trên Desktop `1366px` & Mobile `390px`), `No Broken Words` (`whiteSpace: 'nowrap'` / `.lak-nowrap-btn`), `Grid Breathing Room` (`Col lg={8}` $\ge 300\text{px}$), `100% Width Mobile Filters` (`height: 40, borderRadius: 8`), `Touch Target >= 40px`, `Clean Mobile Tabs` (không bị cắt `...`), `Header Protection <= 390px`, `Full-Width Mobile Drawers` (nằm dưới `.lak-local-development-banner` `26px` trên DEV).
   - **Chống mù thị giác Robot (`Mid-Interaction Visual & Computed-Style Audit`):** Cấm chỉ đo điểm số/state ngầm; bắt buộc chụp & soi ảnh **trạng thái đang thao tác dở (`Mid-Interaction`)**, assert `getComputedStyle` (`backgroundColor` / `borderColor` đổi rõ khi chọn/ghép), test thao tác ngược chiều (`Phải → Trái`) và assert `0` ký tự Markdown thô (`**`, `` ` ``) trên DOM.
   - **Full Quy Trình `7 Roles` Khi Test Bài Tập & Game (`7-Role Closed-Loop Exercise E2E`):** Cấm chỉ mở lẻ `Preview`; bắt buộc đóng vai liên hoàn trên cùng luồng dữ liệu: (1) Giảng viên (`teacher`) Tạo đề & `Assign` đúng lớp dạy $\rightarrow$ (2) Học viên (`student`) mở từ cả `/english-exercises` & `/dashboard` (Desktop & Mobile `390px`), làm từng câu (có làm sai $\ge 1$ câu & làm bù), nộp nhận Cúp & khóa `1/1` lượt `0ms` $\rightarrow$ (3) Chuyển phiên trên cùng `BrowserContext` sang Giảng viên (`?tab=submissions`) chấm `Review` & ghi `Feedback` $\rightarrow$ (4) Giáo vụ (`academic`), Giám đốc (`director`) & `admin` đối soát toàn trường $\rightarrow$ (5) Giảng viên/Học viên lớp khác bị cô lập dữ liệu, `lesson_planner` & `accountant` bị chặn `403` $\rightarrow$ (6) Xóa sạch `100%` dữ liệu test trong `finally:`.
3. **Zero Test-Data Residue & Sổ Cái Lỗi:** Dữ liệu kiểm thử gắn tiền tố `[TEST:<id>:<YYYYMMDD>]` và **bắt buộc xóa sạch 100% trên cả Firestore lẫn Google Drive trong khối `finally:`** trước khi kết thúc script. Mọi bug mức L2+ hoặc có nguy cơ lặp lại phải ghi vào [`docs/quality/BUG_REGISTRY.md`](file:///Volumes/DATA/projects/ThiEducation/docs/quality/BUG_REGISTRY.md) kèm test hồi quy tự động.

---

## ⚡ 7. KỶ LUẬT BUILD, VERSION & QUY TRÌNH DEPLOY AN TOÀN (`No Unsolicited Commit / Deploy`)

1. **Cấm tự ý Git / Deploy:** **TUYỆT ĐỐI CẤM** chạy `git add`, `git commit`, `git push` hoặc `firebase deploy` lên Production khi Sếp Bảo chưa ra lệnh trực tiếp bằng lời. Chỉ chạy build/test kiểm tra và giữ nguyên tại Working Tree để Sếp Bảo duyệt trên Localhost trước.
2. **Chuẩn đánh số Version chân trang:** Dưới dòng `LAK EDUCATION (lakeducation.com) ©2026` hiển thị `Version 1.2.x • build YYYYMMDDNNv` (tự động nâng qua `npm run build` / `scripts/bump_build_version.js`).
3. **Khi có lệnh `"deploy"` từ Sếp Bảo (Quy Trình Deploy PROD Toàn Diện Bắt Buộc — Đủ Mọi Bước):** (1) Phân tích `git diff` & Impact (kèm đối soát chênh lệch bài tập/game `LakExerciseHub` Local `:3100` vs Production Hub `hosting-store-api.phuchungvang.com`) $\rightarrow$ (2) `npm run lint && npm run build` nâng version $\rightarrow$ (3) Pass `npm run test:deploy-gate` trên DEV (cấp Pre-Deploy Stamp `< 45m`) & dọn sạch `100%` dữ liệu test DEV $\rightarrow$ (4) Kiểm tra tương thích dữ liệu cũ PROD (cấm đẩy dữ liệu DEV sang PROD) & kiểm tra trạng thái chốt `firestore.rules`/indexes PROD (`docs/quality/.prod_rules_cutover_approved.json`) $\rightarrow$ (5) **Bắt buộc publish/đồng bộ toàn bộ bài tập & game `LakExerciseHub` đã `04_AUDITED_VERIFIED` bị lệch từ Local lên Production Hub** (`hosting-store-api.phuchungvang.com`) cho khớp **1-to-1** (0 sót bài) $\rightarrow$ (6) `git commit` + `git tag` + `git push origin main --tags` $\rightarrow$ (7) Deploy Firebase Hosting đồng bộ cùng 1 phiên bản lên cả 3 tầng (`dev`, `backup`, `prod`) $\rightarrow$ (8) Chạy E2E hậu kiểm kép trên DEV + Backup + PROD + xác minh số lượng bài tập/game trên Production Hub, chụp ảnh minh chứng, xuất Biên Bản Nghiệm Thu Kép và dọn sạch `100%` dữ liệu test.
