---
name: lak-dev-lifecycle
description: Quy trình chuẩn 7 cổng (BA Spec -> Clean 5-Layer Architecture -> 7-Role RBAC & Firestore Rules -> Bilingual/Mobile-First UI -> Real Binary & Impact E2E Testing -> qc-test-integrator Master Deploy Gate -> Evidence Report) bắt buộc cho mọi AI Agent khi phát triển Tính năng mới (NEW_FEATURE), Sửa lỗi (BUG_FIX) hoặc Xử lý phản hồi người dùng (USER_FEEDBACK) trên dự án LAK EDUCATION. Kích hoạt ngay lập tức trước khi bắt đầu bất kỳ task code/fix nào trong ThiEducation.
---

# LAK EDUCATION — Standard Development Lifecycle Skill (`NEW_FEATURE` / `BUG_FIX` / `USER_FEEDBACK`)

Bất kỳ khi nào bạn (AI Agent hoặc Subagent) nhận yêu cầu **(1) Làm tính năng mới (`NEW_FEATURE`)**, **(2) Sửa lỗi (`BUG_FIX`)**, hoặc **(3) Chỉnh sửa theo phản hồi người dùng (`USER_FEEDBACK`)** trên dự án **LAK EDUCATION** (`/Volumes/DATA/projects/ThiEducation`), bạn **BẮT BUỘC** đọc và thực thi tuần tự 7 bước dưới đây — **tự động hoàn toàn, dù người dùng không nhắc lại**.

> 🤖 **Tự Động Kích Hoạt QC Impact & Test Case Architect (Bắt Buộc Dù User Quên Gọi):**
> Mọi Agent phải tự động thực thi (hoặc gọi subagent theo [`.agents/skills/qc-test-integrator/SKILL.md`](file:///Volumes/DATA/projects/ThiEducation/.agents/skills/qc-test-integrator/SKILL.md)) để: **(a)** phân tích & tạo Test Case chính, **(b)** đánh giá Impact các module/hook/service/role liên đới, **(c)** tạo thêm các Test Case liên quan (Impact Regression), và **(d)** lưu tất cả vào bộ Test Case tổng (`MASTER_DEPLOY_TEST_CASES.md`, `master_test_registry.json`, `qc_master_pre_post_deploy_suite.py`) để khi chạy kiểm thử là quét đầy đủ 100%.

> 📖 **Tài liệu Master Guideline tổng hợp:** [`docs/AI_AGENT_DEVELOPMENT_GUIDELINE.md`](file:///Volumes/DATA/projects/ThiEducation/docs/AI_AGENT_DEVELOPMENT_GUIDELINE.md)  
> 📖 **Quy chuẩn chi tiết 7 cổng:** [`.agents/rules/08_feature_bug_feedback_lifecycle.md`](file:///Volumes/DATA/projects/ThiEducation/.agents/rules/08_feature_bug_feedback_lifecycle.md)

---

## Bước 1: Phân Loại Task, Đánh Giá Tác Động (`Rule 02`) & Viết Đặc Tả BA (`Spec-First`)
1. Xác định đúng loại công việc:
   - **`NEW_FEATURE`:** Chức năng, màn hình, API hoặc vai trò người dùng mới.
   - **`BUG_FIX`:** Lỗi logic, lỗi runtime, lỗi mất chữ khi gõ, lỗi `403`/rò rỉ quyền, lỗi lệch lịch. (Bắt buộc xác định Root-Cause và viết test tái hiện lỗi trước khi sửa).
   - **`USER_FEEDBACK`:** Góp ý giao diện/nghiệp vụ từ người dùng hoặc file PDF/ảnh (như `user-01.pdf`). (Bắt buộc bóc tách bảng 1-to-1 từng điểm để không sót bất kỳ chi tiết nào).
2. Kiểm tra phạm vi ảnh hưởng theo [`.agents/rules/02_module_isolation_rules.md`](file:///Volumes/DATA/projects/ThiEducation/.agents/rules/02_module_isolation_rules.md):
   - Không tự ý sửa sang Module khác ngoài yêu cầu.
   - Nếu cần chạm vào `src/core/`, `src/shared/`, `firestore.rules` hoặc `../hosting-store/functions/`, phải liệt kê rõ rủi ro hồi quy và giữ tương thích ngược 100%.
3. Phát hành file đặc tả **`docs/specs/<ten_task>.spec.md`** kèm **Ma trận Test Case 5 Trục** trước khi sửa code.

---

## Bước 2: Thiết Kế & Code Đúng Kiến Trúc 5 Lớp Tách Biệt (`Rule 01`)
Tuân thủ nghiêm ngặt [`.agents/rules/01_architecture_rules.md`](file:///Volumes/DATA/projects/ThiEducation/.agents/rules/01_architecture_rules.md):
- Mỗi phân hệ tại `src/modules/<module_name>/` bắt buộc tách thành:
  1. `index.jsx` — Public Entry Point duy nhất.
  2. `<Module>Page.jsx` — Khung bố cục mỏng ghép các Sub-features (**cấm** nhồi nhét toàn bộ state, filter, bảng và modal vào 1 file dài hàng nghìn dòng).
  3. `models/<module>.model.js` — Enum trạng thái, hằng số, cấu hình lọc, hàm chuẩn hóa dữ liệu.
  4. `hooks/use<Module>Controller.js` — Quản lý state, bất đồng bộ, chống mất dữ liệu đang gõ (`localEditsRef` $\ge 3.5\text{s}$).
     - **Chống kẹt `0` dòng khi đổi phiên / Cold-Start (`Auth Handoff Guard`):** Hàm `load()` bắt buộc chờ `firebaseAuthReady`, đưa `firebaseAuthUser?.uid` vào dependency array và dùng `Promise.allSettled` cho đa truy vấn.
  5. `services/<SubFeature>Service.js` — Mỗi tính năng con 1 Class riêng `extends BaseModuleService` (dùng Firestore `runTransaction` cho các thao tác đồng thời như cấp mã `LP001` hoặc lưu giáo án có kiểm tra xung đột `expectedUpdatedAt`).
     - **Cấp mã nhân sự/học viên chống đè (`BG-20261211-03`):** Cấm suy ID bằng `count + 1`; bắt buộc dò `allocateUniqueUserCode` (gồm tiền tố `LP`) và kiểm tra `!existingSnap.exists()` bên trong `runTransaction`.
     - Mọi hàm đọc bắt buộc `await auth.authStateReady()` trước `getDocs`/`getDoc`; hàm `scope()` bắt buộc đối chiếu trường mã `*Id` (`assignedById`, `createdBy`, `teacherId`) với `user.id || user.code` (cấm chỉ so trường tên hiển thị).
     - **Đa thiết bị & Dọn `?sso_uid=` (`BG-20261211-04/06/07`):** Mọi luồng đọc/cập nhật liên thiết bị (như đơn xin nghỉ `AbsenceRequestService`) bắt buộc lưu cả `studentId` và `userId`, kiểm tra `remoteExisting` từ `getDoc` nếu thiếu trong state local; `AuthContext` bắt buộc xóa `searchParams.delete('sso_uid')` trong khối `finally`.
  6. `components/<SubFeature>.jsx` — Mỗi tính năng con (Tab, FilterBar, Table, Modal, Drawer) là 1 Component riêng biệt.

---

## Bước 3: Khóa Cứng Phân Quyền 7 Roles & Cô Lập Dữ Liệu Nhạy Cảm (`Rule 04`)
Kiểm tra cả giao diện (`PermissionService.js`) **LẪN** tầng máy chủ (`firestore.rules` + Backend Token Check):
- **7 Roles hệ thống:** `admin`, `director`, `academic`, `teacher`, `lesson_planner`, `accountant`, `student`.
- **Các chốt bảo mật bất biến:**
  - `teacher` (GV bản xứ): Ẩn 100% học phí, ẩn 100% Zalo, ẩn SĐT phụ huynh; Tab `Curriculum Levels` chỉ hiện cấp độ đang dạy.
  - `student`: Chỉ thấy lớp mình học; ẩn Tab `Curriculum Levels` & KPI toàn trường; ẩn SĐT phụ huynh khác; khóa chỉnh sửa lớp ghi danh.
  - `lesson_planner`: Đọc/soạn giáo án mọi lớp, dùng kho tài liệu riêng tư (cấm Drive `anyone`) & trả lời Q&A; **cấm tuyệt đối** truy cập lương (`payrolls`), hợp đồng (`contracts`), học phí (`tuitions`) và PII trong `users` (chỉ tra tên hiển thị qua `staff_directory`).
  - `accountant` trên `/tuition-fees`: Chế độ **Đối soát `Read-Only` 100%** (xem công nợ, bảng kê & biên lai; khóa `403` mọi thao tác sửa phí/tick thu tiền — quyền thu & điều chỉnh học phí thuộc `admin`, `director`, `academic`). Chi tiết tại [`.agents/rules/09_tuition_accrual_and_billing_invariants.md`](file:///Volumes/DATA/projects/ThiEducation/.agents/rules/09_tuition_accrual_and_billing_invariants.md).
  - `firestore.rules`: Đảm bảo mọi collection đang dùng trong toàn bộ ERP đều được khai báo quyền đúng cho 7 Roles để không gây lỗi hồi quy `403 PERMISSION_DENIED` trên các module cũ!
  - **Chống tràn trần `1.000` biểu thức CEL & Kiểm tra O(1) (`BG-20261211-02/05/06`):**
    - Trong rule đã gọi `isActive()` ở đầu, dùng `activeRole()` và `activeUserId()` (`3` AST nodes) thay vì gọi lặp `isAdmin()/isDirector()/isAcademic()/isTeacher()/myUserId()`; kiểm tra PNG Base64 bằng `.size()` + prefix `field[0:32]` thay vì regex `.matches()`.
    - **Switch-Child `familyId` (`BG-20261211-05`):** Không lộ `familyId` sang `staff_directory`; cấp quyền `activeStudentFamilyId()` trên `/users/{userId}` và client dùng truy vấn lọc `where('role', '==', 'student'), where('familyId', '==', familyId)`.
    - **Ghi danh phía Học viên (`BG-20261211-06`):** Tách hàm `saveStudentPendingEnrollment` chỉ cập nhật đúng `['pendingStudentRequests', 'updatedAt']` khớp rule `/classes/{classId}` của `student`.
    - Khi đẩy rule lên sandbox DEV, bắt buộc truyền cờ rõ ràng: `node scripts/restore_dev_firestore_rules.mjs --rules-file firestore.rules`.

---

## Bước 4: Chuẩn Hóa UI/UX Song Ngữ VI-EN, Giờ Mỹ 12h & Mobile-First (`Rule 03` & `Rule 07`)
- **Song ngữ 100% (`useLanguage`):** Khi chuyển sang `EN`, không được sót bất kỳ nhãn tiếng Việt cứng nào.
- **Định dạng giờ chuẩn Mỹ 12h:** Luôn dùng `formatTimeRange12h` / `formatScheduleForViewer` (`7:00 - 9:10pm`) kèm `whiteSpace: 'nowrap'` chống rớt dòng chữ `pm`. Regex kiểm tra cấm giờ 24h trên chuỗi có giây bắt buộc dùng negative lookbehind `(?<!:)\b(?:1[3-9]|2[0-3]):[0-5]\d\b` để không bắt nhầm `:phút:giây`.
- **Responsive 5 Màn Hình (`1440 / 1366 / 1024 / 768 / 390px`):** Bảng nhiều cột dùng `Grid.useBreakpoint()` (`isMobile || screens.lg === false`) để tự chuyển Card ở Tablet `768px` và kiểm tra không cắt cột trên Desktop `1366px`; Desktop & Mobile đạt `Zero Overflow-X`, nút bấm Mobile cao $\ge 40\text{px}$, Modal/Drawer co giãn `width={isMobile ? 'calc(100vw - 24px)' : ...}`.

---

## Bước 5: Kiểm Thử Toàn Diện Chức Năng + Kiểm Thử Tác Động (`Impact Regression`)
1. **Emulator Security & Transaction Tests:** Chạy `firebase emulators:exec --only auth,firestore ...` chứng minh ma trận quyền 7 Roles, khóa tài khoản thu hồi quyền ngay và chống ghi đè đồng thời.
2. **Real Binary Payload Tests:** Mọi chức năng tải/xem tệp phải test bằng tệp nhị phân thật (`.pdf`, `.xlsx`, `.png`, `.mp3`, `.mp4`), cấm chỉ điền chuỗi URL giả.
3. **Playwright E2E & Impact Suite:**
   - Mặc định 100% chạy ngầm: `headless=True`, `args=['--headless=new']`, `wait_until='domcontentloaded'` (tuyệt đối cấm `networkidle`).
   - **Điểm vào SSO & Khôi phục Auth sau F5:** Đường dẫn gốc `/` là Landing Page (không có `.ant-layout-sider`), khi đăng nhập E2E phải vào `/dashboard?sso_uid=<UID>` (bỏ `lak_token_upgrade_deferred` khi test ghi Firestore thật). Các Service truy vấn collection khóa chặt trên `firestore.rules` bắt buộc `await auth.authStateReady()` trước `getDocs`/`getDoc` và lắng nghe `onAuthStateChanged` trong Controller Hook. Nếu thêm collection/rule mới, đồng bộ lên sandbox `lakeducation-dev` bằng `node scripts/restore_dev_firestore_rules.mjs --rules-file firestore.rules` (tuyệt đối không đụng `prod`).
   - **Selector Ant Design v5 & Skeleton Card:** `<InputNumber data-testid="x" />` gắn `data-testid` trực tiếp lên thẻ `<input>` (dùng `[data-testid="x"]`, không viết `[data-testid="x"] input`). Với `<Card loading={loading}>`, luôn `wait_for` một phần tử con bên trong thân Card trước khi đếm nút.
   - **Mốc giờ buổi học (`resolveLessonPlanSessionStartMs`):** Khi tính giờ bắt đầu của một buổi `sessionIndex` bất kỳ (như chấm đọc bài trước giờ học), bắt buộc dùng `resolveLessonPlanSessionStartMs(cls, plan)` (`plan.date + startTime` $\rightarrow$ lịch `sessionIndex`), cấm truyền `Date.now()` vào `findClassSession` làm dính nhầm sang ca đang diễn ra.
   - Kiểm tra cả chức năng vừa làm **LẪN** các module lân cận trên cả 7 Roles để chứng minh **Zero Impact Regression**.
   - **Quy Trình Bắt Buộc Khép Kín Đủ `7 Roles` Khi Kiểm Thử Bài Tập & Game (`/english-exercises` & `LakExerciseHub`):** Tuyệt đối không chỉ test `Preview` hoặc test rời rạc 1–2 Role. Bắt buộc đóng vai tuần tự trên cùng 1 luồng bài tập thực tế (Desktop `1366px` & Mobile `390px`):
     1. **Giảng viên lớp dạy (`teacher` — VD `GV830`):** Chọn/soạn đề $\rightarrow$ `Preview` $\rightarrow$ `Assign` cho Lớp/Học viên mình phụ trách (ẩn 100% Học phí/SĐT/Zalo).
     2. **Học viên trong lớp (`student` — VD `HV311`):** Mở bài từ cả `/english-exercises` và `/dashboard?playAssignmentId=...` $\rightarrow$ thao tác thật từng câu (cả 2 chiều, cố tình làm sai $\ge 1$ câu để kiểm tra bảng giảng bài `Sorry, incorrect...` & làm bù) $\rightarrow$ nộp bài nhận Cúp điểm $\rightarrow$ quay về ERP xác nhận nhảy `1/1` lượt và khóa nút làm lại tức thì (`0ms`).
     3. **Giảng viên chấm bài (`Same-Context Switch` sang `?sso_uid=<teacher>&tab=submissions`):** Đổi phiên ngay trong cùng `BrowserContext` (kiểm chứng tự nạp lại sau khi đổi JWT, không kẹt `0` dòng) $\rightarrow$ đối soát `Auto Score` $\rightarrow$ mở `Review Submission` chấm điểm / ghi `Feedback` và lưu.
     4. **Giáo vụ (`academic` — `ACA404`), Giám đốc (`director` — `DIR505`) & IT Admin (`admin` — `ADM001`):** Kiểm tra quyền quản lý/giám sát toàn trường, thấy đầy đủ kho đề, điểm số và nhận xét của mọi lớp & mọi giảng viên.
     5. **Cô lập chéo & Chặn `403` các Role còn lại:** Giảng viên lớp khác (`GV952`) và Học viên lớp khác (`HV151`) không thấy dữ liệu lớp này; Chuyên viên giáo án (`LP001`) và Kế toán (`ACC330`) bị chặn `403` tại `/english-exercises` (và `LP001` không làm mất bài tập GV khi lưu giáo án).
     6. **Dọn rác `100%` (`finally:`):** Xóa sạch đề test, phân công test và lượt làm test trên cả ERP & Hub.
4. **Zero-Residue Teardown:** Luôn bọc trong `try ... finally` để xóa 100% dữ liệu test trên Firestore và tệp test trên Google Drive.

---

## Bước 6: Bàn Giao Cho `qc-test-integrator` & Đóng Dấu Cổng Deploy
Đọc và thực thi [`.agents/skills/qc-test-integrator/SKILL.md`](file:///Volumes/DATA/projects/ThiEducation/.agents/skills/qc-test-integrator/SKILL.md):
1. Đăng ký Test Case mới:
   ```bash
   node scripts/register_test_case.mjs \
     --id "<FT|BG|FB>-YYYYMMDD-NN" \
     --category "<NEW_FEATURE|BUG_FIX|USER_FEEDBACK>" \
     --role "admin,director,academic,teacher,lesson_planner,accountant,student" \
     --route "/<duong_dan_man_hinh>" \
     --title "<Tiêu đề kiểm thử>" \
     --assert "<Tiêu chuẩn PASS cụ thể>" \
     --source "docs/specs/<spec_file>.spec.md"
   ```
2. Bổ sung hàm `assert_<ten_ham_kiem_thu>` vào [`scripts/qc_master_pre_post_deploy_suite.py`](file:///Volumes/DATA/projects/ThiEducation/scripts/qc_master_pre_post_deploy_suite.py).
3. Chạy kiểm tra biên dịch & cổng khóa Deploy *(đảm bảo cả Vite `:3000` và `LakExerciseHub` `:3100` đang mở; dấu stamp tại `docs/quality/.deploy_gate_stamp.json` có hiệu lực **45 phút** theo `scripts/pre_deploy_hook_guard.mjs`)*:
   ```bash
   npm run lint
   npm run build:ci   # Hoặc `npm run build` trước `test:deploy-gate` khi chuẩn bị deploy để khớp version package.json
   npm run test:deploy-gate
   ```
   *(Phải đạt `100% PASS` và đóng dấu SHA-256 vào `docs/quality/.deploy_gate_stamp.json`).*

---

## Bước 7: Báo Cáo Nghiệm Thu Kèm Bằng Chứng & Kỷ Luật Git/Deploy
- Xuất trình Biên bản nghiệm thu rõ ràng kèm ảnh chụp màn hình Desktop & Mobile và bảng kết quả từng Test Case.
- **TUYỆT ĐỐI CẤM** tự ý chạy `git commit`, `git push`, hoặc `firebase deploy` lên Production (`lakeducation`, `lakeducation-backup`) khi Sếp Bảo chưa ra lệnh trực tiếp.
- **Khi có lệnh `"deploy"` lên PROD từ Sếp Bảo (Bắt buộc chạy đủ toàn bộ các bước khép kín, không bỏ sót):**
  1. Đối chiếu `git diff` & Impact của `ThiEducation` **và** kiểm tra chênh lệch số lượng bài tập/game `LakExerciseHub` giữa Local (`localhost:3100`) vs Production Hub (`hosting-store-api.phuchungvang.com`).
  2. Chạy `npm run lint && npm run build` (nâng version `package.json` & build cả 3 targets `dist/`, `dist/landing/`, `dist/erp/`).
  3. Chạy `npm run test:deploy-gate` đạt `100% PASS` (cấp dấu Pre-Deploy Stamp `< 45m` khớp mã nguồn mới) & dọn sạch `100%` dữ liệu test DEV.
  4. Kiểm tra tương thích ngược dữ liệu PROD (tuyệt đối không đẩy dữ liệu DEV sang PROD) và kiểm tra trạng thái `firestore.rules` PROD (`docs/quality/.prod_rules_cutover_approved.json`; cảnh báo rõ nếu khóa rules PROD chưa mở).
  5. **Bắt buộc đồng bộ/publish toàn bộ bài tập & game `LakExerciseHub` đã `04_AUDITED_VERIFIED`** đang có trên Local nhưng chưa có trên Production Hub (`hosting-store-api.phuchungvang.com`), xác minh số lượng khớp **1-to-1** (0 sót bài).
  6. Chạy `git commit && git tag && git push origin main --tags`.
  7. Deploy Firebase Hosting đồng bộ cùng 1 phiên bản lên đủ 3 tầng: `dev` (`dev.lakeducation.edu.vn`) $\rightarrow$ `backup` (`bk.lakeducation.edu.vn`) $\rightarrow$ `prod` (`erp.lakeducation.edu.vn` & `lakeducation.edu.vn`).
  8. Chạy E2E hậu kiểm kép (DEV + Backup + PROD + xác minh số lượng bài tập/game trên Production Hub) kèm ảnh chụp minh chứng, xuất Biên Bản Nghiệm Thu Kép và dọn sạch `100%` dữ liệu test.
