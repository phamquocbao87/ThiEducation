# Đặc Tả Kiểm Thử Tích Hợp Khép Kín 7 Roles — Bài Tập & Game (`INFRA-20261208-01`)

- **Mã định danh:** `INFRA-20261208-01`
- **Phân loại:** `BUG_FIX` / `INFRA_QUALITY_GATE` (Triển khai quy tắc bắt buộc *Full 7-Role Closed-Loop Exercise & Game Lifecycle E2E* và chống tái phát `BG-20261208-01`)
- **Ngày ban hành:** `2026-12-08`
- **Phạm vi kiểm thử:** `/english-exercises`, `/dashboard` (`StudentHomeworkTasksCard` $\rightarrow$ `?playAssignmentId=...`), `/classroom/LH007?tab=curriculum`, `/lesson-plans`, và `LakExerciseHub` (`SkillPracticeStepper` + `MultiSceneGamePlayer`).

---

## 1. Mục Tiêu Nghiệp Vụ & Kiến Trúc Luồng Khép Kín

Đảm bảo mọi đợt kiểm thử phân hệ **Bài Tập & Game (`Exercises & LakExerciseHub`)** bắt buộc đi xuyên suốt **1 luồng dữ liệu thực tế khép kín qua đủ 7 Roles** (gồm **9 tài khoản thật** để kiểm chứng cô lập chéo giữa các lớp) và chuyển phiên liên tiếp `?sso_uid=A -> ?sso_uid=B` ngay trên **cùng 1 `BrowserContext`**:

| Thứ Tự | Vai Trò (`Role`) | Tài Khoản Thật | Kịch Bản & Tiêu Chuẩn Nghiệm Thu Bắt Buộc |
| :---: | :--- | :---: | :--- |
| **1** | `teacher` *(Giảng viên phụ trách lớp `LH007`)* | `GV830`<br>*(Teacher Aira)* | Ẩn 100% Học phí/SĐT/Zalo; mở `Create Exercise` $\rightarrow$ `Preview` (Drawer nằm dưới DEV banner `26px`, `0` lộ Markdown) $\rightarrow$ tạo & giao **1 Bài Practice (`LAK-G5-PUB-114`)** + **1 Game 5 Phân Cảnh (`LAK-G5-IXLGAME-05`)** cho lớp `LH007` (`WP05`) + gắn 2 hoạt động Hub vào Giáo án `LH007` Buổi 13. |
| **2** | `student` *(Học viên thuộc lớp `LH007`)* | `HV555`<br>*(Charlotte)* | Chuyển phiên cùng trình duyệt `GV830 -> ?sso_uid=HV555`; làm trọn vẹn **Bài Practice 10 câu** từ `/english-exercises` (nối 2 chiều 4 màu + dây SVG, cố tình sai Câu 2 để hiện `Sorry, incorrect...` & làm bù $\rightarrow$ Cúp `100%` $\rightarrow$ khóa `1/1` tức thì `0ms`) **VÀ** mở **Game 5 Phân Cảnh** từ `/dashboard` (`SPLASH -> TUTORIAL -> ACTIVE_STAGE` mất 1 tim `2/3` $\rightarrow$ `BONUS_MINIGAME` $+20\text{ pts}$ $\rightarrow$ `TROPHY_RESULT` $\rightarrow$ khóa `1/1`). |
| **3** | `teacher` *(Giảng viên chấm bài sau đổi phiên)* | `GV830`<br>*(Teacher Aira)* | Chuyển phiên `HV555 -> ?sso_uid=GV830&tab=submissions` trên **cùng `BrowserContext`** kèm giả lập độ trễ `/auth/dev-sso` `4.5s` (`BG-20261208-01`) $\rightarrow$ tự nạp lại khi đổi JWT (không kẹt `0` dòng), thấy đủ 2 bài nộp của `Charlotte`, mở `Review` chấm `+5` điểm thưởng & lưu `Teacher Feedback` cho cả Practice và Game. |
| **4** | `teacher` *(Giảng viên lớp khác — Cô lập chéo)* | `GV952`<br>*(Teacher Maj)* | Chuyển phiên `GV830 -> ?sso_uid=GV952&tab=submissions` (`LH002/LH004/LH005/LH006`) $\rightarrow$ thấy bài lớp mình dạy nhưng **`0%` thấy đề hoặc bài nộp lớp `LH007`**. |
| **5** | `student` *(Học viên lớp khác — Cô lập chéo)* | `HV196`<br>*(Subin — `LH004`)* | Chuyển phiên `GV952 -> ?sso_uid=HV196` $\rightarrow$ **`0%` thấy bài lớp `LH007`** trên cả `/english-exercises`, `/dashboard` và chặn deep-link `?playAssignmentId=<lh007_asg>`. |
| **6** | `academic` *(Giáo vụ toàn trường)* | `ACA404`<br>*(Diễm Quỳnh)* | Chuyển phiên `HV196 -> ?sso_uid=ACA404&tab=submissions` $\rightarrow$ thấy đủ kho đề & 2 bài đã chấm (`105 pts`) kèm nhận xét của `Teacher Aira`. |
| **7** | `director` *(Giám đốc điều hành)* | `DIR505`<br>*(Iris Pham)* | Chuyển phiên `ACA404 -> ?sso_uid=DIR505&tab=submissions` $\rightarrow$ đối soát toàn trường trên cả Desktop `1366px` & Mobile `390px` (`Zero Overflow-X`). |
| **8** | `admin` *(IT System Admin)* | `ADM001`<br>*(Phạm Quốc Bảo)* | Chuyển phiên `DIR505 -> ?sso_uid=ADM001&tab=submissions` $\rightarrow$ kiểm sát toàn diện kho đề, điểm tự động, điểm thưởng và lời phê. |
| **9** | `lesson_planner` *(Chuyên viên giáo án)* | `LP001`<br>*(Hong Nguyen)* | Chuyển phiên `ADM001 -> ?sso_uid=LP001` $\rightarrow$ bị chặn **`403`** tại `/english-exercises` + Firestore `PERMISSION_DENIED` khi đọc `exercise_attempts`; tại `/lesson-plans` ẩn khung chọn Hub và **Preservation Guard** bảo toàn `100%` 2 hoạt động Hub của `GV830` khi `LP001` lưu giáo án `LH007` Buổi 13. |
| **10** | `accountant` *(Kế toán)* | `ACC330`<br>*(Lê Thị Mỹ Dung)* | Chuyển phiên `LP001 -> ?sso_uid=ACC330` $\rightarrow$ bị chặn **`403`** tại `/english-exercises` + Firestore `PERMISSION_DENIED` khi đọc `exercise_attempts`. |

---

## 2. Ma Trận Kiểm Thử 5 Trục (`5-Axis Real Test Matrix`)

1. **Trục 1 — Dữ Liệu & Tương Tác Sân Khấu Thật (`Real Stage & Grading Payload`):** Chấm điểm thật qua `/api/practice-bridge/attempts/check-item` & `/attempts/submit`, đo `getComputedStyle` 4 màu ghép cặp + SVG Bézier + mất tim Game + vòng Bonus 30s.
2. **Trục 2 — Mạng, CORS & Chuyển Phiên Auth (`Network & Token Handoff`):** Chuỗi 10 lần chuyển `?sso_uid=A -> ?sso_uid=B` liên tiếp trên cùng `BrowserContext` (có bơm trễ cold-start `4.5s`).
3. **Trục 3 — Ma Trận Phân Quyền 7 Roles + Firestore Rules (`RBAC & Cross-Isolation`):** Kiểm chứng cả UI Route Guard (`403`), Service `scope()`, lẫn Firestore Server `PERMISSION_DENIED`.
4. **Trục 4 — Responsive Kép (`Desktop 1366px & Mobile 390px`):** Đo `scrollWidth <= innerWidth` trên cả Desktop `1366×860` và Mobile `390×844`, Drawer nằm dưới `.lak-local-development-banner` (`top >= 26px`), `0` lộ Markdown thô (`**`, `` ` ``).
5. **Trục 5 — Dọn Rác `100%` Có Đối Soát Tập ID (`Zero Test-Data Residue Proof`):** Chụp tập ID trước khi chạy trên cả **ERP DEV (`lakeducation-dev`)** và **Hub DEV (`lak-exercise-hub-dev`)**, xóa sạch trong `finally:` và assert `postDiff == 0` trên toàn bộ 7 bảng (`exercises`, `exercise_assignments`, `exercise_attempts`, `student_practice_summaries`, `classes/LH007`, `practice_attempts`, `skill_mastery`, `sso_launch_nonces`).

