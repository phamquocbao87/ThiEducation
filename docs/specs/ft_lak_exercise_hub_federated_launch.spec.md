# Đặc Tả Kỹ Thuật BA & Ma Trận Kiểm Thử 5 Trục — Tích Hợp Liên Thông **LakExerciseHub** (`FT-20261203-03`)

## 1. Mục Tiêu Nghiệp Vụ & Kiến Trúc
- **Phân loại:** `NEW_FEATURE` (`FT-20261203-03`)
- **Mục tiêu:** Liên kết hệ thống quản lý học tập chính **LAK EDUCATION ERP** (`ThiEducation`) với nền tảng thư viện bài tập & game tương tác độc lập **LakExerciseHub** (`/Volumes/DATA/projects/LakExerciseHub`, Firebase DB riêng `lakpracticedb` trên `lak-exercise-hub` / `lak-exercise-hub-dev`).
- **3 Luồng Nghiệp vụ Chính:**
  1. **Đăng nhập 1 chạm xuyên dự án (`SSO Launch Handoff`):** Học viên, Giáo viên, Giáo vụ, Soạn giáo án, Giám đốc hoặc IT Admin bấm mở Thư viện Bài tập & Game từ `ThiEducation` → Cloud Function `lakPracticeBridge` xác thực ID Token, ký `launchToken` (HMAC-SHA256, TTL 60 giây, chống replay `jti`), đổi sang Firebase Custom Token của `LakExerciseHub` trong `< 1 giây`, không hỏi lại mật khẩu.
  2. **Trải nghiệm Mở Kép (`Dual-Launch UX`):**
     - Trên thiết bị di động / máy tính bảng (`< 992px`): Mở toàn màn hình sang `LakExerciseHub` kèm thanh điều hướng cố định **`← Quay lại Lớp học / ERP`**.
     - Trên Desktop (`>= 992px`): Hỗ trợ đồng thời nút **Mở Toàn Màn Hình** và **Drawer Nhúng Trực Tiếp (`?embed=1`)** ngay trong trang Bài tập (`/exercises`) & Lớp học (`/classroom/:id`), tự động nhận sự kiện `window.postMessage` cập nhật điểm số tức thì (`0ms Optimistic Refresh`).
  3. **Chấm điểm Chuẩn Server & Đồng bộ Kết quả 2 Chiều (`Server-Side Authoritative Grading & Summary Sync`):**
     - `LakExerciseHub` lưu toàn bộ cây `~1.580` kỹ năng ELA (`Pre-K` → `G6` + `IELTS-JUN-1`), đề bài công khai (`activities_public`), đáp án bí mật (`activities_secrets` khóa `allow read, write: if false`), và chi tiết từng lượt làm (`practice_attempts`, `skill_mastery`).
     - Khi học viên hoàn thành phiên luyện tập / vòng game, `lakPracticeBridge` chấm điểm trên server và đồng bộ bản tóm tắt gọn nhẹ (`student_practice_summaries`) về `lakeducationdb` để hiển thị trực tiếp cho Học viên, Giáo viên và Giáo vụ trên `ThiEducation`.

---

## 2. Phân Quyền 7 Vai Trò RBAC & Firestore Rules
| Vai trò (`role`) | Quyền trên `ThiEducation` (`student_practice_summaries`) | Quyền trên `LakExerciseHub` (`lakpracticedb`) |
| :--- | :--- | :--- |
| `admin`, `director`, `academic` | Đọc toàn bộ kết quả luyện tập các lớp; mở/nhúng Hub toàn quyền + giao bài | Xem toàn bộ cây kỹ năng, Preview mọi bài tập/game (không lưu rác tiến độ HV), giao bài cho lớp |
| `lesson_planner` | Xem thư viện kỹ năng gắn giáo án (ẩn PII học phí/hợp đồng) | Xem toàn bộ cây kỹ năng Wonders, Preview bài tập/game, gắn mã kỹ năng vào buổi học |
| `teacher` | Chỉ đọc kết quả luyện tập của học viên thuộc lớp mình phụ trách (`teacherId == myUserId()`) | Mở/Preview kỹ năng thuộc cấp độ lớp dạy, giao bài cho lớp mình dạy |
| `student` | Chỉ đọc kết quả luyện tập của chính mình (`studentId == myUserId()`) | Làm bài tập & chơi game thuộc cấp độ lớp ghi danh; tuyệt đối chặn `403` đọc `activities_secrets` hoặc bài làm bạn khác |
| `accountant` | Ẩn hoàn toàn khu vực làm bài học thuật | Không cấp vé mở bài tập học thuật (`403`) |

---

## 3. Ma Trận Kiểm Thử Thực Tế 5 Trục (`5-Axis Real Test Matrix`)
1. **Trục 1 — Dữ liệu, Taxonomy & Chấm điểm Server:**
   - Kiểm tra file bản đồ kỹ năng `lak_ela_wonders_taxonomy_v1.json` bao phủ đầy đủ `Pre-K`, `K`, `G1`..`G6` & `IELTS-JUN-1` (`>= 1.500` kỹ năng ELA thực tế), 100% kỹ năng có `curriculumLevel`, `elaDomain` và `engineArchetype` hợp lệ.
   - Assert payload tải đề trên trình duyệt **không chứa đáp án** (`correctTokenIds` / `acceptedAnswers` nằm riêng ở server); nộp bài cùng `idempotencyKey` không cộng điểm lặp; chế độ `Preview` của Giáo viên không tạo bản ghi `student_practice_summaries`.
2. **Trục 2 — Mạng, CORS & SSO Token 60s:**
   - Kiểm chứng luồng `issue-launch` → `exchange` → `signInWithCustomToken` chạy thành công trên cả `localhost` và domain thật; token hết hạn / sai chữ ký trả `401`.
3. **Trục 3 — Phân Quyền 7 Roles & Cô lập Dữ liệu:**
   - Emulator & E2E xác minh `student` chỉ đọc `student_practice_summaries` của mình; `activities_secrets` chặn `403` với mọi client SDK; `accountant` không thấy nút làm bài.
4. **Trục 4 — Thiết Bị Kép Responsive (`1366x840` & `390x844`):**
   - Assert `Zero Overflow-X` (`scrollWidth <= innerWidth`), song ngữ `VI/EN`, nút chạm `>= 40px`, chế độ nhúng `?embed=1` trên Desktop và thanh **`← Quay lại Lớp học`** trên Mobile `390x844`.
5. **Trục 5 — Tích hợp Hồi quy & Dọn sạch 100% (`Zero-Residue Teardown`):**
   - Khối `finally` xóa sạch toàn bộ `practice_attempts`, `skill_mastery` và `student_practice_summaries` có tiền tố `[QC-TEST]`; vượt qua `npm run test:deploy-gate` 100%.
