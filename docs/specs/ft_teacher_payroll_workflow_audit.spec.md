# BA Spec: Teacher Payroll 4-Step Workflow, Bonus/Deduction Adjustment & Audit Log (`FT-20261203-01`)

## 1. Mục tiêu nghiệp vụ (Business Objectives)
Chuẩn hóa quy trình xét duyệt và chi trả lương Giáo viên bản xứ trên `/contracts-payroll` với 4 vai trò phân tách rõ ràng và lịch sử thay đổi minh bạch:
1. **Giáo vụ (`academic`)**: Rà soát bảng lương tạm tính, cập nhật **Thưởng (`bonus`) / Khấu trừ (`deduction`) bắt buộc kèm lý do**, hệ thống tự động ghi **Audit Log** chi tiết (ai sửa, vai trò, thời gian, giá trị cũ → mới, lý do) cho từng giáo viên, sau đó **Chốt & Gửi Giám đốc duyệt**.
2. **Giám đốc (`director`)**: Xem rõ trạng thái từng giáo viên (đã được Giáo vụ rà soát/cập nhật hay chưa, có log điều chỉnh gì), chỉ được phép **Duyệt** các phiếu lương đã qua bước Giáo vụ gửi duyệt (`PENDING`), hoặc **Trả lại Giáo vụ** (`REVIEWING`) nếu cần chỉnh sửa.
3. **Kế toán (`accountant`)**: Thực hiện bước chốt cuối **Xác nhận chi lương (`PAID`)** đối với các phiếu lương đã được Giám đốc duyệt (`APPROVED`).
4. **Giáo viên (`teacher`)**: Xem bảng lương, chi tiết thưởng/trừ + lý do và lịch sử duyệt của riêng mình (Read-only).

## 2. Trạng thái bảng lương giáo viên (5-State Machine)

| Trạng thái (`PAYROLL_STATUS`) | Nhãn Tiếng Việt | Nhãn Tiếng Anh | Ý nghĩa & Quyền thao tác |
| :--- | :--- | :--- | :--- |
| `AUTO_COMPUTED` | Tạm tính (Chưa GV rà soát) | Auto-Computed (Unreviewed) | Tổng hợp realtime từ `session_evaluations`, chưa lưu `payrolls`. Giáo vụ có thể Điều chỉnh thưởng/trừ hoặc Chốt gửi Giám đốc. Giám đốc **chưa thể duyệt**. |
| `REVIEWING` | Giáo vụ đang rà soát | Academic Reviewing | Giáo vụ đã lưu điều chỉnh thưởng/trừ (có audit log) hoặc Giám đốc trả lại, chưa gửi Giám đốc duyệt. |
| `PENDING` | GV đã rà soát • Chờ GĐ duyệt | Reviewed • Pending Director | Giáo vụ đã hoàn tất rà soát và gửi Giám đốc duyệt. Giám đốc thấy rõ thông tin người rà soát + log thay đổi và có quyền **Duyệt** hoặc **Trả lại**. |
| `APPROVED` | GĐ đã duyệt • Chờ KT chi | Director Approved • Pending Payment | Giám đốc đã duyệt. Không cho phép Giáo vụ sửa thưởng/trừ nữa. Kế toán có quyền **Tick Chi lương**. |
| `PAID` | KT đã chốt chi lương | Disbursed / Paid | Kế toán đã xác nhận chi lương cuối cùng. Hồ sơ đóng băng (Immutable). |

## 3. Ma trận phân quyền (RBAC Matrix)

| Hành động | `academic` | `director` | `accountant` | `admin` | `teacher` |
| :--- | :---: | :---: | :---: | :---: | :---: |
| Xem bảng lương GV | Tất cả | Tất cả | Tất cả | Tất cả | Chỉ của mình |
| Điều chỉnh Thưởng/Trừ + Lý do (`AUTO_COMPUTED` / `REVIEWING` / `PENDING`) | ✅ | ❌ | ❌ | ✅ | ❌ |
| Chốt & Gửi Giám đốc duyệt (`-> PENDING`) | ✅ | ❌ | ❌ | ✅ | ❌ |
| Duyệt bảng lương (`PENDING -> APPROVED`) | ❌ | ✅ | ❌ | ✅ | ❌ |
| Trả lại Giáo vụ (`PENDING -> REVIEWING`) | ❌ | ✅ | ❌ | ✅ | ❌ |
| Chốt cuối / Tick Chi lương (`APPROVED -> PAID`) | ❌ | ❌ | ✅ | ✅ | ❌ |
| Xem Audit Log thay đổi | ✅ | ✅ | ✅ | ✅ | ✅ (chỉ của mình) |

## 4. Schema bổ sung trên `payrolls` (`lakeducationdb`)
- `adjustmentSlips`: `Array<{ id, type: 'INCREASE' | 'DECREASE', amount: number, reason: string, createdById, createdByName, createdByRole, createdAt }>` (hỗ trợ tạo nhiều phiếu tăng/giảm độc lập cho 1 giáo viên trong tháng)
- `bonus`: `number` (>= 0, tự động cộng tổng từ các phiếu `type === 'INCREASE'`)
- `deduction`: `number` (>= 0, tự động cộng tổng từ các phiếu `type === 'DECREASE'`)
- `adjustmentReason`: `string` (tóm tắt các phiếu hoặc lý do điều chỉnh gần nhất)
- `academicReviewedById`, `academicReviewedByName`, `academicReviewedAt`
- `directorApprovedById`, `directorApprovedByName`, `directorApprovedAt`
- `disbursedById`, `disbursedByName`, `disbursedAt`
- `auditLogs`: `Array<{ id, timestamp, action, actorId, actorName, actorRole, previousBonus, newBonus, previousDeduction, newDeduction, previousTotalSalary, newTotalSalary, previousStatus, newStatus, reason }>`

## 5. Ma trận Test Case 5 Trục (5-Axis Test Matrix)
1. **Logic & State Machine (`node:test`)**:
   - Điều chỉnh thưởng/trừ bắt buộc có lý do; tính lại `totalSalary = totalSessions * ratePerSession + bonus - deduction` chính xác.
   - Ghi đúng `auditLogs` với actor, old/new values, reason.
   - Chặn chuyển trạng thái sai quyền hoặc nhảy cóc (`AUTO_COMPUTED` không thể `APPROVED` trực tiếp; `PENDING` không thể `PAID` trực tiếp; `APPROVED`/`PAID` không thể chỉnh thưởng/trừ).
2. **Firestore Rules**:
   - `academic` được đọc/ghi `payrolls` (hồ sơ lương giáo viên), vẫn bị chặn trên `staff_payrolls`.
3. **RBAC UI**:
   - `academic` thấy nút Điều chỉnh & Gửi duyệt, không thấy nút Duyệt của GĐ / Chi lương của KT.
   - `director` thấy trạng thái đã được GV rà soát hay chưa + filter trạng thái + lịch sử log, chỉ duyệt được `PENDING`.
   - `accountant` chỉ thấy nút Chi lương ở trạng thái `APPROVED`.
4. **Responsive Desktop & Mobile (`1366px` & `390px`)**:
   - `Zero Overflow-X`, modal điều chỉnh & log hiển thị gọn trên Mobile.
5. **Master Deploy Gate**:
   - Đăng ký vào `master_test_registry.json`, `oxlint`, `npm run build:ci`, `npm run test:deploy-gate` đạt 100% PASS.
