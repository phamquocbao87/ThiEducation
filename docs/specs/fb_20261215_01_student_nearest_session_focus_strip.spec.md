# BA Spec — `FB-20261215-01`: Smart Focus Strip (Phương án A) — Tự Động Hiển Thị Ngay Buổi Học Gần Nhất Trên Cổng Học Viên

## 1. Bối Cảnh & Yêu Cầu Người Dùng
- **Phản hồi người dùng:** *"anh có thể chỉnh chỗ này sao cho khi học sinh vừa đăng nhập vào, học sinh có thể thấy ngay lịch học của ngày gần nhất kh ạ"*
- **Vấn đề hiện tại (`LessonOverviewCompactCard.jsx`):** Dải nút chọn buổi (`📚 Chọn buổi:`) luôn neo ở mép trái (`Buổi 1`), ẩn thanh cuộn (`scrollbarWidth: 'none'`) và không có nút cuộn `‹`/`›`, khiến buổi học gần nhất (VD: Buổi 5–13) bị xén mất một nửa hoặc khuất hoàn toàn khỏi tầm nhìn khi học sinh đăng nhập.

## 2. Đặc Tả Thiết Kế UI/UX (Phương án A — Smart Focus Strip)
1. **Pure Domain Helper (`resolveNearestSessionMeta` trong `lessonReader.model.js`):**
   - Chuẩn hóa ngày theo múi giờ Việt Nam (`Asia/Ho_Chi_Minh`), phân loại từng buổi READY thành `'today' | 'upcoming' | 'past'`.
   - Xác định `nearestSessionIndex` theo thứ tự ưu tiên: buổi `today` → buổi `upcoming` gần nhất → buổi `past` mới nhất.
2. **Tự Động Cuộn Đưa Buổi Đang Chọn / Gần Nhất Vào Tâm Nhìn (`Auto-Center Scroll`):**
   - Dùng tính toán `scrollLeft` cục bộ trên thanh cuộn ngang `stripRef` (không làm giật cuộn dọc toàn trang), tự đưa nút buổi đang chọn vào chính giữa thanh ngay khi đăng nhập, đổi lớp hoặc bấm chuyển buổi.
3. **Nút Điều Hướng & Nhận Diện Trực Quan Cho Học Sinh Tiểu Học:**
   - Dòng tiêu đề dải chọn buổi: `📚 Lịch buổi học:` (`📚 Sessions:`) bên trái + nút **`⚡ Về buổi gần nhất (DD/MM)`** (`data-testid="btn-jump-nearest-session"`) khi bé đang xem buổi khác, hoặc nhãn xanh **`✓ Đang xem buổi gần nhất`** (`data-testid="badge-viewing-nearest-session"`) khi đang ở buổi gần nhất.
   - Hai nút mũi tên **`‹`** (`btn-session-strip-prev`) và **`›`** (`btn-session-strip-next`) hai đầu hỗ trợ PC bấm chuột mượt mà.
   - Nhãn trực quan từng trạng thái: buổi hôm nay có `🔥 ... • Hôm nay` (`• Today`), buổi sắp tới gần nhất có `⏰ ... • Sắp tới` (`• Next`), buổi đã học dùng tông dịu nhẹ kèm `✓` nếu bé đã đọc bài.

## 3. Ma Trận Kiểm Thử 5 Trục
1. **Trục 1 — Pure Logic (`tests/lesson_reader/test_nearest_session_meta.mjs`):** Test đủ 4 kịch bản (`today` ở giữa, chỉ có `upcoming`, toàn bộ `past`, định dạng ngày `DD/MM/YYYY` & `YYYY-MM-DD`).
2. **Trục 2 — Tương tác & Không giật trang:** Assert nút buổi gần nhất nằm trọn trong vùng hiển thị của `stripRef` (`rect.left >= stripRect.left && rect.right <= stripRect.right`), bấm `Buổi 1` hiện `btn-jump-nearest-session`, bấm `⚡ Về buổi gần nhất` quay lại đúng buổi gần nhất.
3. **Trục 3 — Phân quyền Học viên (`student`):** Test trực tiếp tài khoản học viên thật trên DEV (`HV768` lớp `LH002` có 12+ buổi & `HV311` lớp `LH007`).
4. **Trục 4 — Responsive & Song ngữ (`1366px` & `390px`, EN/VI):** Zero Overflow-X, không bể chữ, nút bấm rõ ràng trên Mobile `390px`.
5. **Trục 5 — Zero Test-Data Residue:** Read-only trên dữ liệu học viên DEV, không phát sinh dữ liệu rác.
