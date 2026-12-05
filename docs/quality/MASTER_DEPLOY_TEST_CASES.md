# BỘ TEST CASE TỔNG CƯỠNG CHẾ KHI THỰC HIỆN QUY TRÌNH DEPLOY (`MASTER DEPLOY TEST SUITE`)

> **Mục đích:** Đây là sổ tay & danh mục **Test Case Tổng hợp (Cumulative Master Regression Gate)** bắt buộc chạy tự động qua script [`scripts/qc_master_pre_post_deploy_suite.py`](file:///Volumes/DATA/projects/ThiEducation/scripts/qc_master_pre_post_deploy_suite.py) (`npm run test:deploy-gate`) ở **Bước 2 (Pre-Deploy trên Localhost/DEV)** và **Bước 8 (Post-Deploy trên Production)** theo đúng [`.agents/rules/07_qc_and_it_audit_protocol.md`](file:///Volumes/DATA/projects/ThiEducation/.agents/rules/07_qc_and_it_audit_protocol.md).
> **Nguyên tắc khóa chốt:** Bất kỳ 1 Test Case nào `FAIL` $\rightarrow$ **CHẶN ĐỨNG LỆNH DEPLOY NGAY LẬP TỨC**.

---

## I. LỆNH THỰC THI CHUẨN TRONG QUY TRÌNH DEPLOY

1. **Trước khi Build & Deploy (trên Localhost / DEV DB):**
   ```bash
   npm run test:deploy-gate
   ```
2. **Ngay sau khi Deploy lên Môi trường DEV (`https://dev.lakeducation.edu.vn`):**
   ```bash
   python3 scripts/qc_master_pre_post_deploy_suite.py --base-url https://dev.lakeducation.edu.vn --readonly
   ```
3. **Ngay sau khi Deploy lên Production (`https://erp.lakeducation.edu.vn` / `https://bk.lakeducation.edu.vn`):**
   ```bash
   python3 scripts/qc_master_pre_post_deploy_suite.py --base-url https://erp.lakeducation.edu.vn --readonly
   ```

---

## II. MA TRẬN CÁC NHÓM TEST CASE TỔNG HỢP

### PHẦN A — Trọn Bộ 9 Hạng Mục Phản Hồi `user-01.pdf` (`U01-01` $\rightarrow$ `U01-09`)

| Mã TC | Vai Trò | Màn Hình Kiểm Thử | Nội Dung Assert Tự Động | Tiêu Chuẩn PASS |
| :---: | :---: | :--- | :--- | :--- |
| **U01-01** | `student` | `/courses-classes` $\rightarrow$ `ClassRosterDrawer` | Kiểm tra header & body bảng học viên chính thức + học thử | Ẩn 100% cột `Tuition Status`, ẩn 100% cột `Parent Contact` & `0` SĐT phụ huynh lộ ra |
| **U01-02** | `student` | `/courses-classes` | Kiểm tra nút góc phải, KPI cards & thanh Tabs | Ẩn 100% nút `Student Management` (không bị lỗi `403`), ẩn 4 KPI toàn trường, ẩn Tab `Curriculum Levels` |
| **U01-03** | `student` (`EN`) | `/courses-classes` & `ClassRosterDrawer` | Quét toàn bộ text hiển thị khi bật ngôn ngữ `EN` | `0` chuỗi tiếng Việt còn sót (`Lịch học khởi tạo...`, `Tết Dương Lịch`, `Nghỉ Tết...`, `Đang học ổn định`, `Chuẩn bị khai giảng`) |
| **U01-04** | `student` | `/zoom-schedules` (`Live Class Schedules`) | Kiểm tra badge giờ trên thẻ lịch tuần & bảng lịch | Hiển thị chuẩn 12h Mỹ (`7:20 - 9:20pm`, `6:00 - 7:00pm`...), `0` chuỗi giờ 24h (`19:20`, `21:20`, `18:00`) |
| **U01-05** | `student` & `teacher` | `/class-attendance-evaluation` (`Attendance & Evaluation`) | Kiểm tra tiêu đề tên lớp trên Banner HV & `ActiveClassCards` của GV | Cụm giờ `7:20-9:20 pm` được bọc `nowrap`, chữ `"pm"` nằm trên cùng 1 dòng với số giờ, không bị rớt lẻ dòng |
| **U01-06** | `teacher` / `academic` (`EN`) | `/class-attendance-evaluation` (`ActiveClassCards`) | Kiểm tra dòng `Schedule:` và `Operating Status:` | `Schedule:` hiển thị giờ Mỹ `(7:20 - 9:20pm)`; `Operating Status:` dịch chuẩn tiếng Anh (`Upcoming Start` / `Active & Ongoing`) |
| **U01-07** | `student` | `/dashboard` (`Dashboard Overview`) | Kiểm tra cả 2 vị trí: Banner `Upcoming Session` & thẻ `Enrolled Classes & Lesson Preparation` | Cả 2 vị trí hiển thị chuẩn giờ Mỹ (`Mon, Wed, Fri (7:20 - 9:20pm)`), không còn giờ 24h `(19:20 - 21:20)` |
| **U01-08** | `teacher` | `/courses-classes` $\rightarrow$ `ClassRosterDrawer` | Đăng nhập `GV952` mở danh sách lớp `LH004` | Ẩn 100% cột `Tuition Status`, ẩn 100% cột `Parent Contact` (`0` SĐT phụ huynh lộ ra), ẩn 100% link Zalo |
| **U01-09** | `teacher` vs `academic` | `/courses-classes?tab=curriculum` | So sánh danh sách `Curriculum Levels` giữa `GV952` (dạy G5), `GV791` (dạy G1) và `ACA404` (Giáo vụ) | `GV952` chỉ thấy đúng `1` level (`WONDERS-G5`); `GV791` chỉ thấy đúng `1` level (`WONDERS-G1`); `ACA404` thấy đầy đủ `8` levels |

---

### PHẦN B — Trọn Bộ 6 Hạng Mục `Gợi ý điều chỉnh website` (Thẻ 3, Thẻ 4) & Bảng Giao Việc IT (`WT34-01` $\rightarrow$ `WT34-06`)

| Mã TC | Vai Trò | Màn Hình Kiểm Thử | Nội Dung Assert Tự Động | Tiêu Chuẩn PASS |
| :---: | :---: | :--- | :--- | :--- |
| **WT34-01** | `teacher` / `student` | `/english-exercises` | Chế độ `Manual Homework Note` & tương thích bài `0 items` | Có nút chuyển `Manual Homework Note`, nhãn `📋 Manual Note` trên 1 dòng, mở làm bài không báo lỗi trống câu hỏi |
| **WT34-02** | `student` / `teacher` | `/english-exercises` & `/dashboard` | Cột `Assigned Date` (`Ngày Giao Bài`) & thứ tự ưu tiên | Có cột `Assigned Date` ở cả Exercise Bank, Student Submissions và Student Exercises; bài mới nhất đứng đầu Trang 1 |
| **WT34-03** | `academic` / `student` | `/user-management/:id/edit`, `/english-exercises`, `/dashboard`, `/my-profile/edit` | Tài khoản `IXL Learning` của bé (`ixlUsername`, `ixlPassword`, `ixlSigninUrl`) | Giáo vụ cấp được; Học viên xem/hiện mật khẩu/copy 1 chạm ở Exercises + Learning Corner; khóa cứng không cho HV tự sửa |
| **WT34-04** | `academic` / `student` | `/classroom/:id?tab=curriculum`, `Book Reader`, `/dashboard` | Mục tiêu bài học chuẩn sách Wonders (`Reading Lesson Goals` & `Writing Lesson Goals`) | Hiển thị rõ 2 khối `📖 Reading Lesson Goals` & `✍️ Writing Lesson Goals` đa dòng, thay thế hoàn toàn thanh `60+/30+ mins` cũ |
| **WT34-05** | `academic` / `student` | `LessonPlanEditorModal` & `ClassroomCurriculumPanel` | Đa dòng cho `Text Set & Essential Questions` (`lessonTitle`) | Cho phép nhấn Enter tách dòng `Text Set` (dòng 1) và `Essential Question` (dòng 2), giải mã sạch ký tự `&` (không bị `&amp;`) |
| **WT34-06** | `teacher` | `/english-exercises` (`Student Submissions` & `ExerciseReviewModal`) | Hiển thị nổi bật `Tên Tiếng Anh` (`englishName`) của học sinh cho GV bản xứ | Dòng chính in đậm `Subin`, `Hannah`, `Sam`...; đủ 7 cột vừa khít màn hình Desktop `1366px` không bị cắt chữ |

---

### PHẦN C — Cổng An Toàn Hạ Tầng, Responsive Kép & Zero-Residue (`INFRA-01` $\rightarrow$ `INFRA-04`)

| Mã TC | Hạng Mục Kiểm Toán | Nội Dung Assert Tự Động | Tiêu Chuẩn PASS |
| :---: | :--- | :--- | :--- |
| **INFRA-01** | Multi-Hosting Build Gate | Chạy `scripts/verify_deployment_safety.mjs` & `npm run build:ci` (3 gói `dist`, `dist/landing`, `dist/erp`) | `10/10` safety checks PASS, `0` build errors |
| **INFRA-02** | Responsive Overflow-X Kép | Đo `document.documentElement.scrollWidth <= window.innerWidth` trên cả Desktop (`1366×840`) và Mobile (`390×844`) qua 6 màn hình chính | Không tràn ngang dù chỉ `1px` |
| **INFRA-03** | Native Teacher Isolation Guard | Quét toàn bộ DOM của `GV952` trên Courses, Roster, Attendance, Submissions | `0` link/nhãn `Zalo`, `0` học phí VNĐ, `0` SĐT phụ huynh |
| **INFRA-04** | Zero Test-Data Residue | Đối chiếu tổng số bản ghi trên DB trước & sau khi chạy kịch bản Write E2E | Dọn sạch `100%` dữ liệu test tạm trong khối `finally` |

---

### PHẦN D — Các Hạng Mục Tính Năng Mới, Feedback & Bugfix Bổ Sung Tích Lũy

| Mã TC | Phân Loại | Vai Trò | Màn Hình | Nội Dung Nghiệp Vụ | Tiêu Chuẩn PASS |
| :---: | :---: | :---: | :--- | :--- | :--- |
| **BG-20261201-01** | `BUG_FIX` | `teacher` | `/class-attendance-evaluation` | Khôi phục bảng điểm danh buổi học | Mỗi dòng hiển thị một nhãn có mặt và vắng, tối đa một nhãn chưa điểm danh, không lồng thẻ |
| **FT-20261201-02** | `NEW_FEATURE` | `academic` | `/classroom/LH004` | Bảo toàn bản nháp giáo án khi dừng gõ | Nội dung tiêu đề chưa lưu vẫn nguyên vẹn sau 3,5 giây và hủy không ghi dữ liệu |
| **FT-20261201-03** | `NEW_FEATURE` | `admin,academic,lesson_planner` | `/user-management/new, /lesson-plans, /contracts-payroll` | Vai trò chuyên viên và truy cập giao diện giáo án | Admin và giáo vụ chọn được role, chuyên viên mở được giáo án và bị chặn giao diện lương |
| **BG-20261201-02** | `BUG_FIX` | `teacher,lesson_planner` | `/lesson-plans, /lesson-qa` | Thông báo định tuyến và cache strict an toàn | Thông báo strict ghi thành công có targetKeys đúng và cache; lỗi ghi bị báo lỗi và không cập nhật cache |
| **FT-20261202-01** | `NEW_FEATURE` | `lesson_planner,teacher,academic,student,accountant,director,admin` | `/lesson-plans` | Kho Tài Liệu Riêng Tư, Phân Hệ 5 Lớp Giáo Án & Cô Lập 7 Vai Trò | Hai tab Class Lesson Plans & Private Reference Materials hiển thị sạch không trắng trang; lesson_planner thấy nút Upload Riêng Tư; teacher bị chặn /lesson-plans |
| **INFRA-20261202-02** | `INFRA_SECURITY` | `system` | `firestore.rules` | Kiểm toán Ma Trận Firestore Rules 7 Vai Trò & Transaction Cạnh Tranh | test_full_firestore_rules.py & test_transaction.mjs PASS 100% trên Emulator |
| **FT-20261202-02** | `NEW_FEATURE` | `lesson_planner,academic,director` | `/lesson-plans, /lesson-qa` | Bộ lọc giáo án 5 tiêu chí, giờ Mỹ 12h & nhắc tự động trước 24h | Bộ lọc lớp/buổi/ngày/trạng thái hoạt động chuẩn, giờ học chuẩn Mỹ 12h (pm), nhắc 24h idempotent chỉ gửi active LP & Giáo vụ (không spam Giám đốc) |
| **INFRA-05** | `INFRA_SECURITY` | `admin,director,academic,teacher,lesson_planner,accountant,student` | `Firestore Rules & 7-Role Impact` | Bảo mật Firestore 7 Roles, tách Lương/PII (staff_directory) & Chống hồi quy | Lesson Planner bị chặn 403 trên payrolls/contracts/tuitions/users khác; đủ 7 Roles hoạt động 0 lỗi Overflow-X trên Desktop 1366px & Mobile 390px |
| **BG-20261202-01** | `BUG_FIX` | `admin,director,academic,teacher` | `/classroom/LH002?tab=evaluation` | TipTap v3 bảo toàn nhận xét & trạng thái Online khi chuyển nhiều buổi đánh giá liên tiếp | Đổi liên tiếp các buổi trong Chọn Buổi Học Cần Đánh Giá giữ nguyên 100% số lượng và nội dung nhận xét, hợp nhất Online từ scheduleHistory, 0 cảnh báo duplicate Underline |
| **INFRA-20261202-03** | `INFRA_SECURITY` | `admin,all-roles` | `/dashboard,/lesson-plans` | Phase 0+1 PROD Firestore Rules Cutover Readiness: In-Place SessionTokenUpgradeModal, AdminAuthCoverageCard & Stage 2a/2b 71-User Emulator Matrix | AdminAuthCoverageCard renders security counters & Phase 2 readiness; legacy token-less session renders in-place SessionTokenUpgradeModal without redirecting away or unmounting route DOM; Stage 2a & Stage 2b PROD rules pass 71-user 21-collection Firebase Emulator assertions |
| **BUG-20261202-02** | `BUG_FIX` | `lesson_planner,director` | `/dashboard` | Sửa lỗi rò rỉ banner Giám đốc sang Lesson Planner & hiển thị LessonPlannerOverviewPanel | LP001 trên /dashboard (EN/VI, Desktop 1366px & Mobile 390px) hiển thị banner Lesson Planner Workspace / Không Gian Chuyên Viên Soạn Giáo Án, [data-testid=lesson-planner-overview-panel], tiến độ giáo án từng lớp, 0 text Giám đốc (520/68/Thu học phí/Chi lương), 0 pageerror/PERMISSION_DENIED, 0 overflow-x; DIR505 giữ nguyên Executive Director Dashboard |
| **FB-20261202-01** | `USER_FEEDBACK` | `lesson_planner,academic` | `/lesson-plans,/classroom/LH002` | Thống nhất 1 component LessonPlanEditorModal dùng chung giữa /lesson-plans và /classroom/:classId | Mở /lesson-plans bấm btn-open-class-plan-LH002 hiển thị LessonPlanEditorModal thống nhất (lesson-plan-modal-title chứa Author Lesson Plan:, btn-template-wonders, select-schedule-session, input-lesson-plan-unit-week, input-lesson-plan-title, lesson-objectives-editor, input-reading-lesson-goals, input-writing-lesson-goals, btn-save-lesson-plan), 0 overflow-x trên 1366px & 390px, không vỡ /classroom/LH002 |
| **BUG-20261202-03** | `BUG_FIX` | `student` | `/dashboard` | Post-class active reading timer must remain monotonic without resetting to preClassSeconds on flush | check_reading_timer_post_class_bug_20261202_03 |
| **FT-20261202-04** | `NEW_FEATURE` | `admin,director,accountant,teacher,lesson_planner` | `/contracts-payroll` | Real-data aggregation & responsive Desktop/Mobile UI on /contracts-payroll | check_contracts_payroll_aggregation_ft_20261202_04 |
| **BUG-20261202-04** | `BUG_FIX` | `student` | `/dashboard` | ConductScoreService material progress & evaluatePrepStatus POST_READ status for post-class completion | check_conduct_score_post_read_bug_20261202_04 |
| **FT-20261203-01** | `NEW_FEATURE` | `academic,director,accountant,teacher` | `/contracts-payroll` | Quy trình 4 bước Lương GV (GV thưởng/trừ có lý do + Audit Log → GĐ duyệt/trả → KT chi) & Bộ lọc 5 trạng thái | test_teacher_payroll_workflow.mjs PASS 2/2; Firestore rules cho academic đọc/ghi payrolls; /contracts-payroll hiển thị Segmented 5 trạng thái, nút Thưởng/Trừ & Chốt gửi GĐ (academic), GĐ Duyệt (director), Tick Chi lương (accountant), Lịch sử Log đầy đủ, Zero Overflow-X 1366px & 390px |
| **FB-20261203-02** | `USER_FEEDBACK` | `lesson_planner,teacher,academic,student` | `/lesson-plans,/classroom/LH002,/classroom/LH004` | Sổ trực tiếp Session Roadmaps & Lesson Plans đa buổi trên /lesson-plans + Ghi chú bàn giao buổi dạy Giáo viên (teacher_session_notes) | test_tab5_teacher_note_and_planner.mjs PASS 2/2; Firestore Rules Emulator 8 assertions PASS; LP001 thấy inline-session-roadmap-* chuyển buổi và teacher-session-note-box (read-only), ẩn course-program-vault; GV952/ACA404 thấy input-teacher-session-note & btn-save-teacher-session-note; HV196/HV768 ẩn 100% teacher-session-note-box; Zero Overflow-X 1366px & 390px |
| **FT-20261203-03** | `NEW_FEATURE` | `student,teacher,accountant` | `/english-exercises` | Liên thông dự án độc lập LakExerciseHub (2.476 kỹ năng Wonders, SSO 60s, mở kép & đồng bộ điểm 2 chiều) | Thẻ PracticeHubBannerCard hiển thị đúng cho Student/Teacher (ẩn 100% với Accountant); Desktop có cả Mở Toàn Màn Hình & Mở Nhúng Tại Chỗ; Mobile 390px ẩn nút nhúng và đạt Zero Overflow-X |
| **FT-20261204-01** | `NEW_FEATURE` | `teacher,student` | `/english-exercises` | Chế độ Import Bài tập & Game từ LakExerciseHub (HUB_LINKED) trong form Tạo Bài Tập & đồng bộ tự động vào Bài Nộp Học Viên | Modal Tạo Bài Tập có tab Import LAK Hub hiển thị tốt trên Desktop & Mobile 390px; Học sinh mở /english-exercises không bị lỗi tải dữ liệu và bài tập cũ giữ nguyên 100% |
| **FB-20261204-01** | `USER_FEEDBACK` | `admin,director,academic,accountant,teacher` | `/contracts-payroll` | Nhóm bảng lương theo từng Giáo viên (giữ hiển thị Lớp đang dạy & sổ xuống chi tiết các kỳ lương) | Dòng tổng hợp Giáo viên hiển thị sẵn các lớp đang dạy (LH002, LH004) khi thu gọn; bấm Sổ xuống / Thu gọn mở chi tiết từng kỳ lương tháng với đầy đủ nút 4 bước theo quyền, không cắt cột trên Desktop 1366px & Mobile 390px |
| **FB-20261204-02** | `USER_FEEDBACK` | `admin,director,academic,accountant,teacher` | `/contracts-payroll` | Sổ xuống bảng lương Giáo viên tách từng lớp học thành từng hàng riêng & Thưởng chuyên cần / Khấu trừ theo lớp | Khi sổ Giáo viên xuống, có bao nhiêu lớp đang dạy (LH002, LH004) thì hiển thị bấy nhiêu hàng riêng biệt; bấm Thưởng/Trừ trên hàng lớp nào mở Modal gắn sẵn đúng mã lớp đó và cộng chuẩn thành tiền từng lớp |
| **FB-20261204-03** | `USER_FEEDBACK` | `teacher` | `/english-exercises` | Form Tạo Bài Tập bố cục Studio 2 vùng tối ưu diện tích & sắp xếp LAK Hub theo 6 Chủ đề sư phạm (PK -> G12) | Modal Tạo Bài Tập hiển thị bố cục 2 cột trên Desktop (1366x850) và 1 cột Zero Overflow-X trên Mobile (390x844); Thư viện LAK Hub tự động sắp xếp từ Pre-K -> Lớp 12 (không nhảy G12 lên đầu), gom nhóm 6 Chủ đề sư phạm, ẩn mã kỹ thuật LAK-*, hỗ trợ chip Khối đang dạy, tìm kiếm tiếng Việt và chọn nhanh Hạn nộp |
| **FT-20261204-02** | `NEW_FEATURE` | `teacher` | `/english-exercises` | Multi-Select Thư viện LAK Hub + Giỏ bài đã chọn & Lưu + Giao ngay hàng loạt cho Lớp học trong 1 cú click | Giáo viên tích chọn nhiều bài tập & game từ Thư viện LAK Hub, quản lý trong Giỏ bài đã chọn (xem thử, gỡ lẻ, đặt nhãn đợt giao) và chọn 1 hoặc nhiều Lớp phụ trách để Lưu & Giao hàng loạt trong 1 click (0ms Optimistic UI, chống trùng ID, RBAC cô lập lớp theo GV, Mobile 390px Zero Overflow-X) |
| **FT-20261204-03** | `NEW_FEATURE` | `teacher` | `/classroom/:id?tab=curriculum` | Import Multi-Select Bài tập & Game LAK Hub (IXL) vào Modal Soạn Giáo Án cho 4 vai trò + Trình chiếu Phòng học & Đồng bộ Bài về nhà chống trùng | 4 vai trò (admin, director, academic, teacher) mở LessonPlanEditorModal thấy khối Import LAK Hub tự lọc cấp độ lớp, gắn nhãn Trên lớp / Về nhà, trình chiếu tương tác ngay tại phòng học và đồng bộ chống trùng sang /english-exercises; lesson_planner ẩn UI nhưng bảo toàn 100% dữ liệu khi lưu |
| **FB-20261205-01** | `USER_FEEDBACK` | `teacher,academic,student,accountant` | `/dashboard,/pre-class-prep` | Bổ sung nút Remind Students (theo lớp, hàng loạt & cá nhân) cho tài khoản Giáo viên trên Dashboard & /pre-class-prep | GV952 thấy nút Remind Students trên TeacherPreClassPrepCard (/dashboard), trong Drawer chi tiết lớp và Remind All / Remind trên /pre-class-prep; truy vấn lớp/học viên tuân thủ Firestore Rules; ẩn 100% SĐT Phụ huynh, Zalo & Học phí; Desktop 1366px & Mobile 390px đạt Zero Overflow-X |
| **BG-20261205-01** | `BUG_FIX` | `student` | `/dashboard` | Chuẩn hóa mốc giờ bắt đầu buổi học (sessionStartMs) theo ngày giáo án (lessonPrep.date) để học viên đọc trước buổi tương lai luôn được tính 100% PREPARED | test_session_start_ms.mjs PASS 2/2; resolveLessonPlanSessionStartMs ghép chuẩn lessonPrep.date với startTime & baseTimezoneOffset thay vì lấy nhầm ca học hiện tại; bảo toàn 100% hiển thị lịch sử BUG-20261202-03 & BUG-20261202-04 |
| **FT-20261205-01** | `NEW_FEATURE` | `admin,director,academic,accountant,student,teacher,lesson_planner` | `/tuition-fees & /courses-classes` | Phân hệ Học phí theo Lớp + Điều chỉnh cá nhân (+/-) + Cửa hàng & Duyệt Top-Up (IXL/Học liệu) + VietQR + Upload minh chứng Drive + Tick Đã đóng/Đóng 1 phần | Động cơ tính học phí/công nợ/VietQR pass 4/4 unit test; Lớp học hiện học phí tháng cho HV & Quản lý (0% lộ cho GV/Soạn giáo án); Giáo vụ/GĐ/Admin thấy đủ công cụ Điều chỉnh, Top-Up, VietQR, Tick Đã đóng; Kế toán Read-Only 100%; HV thấy cổng học phí cá nhân + VietQR + Top-Up Store; Zero Overflow-X trên 1366px & 390px |
| **FB-20261205-02** | `USER_FEEDBACK` | `admin,director,academic,teacher,student` | `/class-attendance-evaluation` | Đồng nhất định dạng ngày DD/MM/YYYY (chống NaN sort & Present: undefined) và bổ sung bộ Lọc theo Lớp + Sort theo Ngày/Lớp tại mục Nhận xét | test_evaluation_date_and_sort.mjs PASS 4/4; mọi dòng ngày trên SessionEvaluationTable & StudentAttendancePersonalView hiển thị thống nhất DD/MM/YYYY trên 1 dòng, 0% Present: undefined; hỗ trợ lọc riêng từng lớp và Sort theo Ngày (Mới nhất/Cũ nhất) & theo Lớp (A->Z/Z->A) đồng bộ tiêu đề cột; Mobile 390px full-width 40px Zero Overflow-X |
| **BG-20261205-02** | `BUG_FIX` | `lesson_planner,teacher,academic,director,admin` | `/lesson-plans & /classroom/:id?tab=curriculum` | Sửa dứt điểm lỗi kẹt vòng lặp tự mở lại LessonPlanEditorModal khi vào qua URL deep-link (?classId=&session=) và bổ sung scrollToFirstError + Conflict Banner | Mở từ Dashboard [Edit Session / Author Now] hoặc URL /lesson-plans?classId=LH004&session=11 tự tiêu thụ & xóa sạch classId/session khỏi URL; bấm Cancel, nút X, phím Escape hoặc Lưu đều đóng dứt điểm 100% (0% tự bật lại); mở lại cùng deep-link lần 2 vẫn hoạt động; bật scrollToFirstError & đồng bộ conflictBanner trên /classroom/:id; Mobile 390px Zero Overflow-X |
| **BG-20261205-03** | `BUG_FIX` | `admin,director,academic,teacher,student` | `/courses-classes` | Kiểm toán 62 Modal/Drawer toàn hệ thống & khóa lỗi tự bật mở lại ClassFormDrawer / ClassRosterDrawer khi vào qua URL deep-link (?classId=&action=edit|roster) | Truy cập /courses-classes?tab=classes&classId=LH004&action=roster|edit tự mở đúng Drawer, khóa quyền canManage cho action=edit và xóa sạch classId/action khỏi URL (giữ nguyên tab); đóng Drawer bằng nút X/Cancel không bao giờ tự bật mở lại khi danh sách lớp cập nhật; Desktop 1366px & Mobile 390px Zero Overflow-X |
