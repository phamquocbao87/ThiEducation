# BA Specification & 5-Axis Real Test Matrix — `FT-20261216-01`
## Form Nhập Liệu & Bộ Sinh Hợp Đồng Word (`.docx`) Song Ngữ Chuẩn Luật Việt Nam 2026 (V2.2 + Phụ Lục 01 DPA)

- **Mã Task:** `FT-20261216-01`
- **Phân loại:** `NEW_FEATURE` (Nâng cấp Form & Engine sinh Hợp đồng Pháp lý Song ngữ 2026 V2.2 + Phụ lục 01 DPA)
- **Phân hệ:** `src/modules/contracts/` (`/contracts-payroll`)
- **Ngày phát hành:** `2026-12-16`

---

## 1. Mục Tiêu Nghiệp Vụ & Pháp Lý
1. Cho phép Nhân viên Giáo vụ (`academic`), Giám đốc (`director`) và IT Admin (`admin`) chỉ cần chọn Giáo viên bản xứ (VD: `GV952` — Teacher Maj) và điền thông tin định danh trên `ContractFormModal`, hệ thống tự động kết xuất tệp Word `.docx` song ngữ 2 cột **giống 100% bản chuẩn pháp lý V2.1/V2.2** đã qua 3 vòng Hội đồng thẩm định 2 AI (`Antigravity × ChatGPT Plus CDP 9223`).
2. Hỗ trợ đánh dấu tick tự động (`☑` / `☐`) ngay trong văn bản Word & Bản Xem trước 2 cột cho:
   - **Điều 2.1 — Cơ chế đơn giá:** `☐ Đơn giá GROSS` vs `☐ Đơn giá NET` (tự động gắn quy tắc Gross-up khi chọn Net).
   - **Điều 3.1 — Phương án Thuế TNCN:**
     - `☐ Phương án A (0% — Điều 14 Hiệp định DTA Việt Nam – Philippines)`
     - `☐ Phương án B (5% — Cá nhân kinh doanh không cư trú có BIR Form 2303, Điều 20 Luật 109/2025/QH15 & 09/2026/QH16)`
     - `☐ Phương án C (20% — Cá nhân không cư trú không có BIR Form 2303, Điều 21 Luật 109/2025/QH15 & Điều 64 NĐ 253/2026/NĐ-CP)`
3. Tích hợp trọn vẹn **Phụ lục 01: Thỏa thuận Xử lý & Bảo vệ Dữ liệu Cá nhân Xuyên biên giới (DPA)** tuân thủ **Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15** & **Nghị định 356/2025/NĐ-CP**, kèm **khối chữ ký điện tử PNG riêng biệt cho cả Hợp đồng chính và Phụ lục 01 DPA**.
4. **Bảo toàn 100% tương thích ngược (`Chesterton's Fence` & `Rule 10`):** Giữ nguyên mẫu `TPL_HDDV_LAK_2026_BILINGUAL` (V1.0) trong danh mục mẫu tích hợp cho các hợp đồng lịch sử; đặt mẫu `TPL_HDDV_LAK_2026_V22_DPA` (V2.2) làm mẫu mặc định mới; giữ nguyên chuẩn hóa `users.hourlyRate` buổi 2h (`667,000` $\rightarrow$ `333,500 VNĐ/giờ`) và khóa bất biến 5 bước SHA-256 (`FULLY_SIGNED`).

---

## 2. Đánh Giá Tác Động 4 Chiều (`Rule 02`)
1. **Data Inflow & Realtime Graph:** Chỉ thao tác trên `contracts`, `contract_templates` và đồng bộ có điều kiện về `users/{teacherId}` sau khi Giám đốc ký (`DIRECTOR_SIGNED`). Không tạo listener nền gây giật form.
2. **Dirty Input Protection:** `ContractFormModal` quản lý state độc lập qua Ant Design `Form`, không bị ghi đè bởi realtime snapshot bên ngoài khi đang mở modal.
3. **Chesterton's Fence Guard:** Bảo toàn toàn bộ `normalizeHourlyAndSessionRatesFromProfile`, `sanitizeXmlSafeText`, `injectSignaturesIntoDocxZip`, `buildCanonicalContractIntegrityString` và máy trạng thái 5 bước.
4. **Shared Boundaries (`firestore.rules` & `src/core/i18n/`):**
   - `firestore.rules` dòng 209: Mở `withholdingTaxRate in [0, 5, 20]` (đã được Sếp Bảo phê duyệt) để lưu hợp lệ **Phương án A (`0%` DTA)** trên DEV sandbox.
   - `src/core/i18n/locales/{en,vi}.js` & nhãn UI: Song ngữ sạch 100% (`0%` sót chữ Việt khi chuyển sang `EN`).

---

## 3. Ma Trận Kiểm Thử Thực Tế 5 Trục (`5-Axis Real Test Matrix`)

| Trục | Kịch bản kiểm thử thực tế | Tiêu chuẩn `PASS` bắt buộc |
| :--- | :--- | :--- |
| **1. Binary Payload (`.docx` & `.png`)** | Sinh & tải tệp `.docx` nhị phân thật từ trình duyệt ở cả giai đoạn Nháp và sau khi ký 2 bên (chữ ký PNG thật $\ge 60$ điểm mực). | Tệp `.docx` > 35 KB, 100% XML/rels hợp lệ ISO-29500, `0` thẻ `{{...}}` hay `[___]`, nhúng đủ 2 ảnh `sig_party_a.png` & `sig_party_b.png` tại **4 vị trí** (HĐ chính + Phụ lục DPA) với `docPrId` duy nhất. |
| **2. Network & Template Delivery** | Tải tệp `/templates/Hop_Dong_Dich_Vu_Giang_Day_Online_Chuan_Luat_VN_2026_V2.2.template.docx` qua HTTP thật trên Localhost/DEV. | HTTP `200 OK`, MIME chuẩn OpenXML, không lỗi CORS. |
| **3. 7-Role RBAC & Immutability** | Kiểm tra trên đủ 7 vai trò (`ACA404`, `DIR505`, `ADM001`, `GV952`, `GV830`, `ACC330`, `LP001`, `HV311`). | `LP001` & `HV311` bị chặn `403`; `GV952` & `ACC330` không thấy bản `DRAFT/PENDING_DIRECTOR`; `GV830` không thấy HĐ của `GV952`; `FULLY_SIGNED` khóa cứng 100% sửa/xóa; lưu thành công cả 3 mức thuế `0%`, `5%`, `20%`. |
| **4. Responsive & Bilingual EN/VI** | Đo Layout trên Desktop `1366px` và Mobile `390px` ở cả chế độ `EN` và `VI`. | `Zero Overflow-X` (`scrollWidth <= innerWidth`), input/button cao $\ge 40\text{px}$, Preview 2 cột chuyển tab `VI + EN / EN / VI` mượt trên Mobile `390px`, `0%` lộ tiếng Việt khi chọn `EN`. |
| **5. Zero Residue & Dual-AI Audit** | Dọn rác trong `finally:` + gửi tệp `.docx` sinh ra từ ERP lên ChatGPT Plus (`CDP 9223`) thẩm định độc lập. | Xóa sạch 100% bản ghi hợp đồng `[TEST:...]` sau E2E; cả Antigravity và ChatGPT Plus cùng nghiệm thu đạt $\ge 98/100$ (`0` sai lệch điều khoản pháp lý 2026). |
