# SPEC: Hệ Thống Học Phí Học Viên Theo Lớp, Điều Chỉnh Cá Nhân (+/-), Top-Up (IXL / Học Liệu), VietQR & Đối Soát Minh Chứng Chuyển Khoản

- **Mã tài liệu:** `FT-20261205-01`
- **Phân loại:** `NEW_FEATURE`
- **Người phê duyệt:** Sếp Bảo (`05/12/2026` — Approved `implementation_plan.md`)
- **Trạng thái:** APPROVED & VERIFIED (`46/46` Master Deploy Gate + 5-Axis Real Binary E2E)

---

## 1. Mục Tiêu Nghiệp Vụ & 7 Trụ Cột Chức Năng

1. **Định mức học phí 1 tháng & Quy tắc Tính nợ Đầu Lớp Học + Đầu Hàng Tháng (`classes/{classId}.feePerMonth`):**
   - Mỗi lớp học quy định rõ mức học phí 1 tháng (`feePerMonth`, mặc định kế thừa từ `course.feePerMonth` khi tạo mới, cho phép Giáo vụ/Giám đốc/Admin chỉnh riêng theo từng lớp) và ngày tính nợ hàng tháng (`billingDueDay`, mặc định **ngày `01` đầu tháng**).
   - **Quy tắc phát sinh & cộng dồn công nợ bất biến:**
     * **Kỳ tháng đầu tiên mở lớp (`month === startDate.ym`):** Tính phát sinh nợ ngay từ **ngày Đầu lớp học (`startDate`)**.
     * **Các tháng dương lịch tiếp theo khi lớp còn đang hoạt động (`month > startDate.ym`):** Tự động tính phát sinh nợ mới vào **ngày `01` Đầu hàng tháng (`YYYY-MM-01`)**.
     * **Cộng dồn lũy kế tự động:** Tự động cộng dồn mọi kỳ nợ đã tới hạn (từ tháng khai giảng lớp đến ngày `01` đầu tháng hiện tại) vào `priorUnpaidDebt` & `totalOutstandingDebt` kể cả khi Giáo vụ chưa bấm lưu hóa đơn tháng cũ.
     * **Khóa `0 đ` các kỳ chưa phát sinh:** Các tháng trước ngày mở lớp (`month < startDate.ym`) hoặc các tháng tương lai chưa bước qua ngày `01` đầu tháng (`now < YYYY-MM-01`) có mức phát sinh bằng **`0 đ` (`NOT_DUE_YET`)**, không tính khống vào công nợ.
2. **Minh bạch học phí lớp cho Học viên tham gia (`Student Class Fee Visibility`):**
   - Toàn bộ học viên đã ghi danh vào lớp (`studentIds` / `enrolledClassIds`) nhìn thấy rõ mức học phí tháng của lớp mình tham gia trên `/courses-classes`, `/dashboard` và `/tuition-fees`.
   - **Bảo mật bất biến:** Giáo viên bản xứ (`teacher`) và Chuyên viên giáo án (`lesson_planner`) bị ẩn **100%** mọi thông tin học phí; học viên không nhìn thấy mức giảm giá/công nợ cá nhân của bạn cùng lớp.
3. **Điều chỉnh học phí Tăng / Giảm cá nhân (`adjustmentSlips[]` + `auditLogs[]`):**
   - Cho phép Giáo vụ (`academic`), Giám đốc (`director`), IT Admin (`admin`) thêm/xóa phiếu điều chỉnh Tăng (`SURCHARGE` `+`) hoặc Giảm (`DISCOUNT` `-`) theo số tiền `VNĐ` hoặc tỷ lệ `%` (gắn mã lớp & lý do bắt buộc) với lịch sử kiểm toán đầy đủ.
4. **Danh mục & Giỏ mua Top-Up 2 Chiều (`tuition_addons_catalog` + `topupItems[]` + `pendingTopupRequests[]`):**
   - `academic`, `director`, `admin` quản lý danh mục các gói Top-Up (Tài khoản IXL Learning, Raz-Kids, Acellus, Bộ sách in Wonders, Lệ phí thi thử...) và chủ động gán vào học viên.
   - `student` xem được bảng giá Top-Up trên `/tuition-fees`, bấm **`[Đăng ký mua]`** gửi yêu cầu để Giáo vụ/GĐ/Admin duyệt cộng vào học phí cần đóng trong 1 click.
5. **Hiển thị Số Tổng ngoài Card Học viên & Bảng kê chi tiết bên trong:**
   - Mặt ngoài Card học viên thể hiện nổi bật: **Tổng phải đóng kỳ này**, **Đã đóng**, **Còn nợ** (`remainingAmount` + nợ lũy kế kỳ cũ nếu có).
   - Bấm mở rộng Card hiển thị đầy đủ từng dòng: Học phí từng lớp + Phiếu điều chỉnh (+/-) + Gói Top-Up mua kèm + Chứng từ chuyển khoản + Lịch sử Audit Log.
6. **Cài đặt Ngân hàng, Mã VietQR Tự động & Upload Minh chứng Chuyển khoản (`05_TUITION_BILLS_INVOICES/2026`):**
   - Cài đặt tài khoản nhận học phí tại `tuition_settings/BANK_CONFIG`, tự sinh ảnh **VietQR chuẩn Napas** điền sẵn số tiền còn nợ & nội dung `LAK <Mã_HV> <Kỳ_Tháng>`.
   - Cho phép **Học viên (`student`), Giáo vụ (`academic`), Giám đốc (`director`), Admin (`admin`)** tải ảnh/PDF minh chứng chuyển khoản nhị phân thật lên Google Drive `05_TUITION_BILLS_INVOICES/2026`. Khi Học viên tải lên, trạng thái tự chuyển sang `PENDING_VERIFICATION` (*Chờ xác nhận*) và đẩy thông báo chuông 🔔 tới bộ phận quản lý.
7. **Quản lý Thu phí Kép (`1-Click Tick Paid/Unpaid` + `Partial Payment`) & Chế độ Kế toán `Read-Only`:**
   - Giáo vụ, Giám đốc, Admin có thể **Tick nhanh 1 chạm `Đã đóng đủ` $\leftrightarrow$ `Chưa đóng`** (bỏ tick bắt buộc ghi lý do vào Audit Log) HOẶC **nhập số tiền đóng 1 phần (`PARTIAL`)** để hệ thống tự trừ còn nợ.
   - Kế toán (`accountant`) có quyền **Xem & Đối soát (`Read-Only`)** toàn bộ hóa đơn, bảng kê, ảnh chứng từ và Audit Log (không chỉnh sửa/tick).

---

## 2. Ma Trận Phân Quyền 7 Roles RBAC & Bảo Mật Firestore (`Rule 04`)

| Thao tác / Collection | `admin` | `director` | `academic` | `accountant` | `student` | `teacher` | `lesson_planner` |
| :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| Xem học phí lớp (`cls.feePerMonth`) | ✅ | ✅ | ✅ | ✅ | ✅ (Lớp mình) | ❌ 0% | ❌ 0% |
| Đọc `tuitions/{billId}` | ✅ | ✅ | ✅ | ✅ (Read-Only) | ✅ (Của mình) | ❌ 403 | ❌ 403 |
| Tạo / Sửa tiền / Điều chỉnh / Tick Paid `tuitions` | ✅ | ✅ | ✅ | ❌ 403 | ❌ 403 | ❌ 403 | ❌ 403 |
| Upload `paymentEvidences` & Gửi `pendingTopupRequests` | ✅ | ✅ | ✅ | ❌ 403 | ✅ (Bill mình, cấm sửa `amountDue` & cấm set `PAID`) | ❌ 403 | ❌ 403 |
| Đọc `tuition_addons_catalog` & `tuition_settings` | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ 403 | ❌ 403 |
| Ghi `tuition_addons_catalog` & `tuition_settings` | ✅ | ✅ | ✅ | ❌ 403 | ❌ 403 | ❌ 403 | ❌ 403 |

---

## 3. Ma Trận Test Case 5 Trục Thực Tế

1. **Trục 1 — Tệp nhị phân thật (`Real Binary Payload`):** Tạo tệp ảnh chứng từ `.png` nhị phân thật tải lên Google Drive `05_TUITION_BILLS_INVOICES/2026` (`0% -> 100%`), xác minh `fileId` thật & xem ảnh trong Lightbox.
2. **Trục 2 — Mạng, VietQR & Đồng bộ Realtime:** Kiểm tra sinh đúng URL VietQR theo số tiền còn nợ, đẩy thông báo Realtime `NotificationService` khi Học viên gửi Bill / đăng ký Top-Up và khi Giáo vụ xác nhận `PAID`.
3. **Trục 3 — Phân quyền 7 Roles trên Emulator & UI:** Kiểm chứng trên Firebase Auth + Firestore Emulator: `accountant` đọc `200` / ghi `403`; `student` gửi minh chứng `200` / giả mạo `amountDue` hoặc `PAID` bị chặn `403`; `teacher` & `lesson_planner` bị chặn `403` và `0%` thấy học phí.
4. **Trục 4 — Thiết bị kép Responsive (`1366×840` & `390×844`):** `Zero Overflow-X`, chuỗi tiền tệ `nowrap`, nút di động $\ge 40\text{px}$, dịch 100% nhãn VI/EN.
5. **Trục 5 — Zero-Residue Teardown:** Khối `finally` xóa sạch 100% tệp chứng từ test trên Google Drive và xóa toàn bộ document test trong `tuitions`, `tuition_addons_catalog`, `notifications`.
