# BA Spec — `BG-20261215-01`: Áp Dụng Lịch Nghỉ Lễ (`holidays`) Vào Tính Buổi Học (`Session`), Ca Học & Thẻ `🎄 Nghỉ lễ` Trên Live Class Schedules

## 1. Bối Cảnh & Nguyên Nhân Gốc
- **Phản hồi người dùng:** *"Dạ em có điều chỉnh lịch nghỉ giáng sinh cho các lớp nhưng bên phần live class schedule và phần session học vẫn tính ngày học ạ. Nhờ check thêm giúp em nhé ạ."*
- **Dữ liệu PROD thực tế:** Các lớp `LH002`, `LH004`, `LH007` đã được cấu hình `"Christmas Break (Dec 24 - 25)"` trong `holidays` và `scheduleData.holidays`.
- **Nguyên nhân:** `holidays` trước đây chỉ lưu dạng text hiển thị; `generateClassSessionDates`, `findClassSession` (`classSessionUtils.js`) và `ScheduleWeeklyCalendar.jsx` chưa đọc/loại trừ ngày nghỉ lễ.

## 2. Đặc Tả Giải Pháp
1. **Bộ Parser Ngày Nghỉ Chuẩn Hóa (`getClassHolidayMatch` & `isClassHolidayDate` trong `classSessionUtils.js`):**
   - Đọc hợp nhất `cls.holidays` và `cls.scheduleData.holidays` (tương thích 100% dữ liệu PROD hiện có).
   - Hỗ trợ mọi định dạng:
     - Ngày đầy đủ `DD/MM/YYYY` / `YYYY-MM-DD` (và khoảng `DD/MM/YYYY - DD/MM/YYYY`).
     - Khoảng tháng tiếng Anh: `Christmas Break (Dec 24 - 25)`, `Dec 24 - Dec 25`.
     - Khoảng ngày/tháng hằng năm: `Nghỉ lễ 30/4 - 01/5`, `24/12 - 25/12`.
     - Ngày/tháng đơn hằng năm: `Tết Dương Lịch (01/01)`, `Quốc Khánh (02/09)`.
     - Fallback từ khóa Giáng Sinh (`christmas` / `giáng sinh` / `noel`) → `24/12` & `25/12`.
2. **Tự Động Bỏ Qua Ngày Nghỉ Lễ Khi Sinh Buổi Học & Tìm Ca Học (`classSessionUtils.js`):**
   - `generateClassSessionDates`: Bỏ qua ngày khớp `isClassHolidayDate(cls, currentDay)` và đẩy buổi học sang ngày học hợp lệ tiếp theo (VD: `LH007` nghỉ Thứ 6 `25/12/2026` → buổi đó tự đẩy sang Thứ 2 `28/12/2026`, giữ đủ `12` buổi thực học).
   - `findClassSession`: Bỏ qua ngày nghỉ lễ (mở rộng cửa sổ quét 14 ngày để vượt qua kỳ nghỉ dài như Tết).
3. **Thẻ `🎄 Nghỉ lễ` Trên Live Class Schedules (`TimetableSlotService.js` + `ScheduleWeeklyCalendar.jsx`):**
   - Truyền `holidays` vào mỗi slot sinh ra từ `TimetableSlotService.generateSlotsFromClasses`.
   - Tại `ScheduleWeeklyCalendar.jsx`, nếu `getClassHolidayMatch(item, day.isoDate)` khớp:
     - Không tính vào tổng số ca học thực tế trong ngày (hiển thị tách biệt `X ca học • 🎄 Y nghỉ lễ` nếu có).
     - Hiển thị thẻ **`🎄 Nghỉ lễ`** (`data-testid="schedule-holiday-card-<classId>-<isoDate>"`) với tên lớp, giáo viên, tên dịp nghỉ lễ song ngữ EN/VI (`translateHolidayLabel`) và trạng thái *"Nghỉ lễ — Không có ca học"* (ẩn toàn bộ nút Vào phòng học / Điểm danh).

## 3. Ma Trận Kiểm Thử 5 Trục
1. **Trục 1 — Pure Unit Tests (`tests/schedules/test_class_holiday_exclusion.mjs`):** Test đủ mọi định dạng chuỗi lễ (`Christmas Break (Dec 24 - 25)`, `01/01`, `30/4 - 01/5`, `DD/MM/YYYY`), xác nhận `generateClassSessionDates` bỏ qua `24/12` (`LH002`) & `25/12` (`LH004`, `LH007`) và `findClassSession` bỏ qua ngày `25/12`.
2. **Trục 2 — Tương thích dữ liệu PROD:** Đồng bộ `holidays` từ PROD về DEV cho `LH002`, `LH004`, `LH007`, kiểm tra không làm hỏng `test_classroom_model.mjs`.
3. **Trục 3 — Đa vai trò (`ACA404`, `GV830`, `HV311`):** Cả Giáo vụ, Giáo viên và Học viên đều thấy thẻ `🎄 Nghỉ lễ` trên `/live-schedules` tuần `21/12 – 27/12` và danh sách buổi học không còn ngày `24/12` / `25/12`.
4. **Trục 4 — Responsive & Song ngữ (`1366px` & `390px`, EN/VI):** Zero Overflow-X, thẻ `🎄 Nghỉ lễ` gọn đẹp trên Mobile & Desktop.
5. **Trục 5 — Zero Test-Data Residue:** Không sinh dữ liệu test rác trên DEV.
