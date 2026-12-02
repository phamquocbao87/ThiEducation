# Bàn giao: vai trò chuyên viên soạn giáo án

Ngày bàn giao: 01/12/2026. Trạng thái: **chưa hoàn thành, chưa đủ điều kiện nghiệm thu bảo mật**. Tài liệu này dành cho agent tiếp nhận; tiếp tục làm việc trong workspace hiện tại và không yêu cầu người dùng xác nhận lại các quyết định đã nêu dưới đây.

## Mục tiêu và phạm vi đã thống nhất

- Hoàn thiện vai trò `lesson_planner`: Admin, Giám đốc và Giáo vụ tạo tài khoản; chuyên viên quản lý giáo án từng buổi của tất cả lớp, lưu xong dùng ngay, tham gia giải đáp học viên cùng Giáo viên, Giáo vụ và Giám đốc; không được xem lương từng giáo viên. Không cấp quyền tạo hoặc sửa khung chương trình, cấp độ giáo trình dùng chung.
- Có màn hình quản lý giáo án và tài liệu tham khảo riêng tư, hỗ trợ tải các định dạng thông dụng qua hệ thống Hosting-Store/Google Drive hiện có. Quy định cụ thể về định dạng, giới hạn dung lượng, người sửa/xóa và phạm vi chia sẻ cần kiểm tra đặc tả và cơ chế hiện hữu, chọn phương án an toàn phù hợp dự án và ghi rõ khi thực hiện.
- Có thông báo liên quan đến giáo án và nhắc tự động trước buổi học 24 giờ. Làm trên localhost kết nối DB DEV; xử lý bảo mật Firestore và Drive trên DEV, bổ sung kiểm thử hồi quy và chạy deploy gate. Không tự triển khai PROD: yêu cầu hiện tại chỉ cho phép DEV.

## Quy trình và tài liệu cần đọc

Đọc `AGENTS.md`, `GEMINI.md`, các quy tắc liên quan trong `.agents/rules/`, đặc biệt quy trình QC và bảo mật, trước khi sửa. Đặc tả chính là `docs/specs/lesson_planner_role.spec.md`; phương án bảo mật và các ràng buộc hiện có ở `docs/specs/lesson_planner_dev_security_design.md`. Người dùng đã yêu cầu tự xử lý lỗi trong phạm vi nhiệm vụ, không dừng để hỏi lại các quyết định thường lệ. Bảo toàn mọi thay đổi sẵn có: worktree có nhiều thay đổi và file chưa theo dõi, bao gồm cả thay đổi không thuộc nhiệm vụ; không reset hoặc ghi đè tùy tiện.

Sau khi hoàn thành chức năng hoặc sửa lỗi, áp dụng skill `.agents/skills/qc-test-integrator/SKILL.md`: bổ sung ca kiểm thử vào `docs/quality/master_test_registry.json`, `docs/quality/MASTER_DEPLOY_TEST_CASES.md` và bộ kiểm thử tương ứng, rồi chạy `npm run test:deploy-gate`. Quy trình dự án còn yêu cầu bằng chứng nghiệm thu DEV và PROD sau deploy; không báo hoàn tất điều kiện đó khi chưa có bằng chứng, cũng không xem quy trình này là quyền triển khai PROD.

## Đã có trong workspace

- Khai báo role, nhãn, ma trận quyền và quyền tạo tài khoản nằm tại `src/modules/users/models/user.model.js`, `src/core/services/PermissionService.js`, `src/modules/users/services/UserService.js`. Có bộ đếm mã tài khoản planner; cần kiểm thử cạnh tranh và lỗi khi tạo tài khoản.
- Màn hình sơ bộ ở `src/modules/lesson-plans/`, route/sidebar/dashboard đã được nối vào ứng dụng. Màn hình cho chọn lớp, buổi và chỉnh các trường giáo án cơ bản; cần đối chiếu toàn bộ đặc tả, hoàn thiện bộ lọc, trạng thái và liên kết tài liệu còn thiếu.
- Hỏi đáp có sửa tại `src/modules/lesson-qa/` và `src/modules/lesson-reader/services/LessonQuestionService.js`. Kiểm tra quyền thực tế, người nhận, lỗi và các trường hợp cạnh tranh, không chỉ dựa vào ẩn nút.
- `src/shared/services/ClassroomRealtimeService.js` dùng transaction để cập nhật giáo án và kiểm tra phiên bản; `LessonPlanEditorModal.jsx` có bảo vệ nội dung đang nhập. Cần giữ các guard hiện hữu và kiểm thử chờ 3,5 giây. Kiểm thử emulator hiện có trong `tests/lesson_plan_transaction/`.
- `src/core/services/NotificationService.js` có lựa chọn yêu cầu lưu thành công trước khi cập nhật cache; các lời gọi thông báo hiện có vẫn có nhánh bắt lỗi và chỉ ghi log. Chưa có cơ chế nhắc 24 giờ chạy nền đáng tin cậy, retry hoặc chống gửi trùng hoàn chỉnh.
- Lỗi JSX tại `src/modules/attendance/components/SessionEvaluationTable.jsx` đã được sửa theo đồng ý trước đó; giữ nguyên các thay đổi liên quan và kiểm thử hồi quy.

## Việc còn phải làm và rủi ro quan trọng

1. **Tài liệu riêng tư thực sự:** `src/core/services/DriveStorageService.js` dùng Hosting-Store. Backend ở repository cùng cấp `../hosting-store/functions/src/` (controller, service Drive, middleware auth và entry point). Luồng xác nhận upload hiện có gọi chia sẻ công khai `anyone`; ẩn URL hoặc hạn chế metadata trên giao diện không bảo vệ nội dung. Thiết kế và thực hiện xác thực, phân quyền phía server cho upload/xem/tải/xóa tài liệu planner, không làm lộ token dùng chung; bảo đảm tệp riêng không được công khai. Giữ tương thích các luồng upload hiện hành và kiểm thử bằng tệp nhị phân thật, kể cả phân quyền và dọn sạch tệp thử.
2. **Firestore:** lần kiểm tra trước cho thấy release rules của database DEV `lakeducationdb` cho phép đọc/ghi rộng. Xác minh lại trạng thái thực tế trước khi thay đổi. Đăng nhập hiện có phụ thuộc lookup client và cơ chế phiên hiện hữu; cần xây dựng danh tính được xác thực và ánh xạ role đáng tin cậy trước khi enforce server-side, kiểm thử tất cả role và các truy vấn đang dùng. Rules không thể ẩn riêng một trường trong document: tách dữ liệu nhạy cảm hoặc dùng backend trả projection được cấp quyền. `tests/lesson_planner_security/firestore.rules` chỉ là fragment cho emulator, **không triển khai nó thay toàn bộ rules DEV**. Lưu phương án khôi phục và chứng minh không đọc được lương bằng tài khoản planner thật.
3. **Nhắc 24 giờ:** xác định nguồn lịch và múi giờ, tạo tác vụ chạy nền phù hợp hạ tầng dự án, có tính idempotent, xử lý đổi/hủy lịch, retry và đúng nhóm người nhận theo đặc tả. Cảnh báo tính trong trình duyệt tại `src/modules/dashboard/services/LessonPlanAlertService.js` không chứng minh có nhắc tự động khi người dùng đóng trang.
4. **Kiểm thử thực tế:** kiểm tra tạo tài khoản bởi ba role, giới hạn quyền, toàn bộ lớp, lưu và sửa giáo án, Q&A, thông báo, tệp thật, truy cập trái phép và hồi quy các role khác. Kiểm thử qua localhost kết nối DEV và các domain theo quy trình khi có môi trường phù hợp. Dữ liệu và file do test tạo phải được dọn trong `finally`, không xóa dữ liệu thật hoặc tệp ngoài phạm vi test.

## Bằng chứng kiểm thử hiện có và lệnh tiếp tục

Lần chạy trước `npm run build:ci` thành công và deploy gate báo 23/23; kết quả đó chỉ phản ánh các ca được đăng ký lúc chạy, **không chứng minh** tài liệu Drive riêng tư, nhắc 24 giờ, bảo mật DEV hay toàn bộ chức năng đã hoàn thành. Các test liên quan được ghi nhận trước đó gồm `FT-20261201-02`, `FT-20261201-03`, `BG-20261201-01`, `BG-20261201-02`. Kiểm tra lại nội dung thực tế của registry và kết quả mới nhất trước khi báo cáo.

Từ thư mục dự án, chạy các lệnh phù hợp sau khi hoàn thiện và bổ sung test:

```sh
npm run build:ci
npm run test:deploy-gate
```

Xem cấu hình và script emulator trong `tests/lesson_plan_transaction/` và `package.json` trước khi chạy các kiểm thử liên quan. Nếu deploy DEV là cần thiết để kiểm thử backend/rules, xác định đúng project, database và phạm vi deploy, bảo đảm gate và phương án khôi phục trước; không dùng các lệnh `deploy`/`deploy:prod` mặc định vì chúng nhắm PROD. Kết quả cuối phải phân biệt rõ việc đã triển khai, kiểm thử thật, kết quả gate và mọi điều còn thiếu; không ghi thông tin xác thực hay dữ liệu cá nhân vào tài liệu bàn giao.
