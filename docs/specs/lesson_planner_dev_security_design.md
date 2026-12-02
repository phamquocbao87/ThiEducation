# Phương án bảo mật DEV cho chuyên viên soạn giáo án

Trạng thái: thiết kế để kiểm thử; **chưa áp dụng rules hoặc triển khai chức năng**. Phạm vi Firebase project `lakeducation-dev`, database `lakeducationdb`. Không áp dụng sang production.

## Bằng chứng hiện trạng

- Release Firestore DEV `cloud.firestore/lakeducationdb` tại thời điểm khảo sát cho phép `allow read, write: if true` trên toàn bộ documents. Không thể bảo vệ lương hay PII bằng kiểm tra giao diện.
- Luồng ứng dụng có đăng nhập Firebase nhưng cũng có cơ chế khôi phục/chọn hồ sơ qua localStorage và `sso_uid`. Những giá trị từ trình duyệt không thể làm căn cứ cấp quyền server.
- Hosting-Store xác nhận upload bằng cách gọi `makeFilePublic`, cấp quyền Google Drive `anyone` đọc. Chỉ ẩn link hoặc metadata không làm tệp riêng tư.
- Giáo án hiện lưu vào document lớp và subcollection bằng hai lần ghi; cần ghi nguyên tử và kiểm soát phiên bản trước khi cấp quyền sửa đồng thời.

## Thiết kế đề xuất

1. **Danh tính:** mọi thao tác bảo vệ dùng Firebase ID token đã xác thực; ánh xạ UID sang hồ sơ hoạt động bằng thông tin do server quản lý. Không tin role/profile ID từ client hoặc custom claim chưa xác minh nguồn phát. Các luồng đổi vai và SSO phải được kiểm tra riêng, không mặc định coi là xác thực.
2. **Quyền:** xây rules deny-by-default trên bản sao DEV/emulator, phân quyền theo role và trạng thái thực tế; tránh để người dùng tự thay role hoặc UID của mình. Quyền planner chỉ bao gồm đọc dữ liệu tối thiểu, soạn giáo án, hỏi đáp, tài liệu tham khảo; không cấp đọc collection lương/hợp đồng hoặc hồ sơ chứa thông tin nhạy cảm. Rules Firestore không lọc trường của một document: nếu document lớp/hồ sơ chứa dữ liệu không được phép xem thì cần tách dữ liệu hoặc trả projection qua backend đã xác thực.
3. **Tài liệu:** tạo luồng tài liệu riêng không cấp `anyone`; backend xác thực token của đúng Firebase DEV, xác định role ở server và kiểm tra quyền từng lần đọc/ghi. Tài liệu được phục vụ qua endpoint xác thực hoặc cơ chế cấp quyền có thời hạn đã kiểm thử; không dùng link công khai. Không thay mặc định upload của các ứng dụng khác. Xử lý file mồ côi khi ghi metadata thất bại.
4. **Giáo án:** dùng transaction/version check cho cập nhật đồng thời, ghi nguyên tử các bản liên quan; từ chối xung đột và giữ nội dung đang nhập. Kiểm tra quyền ở server và chỉ cho phép trường giáo án, không cho planner sửa điểm danh hoặc dữ liệu lớp khác.
5. **Triển khai:** lập inventory đầy đủ collection, truy vấn và vai trò hiện hành; kiểm thử trên emulator với dữ liệu riêng trước. So sánh ảnh hưởng theo sáu role và planner. Chuẩn bị khôi phục chính xác rules DEV trước khi thay; chỉ phát hành khi kiểm thử tương thích và bảo mật đạt, sau đó kiểm thử thực tế DEV. Không áp dụng fragment riêng như toàn bộ rules.

## Kiểm thử bảo mật bắt buộc

| ID | Kiểm thử | Kết quả |
|---|---|---|
| SEC-01 | Không đăng nhập đọc/ghi lương, giáo án, câu hỏi và tài liệu | Bị từ chối |
| SEC-02 | Planner dùng SDK/REST trực tiếp đọc lương, hợp đồng, PII, recording riêng | Bị từ chối, không lộ payload |
| SEC-03 | Planner sửa role/status của mình, sửa dữ liệu lớp ngoài giáo án | Bị từ chối |
| SEC-04 | Planner đọc và sửa giáo án mọi lớp, trả lời câu hỏi | Thành công đúng quyền, lưu nguyên tử |
| SEC-05 | Student/Teacher/Academic/Director/Accountant/Admin thực hiện các luồng hợp lệ và bất hợp lệ | Đúng quyền hiện hành; student không thấy câu hỏi/tài liệu lớp khác |
| SEC-06 | Mở URL tệp trực tiếp bằng trình duyệt chưa đăng nhập và user không được chia sẻ | Bị từ chối; user được phép xem thành công |
| SEC-07 | Hai người sửa cùng buổi; realtime cập nhật khi đang nhập trên 3,5 giây | Không mất bản nháp; xung đột được phát hiện |
| SEC-08 | Upload thật và lỗi sau upload, thử với DEV domain và localhost | Quyền file đúng; dọn file mồ côi và dữ liệu test trong finally |
| SEC-09 | Đổi role, khóa tài khoản hoặc token hết hạn | Quyền bị thu hồi theo chính sách đã thiết kế, không tin cache client |

Chỉ sau khi kiểm thử đạt và có bằng chứng DEV mới đánh giá triển khai. Không có kết quả PASS nào được ghi nhận trong tài liệu này.
