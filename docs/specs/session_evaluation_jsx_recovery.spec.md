# Khôi phục JSX bảng đánh giá buổi học

Phạm vi: sửa cấu trúc JSX bị lặp và thiếu thẻ đóng trong cột điểm danh của `SessionEvaluationTable`, giữ nguyên các số có mặt, vắng và chưa điểm danh cùng ngôn ngữ hiện hành. Không thay đổi nguồn dữ liệu hoặc logic điểm danh.

## Ma trận 5 trục

| Trục | Kiểm thử |
|---|---|
| Tệp nhị phân | Không áp dụng: thay đổi không tải tệp. |
| Mạng | Trang localhost kết nối DEV tải JS thành công, không có HTTP 500 khi biên dịch. |
| Phân quyền | Kiểm tra bảng theo quyền giáo viên, giáo vụ, giám đốc, admin; không mở rộng quyền học viên/kế toán. |
| Thiết bị | Bảng hiển thị và không phá bố cục trên desktop và mobile. |
| Trạng thái | Dữ liệu có mặt/vắng/chưa điểm danh giữ nguyên qua realtime và F5; không có trường nhập được thay đổi. |
