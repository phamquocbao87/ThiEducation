# BA Spec — `FB-20261214-01`: Cảnh Báo Rõ Học Viên Thiếu Nhận Xét Khi `Save & Complete` & Chuyển Ngay Trạng Thái `✅ Completed` Trong Cửa Sổ Mở Khóa 18h

## 1. Bối Cảnh & Vấn Đề Thực Tế
- Khi Giáo viên (`teacher`) hoặc Giáo vụ (`academic`) mở buổi học cũ đang được mở khóa lại 18h (`unlockState.status === 'UNLOCKED'`) và bấm **`Save & Complete`**:
  1. Nếu vẫn còn học viên có mặt (`ONLINE`) đang để trống nhận xét (`comment === ''`), hệ thống vẫn hiện thông báo xanh **"All session evaluations saved successfully!"** mà không cảnh báo số học viên còn thiếu → Giáo viên tưởng đã hoàn tất nhưng Giáo vụ mở lên vẫn thấy `Missing`.
  2. Khi Giáo viên đã điền đủ 100% nhận xét (`completedCount === requiredCount`, VD `9/9`), dropdown và banner vẫn ưu tiên hiển thị chữ **`🔓 Unlocked (... • 9/9)`** thay vì chuyển ngay sang trạng thái hoàn thành **`✅ Completed (9/9)`**.

## 2. Yêu Cầu Nghiệp Vụ & Tiêu Chí Chấp Nhận (Acceptance Criteria)
1. **Cảnh báo rõ học viên còn thiếu khi bấm `Save & Complete`:**
   - Vẫn lưu các nhận xét đã nhập (không làm mất công gõ của giáo viên).
   - Nếu `missingCount > 0`: hiển thị `message.warning` (thời lượng `6s`) nêu rõ **số học viên đã lưu / tổng HS có mặt**, **số HS còn thiếu** và **tên tối đa 4 HS đang trống nhận xét** (`+N` nếu nhiều hơn), song ngữ EN/VI.
   - Nếu `missingCount === 0` (`isComplete === true`): hiển thị `message.success` xác nhận **`✅ Session completed!`** (`✅ Đã hoàn tất đánh giá buổi học!`).
2. **Chuyển ngay trạng thái sang `✅ Completed` khi đủ 100% trong cửa sổ mở khóa 18h:**
   - **Dropdown chọn buổi (`sessionOptions`):** Khi `isTemporarilyUnlocked && isComplete`, hiển thị ngay **`✅ Completed (9/9 • 5.0⭐ • 🔓 còn ...)`** / VI: **`✅ Đã hoàn tất (9/9 HS • 5.0⭐ • 🔓 còn ...)`** (chỉ giữ chữ `🔓 Unlocked` ở đầu khi vẫn còn `Missing`).
   - **Tag trạng thái cạnh Dropdown:** Khi `isComplete === true` (và không phải Student), hiển thị `<Tag color="success" data-testid="session-feedback-completed-tag">✅ Completed 9/9</Tag>` (VI: `Đã hoàn tất 9/9 HS`).
   - **Banner mở khóa 18h (`banner-feedback-unlocked-18h`):** Khi `currentSessionEvalStatus.isComplete === true`, đổi icon sang `CheckCircleOutlined` và tiêu đề sang **`✅ Evaluation Completed (9/9) — Unlocked window (... left)`** / VI: **`✅ Đã Hoàn Tất Đánh Giá (9/9 HS) — Còn ... để chỉnh sửa nếu cần`**.

## 3. Ma Trận Kiểm Thử 5 Trục (5-Axis Real Test Matrix)
1. **Trục 1 — Dữ liệu thực tế (`LH007` Session 3):** Test trực tiếp trên bản sao 1-to-1 dữ liệu PROD về DEV (`LIVE_LH007_1796991600000`, 9 HS có mặt).
2. **Trục 2 — Mạng & Lưu trữ Firestore:** Xác nhận ghi sạch vào `session_evaluations/LIVE_LH007_1796991600000`, không ghi đè ngược `classroom_live/LH007`.
3. **Trục 3 — Phân quyền RBAC (`GV830`, `ACA404`):** Kiểm tra cả Giáo viên (`GV830`) lưu partial (4/9 → cảnh báo thiếu 5 HS) + lưu full (9/9 → chuyển ngay `✅ Completed (9/9)`) và Giáo vụ (`ACA404`) thấy ngay trạng thái `✅ Completed (9/9)`.
4. **Trục 4 — Đa màn hình & Song ngữ (`1366px` & `390px`, EN/VI):** Zero Overflow-X, tag `whiteSpace: 'nowrap'`, không bể layout banner.
5. **Trục 5 — Zero Test-Data Residue:** Khôi phục nguyên vẹn `LIVE_LH007_1796991600000` trên DEV trong khối `finally:`.
