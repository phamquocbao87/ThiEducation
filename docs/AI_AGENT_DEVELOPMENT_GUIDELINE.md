# MASTER GUIDELINE: QUY TRÌNH PHÁT TRIỂN TÍNH NĂNG MỚI, FIX BUG, KIẾN TRÚC VIBE-CODE, DỮ LIỆU & BẢO MẬT — LAK EDUCATION

> **Tài liệu chuẩn hóa trung tâm cho mọi AI Agent & Developer** khi làm việc trên dự án **LAK EDUCATION** (`lakeducation.com` / `lakeducation.edu.vn`).  
> Tài liệu này tổng hợp toàn bộ quy chuẩn từ `.agents/rules/01` $\rightarrow$ `08`, `AGENTS.md`, `GEMINI.md` và các kỹ năng `.agents/skills/` thành **1 bản hướng dẫn thực chiến duy nhất**.

---

## MỤC LỤC NHANH
1. [Cấu trúc thư mục chuẩn dự án Vibe-Code (`ThiEducation`)](#1-cấu-trúc-thư-mục-chuẩn-dự-án-vibe-code-thieducation)
2. [Nguyên tắc Kỹ thuật Phần mềm & Kỷ luật chống AI "Code Hình Dung Lý Thuyết"](#2-nguyên-tắc-kỹ-thuật-phần-mềm--kỷ-luật-chống-ai-code-hình-dung-lý-thuyết)
3. [Quy trình chuẩn phát triển Tính năng mới (`NEW_FEATURE`)](#3-quy-trình-chuẩn-phát-triển-tính-năng-mới-new_feature)
4. [Quy trình chuẩn sửa lỗi (`BUG_FIX`) & Xử lý phản hồi (`USER_FEEDBACK`)](#4-quy-trình-chuẩn-sửa-lỗi-bug_fix--xử-lý-phản-hồi-user_feedback)
5. [Đánh giá Impact (Impact Analysis) & Bắt buộc Re-test + Cổng `qc-test-integrator`](#5-đánh-giá-impact-impact-analysis--bắt-buộc-re-test--cổng-qc-test-integrator)
6. [Các nguồn dữ liệu hiện tại, Cách Access & Tầng lưu trữ](#6-các-nguồn-dữ-liệu-hiện-tại-cách-access--tầng-lưu-trữ)
7. [Kiến trúc Bảo mật (Security), Phân quyền 7 Roles RBAC & Cách ly Môi trường](#7-kiến-trúc-bảo-mật-security-phân-quyền-7-roles-rbac--cách-ly-môi-trường)
8. [Bộ Thư viện & Công cụ chuẩn của Dự án](#8-bộ-thư-viện--công-cụ-chuẩn-của-dự-án)

---

## 1. Cấu trúc thư mục chuẩn dự án Vibe-Code (`ThiEducation`)

Dự án tuân thủ **Clean Modular Architecture** tách biệt 3 tầng (`core` / `shared` / `modules`) kết hợp khu vực đặc tả, kiểm thử và quy chuẩn AI Agent:

```text
ThiEducation/
├── .agents/                               # [BỘ NÃO QUY CHUẨN CHO AI AGENT]
│   ├── hooks.json                         # PreToolUse hook chặn `firebase deploy` nếu chưa qua deploy-gate
│   ├── rules/                             # Quy chuẩn 01 -> 08 (Architecture, Isolation, Coding, RBAC, Cloud, QC, Lifecycle)
│   └── skills/
│       ├── lak-dev-lifecycle/SKILL.md     # Quy trình 7 cổng bắt buộc cho mọi task code/fix
│       └── qc-test-integrator/SKILL.md    # Quy trình tích hợp Test Case tổng & đóng dấu deploy gate
│
├── docs/                                  # [TÀI LIỆU ĐẶC TẢ & CHẤT LƯỢNG]
│   ├── AI_AGENT_DEVELOPMENT_GUIDELINE.md  # Tài liệu hướng dẫn tổng hợp này
│   ├── DATABASE_AND_BACKEND_STRATEGY.md   # Phân tích kiến trúc Firestore + Cloud Functions
│   ├── specs/                             # BẮT BUỘC có `<task_id>.spec.md` trước khi sửa code
│   └── quality/
│       ├── MASTER_DEPLOY_TEST_CASES.md    # File Test Case chung toàn hệ thống (bằng chữ)
│       ├── master_test_registry.json      # Registry JSON các Test Case đã đăng ký
│       └── .deploy_gate_stamp.json        # Dấu SHA-256 mã nguồn `src/` đã qua kiểm thử
│
├── scripts/                               # [CÔNG CỤ KIỂM THỬ, GATE & TỰ ĐỘNG HÓA]
│   ├── qc_master_pre_post_deploy_suite.py # Bộ Playwright E2E tổng (Desktop + Mobile + Binary Upload)
│   ├── register_test_case.mjs             # CLI đăng ký Test Case vào Registry & Markdown
│   ├── run_master_deploy_gate.mjs         # Cổng kiểm tra trước deploy (`npm run test:deploy-gate`)
│   ├── verify_deployment_safety.mjs       # Chốt chặn Fail-Closed chống deploy nhầm DEV/PROD
│   └── pre_deploy_hook_guard.mjs          # Hook chặn lệnh `firebase deploy` trần
│
├── tests/                                 # [UNIT / MODEL / SECURITY EMULATOR TESTS]
│   ├── classroom/
│   ├── lesson_plan_transaction/
│   └── lesson_planner_security/
│
├── firestore.rules                        # Luật bảo mật server-side cho toàn bộ Firestore collections
├── firestore.prod.stage2a.rules / 2b      # Bộ rules nâng cấp theo giai đoạn Production
├── package.json                           # Scripts build/lint/emulator/deploy-gate
│
└── src/
    ├── App.jsx / ErpApp.jsx / LandingApp.jsx
    ├── core/                              # [TẦNG LÕI HẠ TẦNG — CHỈ SỬA KHI ĐƯỢC PHÉP]
    │   ├── context/AuthContext.jsx        # Quản lý phiên đăng nhập & Impersonation
    │   ├── layout/AppLayout.jsx           # Sidebar, Header, Mobile Drawer, Banner DEV
    │   ├── i18n/                          # Từ điển song ngữ VI / EN
    │   └── services/
    │       ├── firebase.js                # Khởi tạo app, db ('lakeducationdb'), auth, storage, emulator isolation
    │       ├── AuthService.js             # Đăng nhập, hash, đồng bộ security_profiles
    │       ├── PermissionService.js       # Ma trận RBAC 7 Roles + Route Guard (`canAccessRoutePath`)
    │       ├── DriveStorageService.js     # Upload/tải/xóa file Google Drive qua Hosting-Store API
    │       └── NotificationService.js     # Gửi thông báo realtime đúng role active
    │
    ├── shared/                            # [TẦNG DÙNG CHUNG TOÀN HỆ THỐNG]
    │   ├── services/
    │   │   ├── BaseModuleService.js       # Lớp cha: `scopeByRole`, `searchByKeyword`, `generateId`
    │   │   ├── ClassroomRealtimeService.js# Lắng nghe realtime lớp học, buổi học, live status
    │   │   ├── ClassRecordingsDirectoryService.js
    │   │   └── ZoomBackendGateway.js      # Cổng gọi Cloud Function `lakZoomApi`
    │   ├── components/                    # DataTable, MaterialPreviewModal, v.v.
    │   ├── hooks/                         # useZoomClassesLiveMap, useZoomSyncJobs, ...
    │   ├── utils/                         # formatTimeRange12h, scheduleUtils (sortClassesSmartly), searchUtils
    │   └── data/mockData.js               # Dữ liệu mẫu khởi tạo / fallback
    │
    └── modules/                           # [TẦNG PHÂN HỆ ĐỘC LẬP — 18 MODULES]
        └── <module_name>/                 # (attendance, classroom, contracts, courses, curriculum, dashboard,
            │                              #  exercises, landing, lesson-plans, lesson-qa, lesson-reader,
            │                              #  materials, pre-class-prep, schedules, students, tuition, users, zoom-sync)
            ├── index.jsx                  # [1] Public Entry Point duy nhất (chỉ export <Module>Page)
            ├── <Module>Page.jsx           # [2] Layout mỏng (< 250 dòng), ghép Tabs & Sub-components
            ├── models/<module>.model.js   # [3] Pure Domain Logic: Enum, Hằng số, Công thức tính, Schema
            ├── hooks/use<Module>Controller.js # [4] Controller Hook: State, Filter, Dirty-Buffer >= 3.5s
            ├── services/                  # [5] Mỗi tính năng con = 1 Class kế thừa BaseModuleService
            │   └── <SubFeature>Service.js
            └── components/                # [6] Mỗi tính năng con = 1 UI Component độc lập
                └── <SubFeature>Panel.jsx
```

---

## 2. Nguyên tắc Kỹ thuật Phần mềm & Kỷ luật chống AI "Code Hình Dung Lý Thuyết"

### 2.1. Chống AI "Code Hình Dung Lý Thuyết" (Evidence-First Coding)
1. **Cấm đoán mò cấu trúc:** Trước khi viết hoặc sửa bất kỳ dòng code nào, Agent **BẮT BUỘC** đọc file thật (`read_file` theo vùng dòng) và tìm kiếm thực tế (`grep`) để xác minh:
   - Tên hàm, tên class, tham số truyền vào và kiểu dữ liệu trả về.
   - Tên field thực tế trong Firestore document (ví dụ: `enrolledClassIds` vs `classesEnrolled`, `teacherId`, `presence` vs `attendanceStatus`).
   - Tên collection trong `COLLECTION_NAME` (xem Bảng mục 6).
2. **Cấm sửa theo kiểu "vá tạm":** Không dùng `setTimeout(...)` mù quáng để chờ state, không dùng `try { ... } catch {}` nuốt lỗi im lặng, không hardcode dữ liệu giả vào logic nghiệp vụ.
3. **Coding theo đúng mô hình (Model-Driven 6 Lớp):**
   - **Pure Logic ở `models/`:** Mọi công thức tính điểm, chuẩn hóa trạng thái (`evaluatePrepStatus`, `sortClassesSmartly`, `formatTimeRange12h`), enum, schema mặc định đặt ở `models/` hoặc `shared/utils/` dưới dạng **hàm thuần (pure function)** để test trực tiếp bằng Node mà không cần bật trình duyệt.
   - **Data Access ở `services/`:** Mọi lệnh đọc/ghi Firestore, Drive, Zoom API nằm trong `services/` kế thừa `BaseModuleService`. UI Component **tuyệt đối không** gọi trực tiếp `getDocs(collection(db, ...))` bừa bãi nếu đã có Service.
   - **State & Sync ở `hooks/`:** Điều phối state, xử lý `onSnapshot`, bảo vệ input đang gõ bằng `localEditsRef` (`dirty` buffer $\ge 3.5\text{s}$), cập nhật `0ms` Optimistic UI.
   - **View ở `components/` & `<Module>Page.jsx`:** Chỉ render dữ liệu, dùng `useLanguage()` cho 100% nhãn VI/EN, `whiteSpace: 'nowrap'` cho tiền tệ & giờ học.

### 2.2. Nguyên tắc Kỹ thuật Phần mềm Cốt lõi
- **Single Responsibility & 1 Sub-Feature = 1 Class:** Không nhồi nhiều tính năng vào 1 Service hay 1 Component $> 400$ dòng.
- **Module Isolation (`Rule 02`):** Không import chéo file nội bộ giữa Module A và Module B; chỉ giao tiếp qua `index.jsx` hoặc đưa phần dùng chung lên `src/shared/`.
- **Clean Payload:** Luôn lọc bỏ giá trị `undefined` trước khi ghi Firestore (`sanitizeFirestoreData`), và dùng `runTransaction` với `expectedUpdatedAt` cho các form có nguy cơ 2 người sửa cùng lúc (như Giáo án).
- **Zero-Refresh & Persistence Integrity:** Thêm/Sửa/Xóa/Switch phải cập nhật UI ngay lập tức (`0ms`) và giữ nguyên sau khi nhấn `F5` (không để auto-sync làm "sống lại" bản ghi đã xóa).

---

## 3. Quy trình chuẩn phát triển Tính năng mới (`NEW_FEATURE`)

Khi nhận yêu cầu xây dựng tính năng/module mới, Agent đi tuần tự **7 Cổng bắt buộc** (xem thêm [`.agents/skills/lak-dev-lifecycle/SKILL.md`](file:///Volumes/DATA/projects/ThiEducation/.agents/skills/lak-dev-lifecycle/SKILL.md)):

1. **Cổng 1 — Khảo sát Codebase & Lập Spec (`docs/specs/<feature>.spec.md`):**
   - Quét `PermissionService.js`, `ErpApp.jsx`, `AppLayout.jsx`, `firestore.rules`, và các module liên quan.
   - Viết file `docs/specs/<feature>.spec.md` **TRƯỚC KHI CODE**: nêu rõ In-scope / Out-of-scope, Schema Firestore, Ma trận phân quyền **7 Roles**, và **Ma trận Test Case 5 Trục** (Binary Payload, Network/CORS, RBAC 7 Roles, Responsive Desktop `1366×850` & Mobile `390×844`, Zero-Residue Teardown).
2. **Cổng 2 — Thiết kế & Code đúng Mô hình 6 Lớp (`Rule 01`):**
   - Tạo đủ `index.jsx`, `<Module>Page.jsx`, `models/`, `hooks/`, `services/` (`extends BaseModuleService`), `components/`.
   - Đăng ký route & menu trong `ErpApp.jsx`, `AppLayout.jsx`, và `PermissionService.js` (cả `accessMatrix` lẫn `canAccessRoutePath`).
3. **Cổng 3 — Khóa Bảo mật Server-side (`firestore.rules` + Cloud Function):**
   - Không bao giờ chỉ ẩn nút trên UI React. Cập nhật `firestore.rules` đúng theo 7 Roles và kiểm chứng bằng Firebase Emulator.
4. **Cổng 4 — Chuẩn UI Song ngữ VI/EN, Giờ Mỹ 12h & Mobile-First:**
   - Hỗ trợ đầy đủ `VI` / `EN`, giờ học dạng `7:00 - 9:10pm` (`nowrap`), kiểm tra `Zero Overflow-X` (`scrollWidth <= innerWidth`) trên cả Desktop `1366×850` và Mobile `390×844`, nút bấm di động $\ge 40\text{px}$.
5. **Cổng 5 — Kiểm thử Thực tế & Đánh giá Impact (xem Mục 5):**
   - Chạy Unit/Model test + Emulator Security test + Upload file nhị phân thật (`.pdf`, `.xlsx`, `.mp4`, `.png` — cấm giả lập URL) + Playwright E2E (`headless=True`, `args=['--headless=new']`, `wait_until='domcontentloaded'`).
   - Khối `finally` dọn sạch 100% dữ liệu test trên Firestore & Drive.
6. **Cổng 6 — Tự động gọi `qc-test-integrator` & Chạy Deploy Gate:**
   - Đăng ký Test Case (`FT-YYYYMMDD-NN`) qua `node scripts/register_test_case.mjs`, thêm assertion vào `scripts/qc_master_pre_post_deploy_suite.py`, chạy `npm run build:ci && npm run test:deploy-gate` đạt `100% PASS`.
7. **Cổng 7 — Báo cáo Nghiệm thu & Kỷ luật Git:**
   - Báo cáo kèm đường dẫn spec, danh sách file sửa, kết quả Pass từng Test Case và ảnh chụp màn hình chứng minh.
   - **TUYỆT ĐỐI KHÔNG** tự ý `git commit`, `git push`, hoặc `firebase deploy` khi Sếp Bảo chưa ra lệnh.

---

## 4. Quy trình chuẩn sửa lỗi (`BUG_FIX`) & Xử lý phản hồi (`USER_FEEDBACK`)

### 4.1. Quy trình `BUG_FIX` (Root-Cause-First)
1. **Bước 1 — Tái hiện lỗi & Tìm Nguyên nhân Gốc rễ (Cấm đoán mò):**
   - Truy vết từ dưới lên hoặc trên xuống theo chuỗi: `UI Component` $\rightarrow$ `Controller Hook` $\rightarrow$ `Service` $\rightarrow$ `Model` $\rightarrow$ `Firestore / Rules / Backend`.
   - Ghi nhanh `docs/specs/BUG_<YYYYMMDD>_<ten_loi>.spec.md` (Triệu chứng, Nguyên nhân gốc + số dòng file, Phạm vi ảnh hưởng, Test Case xác nhận).
   - **Viết test tái hiện lỗi trước** (xác nhận chạy ra `FAIL` đúng như user phản ánh).
2. **Bước 2 — Sửa đúng tầng kiến trúc:**
   - Lỗi công thức/trạng thái $\rightarrow$ sửa ở `models/` hoặc `shared/utils/`.
   - Lỗi đọc/ghi/lọc quyền $\rightarrow$ sửa ở `services/` hoặc `firestore.rules`.
   - Lỗi mất chữ khi realtime update $\rightarrow$ sửa ở `hooks/` (`localEditsRef` dirty buffer).
   - **Quét đồng bộ toàn hệ thống:** Nếu lỗi liên quan đến quy chuẩn chung (ví dụ định dạng giờ, nhãn song ngữ, ẩn PII), phải tìm mọi màn hình dùng chung logic đó để sửa triệt để 100%, không sửa chắp vá 1 chỗ.
3. **Bước 3 — Bắt buộc Re-test + Impact Regression + Ghi vào Bộ Test Tổng:**
   - Chạy lại test tái hiện $\rightarrow$ chuyển thành `PASS`.
   - Chạy test các chức năng/vai trò liên quan (Impact Regression) xem có sinh lỗi phụ không.
   - Đăng ký mã `BG-YYYYMMDD-NN` qua `qc-test-integrator` vào `scripts/qc_master_pre_post_deploy_suite.py` để lỗi không bao giờ tái phát.

### 4.2. Quy trình `USER_FEEDBACK`
- Bóc tách 1-to-1 từng điểm từ tin nhắn/Excel/PDF (`FB-01`, `FB-02`...), lập bảng đối chiếu hiện trạng (`Đạt` / `Chưa đạt`), viết `docs/specs/SPEC_FEEDBACK_<ten_dot>.spec.md`, sửa đồng bộ toàn hệ thống, chụp ảnh đối chiếu 1-to-1 Desktop & Mobile, và đăng ký mã `UF-YYYYMMDD-NN` vào `qc-test-integrator`.

---

## 5. Đánh giá Impact (Impact Analysis) & Bắt buộc Re-test + Cổng `qc-test-integrator`

> **Kỷ luật tự động kích hoạt:** Mọi task `NEW_FEATURE`, `BUG_FIX`, `USER_FEEDBACK` đều **BẮT BUỘC** thực hiện bước Đánh giá Impact và Re-test đầy đủ dù Sếp Bảo không nhắc lại.

### 5.1. Checklist Đánh giá Impact (Thực hiện trước & sau khi code)
1. **Truy vết người gọi (`grep`):** Khi sửa 1 hàm trong `core/`, `shared/`, hoặc `services/`, bắt buộc `grep -rn "<ten_ham>" src/` để liệt kê toàn bộ file đang gọi hàm đó.
2. **Kiểm tra Tác động Vai trò (7 Roles Matrix):** Thay đổi có làm gãy quyền Xem/Sửa của `admin`, `director`, `academic`, `teacher`, `lesson_planner`, `accountant`, `student` không?
3. **Kiểm tra Tác động Dữ liệu & Rules:** Thay đổi schema document có tương thích ngược với dữ liệu cũ trên `lakeducationdb` không? `firestore.rules` có chặn nhầm query hiện tại không?
4. **Kiểm tra Tác động Giao diện:** Desktop (`1366×850`) & Mobile (`390×844`) có bị tràn ngang (`overflow-x`), rớt chữ giờ/tiền tệ, hoặc che nút bấm không?

### 5.2. Mô hình Kiểm thử 4 Tầng & Cổng Khóa Deploy
| Tầng | Phạm vi kiểm tra | Lệnh / Công cụ |
| :--- | :--- | :--- |
| **Tầng 1: Unit & Model** | Logic thuần trong `models/`, `shared/utils/`, Transaction chống ghi đè | `node --test ...` hoặc `node tests/.../*.mjs` |
| **Tầng 2: Rules & Binary API** | `firestore.rules` trên Emulator cho 7 Roles + tài khoản khóa; upload file nhị phân thật lên Drive | `firebase emulators:exec --only auth,firestore "..."` |
| **Tầng 3: Playwright E2E & Impact** | Tái hiện bug/feature + regression các màn hình liên quan trên 7 Roles (`headless=True`, `wait_until='domcontentloaded'`) + `finally` dọn rác | `python3 scripts/qc_master_pre_post_deploy_suite.py` |
| **Tầng 4: Build & Deploy Gate** | Lint + Build 3 bundle (main/landing/erp) + Safety check + Đóng dấu SHA-256 `src/` | `npm run lint && npm run build:ci && npm run test:deploy-gate` |

**Đăng ký bắt buộc vào Bộ Test Tổng (`qc-test-integrator`):**
```bash
node scripts/register_test_case.mjs \
  --id FT-YYYYMMDD-NN \
  --type NEW_FEATURE \
  --title "..." \
  --module "..." \
  --roles "admin,teacher,student" \
  --spec "docs/specs/..." \
  --test-fn "test_..."
```
Sau đó bổ sung hàm kiểm thử thực tế vào `scripts/qc_master_pre_post_deploy_suite.py` và chạy `npm run test:deploy-gate`. (`.agents/hooks.json` sẽ chặn cứng `firebase deploy` nếu `src/` thay đổi mà chưa pass gate).

---

## 6. Các nguồn dữ liệu hiện tại, Cách Access & Tầng lưu trữ

### 6.1. Nguồn 1: Cloud Firestore (Dữ liệu nghiệp vụ chính — Database ID: `lakeducationdb`)
Khởi tạo tại [`src/core/services/firebase.js`](file:///Volumes/DATA/projects/ThiEducation/src/core/services/firebase.js):
```javascript
import { db } from '../../core/services/firebase';
import { collection, doc, getDocs, query, where, onSnapshot, runTransaction } from 'firebase/firestore';
```
> **Lưu ý:** Database ID là `'lakeducationdb'` (KHÔNG phải `(default)`), được bind sẵn trong `export const db = getFirestore(app, 'lakeducationdb')`.

**Danh mục toàn bộ Collections hiện có trong ứng dụng:**
| Nhóm nghiệp vụ | Collection Name | Service / File quản lý chính |
| :--- | :--- | :--- |
| **Danh tính & Bảo mật** | `users`, `security_profiles`, `staff_directory`, `user_audit_logs` | `AuthService`, `UserService`, `UserAuditService`, `AuthContext` |
| **Đào tạo & Lớp học** | `courses`, `classes`, `curriculum_levels` (trong `courses`/`curriculum`), `classroom_live` | `CourseService`, `ClassService`, `ClassroomRealtimeService` |
| **Giáo án & Đọc bài** | `lesson_plans` (hoặc embedded/sub-state trong `classes`), `lesson_reading_logs`, `lesson_student_notes`, `lesson_questions` | `LessonPlanManagementService`, `LessonReadingTrackerService`, `LessonStudentNoteService`, `LessonQuestionService` |
| **Điểm danh, BT & Tài liệu** | `session_evaluations`, `homeworks`, `class_absence_requests`, `learning_materials`, `student_teacher_notes` | `SessionEvaluationService`, `HomeworkAssignmentService`, `AbsenceRequestService`, `MaterialService`, `StudentNoteService` |
| **Bài tập tương tác** | `exercises`, `exercise_assignments`, `exercise_attempts` | `ExerciseAuthoringService`, `ExerciseAssignmentService`, `ExerciseAttemptService` |
| **Tài chính** | `contracts`, `payrolls`, `tuitions` | `TeacherContractService`, `TeacherPayrollService`, `StaffPayrollService`, `TuitionBillingService`, `TuitionPaymentService` |
| **Thông báo & Tác vụ nền** | `notifications`, `zoom_sync_jobs`, `reminder_jobs` | `NotificationService`, `ClassroomRealtimeService`, `useZoomSyncJobs` |

**Quy chuẩn Access Firestore trong code:**
- Đọc 1 lần theo điều kiện: `getDocs(query(collection(db, this.COLLECTION_NAME), where(...)))` — luôn ưu tiên `where(...)` theo `classId` / `studentId` / `teacherId` để khớp `firestore.rules` (tránh bị `PERMISSION_DENIED` khi list toàn collection).
- Realtime: `onSnapshot(...)` trong `hooks/`, bắt buộc trả về hàm `unsubscribe()` trong `useEffect` cleanup.
- Ghi đồng thời / chống ghi đè: `runTransaction(db, async (tx) => ...)` kèm kiểm tra `expectedUpdatedAt`.

### 6.2. Nguồn 2: Firebase Authentication & `security_profiles`
- Quản lý qua `auth` (`src/core/services/firebase.js`), `AuthService.js`, và `AuthContext.jsx`.
- Khi đăng nhập, UID từ Firebase Auth ánh xạ sang `security_profiles/{uid}` (chứa `role`, `userId`, `status`) để `firestore.rules` xác thực quyền server-side.
- Thông tin hiển thị công khai nội bộ (tên, avatar, role — **không chứa lương hay PII nhạy cảm**) đọc từ `staff_directory`.

### 6.3. Nguồn 3: Google Drive Zero-Egress (`hosting-store-api.phuchungvang.com/api`)
Quản lý qua [`src/core/services/DriveStorageService.js`](file:///Volumes/DATA/projects/ThiEducation/src/core/services/DriveStorageService.js):
- **Endpoint:** `https://hosting-store-api.phuchungvang.com/api` (`x-app-id: lakeducation_com`, Root Folder ID: `1Qnw0V08uMBXpvbrXhrLCVqBOsPkKp3Dn`).
- **6 Thư mục chuẩn:** `01_DATABASE_BACKUPS/2026`, `02_YEARLY_CUTOFF_ARCHIVES/2025`, `03_TEACHER_CONTRACTS_PAYSLIPS/`, `04_STUDENT_HOMEWORKS_PROFILES/`, `05_TUITION_BILLS_INVOICES/2026`, `06_CLASS_RECORDINGS_MATERIALS/2026`.
- **Cách upload chuẩn:** Gọi `DriveStorageService.uploadFile(file, { folderPath, onProgress })` (luồng 3 bước Resumable Upload trực tiếp từ browser lên Drive, hỗ trợ tiến trình `0% -> 100%`).
- **Video ghi hình > 100MB:** Chuẩn hóa link nhúng sang `https://drive.google.com/file/d/{fileId}/preview`, gắn `isSessionRecording: true` để cô lập theo lớp và không lọt ra kho học liệu chung `/learning-materials`.

### 6.4. Nguồn 4: Zoom Cloud & Cloud Functions (`lakZoomApi`)
Quản lý qua [`src/shared/services/ZoomBackendGateway.js`](file:///Volumes/DATA/projects/ThiEducation/src/shared/services/ZoomBackendGateway.js):
- Endpoint: `https://us-central1-hosting-store-api.cloudfunctions.net/lakZoomApi` (hoặc `VITE_ZOOM_SYNC_API_URL`).
- Khi gọi `ZoomBackendGateway.call(path, { method, body, actorId, actorRole })`, Gateway tự động gắn header `x-lak-target-env` (`'dev'` trên localhost/dev, `'prod'` trên production) để không bao giờ ghi nhầm dữ liệu phòng học vào môi trường khác.

### 6.5. Nguồn 5: Local Cache & Mock Fallback
- `BaseModuleService` và các service hỗ trợ lưu đệm `localStorage` cho thao tác offline/tombstone (ví dụ `lak_deleted_curriculum_codes`) và fallback dữ liệu mẫu từ `src/shared/data/mockData.js` khi chạy test cục bộ không kết nối mạng.

---

## 7. Kiến trúc Bảo mật (Security), Phân quyền 7 Roles RBAC & Cách ly Môi trường

### 7.1. Bảo mật Kép: UI + Server-side (`firestore.rules`)
Mọi quyền hạn phải khóa ở **cả 2 tầng**:
1. **Tầng UI & Route (`PermissionService.js`):** Dùng `canAccessModule(role, moduleKey)` và `canAccessRoutePath(role, pathname, search)`.
2. **Tầng Database (`firestore.rules`):** Mọi request đều phải đi qua hàm `signedIn()`, `isActive()` (kiểm tra `security_profiles/{uid}.status == 'active'` và `users/{userId}` không bị xóa/khóa).

### 7.2. Ma trận Bảo mật 7 Roles & Các Guard Bất Biến
| Vai trò (`role`) | Phạm vi được phép | Quy tắc Cấm & Cô lập Tuyệt đối (Hard Guards) |
| :--- | :--- | :--- |
| **`admin`** | Toàn quyền cấu hình, system health, security profiles, logs | Không tự ý deploy PROD khi chưa qua deploy-gate |
| **`director`** | Điều hành toàn trung tâm, duyệt lương/hợp đồng, báo cáo tổng hợp | Không spam thông báo vụn từng buổi học |
| **`academic`** | Quản lý khóa/lớp/lịch, giáo viên, học viên, giáo án, duyệt đăng ký | Không sửa cấu hình bảo mật cấp `admin` |
| **`teacher`** | Check-in, điểm danh & nhận xét 4 kỹ năng ELA, bài tập lớp mình | **CẤM 100%**: xem học phí (`feePerMonth`, `totalCourseFee`, `Tuition Status`), link/nút Zalo, SĐT phụ huynh; chỉ xem `Curriculum Levels` của cấp độ mình dạy |
| **`lesson_planner`** | Soạn/đọc giáo án các lớp, kho tài liệu tham khảo riêng tư, trả lời Q&A | **CẤM 100%**: đọc `payrolls`, `contracts`, `tuitions`, `users` full doc (chỉ đọc `staff_directory`), mở Drive `anyone` cho tài liệu riêng tư |
| **`accountant`** | Lương GV/giáo vụ, thu học phí, hóa đơn | Không sửa giáo án, không sửa cấu hình hệ thống |
| **`student`** | Xem lớp mình ghi danh, thời khóa biểu, tài liệu lớp, bài tập, điểm/nhận xét bản thân, học phí bản thân | **CẤM 100%**: thấy lớp học viên khác, thấy SĐT PH/HV khác, thấy Tab `Curriculum Levels` (kể cả `?tab=curriculum`), tự sửa `enrolledClassIds` ở `/my-profile/edit`, mở Zoom sớm hơn 10 phút |

### 7.3. Cách ly Tuyệt đối 3 Môi trường (`DEV` vs `BACKUP` vs `PROD`)
Cơ chế tự động nhận diện tại [`src/core/services/firebase.js`](file:///Volumes/DATA/projects/ThiEducation/src/core/services/firebase.js) + chốt chặn [`scripts/verify_deployment_safety.mjs`](file:///Volumes/DATA/projects/ThiEducation/scripts/verify_deployment_safety.mjs):
- **Localhost (`localhost:3000` / `127.0.0.1`) & `dev.lakeducation.edu.vn`:** Kết nối **`lakeducation-dev`** (hoặc Emulator nếu bật `VITE_USE_FIREBASE_EMULATOR=true`). Mật khẩu dev chuẩn: `@Bcd1234`.
- **`bk.lakeducation.edu.vn` (`lakeducation-backup`) & `erp.lakeducation.edu.vn` (`lakeducation`):** Kết nối Database thật **`lakeducationdb`** trên project `lakeducation` / `lakeducation-backup`.
- Bất kỳ sai lệch cấu hình `.firebaserc` / `package.json` nào sẽ làm `npm run build` thoát lỗi (`Exit code 1`) ngay lập tức.

---

## 8. Bộ Thư viện & Công cụ chuẩn của Dự án

Dự án đã được trang bị sẵn đầy đủ thư viện chuẩn (kiểm chứng tại `package.json`), **không cần cài thêm thư viện ngoài** nếu không có yêu cầu đặc biệt:
- **UI & Rich Text:** `react` (`^19.2.8`), `antd` (`^6.6.1`), `@ant-design/icons`, `lucide-react`, `@tiptap/react` + `@tiptap/starter-kit` + `@tiptap/extension-underline`, `antd-img-crop`.
- **Routing & i18n:** `react-router-dom` (`^7.18.2`), `i18next` + `react-i18next`.
- **Backend SDK & Security & Media:** `firebase` (`^13.2.0`), `bcryptjs`, `browser-image-compression`, `slugify`.
- **Lint, Build & Test:** `oxlint` (`npm run lint`), `vite` (`npm run build:ci`), Node built-in `node:test` (cho Unit/Model test `.mjs`), Firebase Emulator (`npm run emulators`), Python `playwright` (`scripts/qc_master_pre_post_deploy_suite.py`), và `npm run test:deploy-gate`.
