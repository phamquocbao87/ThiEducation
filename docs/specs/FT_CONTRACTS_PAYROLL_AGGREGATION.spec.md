# BA Spec: FT-20261202-04 — Tổng Hợp Dữ Liệu Thực Tế & Giao Diện Responsive Cho `/contracts-payroll`

- **Mã Task:** `FT-20261202-04`
- **Loại:** `NEW_FEATURE`
- **Phân hệ:** `src/modules/contracts/` (Cô lập 100%, không chỉnh sửa bất kỳ module nào khác)

---

## 1. Mục Tiêu Nghiệp Vụ
- Khi collection `contracts` hoặc `payrolls` chưa có bản ghi chốt tay, màn hình `/contracts-payroll` tự động tổng hợp dữ liệu vận hành thực tế từ Firestore (`session_evaluations`, `classes`, `users`):
  1. **Bảng lương Giáo viên:** Tổng hợp số buổi dạy thực tế theo từng lớp & từng tháng (`YYYY-MM`), nhân đơn giá (`ratePerSession` từ hợp đồng hoặc `users.hourlyRate`), cho phép **Chốt phiếu lương** vào `payrolls` để Giám đốc duyệt và Kế toán xác nhận chi.
  2. **Hợp đồng Giáo viên:** Hiển thị hợp đồng chính thức (`contracts`) kết hợp hồ sơ định mức từ `users` + `classes` (`PROFILE_SYNCED`) cho giáo viên đang dạy chưa có hợp đồng, hỗ trợ tạo nhanh hợp đồng chính thức.
  3. **Bảng lương Nhân viên (`admin`, `director`, `accountant`):** Tổng hợp nhân sự nội bộ đang hoạt động (`academic`, `lesson_planner`, `accountant`, `director`) kèm khối lượng lớp/học viên phụ trách, hỗ trợ Chốt / Duyệt / Chi lương vào `payrolls`.
- **Bảo mật 7 Roles:** `lesson_planner` & `student` bị chặn 403; `teacher` chỉ xem được hợp đồng & phiếu lương của chính mình và ẩn hoàn toàn Tab Lương nhân viên.
- **Giao diện thân thiện & Mobile-First:** Desktop (`1366×840`) dùng bảng rõ ràng kèm bộ lọc Tháng/Tìm kiếm; Mobile (`390×844`) dùng danh sách Card thân thiện đạt `Zero Overflow-X` và nút chạm $\ge 40\text{px}$.

---

## 2. Ma Trận Kiểm Thử 5 Trục
1. **Dữ liệu thực tế:** `ADM001` / `DIR505` / `ACC330` mở `/contracts-payroll` thấy `GV952` (Teacher Maj) tổng hợp đủ 15 buổi T11 (`2026-11`) & 2 buổi T12 (`2026-12`) với chi tiết lớp `LH002`, `LH004`; Tab Nhân viên thấy 6 nhân sự hoạt động.
2. **Chốt / Duyệt / Chi (DEV):** Chốt phiếu lương từ dòng `AUTO_COMPUTED` lưu vào `payrolls` và giữ nguyên sau F5 (dọn rác sau test).
3. **RBAC 7 Roles:** `GV952` chỉ thấy dữ liệu của chính mình & không thấy Tab Nhân viên; `LP001` & `HV196` bị chặn 403 trên `/contracts-payroll`.
4. **Desktop & Mobile Responsive:** `scrollWidth <= innerWidth` trên `1366×840` và `390×844`, song ngữ VI & EN 100%.
5. **Zero Impact Regression:** Không sửa file ngoài `src/modules/contracts/`, toàn bộ `npm run test:deploy-gate` PASS 100%.
