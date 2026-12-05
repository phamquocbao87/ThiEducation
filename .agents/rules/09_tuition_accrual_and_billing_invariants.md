# Rule 09: Quy Chuẩn Bất Biến Về Tính Nợ Học Phí Đầu Lớp / Đầu Tháng, Top-Up & Đối Soát 7 Roles (`/tuition-fees`)

## 1. Quy Tắc Phát Sinh & Cộng Dồn Công Nợ Học Phí (`Class-Start & 1st-of-Month Accrual`)
1. **Định mức học phí tại cấp Lớp học (`classes/{classId}.feePerMonth`):**
   - Mỗi lớp học quy định mức học phí 1 tháng (`feePerMonth`, kế thừa mặc định từ `course.feePerMonth`, cho phép chỉnh riêng từng lớp) và ngày tính nợ hàng tháng (`billingDueDay`, mặc định **`1` — ngày `01` đầu tháng**, không đặt mặc định ngày `5`).
2. **Hai mốc phát sinh nợ bất biến:**
   - **Tháng khai giảng lớp (`month === startDate.ym`):** Tính phát sinh nợ ngay từ **ngày Đầu lớp học (`startDate`, `accrualType = 'CLASS_START'`)**.
   - **Các tháng dương lịch tiếp theo khi lớp còn hoạt động (`month > startDate.ym` & `month <= endDate.ym`):** Tự động tính phát sinh nợ mới vào **ngày `01` Đầu hàng tháng (`YYYY-MM-01`, `accrualType = 'MONTH_START'`)**.
3. **Cộng dồn lũy kế tự động (`priorUnpaidDebt` & `totalOutstandingDebt`):**
   - Tự động quét và cộng dồn mọi kỳ đã tới hạn chưa đóng đủ (`startDate.ym .. today.ym`, `< activeMonth`) kể cả khi Giáo vụ chưa bấm lưu bản ghi `tuitions` trên Firestore.
   - Khi một kỳ cũ được tick `PAID`, công nợ kỳ trước tự động giảm về `0 đ` ngay tức thì (`0ms`).
4. **Khóa cứng `0 đ` đối với kỳ chưa phát sinh (`NOT_DUE_YET`):**
   - Các tháng trước ngày mở lớp (`month < startDate.ym`), các lớp sắp khai giảng chưa tới `startDate` (`today < startDate`), hoặc các tháng tương lai chưa bước qua ngày `01` (`month > today.ym`) bắt buộc có học phí phát sinh bằng **`0 đ`** (`tuitionStatus = 'NOT_DUE_YET'`), tuyệt đối không cộng khống vào công nợ hiện tại.

## 2. Phân Quyền 7 Roles Trên Phân Hệ Học Phí & Top-Up (`UI + PermissionService + firestore.rules`)
- **`admin`, `director`, `academic` (Full Quản Lý Thu Phí):** Chỉnh học phí lớp, điều chỉnh cá nhân Tăng/Giảm (`+/-` theo `VNĐ` hoặc `%` kèm lý do bắt buộc vào `auditLogs`), quản lý danh mục `tuition_addons_catalog` (`IXL`, `Raz-Kids`, `Sách Wonders`...), gán/duyệt yêu cầu Top-Up, cấu hình `tuition_settings/BANK_CONFIG` (Napas VietQR), ghi nhận `Đóng 1 phần` (`PARTIAL`) và tick `Đã đóng` (`PAID`) $\leftrightarrow$ `Chưa đóng` (`UNPAID` — hoàn tác bắt buộc nhập lý do).
- **`accountant` (Đối Soát `Read-Only` 100%):** Được xem toàn bộ thẻ học phí, công nợ lũy kế, bảng kê chi tiết, danh mục Top-Up và ảnh chứng từ chuyển khoản; **CẤM 100%** quyền sửa phí, gán Top-Up, sửa VietQR hay tick thu tiền (`403` trên `firestore.rules`).
- **`student` (Cổng Cá Nhân & Tương Tác An Toàn):** Thấy học phí tháng của lớp mình tham gia (`/dashboard`, `/courses-classes`, `/tuition-fees`), xem công nợ lũy kế + mã VietQR tự động, gửi yêu cầu mua gói Top-Up (`pendingTopupRequests`) và tải tệp biên lai nhị phân thật lên Google Drive `05_TUITION_BILLS_INVOICES/2026` (`paymentEvidences` $\rightarrow$ tự chuyển sang `PENDING_VERIFICATION`). Trên `firestore.rules`, chặn cứng học viên tự đổi `amountDue`, `amountPaid`, `adjustmentSlips`, `topupItems` hoặc tự gắn `tuitionStatus == 'PAID'`.
- **`teacher` & `lesson_planner` (Bảo Mật Tuyệt Đối `0%` Học Phí):** Ẩn 100% mọi nhãn học phí trên `/courses-classes` và chặn `403` trên `/tuition-fees`, `tuitions`, `tuition_addons_catalog`, `tuition_settings`.

## 3. Hợp Nhất Danh Mục Mặc Định & Firestore (`ID-Based Catalog Merge`)
- Khi đọc danh mục cấu hình có gói mặc định (như `DEFAULT_TOPUP_CATALOG`), bắt buộc hợp nhất theo `id` với dữ liệu Firestore (`isDeleted: true` thì ẩn, bản ghi mới/sửa thì ghi đè theo `id`), tuyệt đối không dùng `items.length > 0 ? items : DEFAULTS` làm mất các gói mặc định khi tạo thêm 1 gói mới.
