# BA Spec: Nhóm Theo Giáo Viên — Sổ Xuống Từng Lớp Thành Từng Hàng Riêng & Thưởng Chuyên Cần / Khấu Trừ Theo Lớp (`FB-20261204-01` & `FB-20261204-02`)

- **Mã Task:** `FB-20261204-01`, `FB-20261204-02`
- **Loại:** `USER_FEEDBACK`
- **Phân hệ:** `src/modules/contracts/` (Cô lập 100% trong module `contracts`, Zero Cross-Module Impact)
- **Màn hình mục tiêu:** `/contracts-payroll` (Tab 1: Bảng Lương Giáo Viên + Modal Thưởng/Trừ theo lớp + Phiếu Lương chi tiết)

---

## 1. Mục Tiêu Nghiệp Vụ Thực Tế Của LAK EDUCATION

Từ chỉ đạo nghiệp vụ trực tiếp của Sếp Bảo:
1. *"có thể nhóm theo từng giáo viên... được ko khi cần thì sổ xuống ,nhưng vẫn giữ được giáo viên đang dạy lớp nào"*
2. *"nếu sổ ra giáo viên có bao nhiêu lớp thì thể hiện bao nhiêu lớp theo từng hàng . thưởng chuyên cẩn, trừ theo lớp mà"*

### Quy chuẩn hiển thị & tính toán 1-to-1:
1. **Dòng Cha (Tổng hợp theo từng Giáo viên):**
   - Gom 1 Giáo viên = 1 dòng tổng hợp gọn gàng, hiển thị sẵn các lớp giáo viên đang phụ trách (`Đang dạy: LH002 (12 HV) • LH004 (12 HV)`), tổng số buổi, tổng thưởng/trừ, tổng thực lĩnh và trạng thái các kỳ.
2. **Khi Sổ Xuống (Bao nhiêu lớp = Bấy nhiêu hàng riêng biệt):**
   - Trong mỗi kỳ lương của giáo viên, **giáo viên đang phụ trách bao nhiêu lớp thì hiển thị bấy nhiêu hàng lớp học riêng biệt** (`LH002` một hàng, `LH004` một hàng...), tuyệt đối không gộp chung thành các tag nhỏ trên 1 dòng.
   - **Mỗi hàng Lớp học** hiển thị độc lập, rõ ràng:
     1) **Mã lớp & Tên lớp** (`LH002 — Wonders G4...`, sĩ số học viên).
     2) **Số buổi thực dạy của lớp đó × Đơn giá** (`7 buổi × 667.000 ₫ = 4.669.000 ₫`).
     3) **Thưởng chuyên cần / Cộng thêm của lớp đó (`+classBonus`)** kèm lý do.
     4) **Khấu trừ riêng của lớp đó (`-classDeduction`)** kèm lý do.
     5) **Thành tiền riêng của lớp đó (`classNetSalary`)**.
     6) **Nút `[Thưởng / Trừ]` gắn trực tiếp trên từng hàng lớp** (chỉ hiển thị cho `academic` & `admin` khi kỳ lương chưa khóa duyệt) để chấm thưởng chuyên cần hoặc trừ vắng/trễ đúng cho từng lớp.
   - Thanh tiêu đề mỗi kỳ lương tổng hợp tổng tất cả các hàng lớp trong kỳ và chứa các nút luồng duyệt cấp kỳ (`Chốt gửi GĐ` $\rightarrow$ `GĐ Duyệt` / `Trả lại GV` $\rightarrow$ `Tick Chi lương` + `Lịch sử` + `Phiếu Lương`).
3. **Modal Phiếu Điều Chỉnh Thưởng Chuyên Cần / Khấu Trừ Theo Lớp (`TeacherPayrollAdjustModal.jsx`):**
   - Khi bấm `[Thưởng / Trừ]` từ hàng lớp nào (ví dụ `LH002`), Modal tự động chọn sẵn **`Lớp áp dụng: LH002`** (hỗ trợ đổi sang lớp khác của giáo viên hoặc điều chỉnh chung).
   - Cung cấp gợi ý nhanh 1 chạm: **`Thưởng chuyên cần lớp <Mã lớp>`**, **`Dạy thay / Tăng ca lớp <Mã lớp>`**, **`Vắng / Nghỉ đột xuất lớp <Mã lớp>`**, **`Vào lớp trễ / Nhận xét muộn lớp <Mã lớp>`**.
   - Lưu `classId` & `className` vào từng phần tử của `adjustmentSlips` và ghi rõ mã lớp trong `auditLogs`.
   - Tương thích ngược 100% với các phiếu điều chỉnh cũ chưa có `classId` (hiển thị ở dòng *"Điều chỉnh chung kỳ"* để tổng tiền luôn khớp tuyệt đối 100%).
4. **Phiếu Lương Chi Tiết (`PaySlipModal.jsx`):**
   - Hiển thị bảng kê chi tiết từng hàng lớp học (Số buổi, Lương ca dạy, Thưởng chuyên cần lớp, Khấu trừ lớp, Thành tiền lớp) để giáo viên đối chiếu minh bạch.

---

## 2. Ma Trận Kiểm Thử 5 Trục (`5-Axis Real Test Matrix`)

| Mã TC | Trục kiểm thử | Kịch bản kiểm chứng | Kỳ vọng |
| :--- | :--- | :--- | :--- |
| **FB04-TC01** | Trục 1 — Pure Model & Per-Class Math (`node:test`) | Kiểm thử `buildClassRowsForPayroll` & `addAdjustmentSlip` có `classId` (`LH002` thưởng chuyên cần `+300k`, `LH004` trừ đi trễ `-100k`) | Mỗi lớp tách đúng 1 dòng, tính đúng `classBonus`, `classDeduction`, `classNetSalary` và tổng `totalSalary` khớp 100% |
| **FB04-TC02** | Trục 2 — UI Sổ Xuống Từng Hàng Lớp (`Playwright E2E`) | Mở `/contracts-payroll`, sổ `Teacher Maj` (`GV952`) -> kiểm tra xuất hiện riêng hàng lớp `LH002` và hàng lớp `LH004`, bấm `[Thưởng / Trừ]` trên hàng lớp mở Modal gán đúng lớp đó | Hiển thị đủ số hàng tương ứng số lớp của GV, prefill đúng mã lớp trong Modal |
| **FB04-TC03** | Trục 3 — Phân quyền 7 Roles RBAC | `ACA404` thấy nút `Thưởng/Trừ` từng lớp; `DIR505`, `ACC330`, `GV952` xem được chi tiết từng hàng lớp nhưng ẩn 100% nút `Thưởng/Trừ`; `LP001` & `HV768` bị chặn `403` | Cô lập 100% đúng vai trò |
| **FB04-TC04** | Trục 4 — Responsive Desktop (`1366×840`) & Mobile (`390×844`) | Kiểm tra bảng hàng lớp trên Desktop và thẻ lớp trên Mobile ở cả `VI` và `EN` | `Zero Overflow-X` (`0px`), không cắt khuất nút, nút chạm Mobile $\ge 40\text{px}$ |
| **FB04-TC05** | Trục 5 — Master Deploy Gate (`qc-test-integrator`) | Đăng ký `FB-20261204-02` vào Registry & `MASTER_DEPLOY_TEST_CASES.md`, chạy `npm run test:deploy-gate` | Toàn bộ 40/40 Test Cases đạt `100% PASS` |
