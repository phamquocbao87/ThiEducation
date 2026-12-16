# Rule 10: Quy Chuẩn Bất Biến Về Hợp Đồng Giáo Viên Song Ngữ Từ Word (`.docx`), Khóa Bất Biến 5 Trạng Thái & Bảo Toàn Bảng Lương (`/contracts-payroll`)

## 1. Phân Quyền Kho Mẫu Word Gốc & Vòng Đời 5 Trạng Thái Bất Biến (`FT-20261210-01`)
1. **Kho Mẫu Hợp Đồng Word (`contract_templates`):**
   - **Quyền Ghi (`Upload / Sửa / Xóa`):** Độc quyền **`admin` (`IT Admin`)** (`allow write: if isAdmin()`).
   - **Quyền Đọc (`Read`):** Cho phép `['admin', 'director', 'academic', 'teacher', 'accountant']` để kết xuất và tải tệp `.docx` phía trình duyệt; chặn `403` đối với `lesson_planner` và `student`.
2. **Máy Trạng Thái 5 Bước & Cô Lập Hiển Thị:**
   - `DRAFT` $\rightarrow$ `PENDING_DIRECTOR` $\rightarrow$ `RETURNED`: Giáo vụ soạn thảo / chỉnh sửa từ dữ liệu tự đổ của Hồ sơ Giáo viên; **cấm đồng bộ ngược vào `users/{teacherId}` khi chưa được Giám đốc ký**; **ẩn `100%` (`HTTP 403`)** đối với toàn bộ Giáo viên (`teacher`) và Kế toán (`accountant`).
   - `DIRECTOR_SIGNED`: Giám đốc duyệt & ký Bên A; khóa sửa ngầm điều khoản (chỉ cho phép thu hồi về `RETURNED` kèm xóa chữ ký cũ); chỉ Giáo viên sở hữu (`teacherId == myUserId()`) và Kế toán đối soát mới nhìn thấy.
   - `FULLY_SIGNED`: Giáo viên ký đối ứng Bên B (bắt buộc qua `runTransaction` kiểm tra mã toàn vẹn `buildCanonicalContractIntegrityString` chống TOCTOU, chữ ký PNG thật $\ge 60$ điểm mực, mã băm SHA-256 64 ký tự và `isImmutableLocked == true`). Khi đạt `FULLY_SIGNED`, **khóa cứng bất biến `100%` (`0%` sửa/xóa đối với MỌI vai trò kể cả `admin` trên UI, Service và `firestore.rules`)**.

## 2. Quy Chuẩn Tiền Tệ Kép Điều 2.1, Chuẩn Hóa Đơn Giá 2 Giờ & Khóa Kỳ Lương Lịch Sử (`BG-20261211-01`)
1. **Hiển Thị Song Song `VNĐ` & `USD Tương Đương` (Điều 2.1):**
   - Luôn giữ song song 2 đơn vị tiền tệ trên Form (quy đổi 2 chiều `VNĐ <-> USD`), bản xem trước 2 cột và file Word xuất ra: cột Việt `{{hourly_rate_vnd}} VNĐ (tương đương {{hourly_rate_usd}} USD)`, cột Anh `{{hourly_rate_vnd}} VND (equivalent to {{hourly_rate_usd}} USD)`.
2. **Chuẩn Hóa Trường `users.hourlyRate` Legacy (Chống Nhân Đôi `200%` Bảng Lương):**
   - Trong dữ liệu `users` hiện hữu (`GV830`, `GV952`...), `users.hourlyRate` (`450,000` / `667,000`) là **đơn giá 1 buổi dạy 2 giờ (`ratePerSession`)**. Bắt buộc chuẩn hóa qua `normalizeHourlyAndSessionRatesFromProfile` khi tự đổ form.
3. **Bảo Toàn Kỳ Lương Lịch Sử & Thuế TNCN Giáo Viên Nước Ngoài:**
   - `PayrollAggregationService` chỉ áp dụng hợp đồng `FULLY_SIGNED` / `Active` khớp đúng khoảng `[startMonth, endMonth]` để không sai lệch các kỳ lương lịch sử.
   - Cấm tự động quyết định thuế bằng logic `BIR Form 2303 => 5%` hoặc `không có BIR Form 2303 => 20%`. `BIR Form 2303` không phải chứng nhận cư trú thuế để hưởng Hiệp định tránh đánh thuế hai lần (DTA).
   - Với giáo viên nước ngoài dạy hoàn toàn ngoài Việt Nam, `PaySlipModal` chỉ được hiển thị/xử lý thuế theo `taxTreatment` đã được Finance/Legal duyệt, kèm chứng cứ cư trú thuế và đánh giá DTA. Thuế suất 20% cho tiền lương, tiền công không phải fallback mặc định khi công việc không được thực hiện tại Việt Nam.
   - Trước khi di trú dữ liệu hay sửa luồng tính lương, đọc và tuân theo `docs/research/REMOTE_FOREIGN_TEACHER_SERVICE_CONTRACT_LEGAL_REVIEW_20261215.md`; rà soát riêng các khoản chi trả lịch sử cùng Finance/Legal.

## 3. Chuẩn Kỹ Thuật OpenXML Word (`.docx`) Không Lỗi Trên MS Word Desktop (`BG-20261211-02`)
1. **Bảo Toàn Namespace `mc:Ignorable`:** Khi sửa `.template.docx` bằng script, cấm dùng `xml.etree.ElementTree.write()` thuần làm rớt `xmlns:w14/w15/wp14...`. Mọi test xuất `.docx` phải parse xác thực toàn bộ `.xml`/`.rels` bên trong zip.
2. **Lọc Ký Tự Điều Khiển & Tách Run `<w:t>` Chữ Ký:** Lọc chuỗi qua `sanitizeXmlSafeText` trước `docxtemplater`; `injectSignaturesIntoDocxZip` phải kiểm tra PNG 8-byte header, cấp `docPrId` duy nhất và giữ nguyên text prefix/suffix chung `<w:t>`.
