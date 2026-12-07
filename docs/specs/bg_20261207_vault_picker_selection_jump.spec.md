# SPEC: Sửa Dứt Điểm Lỗi Nhảy Mất Lựa Chọn Khi Click Chọn Bài Mẫu Trong `LessonPlanVaultPickerModal`

- **Mã tài liệu:** `BG-20261207-01`
- **Phân loại:** `BUG_FIX`
- **Nguồn báo lỗi:** Phản hồi trực tiếp từ Sếp Bảo (`07/12/2026`: *"lúc chọn mẫu giáo án từ : Chọn Giáo Án Mẫu Để Đổ Vào Form Soạn Bài, tôi ko lựa chọn được các bài mẫu cứ click 1 chuột vào thì sẽ bị nhảy"*)
- **Trạng thái:** APPROVED & VERIFIED

---

## 1. Phân Tích Nguyên Nhân Gốc Rễ (`Root-Cause Analysis`)

1. **Nguyên nhân trực tiếp tại [LessonPlanVaultPickerModal.jsx](file:///Volumes/DATA/projects/ThiEducation/src/shared/lesson-vault/LessonPlanVaultPickerModal.jsx):**
   - Component khai báo tham số mặc định `availableClasses = []` ngay trên chữ ký hàm và đưa `availableClasses` (cùng đối tượng `cls`) vào mảng phụ thuộc `useEffect(..., [open, currentUser, cls, availableClasses, preselectedTemplate, sessionIndex])`.
   - Khi mở từ `LessonPlanEditorModal` (`mode="fill_editor"` — *"Chọn Giáo Án Mẫu Để Đổ Vào Form Soạn Bài"*) hoặc từ `ClassroomCurriculumPanel` (`mode="apply_session"`), prop `availableClasses` không được truyền vào nên mỗi lần component re-render (ngay khi người dùng click chọn bài mẫu số 2/3 gọi `setSelectedId(tpl.id)`, hoặc bấm lọc Khối / gõ ô tìm kiếm), JavaScript cấp phát một mảng rỗng `[]` mới tinh (`[] !== []`).
   - Hệ quả: `useEffect` kích hoạt lại ngay sau mỗi cú click chuột $\rightarrow$ gọi lại `listTemplates` $\rightarrow$ chạy `setSelectedId(initialVisible[0]?.id)` và `setLevelFilter(initLvl)`, khiến con trỏ đang chọn lập tức **bị giật nhảy ngược về bài mẫu đầu tiên**!
2. **Nguyên nhân tiềm ẩn cùng họ trên các hộp thoại anh em (Quét phòng ngừa toàn diện):**
   - Trong [ClassroomCurriculumPanel.jsx](file:///Volumes/DATA/projects/ThiEducation/src/modules/classroom/components/ClassroomCurriculumPanel.jsx), prop `cls={{ ...cls, lessonPlans: effectiveLessonPlans }}` tạo tham chiếu object mới mỗi khi đồng hồ phòng học (`ClassroomPage`) nhịp lại. Nếu các hộp thoại `QuickSessionTemplateBar`, `BulkApplyLessonVaultModal`, `SaveSessionToVaultModal`, `ImportClassPlansToVaultModal` phụ thuộc vào tham chiếu object `cls` hoặc mảng `= []`, trạng thái đang chọn có nguy cơ tự reset.

---

## 2. Giải Pháp Kỹ Thuật Triệt Để (`Zero Re-Init Jump Guard`)

1. **Thay thế toàn bộ tham số mặc định `= []` bằng hằng số tĩnh cấp module `const EMPTY_ARRAY = Object.freeze([])`.**
2. **Khóa khởi tạo 1 lần duy nhất theo phiên mở Modal (`wasOpenRef` / primitive keys):**
   - Trong `LessonPlanVaultPickerModal`: Chỉ nạp danh sách và gán `selectedId` mặc định **đúng 1 lần khi `open` chuyển từ `false → true`** (hoặc khi `preselectedTemplate?.id` đổi), phụ thuộc thuần vào khóa nguyên thủy (`cls?.id`, `currentUser?.id`, `currentUser?.role`).
   - Khi người dùng click chọn bất kỳ bài mẫu số `2, 3, ..., N`, đổi bộ lọc Khối (`levelFilter`), đổi phạm vi (`All / Official / Mine`), hoặc gõ từ khóa (`queryText`), `selectedId` được giữ cố định `100%` (chỉ tự chuyển sang phần tử đầu của danh sách lọc nếu phần tử đang chọn không nằm trong kết quả lọc mới), đồng thời cố định chiều cao vùng danh sách/xem trước chống giật khung cuộn.
3. **Gia cố đồng bộ cho cả 5 thành phần cùng họ:** `QuickSessionTemplateBar`, `BulkApplyLessonVaultModal`, `SaveSessionToVaultModal`, `ImportClassPlansToVaultModal`, `LessonPlanTemplateFormModal`.

---

## 3. Ma Trận Kiểm Thử Tái Hiện & Chống Tái Phát (`5-Axis Verification`)

1. **Tái hiện chính xác thao tác của Sếp Bảo:** Tạo `>= 3` giáo án mẫu trong Kho (`Mẫu #1`, `Mẫu #2`, `Mẫu #3`). Mở `LessonPlanEditorModal` $\rightarrow$ bấm **`Chọn Từ Kho Mẫu`** (*Chọn Giáo Án Mẫu Để Đổ Vào Form Soạn Bài*):
   - Click chuột 1 lần vào `Mẫu #2` $\rightarrow$ Chờ `1.2s` (vượt qua mọi chu kỳ bất đồng bộ Firestore & đồng hồ phòng học) $\rightarrow$ Assert `Mẫu #2` **vẫn được chọn cố định 100%** (viền xanh + dấu tick + khung xem trước bên phải hiển thị đúng `Mẫu #2`, không bị nhảy về `Mẫu #1`).
   - Click tiếp sang `Mẫu #3` $\rightarrow$ Chờ `1.2s` $\rightarrow$ Assert giữ cố định `Mẫu #3` $\rightarrow$ Bấm **`Đổ Nội Dung Vào Form`** $\rightarrow$ Assert đúng 100% nội dung của `Mẫu #3` đổ vào `LessonPlanEditorModal`.
2. **Kiểm tra tương tác Bộ lọc & Tìm kiếm không nhảy:** Đổi `Segmented` (`Tất cả` $\rightarrow$ `Chuẩn` $\rightarrow$ `Của tôi`), đổi `Select` Cấp độ, gõ từ khóa tìm kiếm $\rightarrow$ không bao giờ tự reset bộ lọc về mặc định.
3. **Kiểm tra Đa thiết bị (`1366×850` & `390×844`):** `Zero Overflow-X`, không giật cuộn dọc khi click chuyển đổi giữa các bài mẫu dài/ngắn khác nhau.
4. **Dọn rác 100% (`Zero-Residue Teardown`):** Xóa sạch toàn bộ mẫu kiểm thử sau khi kết thúc.

