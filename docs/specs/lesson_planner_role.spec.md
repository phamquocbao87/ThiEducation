# Đặc tả: Vai trò chuyên viên soạn giáo án

**Trạng thái:** Đặc tả nghiệp vụ; chưa triển khai. **Ngày:** 01/12/2026.

## 1. Mục tiêu và phạm vi

Thêm vai trò `lesson_planner` (VI: Chuyên viên soạn giáo án; EN: Lesson Planner) cho nhân sự chuẩn bị giáo án các buổi học, quản lý tài liệu tham khảo và giải đáp học viên. Chuyên viên làm việc với **tất cả lớp**, không cần phân công lớp. Giáo án lưu thành công được sử dụng ngay, không qua phê duyệt. Admin, Director và Academic được tạo tài khoản vai trò này.

Phạm vi giáo án là nội dung **từng buổi học** gắn với lớp. Không cấp quyền tạo/sửa khung chương trình, khóa học hoặc cấp độ giáo trình dùng chung. Không thay đổi quyền của các vai trò hiện tại.

## 2. Phân quyền và bảo mật

| Chức năng | Lesson planner | Admin / Director / Academic | Teacher | Student | Accountant |
|---|---|---|---|---|---|
| Tạo tài khoản lesson planner | Không | Được | Không | Không | Không |
| Xem, tạo, sửa giáo án | Tất cả lớp | Theo quyền hiện hành | Theo quyền hiện hành và lớp phụ trách | Chỉ nội dung được phép xem | Không |
| Xem và trả lời hỏi đáp | Tất cả lớp | Theo quyền hiện hành | Theo lớp phụ trách | Theo phạm vi hiện hành | Không |
| Tài liệu tham khảo | Xem và tải lên | Theo quyền hiện hành | Theo quyền hiện hành | Theo phạm vi chia sẻ | Không mặc định |
| Lương và hợp đồng giáo viên | Không | Theo quyền hiện hành | Theo quyền hiện hành | Không | Theo quyền hiện hành |

Không cấp quyền điểm danh, đánh giá học viên, quản lý tài khoản, lớp, học phí, hợp đồng hoặc cấu hình hệ thống chỉ vì có quyền soạn bài. Hạn chế PII theo nhu cầu công việc: không hiển thị điện thoại phụ huynh, trạng thái học phí hoặc lương. Ẩn menu và chặn deep-link chưa đủ: kiểm tra quyền đọc/ghi tại service và cơ chế bảo vệ dữ liệu phía server/Firestore; kiểm thử trực tiếp yêu cầu trái phép. Không trả dữ liệu lương trong payload mà vai trò này có thể đọc.

Quyền tạo tài khoản phải được kiểm tra ở cả form và service/backend; Academic chỉ được thêm quyền tạo `lesson_planner`, không mở rộng các quyền tạo vai trò khác. Admin, Director và Academic được sửa hồ sơ, khóa/mở khóa tài khoản chuyên viên; Admin và Director được xóa mềm; chỉ Admin được đổi role. Chuyên viên được sửa thông tin cá nhân cho phép, không tự khóa hoặc đổi role. Ghi nhật ký các thao tác, giữ lịch sử tác giả khi xóa mềm và thu hồi quyền khi tài khoản bị khóa hoặc đổi role.

## 3. Yêu cầu chức năng

### FR-01 — Tạo tài khoản

Trong `/user-management/new`, ba vai trò được chỉ định thấy và chọn được vai trò mới; lưu hợp lệ tạo đúng role, nhãn VI/EN và mã `LP001`, `LP002`… duy nhất, không tái sử dụng; kiểm tra trùng an toàn khi tạo đồng thời. Những người không có quyền không tạo được qua giao diện hoặc yêu cầu trực tiếp. Tài khoản đăng nhập, hiển thị đúng nhãn và vào được các màn hình được cấp quyền; tài khoản bị khóa không được sử dụng.

### FR-02 — Quản lý giáo án

Có màn hình riêng liệt kê tất cả lớp và các buổi theo số buổi cấu hình của lớp; hỗ trợ tìm/lọc lớp, buổi, ngày và trạng thái chưa soạn/đã soạn. Mở buổi để tạo hoặc sửa các trường giáo án hiện có, gồm Unit/Week và Lesson Title nhập tự do. Không ép nội dung hay số buổi theo công thức cố định. Lưu thành công có hiệu lực ngay với người dùng có quyền; hiển thị kết quả ngay, tồn tại sau tải lại. Ghi nhận người tạo/cập nhật và thời điểm; lỗi lưu hiển thị rõ, không báo thành công giả.

Bảo vệ nội dung đang nhập trước realtime/re-render; thử gõ rồi chờ ít nhất 3,5 giây. Khi nhiều người sửa cùng buổi, phải phát hiện phiên bản thay đổi và yêu cầu xử lý xung đột trước khi ghi đè; giữ bản đang nhập để người dùng xử lý. Không làm mất các guard hiện có.

### FR-03 — Hỏi đáp

Chuyên viên được xem câu hỏi bài học của tất cả lớp và trả lời cùng Teacher, Academic, Director và Admin theo quy tắc hiển thị câu hỏi hiện hành. Câu trả lời hiển thị đúng tác giả/vai trò, lớp và buổi; học viên nhận được phản hồi theo cơ chế hiện có. Không mở rộng quyền xem câu hỏi riêng của học viên cho học viên khác. Xử lý lỗi gửi và lưu bền vững; không tạo câu trả lời trùng khi thao tác lại.

### FR-04 — Tài liệu tham khảo

Có màn hình tài liệu tham khảo cho chuyên viên; tìm kiếm, xem trước và tải lên tệp nhị phân thật. Định dạng: PDF, DOC/DOCX, PPT/PPTX, XLS/XLSX, JPG, PNG, WebP, MP3, WAV và MP4. Mức dự kiến tối đa 100 MB/tệp cho tài liệu, ảnh, âm thanh và 500 MB/tệp video; phải xác minh hạ tầng upload, lưu trữ và preview trước triển khai, báo lại nếu không đáp ứng. Hiển thị tiến trình, thành công hoặc lỗi; chỉ lưu metadata sau khi tải thành công, không lưu URL tạm `blob:`. Tài liệu mới có tên, loại, người tải, thời gian và phạm vi chia sẻ; mặc định chia sẻ cho lesson planner, teacher, academic, director và admin, không tự động chia sẻ học viên. Phải bảo vệ cả tệp lẫn metadata. Chuyên viên được sửa, thay tệp và xóa tài liệu mình tải; Academic, Director, Admin được làm với mọi tài liệu tham khảo. Giáo viên giữ quyền hiện hành. Xác nhận và ghi nhật ký khi xóa; cảnh báo các giáo án đang tham chiếu trước khi xóa. Thất bại giữa upload và ghi metadata phải xử lý tệp mồ côi. Không tự động cấp quyền xem recording riêng của lớp.

### FR-05 — Thông báo

Thông báo có liên kết đúng lớp/buổi hoặc câu hỏi, chỉ gửi tài khoản hoạt động và tránh gửi trùng. Khi học viên hỏi, thông báo ngay cho chuyên viên, giáo viên phụ trách và giáo vụ; nếu chưa trả lời, nhắc chuyên viên và giáo vụ một lần sau 24 giờ. Khi có trả lời, báo ngay học viên đặt câu hỏi. Nếu chưa có giáo án, nhắc chuyên viên và giáo vụ trước giờ học 24 giờ. Khi giáo án được tạo hoặc cập nhật, báo ngay giáo viên phụ trách. Giám đốc xem tổng hợp, không nhận thông báo cho từng thay đổi. Hủy lời nhắc còn chờ khi câu hỏi đã được trả lời hoặc giáo án đã được bổ sung; kiểm tra quyền xem nội dung khi mở thông báo.

## 4. Tác động và ranh giới kỹ thuật cần khảo sát

- Danh mục role, nhãn, mã, form và kiểm tra tạo/sửa tài khoản; đăng nhập, điều hướng, sidebar và bảo vệ route.
- Quyền đọc/ghi giáo án gắn với `class.lessonPlans`, màn hình lớp, realtime và các nơi tiêu thụ giáo án. Phải bảo vệ dữ liệu đang nhập và xung đột ghi.
- Phân quyền câu hỏi, câu trả lời, thông báo, thư viện tài liệu, upload và xem trước; giữ nguyên cô lập học viên và video riêng của lớp.
- Khảo sát Firestore rules, backend, Google Drive và payload hiện có trước khi thiết kế quyền; quyền UI không được coi là ranh giới bảo mật.

## 5. Ma trận kiểm thử 5 trục

Các ca dưới đây là yêu cầu nghiệm thu, **chưa được thực thi**. Mỗi ca xác nhận kết quả thực tế và ghi bằng chứng; mở rộng dữ liệu biên theo cấu hình được chốt.

| Trục | ID | Tình huống | Kết quả mong đợi |
|---|---|---|---|
| Tệp thật | BIN-01 | Tải PDF và XLSX nhị phân thật cỡ nhỏ (~1 MB), trung bình (~10 MB), lớn (>50 MB, và >200 MB nếu giới hạn cho phép) | Tiến trình, tệp, metadata và preview hợp lệ; kiểm tra giới hạn nếu tệp vượt mức |
| Tệp thật | BIN-02 | Tệp không hợp lệ, ngắt mạng hoặc lỗi ghi metadata sau upload | Báo lỗi rõ, không có metadata giả; xử lý và xác minh không còn tệp mồ côi |
| Mạng/CORS | NET-01 | Upload và preview từ localhost:3000, dev.lakeducation.edu.vn, bk.lakeducation.edu.vn và erp.lakeducation.edu.vn | Kiểm tra CORS và HTTP thực tế; 200/206 khi phù hợp, không có lỗi chặn ngoài chủ đích |
| Mạng/CORS | NET-02 | Truy cập tệp hoặc API không có quyền | Bị từ chối ở tầng dữ liệu; không lộ nội dung qua URL trực tiếp |
| RBAC | RB-01 | Admin, Director, Academic tạo role mới; Teacher, Student, Accountant và lesson planner thử tạo qua UI/API | Ba vai trò được phép thành công; các vai trò còn lại bị từ chối |
| RBAC | RB-02 | Planner mở tất cả lớp, lưu giáo án, tải tài liệu và trả lời câu hỏi | Thành công đúng phạm vi; giáo án có hiệu lực ngay |
| RBAC | RB-03 | Planner thử xem lương, hợp đồng, học phí/PII và dùng deep-link/API trực tiếp | Không hiển thị và bị chặn ở tầng dữ liệu, không lộ payload |
| RBAC | RB-04 | Kiểm tra lại sáu vai trò hiện tại, học viên khác lớp, teacher, câu hỏi riêng và recording lớp | Các quyền và cơ chế cô lập hiện hành được bảo toàn |
| Responsive | UI-01 | Thực hiện tạo, lọc, soạn, upload, trả lời trên 1366×850 và 390×844 | Không tràn ngang, thao tác và nội dung dùng được trên cả hai kích thước |
| Bền trạng thái | PER-01 | Tạo/sửa giáo án, tải tài liệu, gửi trả lời; quan sát và F5 | Cập nhật không cần refresh sau thành công; dữ liệu đúng sau F5 |
| Bền trạng thái | PER-02 | Nhập giáo án, dừng 3,5 giây khi realtime cập nhật | Nội dung đang soạn không mất hoặc bị ghi đè |
| Bền trạng thái | PER-03 | Hai người cùng sửa một buổi; lỗi mạng và gửi lại | Phát hiện xung đột, giữ bản nháp; không báo thành công giả hay tạo dữ liệu trùng |
| Bền trạng thái | PER-04 | Tắt/khóa tài khoản và thử lại sau đăng nhập | Quyền bị thu hồi theo cơ chế xác thực hiện hành |

## 6. Điều kiện bàn giao và nghiệm thu

Sau triển khai, tích hợp ca kiểm thử vào master registry, tài liệu và bộ E2E theo workflow `qc-test-integrator`; chạy `npm run test:deploy-gate`. Trước khi nghiệm thu triển khai, chạy bộ master Playwright trên DEV và PROD, lưu ảnh/báo cáo kết quả cả hai. Kịch bản tạo dữ liệu test phải theo dõi đúng ID do test tạo, dọn Drive và Firestore trong `finally`, xác minh không còn dữ liệu test; không xóa dữ liệu thật. Không coi tính năng đã nghiệm thu khi thiếu các bằng chứng này.

## 7. Kiểm tra trước triển khai

Xác minh thực tế hạ tầng đáp ứng giới hạn 100 MB/500 MB, các định dạng và việc xem trước; nếu có giới hạn thấp hơn hoặc định dạng không preview được, báo rõ trước khi thực hiện. Rà soát khả năng áp dụng phạm vi chia sẻ ở cả Drive và Firestore, xử lý xung đột và chống gửi thông báo trùng.
