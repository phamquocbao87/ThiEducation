# SPEC: Chuẩn Hóa Định Dạng Ngày Buổi Học, Khắc Phục Lỗi Sĩ Số `undefined` & Bổ Sung Bộ Lọc / Sắp Xếp Theo Lớp & Ngày Trên Bảng Điểm Danh & Nhận Xét (`/class-attendance-evaluation`)

- **Mã tài liệu:** `FB-20261205-02`
- **Phân loại:** `USER_FEEDBACK` (kèm xử lý triệt để lỗi dữ liệu `Present: undefined` / `NaN Date Sort` phát hiện trực tiếp trên ảnh chụp phản hồi)
- **Nguồn yêu cầu:** Phản hồi trực tiếp từ người dùng ngày `05/12/2026` kèm ảnh chụp màn hình tab `Attendance & Session Evaluations` (`/class-attendance-evaluation`)
- **Trạng thái:** APPROVED & VERIFIED — PASS 100% UNIT + E2E + MASTER DEPLOY GATE

---

## 1. Bóc Tách 1-to-1 Phản Hồi Người Dùng & Lỗi Thực Tế Trên Ảnh Chụp

| Mã điểm | Màn hình / Thành phần | Vai trò bị ảnh hưởng | Nội dung phản hồi / Hiện trạng thực tế | Nguyên nhân gốc rễ (`Root-Cause`) | Giải pháp chuẩn hóa |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **FB-01** | `/class-attendance-evaluation` (`SessionEvaluationTable`, `StudentAttendancePersonalView`) & `EvaluationHistoryDrawer` | `admin`, `director`, `academic`, `teacher`, `student` | Cột `Session Date` hiển thị lẫn lộn `2026-11-17` (`YYYY-MM-DD`) với `17/11/2026` (`DD/MM/YYYY`), đồng thời rớt dòng gãy chữ `2026-12-\n04`. | Ca live lưu `classroomDate()` (`YYYY-MM-DD`), trong khi đánh giá bù (`buildStudentEvaluation`) nhận `session.date` (`DD/MM/YYYY`); UI render chuỗi thô không qua bộ chuẩn hóa và thiếu `whiteSpace: 'nowrap'`. | Chuẩn hóa hiển thị thống nhất 100% về `DD/MM/YYYY` (`17/11/2026`, `04/12/2026`) kèm `whiteSpace: 'nowrap'`; đồng thời chuẩn hóa `buildStudentEvaluation` lưu `YYYY-MM-DD` xuống DB cho dữ liệu mới. |
| **FB-02** | `SessionEvaluationService` & `ClassroomRealtimeService` | Toàn bộ vai trò xem lịch sử đánh giá | Bản ghi tháng 11 (`2026-11-17`, `17/11/2026`) nhảy lên trên đầu bảng trước cả tháng 12 (`2026-12-04`). | `new Date('17/11/2026')` trả về `Invalid Date` (`NaN`), làm vỡ tính bắc cầu của `Array.prototype.sort` trong V8. | Xây dựng hàm thuần `parseSessionDateMs` & `resolveSessionSortTimestamp` xử lý chính xác cả `DD/MM/YYYY`, `YYYY-MM-DD`, `sessionStart` và `createdAt` (0% `NaN`). |
| **FB-03** | `/class-attendance-evaluation` (`SessionEvaluationTable` & `StudentAttendancePersonalView`) | `admin`, `director`, `academic`, `teacher`, `student` | Chưa có công cụ Sort / Lọc để Giáo vụ & Giáo viên kiểm tra nhanh theo từng Lớp hoặc theo Ngày học. | Bảng `SessionEvaluationTable` chưa gắn thanh Filter/Sort và chưa khai báo `sorter` trên cột `Session Date` & `Online Classroom`. | Bổ sung **Thanh Lọc Lớp & Sắp Xếp (Toolbar)** (`Lọc theo lớp`, `Sort: Ngày mới nhất / Ngày cũ nhất / Theo lớp A→Z / Theo lớp Z→A`, nút `Đặt lại`) đồng bộ 2 chiều với **Click Sort trên tiêu đề cột**; hỗ trợ Mobile `390px` 100% full-width (`height: 40px`). |
| **FB-04** | `/class-attendance-evaluation` (`SessionEvaluationTable` — cột `Class Attendance`) | `admin`, `director`, `academic`, `teacher` | Dòng `17/11/2026` hiển thị `Present: undefined` và `Absent: undefined`. | Buổi học đánh giá bù chỉ ghi `studentEvaluations`, chưa có `presentCount` / `absentCount` từ `buildAttendance`, UI nối chuỗi trực tiếp `${record.presentCount}`. | Chuẩn hóa qua `normalizeSessionEvaluationRecord` (`attendance.model.js`) & `buildStudentEvaluation`: tự động tính `presentCount`, `absentCount`, `unmarkedCount` là số nguyên $\ge 0$ từ `presence` / `presentIds` / `roster` / `studentEvaluations` (tuyệt đối 0% `undefined`). |
| **FB-05** | Popover `X Student Feedbacks` (`SessionEvaluationTable`) | `admin`, `director`, `academic`, `teacher` | Popover nhận xét đang hiện mã cứng `HVxxx` khó đối chiếu tên học viên. | Chưa ánh xạ `studentId` sang tên hiển thị học viên từ `realStudents`. | Ánh xạ `English Name (Full Name) · HVxxx` an toàn, tuyệt đối không lộ SĐT phụ huynh hay học phí (`0% PII / Fee Leak`). |

---

## 2. Thiết Kế Kiến Trúc 5 Lớp (`Rule 01` & `Rule 02`)

1. **`src/shared/utils/classSessionUtils.js` (Shared Pure Date Helpers — Backward Compatible 100%):**
   - Xuất thêm `parseSessionDateMs(value)` và `normalizeSessionDateIso(value)` bên cạnh `normalizeSessionDateKey(value)` (`DD/MM/YYYY`), hỗ trợ mọi định dạng `YYYY-MM-DD`, `DD/MM/YYYY`, ISO timestamp, `Date`, Firestore `Timestamp`.
2. **`src/shared/models/classroom.model.js`:**
   - Trong `buildStudentEvaluation`: Chuẩn hóa trường `date` lưu xuống Firestore về chuẩn `YYYY-MM-DD` (`normalizeSessionDateIso(...) || classroomDate(...)`), đồng thời tính bổ sung `presentCount` / `absentCount` an toàn nếu bản ghi chưa có điểm danh trực tuyến trước đó.
3. **`src/modules/attendance/models/attendance.model.js` (Domain Model Layer):**
   - Định nghĩa `EVALUATION_SORT_MODES` (`DATE_DESC`, `DATE_ASC`, `CLASS_ASC`, `CLASS_DESC`).
   - Hàm thuần `normalizeSessionEvaluationRecord(record)`: chuẩn hóa `displayDate` (`DD/MM/YYYY`), `dateIso` (`YYYY-MM-DD`), `sortTimestampMs` (số nguyên không bao giờ `NaN`), `presentCount` ($\ge 0$), `absentCount` ($\ge 0$), `unmarkedCount` ($\ge 0$).
   - Hàm thuần `filterAndSortEvaluations(records, { classFilter, sortBy })`: lọc theo lớp (`ALL` hoặc `classId`/`className`) và sắp xếp chính xác theo Ngày hoặc theo Lớp (khi sort theo Lớp, tự động xếp các buổi trong cùng 1 lớp theo ngày mới nhất lên đầu).
4. **`src/modules/attendance/services/SessionEvaluationService.js` & `src/shared/services/ClassroomRealtimeService.js`:**
   - Thay thế `new Date(a.date)` dễ gây `NaN` bằng `normalizeSessionEvaluationRecord` / `parseSessionDateMs` để danh sách từ Firestore luôn được chuẩn hóa và sắp xếp mới nhất chuẩn xác ngay từ tầng Service.
5. **`src/modules/attendance/components/SessionEvaluationTable.jsx`, `StudentAttendancePersonalView.jsx`, `AttendancePage.jsx` & `EvaluationHistoryDrawer.jsx`:**
   - Giao diện song ngữ 100% (`VI` / `EN`), cột ngày `whiteSpace: 'nowrap'`, thanh công cụ `Filter by Class` + `Sort by (Date / Classroom)` đồng bộ 2 chiều với sorter cột bảng, chuẩn Mobile `390×844` (`width: '100%', height: 40, borderRadius: 8`, `Zero Overflow-X`).

---

## 3. Ma Trận Phân Quyền 7 Roles (`Rule 04`)

| Vai trò (`Role`) | Quyền trên `/class-attendance-evaluation` | Quy tắc cô lập dữ liệu & Bảo mật PII / Học phí |
| :--- | :--- | :--- |
| **`admin`**, **`director`**, **`academic`** | Xem toàn bộ các lớp, lọc theo bất kỳ lớp nào, sort theo Lớp / Ngày, xem nhận xét từng học viên. | Bảo toàn quyền quản trị đào tạo. |
| **`teacher`** | Chỉ xem các buổi học thuộc lớp mình phụ trách (`scopedAttendances`). Lọc trong phạm vi các lớp mình dạy & sort theo Lớp / Ngày. | **Ẩn 100%** học phí, link Zalo và SĐT phụ huynh. |
| **`student`** | Chỉ xem cổng cá nhân (`StudentAttendancePersonalView`), ngày chuẩn `DD/MM/YYYY` + sort ngày Mới nhất / Cũ nhất. | Cô lập 100% dữ liệu cá nhân, không thấy học viên hay lớp khác. |
| **`accountant`**, **`lesson_planner`** | Chặn truy cập `403` trên `/class-attendance-evaluation` theo `PermissionService`. | Giữ nguyên ranh giới phân quyền hiện hành. |

---

## 4. Ma Trận Kiểm Thử 5 Trục Thực Tế (`5-Axis Test Matrix`)

1. **Trục 1 — Unit & Pure Model Logic (`tests/attendance/test_evaluation_date_and_sort.mjs`):**
   - Kiểm chứng hỗn hợp ngày `'2026-11-17'`, `'17/11/2026'`, `'2026-12-04'`, timestamp `sessionStart` đều hiển thị đồng nhất `'17/11/2026'`, `'04/12/2026'` và sort `DATE_DESC` đặt tháng 12 lên trước tháng 11 chuẩn 100% (0% `NaN`).
   - Kiểm chứng bản ghi thiếu `presentCount`/`absentCount` không bao giờ trả `undefined` mà tính đúng từ `presence` / `studentEvaluations`.
   - Kiểm chứng 4 chế độ sort (`DATE_DESC`, `DATE_ASC`, `CLASS_ASC`, `CLASS_DESC`) và lọc theo lớp (`classFilter`).
2. **Trục 2 — Network & Real Cloud Firestore Data:**
   - Tải trực tiếp collection `session_evaluations` thực tế trên môi trường chạy thật, kiểm chứng bản ghi lịch sử `17/11/2026` hiển thị số nguyên hợp lệ (0 chuỗi `undefined` trên toàn trang).
3. **Trục 3 — Phân Quyền 7 Roles RBAC & Impact Regression:**
   - Kiểm tra `academic` (`ACA404`), `teacher` (`GV952` — chỉ thấy lớp mình dạy, 0% lộ Zalo/PII/Fee), `student` (`HV196` — view cá nhân đồng nhất format ngày `DD/MM/YYYY`), `lesson_planner` (`LP101` -> `403`).
4. **Trục 4 — Thiết Bị Kép Responsive (`1366×850` Desktop & `390×844` Mobile):**
   - Assert `scrollWidth <= innerWidth` (`Zero Overflow-X`), không rớt chữ ngày (`whiteSpace: 'nowrap'`), bộ lọc trên Mobile cao $\ge 40\text{px}$ full-width `100%`.
5. **Trục 5 — Zero Residue Teardown & Master Deploy Gate:**
   - Kiểm thử E2E không ghi rác lên DB; đăng ký `FB-20261205-02` vào `master_test_registry.json`, `MASTER_DEPLOY_TEST_CASES.md`, `scripts/qc_master_pre_post_deploy_suite.py` và chạy `npm run build:ci && npm run test:deploy-gate` đạt `100% PASS`.
