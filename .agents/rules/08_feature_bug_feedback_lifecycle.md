# Rule 08: Quy Trình Chuẩn Phát Triển Tính Năng Mới (`NEW_FEATURE`), Sửa Lỗi (`BUG_FIX`) & Phản Hồi Người Dùng (`USER_FEEDBACK`)

> **Mục tiêu tối thượng:** Bất kỳ AI Agent hoặc Lập trình viên mới nào tiếp nhận dự án **LAK EDUCATION** (`lakeducation.com`) chỉ cần đọc đúng tài liệu này là thực hiện chuẩn xác **100% quy trình Hội Chẩn 3 Bộ Phận (`BA` $\rightarrow$ `DEV` $\rightarrow$ `QC/AUDIT` $\rightarrow$ `qc-test-integrator`)**, không bỏ sót bước, không phá vỡ module cũ (Zero Regression), không rò rỉ dữ liệu nhạy cảm và không bao giờ để lọt lỗi lên Production.
>
> **🤖 KỶ LUẬT TỰ ĐỘNG KÍCH HOẠT (KHÔNG CẦN USER NHẮC):** Với mọi task `NEW_FEATURE`, `BUG_FIX` hoặc `USER_FEEDBACK`, Agent **PHẢI TỰ ĐỘNG** thực hiện (hoặc spawn subagent `qc-impact-test-architect` / `qc-test-integrator` theo `.agents/skills/qc-test-integrator/SKILL.md`) toàn bộ chuỗi: **Phân tích & Tạo Test Case chính $\rightarrow$ Đánh giá Impact mã nguồn/vai trò liên quan $\rightarrow$ Tạo các Test Case liên quan (Impact Regression) $\rightarrow$ Lưu vào bộ Test Case tổng (`MASTER_DEPLOY_TEST_CASES.md`, `master_test_registry.json`, `qc_master_pre_post_deploy_suite.py`)** để mọi lần chạy test đều bao phủ đầy đủ.
>
> 📘 **MASTER GUIDELINE TỔNG HỢP (Vibe-Code, Dữ liệu & Bảo mật):** [`docs/AI_AGENT_DEVELOPMENT_GUIDELINE.md`](file:///Volumes/DATA/projects/ThiEducation/docs/AI_AGENT_DEVELOPMENT_GUIDELINE.md)
>
> **🚫 KỶ LUẬT CHỐNG AI "CODE HÌNH DUNG LÝ THUYẾT" (EVIDENCE-FIRST CODING):**
> 1. **Đọc thật trước khi code:** Bắt buộc `read_file` / `grep` kiểm chứng tên hàm, field Firestore, props và tên collection (`lakeducationdb`) trước khi viết/sửa; tuyệt đối không đoán mò từ trí nhớ, không vá tạm bằng `setTimeout` hay nuốt lỗi `try-catch`.
> 2. **Coding đúng mô hình 6 lớp:** Pure logic & công thức đặt ở `models/` hoặc `shared/utils/` (test được trực tiếp bằng `node --test`), Data Access đặt ở `services/`, State/Dirty-buffer ở `hooks/`, View mỏng ở `components/` & `<Module>Page.jsx`.
> 3. **Re-test & Impact bắt buộc:** Với `BUG_FIX`, phải có bước tái hiện ra `FAIL` trước khi sửa $\rightarrow$ re-test `PASS` sau khi sửa $\rightarrow$ kiểm tra Impact toàn diện các vai trò/module liên quan trước khi kết luận.

---

## 1. Sơ Đồ Tổng Quan Luồng Phát Triển Chuẩn (7 Cổng Kiểm Soát Bắt Buộc)

```mermaid
flowchart TD
    REQ["📥 Tiếp nhận Yêu cầu từ Sếp Bảo"] --> CLASSIFY{"Phân loại Task?"}
    CLASSIFY -->|"Tính năng mới"| WF_A["🆕 Luồng A: NEW_FEATURE"]
    CLASSIFY -->|"Lỗi kỹ thuật / Runtime"| WF_B["🐛 Luồng B: BUG_FIX"]
    CLASSIFY -->|"Góp ý UI/UX, file PDF/Ảnh"| WF_C["💬 Luồng C: USER_FEEDBACK"]

    WF_A --> GATE1["📋 Cổng 1 (BA Spec & Impact Audit)\n• Viết docs/specs/<task_id>.spec.md\n• Ma trận Test Case 5 Trục\n• Đánh giá tác động Rule 02 (Xin phép nếu sửa core/shared)"]
    WF_B --> GATE1
    WF_C --> GATE1

    GATE1 --> GATE2["🏗️ Cổng 2 (Clean 5-Layer Architecture - Rule 01)\n• index.jsx -> <Module>Page.jsx -> models/ -> hooks/ -> services/ -> components/\n• 1 Sub-Feature = 1 Class (extends BaseModuleService) + 1 Component riêng\n• CẤM dồn code >400 dòng vào 1 file Page, CẤM import chéo giữa các Module"]

    GATE2 --> GATE3["🔐 Cổng 3 (RBAC 7 Roles, PII/Payroll Guard & Firestore Rules)\n• Kiểm tra đủ 7 Roles: admin, director, academic, teacher, lesson_planner, accountant, student\n• Bảo mật Học phí & Zalo với GV bản xứ; ẩn SĐT PH & Học phí với Học viên; ẩn Lương/HĐ/PII với Lesson Planner\n• Đồng bộ firestore.rules & kiểm thử trên Emulator"]

    GATE3 --> GATE4["🎨 Cổng 4 (UI/UX Song Ngữ VI-EN, US 12h Time & Mobile-First)\n• Dịch 100% nhãn VI/EN (useLanguage), định dạng giờ Mỹ 12h (7:00 - 9:10pm)\n• Desktop (1366x850) & Mobile (390x844): Zero Overflow-X, nút >= 40px, 0ms Optimistic UI"]

    GATE4 --> GATE5["🧪 Cổng 5 (Kiểm Thử Thực Tế + Kiểm Thử Tác Động Hồi Quy)\n• Tệp nhị phân thật (.pdf, .xlsx, .png, .mp3, .mp4), cấm mock URL string\n• Playwright headless=True (--headless=new) + wait_until='domcontentloaded'\n• Khối finally xóa sạch 100% dữ liệu/file test (Zero-Residue Teardown)"]

    GATE5 --> GATE6["🛡️ Cổng 6 (Agent qc-test-integrator & Master Deploy Gate)\n• node scripts/register_test_case.mjs -> master_test_registry.json & MASTER_DEPLOY_TEST_CASES.md\n• Viết E2E assertion vào scripts/qc_master_pre_post_deploy_suite.py\n• Chạy npm run build:ci && npm run test:deploy-gate đạt 100% PASS"]

    GATE6 --> GATE7["📑 Cổng 7 (Biên Bản Nghiệm Thu Minh Bạch)\n• Đính kèm ảnh chụp màn hình bằng chứng + Kết quả Pass từng Test Case\n• CẤM tự ý git commit / git push / firebase deploy PROD khi Sếp Bảo chưa ra lệnh!"]
```

---

## 2. Chi Tiết Thực Thi Từng Luồng Nghiệp Vụ

### 🆕 LUỒNG A: Phát Triển Tính Năng Mới (`NEW_FEATURE`)

Khi được giao xây dựng một chức năng, phân hệ hoặc vai trò mới (ví dụ: vai trò `lesson_planner`, kho tài liệu riêng tư, bài tập tương tác...):

1. **Bước A1 — Khảo sát & Đánh giá Tác động (`Rule 02`):**
   - Quét hiện trạng codebase (`PermissionService.js`, `ErpApp.jsx`, `AppLayout.jsx`, `firestore.rules`, các collections liên quan).
   - Liệt kê rõ: **(a)** Các file tạo mới trong `src/modules/<module_name>/`, **(b)** Các file tầng dùng chung (`src/core/`, `src/shared/`, backend `../hosting-store/functions/`) bắt buộc phải chạm vào.
   - Nếu tác vụ lớn / chạm nhiều file hệ thống $\rightarrow$ lập kế hoạch (`/plan`) trình Sếp Bảo duyệt trước khi sửa code.

2. **Bước A2 — Phát hành Tài liệu Đặc tả BA & Ma trận Test Case 5 Trục (`Mandatory Spec-First`):**
   - Tạo file `docs/specs/<feature_name>.spec.md` **TRƯỚC KHI CODE**, bắt buộc có đủ:
     - Mục tiêu nghiệp vụ & Phạm vi (In-scope / Out-of-scope).
     - Ma trận phân quyền **7 Roles** (`admin`, `director`, `academic`, `teacher`, `lesson_planner`, `accountant`, `student`) cho từng thao tác Xem / Tạo / Sửa / Xóa / Thông báo.
     - Thiết kế Schema Firestore / Storage & Chiến lược bảo mật Server-side (`firestore.rules`, Backend Token Verification).
     - **Ma trận Test Case 5 Trục:** (1) Tệp nhị phân thật, (2) Mạng/CORS/Domain, (3) Cô lập 7 Roles & PII/Lương, (4) Responsive Desktop `1366×850` & Mobile `390×844`, (5) Dọn rác `finally` 100%.

3. **Bước A3 — Thiết kế & Coding đúng Cấu trúc 5 Lớp Tách Biệt (`Rule 01`):**
   - Mỗi phân hệ trong `src/modules/<module_name>/` **BẮT BUỘC** tách đủ các lớp:
     ```text
     src/modules/<module_name>/
     ├── index.jsx                        # [1] Public Entry Point duy nhất
     ├── <Module>Page.jsx                 # [2] Khung Layout mỏng (< 250 dòng), ghép các Tabs/Sub-components
     ├── models/<module>.model.js         # [3] Hằng số, Enum trạng thái, cấu hình bộ lọc, schema mặc định
     ├── hooks/use<Module>Controller.js   # [4] Custom Hook quản lý state, bộ lọc, bảo vệ gõ phím (dirty buffer)
     ├── services/                        # [5] Mỗi tính năng con = 1 Class kế thừa BaseModuleService
     │   ├── <SubFeatureA>Service.js
     │   └── <SubFeatureB>Service.js
     └── components/                      # [6] Mỗi tính năng con = 1 Component UI độc lập
         ├── <SubFeatureA>Tab.jsx
         └── <SubFeatureB>Modal.jsx
     ```
   - **Nghiêm cấm:**
     - Cấm nhồi nhét toàn bộ bảng, bộ lọc, nhiều Modal và hàng chục `useState` vào một file `<Module>Page.jsx` dài 800–1.000+ dòng.
     - Cấm import trực tiếp file nội bộ của Module A sang Module B (chỉ qua `index.jsx` hoặc đưa phần dùng chung lên `src/shared/`).
     - Cấm lưu giá trị `undefined` vào Firestore (luôn làm sạch payload hoặc dùng `sanitizeFirestoreData`).

4. **Bước A4 — Bảo mật Server-side & Quyền Riêng Tư Bất Biến (`Rule 04` & `Rule 06`):**
   - Không bao giờ chỉ ẩn nút trên giao diện React; bắt buộc khóa cứng tại `firestore.rules` và Backend API:
     - **Giáo viên bản xứ (`teacher`):** Ẩn 100% học phí (`feePerMonth`, `totalCourseFee`, `Tuition Status`), ẩn 100% link/nút Zalo, ẩn SĐT phụ huynh, Tab `Curriculum Levels` chỉ hiện đúng cấp độ đang dạy.
     - **Học viên (`student`):** Chỉ thấy lớp mình ghi danh, ẩn Tab `Curriculum Levels` (kể cả deep-link `?tab=curriculum`), ẩn KPI toàn trường, ẩn SĐT phụ huynh/học viên khác, khóa ô tự sửa lớp ghi danh trên `/my-profile/edit`.
     - **Chuyên viên giáo án (`lesson_planner`):** Đọc/soạn giáo án toàn bộ các lớp, quản lý kho tài liệu tham khảo riêng tư (không mở Drive `anyone`) và trả lời Q&A bài học; **CẤM 100%** đọc bảng lương (`payrolls`), hợp đồng (`contracts`), học phí (`tuitions`), SĐT phụ huynh/cán bộ (`users` full doc — chỉ đọc `staff_directory` đã lọc sạch PII/lương).
     - **Thông báo (`NotificationService`):** Gửi đúng đối tượng đang `active`, không gửi thông báo vụn từng buổi cho `director` (Giám đốc xem báo cáo tổng hợp), không gửi cho tài khoản bị khóa/xóa mềm.

5. **Bước A5 — Kiểm thử Toàn diện Tính năng + Kiểm thử Tác động (`Impact Test`) + Cổng `qc-test-integrator`:**
   - Chạy đủ 4 tầng kiểm thử (chi tiết tại Mục 3 bên dưới) và bàn giao `qc-test-integrator` khóa dấu `npm run test:deploy-gate`.

---

### 🐛 LUỒNG B: Sửa Lỗi Kỹ Thuật (`BUG_FIX`)

Khi phát hiện lỗi runtime, lỗi mất dữ liệu khi gõ phím, lỗi sai quyền `403`, lỗi lệch múi giờ/lịch học hoặc lỗi giao diện vỡ:

1. **Bước B1 — Tìm Nguyên nhân Gốc rễ (`Root-Cause Analysis`) & Viết Test Tái hiện Lỗi trước:**
   - Tuyệt đối **không đoán mò hoặc vá tạm thời bằng `setTimeout` / `try-catch` nuốt lỗi**.
   - Truy vết toàn bộ chuỗi dữ liệu: `UI Component` $\rightarrow$ `Controller Hook` $\rightarrow$ `Module Service` $\rightarrow$ `Firestore / Backend API / Security Rules`.
   - Tạo tài liệu ngắn `docs/specs/BUG_<ngay>_<ten_loi>.spec.md` ghi rõ:
     1) Triệu chứng lỗi & các bước tái hiện,
     2) Nguyên nhân gốc rễ (file + dòng code gây lỗi),
     3) Phạm vi ảnh hưởng tới các vai trò/màn hình khác,
     4) Ma trận Test Case xác minh hết lỗi & không sinh lỗi phụ.
   - Viết trước test script tái hiện đúng lỗi đó (thấy rõ trạng thái `FAIL` trước khi sửa).

2. **Bước B2 — Sửa Đúng Tầng Kiến Trúc & Chống Mất Trạng Thái (`Zero-Refresh & Persistence`):**
   - Lỗi dữ liệu / phân quyền $\rightarrow$ sửa tại `services/` hoặc `firestore.rules`.
   - Lỗi mất chữ đang gõ do realtime snapshot $\rightarrow$ dùng `localEditsRef` (`dirty` + timestamp buffer $\ge 3.5\text{s}$) và kiểm tra xung đột `expectedUpdatedAt` bằng Firestore `runTransaction`.
   - Lỗi Xóa / Bật-Tắt phải F5 mới cập nhật $\rightarrow$ sửa Optimistic State Update `0ms` kèm lưu vết đồng bộ để F5 không bị "sống lại".

3. **Bước B3 — Kiểm thử Xác nhận (`PASS`) + Kiểm thử Hồi quy (`Impact Regression`) + Đăng ký `qc-test-integrator`:**
   - Chạy lại test tái hiện lỗi $\rightarrow$ bắt buộc chuyển sang `PASS`.
   - Chạy bộ kiểm thử hồi quy trên các module lân cận & các roles liên quan.
   - Bắt buộc đăng ký mã `BG-YYYYMMDD-NN` vào `docs/quality/master_test_registry.json` và thêm hàm `assert_...` vào `scripts/qc_master_pre_post_deploy_suite.py` để lỗi này **không bao giờ có cơ hội quay trở lại ở các lần deploy sau**.

---

### 💬 LUỒNG C: Xử Lý Phản Hồi Người Dùng / Tài Liệu Góp Ý (`USER_FEEDBACK`)

Khi Sếp Bảo hoặc khách hàng/giáo viên gửi danh sách phản hồi (tin nhắn, bảng Excel, ảnh chụp màn hình, hoặc file PDF như `user-01.pdf`):

1. **Bước C1 — Bóc tách 1-to-1 Từng Điểm Phản hồi (Không Bỏ Sót Dù 1 Chi Tiết Nhỏ):**
   - Đọc toàn bộ trang tài liệu / ảnh đính kèm (nếu là PDF phải xuất ảnh từng trang để đối chiếu thị giác).
   - Lập bảng kiểm kê đánh mã từng điểm (`FB-01`, `FB-02`...):
     | Mã điểm | Trang / Màn hình | Vai trò (Role) | Mô tả yêu cầu của User | Hiện trạng trên hệ thống (`Đã đạt` / `Chưa đạt` / `Đạt một phần`) | File cần xử lý |
   - Viết đặc tả `docs/specs/SPEC_FEEDBACK_<ten_dot>.spec.md` gom đầy đủ các điểm cần sửa.

2. **Bước C2 — Chuẩn hóa Đồng bộ Toàn Hệ thống (Tránh Sửa Chắp Vá 1 Chỗ):**
   - Nếu user phản ánh 1 điểm mang tính quy chuẩn chung (ví dụ: *"đổi định dạng giờ sang chuẩn Mỹ `7:00 - 9:10pm`"*, *"còn sót tiếng Việt khi bật tiếng Anh"*, *"bị rớt chữ `pm` xuống dòng"*):
     - Agent **phải quét toàn bộ các màn hình tương tự** (`Dashboard`, `Schedules`, `Courses`, `Roster`, `Attendance`, `Classroom`, `Lesson Plans`), đưa hàm chuẩn hóa về `src/shared/utils/` (như `formatTimeRange12h`, `formatScheduleForViewer`) để đồng bộ 100% mọi nơi cùng lúc!

3. **Bước C3 — Nghiệm thu Kép Chụp Ảnh Đối Chiếu 1-to-1 (`Visual Proof vs User Request`) + Ghi Sổ Test Chung:**
   - Dùng Playwright chạy ngầm (`headless=True`, `--headless=new`) đăng nhập đúng vai trò mà User đã phản ánh (VD: `student`, `teacher`), bật đúng ngôn ngữ (`EN` / `VI`), chụp ảnh từng màn hình trên cả Desktop (`1366×850`) và Mobile (`390×844`).
   - Đối chiếu từng ảnh mới chụp với ảnh gốc trong tài liệu feedback của User.
   - Đăng ký mã `UF-YYYYMMDD-NN` vào `master_test_registry.json` + `MASTER_DEPLOY_TEST_CASES.md` + `scripts/qc_master_pre_post_deploy_suite.py` và chạy `npm run test:deploy-gate` đạt `100% PASS`.

---

## 3. Tiêu Chuẩn Kiểm Thử Bắt Buộc Trước Khi Báo Cáo ("Test Tất Cả Nội Dung & Test Impact")

Mọi nhiệm vụ (`NEW_FEATURE`, `BUG_FIX`, `USER_FEEDBACK`) chỉ được coi là kiểm thử đạt yêu cầu khi vượt qua đủ **4 Tầng Kiểm Thử**:

| Tầng kiểm thử | Nội dung bắt buộc kiểm tra | Công cụ / Lệnh chuẩn |
| :--- | :--- | :--- |
| **Tầng 1: Unit, Model & Transaction** | • Kiểm tra logic model, format giờ/ngày, tính điểm tự động, tạo mã tự động (`LP001`) đồng thời không trùng.<br>• Kiểm tra `runTransaction` chống ghi đè khi 2 người cùng lưu 1 giáo án. | `node tests/lesson_plan_transaction/test_transaction.mjs` |
| **Tầng 2: Security Rules & Backend API** | • Chạy trên Firebase Auth + Firestore Emulator với bộ `firestore.rules` thật của toàn dự án.<br>• Kiểm tra đủ **7 Roles** + tài khoản `disabled`/`deleted` + đổi role: chứng minh `401`/`403 PERMISSION_DENIED` khi đọc trộm lương, hợp đồng, học phí, PII hoặc sửa trái quyền.<br>• Nếu có upload file: upload nhị phân thật (`PDF`, `XLSX`, `PNG`, `MP3`, `MP4`), chứng minh quyền Drive và dọn tệp mồ côi. | `firebase emulators:exec --only auth,firestore "..."` |
| **Tầng 3: Impact Regression 7 Roles (Kiểm thử Tác động)** | • Đăng nhập lần lượt các vai trò bị ảnh hưởng liên đới (`admin`, `director`, `academic`, `teacher`, `lesson_planner`, `accountant`, `student`) để chắc chắn việc thêm tính năng mới hoặc siết `firestore.rules` **KHÔNG làm gãy** Dashboard, Courses, Curriculum Levels, Schedules, Classroom, Attendance, Exercises, Lesson Q&A, Contracts/Payroll, Tuition, Users. | Playwright E2E (`headless=True`, `wait_until='domcontentloaded'`) |
| **Tầng 4: Responsive 8 Chỉ số & Master Deploy Gate** | • Desktop (`1366×850`) & Mobile (`390×844`): `scrollWidth <= innerWidth` (`Zero Overflow-X`), nút di động $\ge 40\text{px}$, không rớt chữ tiền tệ/giờ học (`nowrap`), không cắt chữ `...` trên Tab.<br>• Xóa sạch 100% dữ liệu test trong khối `finally`.<br>• Chạy `npm run build:ci` & `npm run test:deploy-gate` đóng dấu SHA-256 `100% PASS`. | `npm run build:ci`<br>`npm run test:deploy-gate` |

---

## 4. Checklist 12 Điểm Tự Kiểm Toán Cho AI Agent Trước Khi Báo Cáo Sếp Bảo

Trước khi viết câu trả lời báo cáo hoàn thành, Agent bắt buộc tự tích đủ **12/12 mục**:

- [ ] **1. Có Spec:** Đã tạo/cập nhật file đặc tả trong `docs/specs/<ten_task>.spec.md` kèm Ma trận Test Case 5 Trục.
- [ ] **2. Đúng Cấu trúc 5 Lớp (`Rule 01`):** Module có đủ `index.jsx`, `<Module>Page.jsx` gọn nhẹ, `models/`, `hooks/`, `services/` (`extends BaseModuleService`), `components/`; không dồn tất cả vào 1 file khổng lồ, không import chéo module.
- [ ] **3. Đánh giá Tác động (`Rule 02`):** Không tự ý sửa tính năng ngoài phạm vi; mọi thay đổi ở `core/` hoặc `shared/` đều giữ tương thích ngược 100%.
- [ ] **4. Chuẩn RBAC 7 Roles & PII/Fee Guard (`Rule 04`):** Đã khóa cả ở UI lẫn `firestore.rules` / Backend API cho toàn bộ 7 vai trò.
- [ ] **5. Song ngữ VI/EN & Định dạng Giờ Mỹ 12h:** Không sót chuỗi tiếng Việt cứng khi bật EN; giờ học hiển thị chuẩn `7:00 - 9:10pm` và `whiteSpace: 'nowrap'`.
- [ ] **6. Chống Mất Dữ Liệu Gõ Phím & Optimistic UI 0ms:** Form soạn thảo giữ nguyên nội dung đang gõ khi qua 3,5 giây; thao tác Thêm/Sửa/Xóa/Switch cập nhật tức thì không cần F5.
- [ ] **7. Chạy Ngầm Trình Duyệt 100%:** Toàn bộ Playwright dùng `headless=True`, `args=['--headless=new']`, `wait_until='domcontentloaded'` (tuyệt đối không dùng `networkidle`, không bật cửa sổ làm phiền màn hình).
- [ ] **8. Tệp Nhị Phân Thật:** Mọi luồng upload/preview đã test bằng tệp nhị phân thật (`.pdf`, `.xlsx`, `.png`, `.mp3`, `.mp4`), không giả lập bằng chuỗi URL.
- [ ] **9. Đã Chạy Impact Test Đa Vai Trò:** Đã kiểm tra các module cũ liên quan không bị `403` hay lỗi giao diện.
- [ ] **10. Zero-Residue Teardown:** Khối `finally` đã xóa sạch 100% tài khoản test, lớp test, câu hỏi test, thông báo test và tệp Drive test.
- [ ] **11. Đã Tích Hợp `qc-test-integrator`:** Đã đăng ký vào `docs/quality/master_test_registry.json`, cập nhật `MASTER_DEPLOY_TEST_CASES.md`, thêm E2E assertion vào `scripts/qc_master_pre_post_deploy_suite.py` và chạy `npm run test:deploy-gate` đạt `100% PASS`.
- [ ] **12. Kỷ Luật Git & Production:** Tuyệt đối **CHƯA** tự ý chạy `git commit`, `git push`, hay `firebase deploy` lên Production khi Sếp Bảo chưa yêu cầu rõ bằng lời.
