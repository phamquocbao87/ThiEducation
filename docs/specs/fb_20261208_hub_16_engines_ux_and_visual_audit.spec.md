# Đặc Tả BA & Ma Trận Kiểm Thử 5 Trục — `FB-20261208-02`
**Tên hạng mục:** Chuẩn Hóa Toàn Diện UI/UX & Game-Feel Cho `16/16` Engine (`3.038` Bài Tập & Game) Trên `LakExerciseHub` + Chống Đè Banner DEV Lên Drawer `ThiEducation` & Bộ Kiểm Toán Thị Giác `Mid-Interaction`  
**Phân loại:** `USER_FEEDBACK` / `UX_SYSTEM_UPGRADE` (`FB-20261208-02`)  
**Ngày phát hành:** `08/12/2026`  
**Phạm vi tác động (`Rule 02` Impact Analysis):**
1. **`LakExerciseHub` (`/Volumes/DATA/projects/LakExerciseHub/src/`):**
   - `src/shared/components/RichInlineText.jsx` (Mới — Parser AST thuần React cho `**word**`, `` `word` ``, ``**`word`**``, `*word*`, `___` + `stripInlineMarkdown()`).
   - `src/core/services/AudioChannelManager.js` (Làm sạch Markdown trước khi phát TTS `SpeechSynthesisUtterance`).
   - `src/modules/player/components/PairMatchingBoard.jsx` (Mới — Bảng ghép cặp 2 chiều, 4–6 màu cặp tương phản cao, huy hiệu `①..⑥`, đường nối SVG Bézier, hoán đổi 1-đối-1 chống nối trùng, phóng to thẻ hình `34px`, thanh tiến độ `Đã ghép: X/N cặp`).
   - `src/modules/player/components/QuestionInputRenderer.jsx`, `SkillPracticeStepper.jsx`, `IxlLearnWithExampleDrawer.jsx`, `IxlWrongAnswerRemediation.jsx`.
   - `src/modules/player/games/stages/*.jsx` (`GriddleFlipMatchStage.jsx` + 7 sân khấu game còn lại) & `GameTutorialScene.jsx` & `SkillCatalogView.jsx`.
   - `scripts/ixl-pipeline/qc_audit_all_16_engines_ux.py` & `scripts/ixl-pipeline/audit_with_ixl_evidence.py`.
2. **`ThiEducation` (`/Volumes/DATA/projects/ThiEducation/`):**
   - `src/index.css` (Dịch `.ant-drawer-content-wrapper` và `.ant-drawer-mask` xuống `top: 26px; height: calc(100% - 26px)` khi có `.lak-local-development-banner` để bảo vệ nút đóng `×` và tiêu đề Drawer).
   - `docs/quality/master_test_registry.json`, `docs/quality/MASTER_DEPLOY_TEST_CASES.md`, `scripts/qc_master_pre_post_deploy_suite.py` (Đăng ký Test Case `FB-20261208-02`).

---

## 1. Bóc Tách 1-to-1 Yêu Cầu Nghiệp Vụ & UI/UX

| Mã YC | Hiện trạng lỗi / điểm nghẽn UX | Quy chuẩn sau nâng cấp (`Acceptance Criteria`) |
| :---: | :--- | :--- |
| **REQ-01** | Bấm Câu 1 bên trái rồi bấm `🐘🌿` bên phải trong `PAIR_MATCHING` (`160` bài): thẻ trái mất màu xanh về trắng, thẻ phải `🐘🌿` trắng trơn không hiệu ứng chọn. | Cả thẻ Trái & thẻ Phải khi nối xong đều khoác **cùng 1 bộ màu cặp (`① Xanh dương`, `② Xanh ngọc`, `③ Tím`, `④ Cam`)**, gắn huy hiệu số cặp `① ↔ ①` ở cả 2 đầu, có nút `✕` gỡ cặp và **đường cong nối SVG Bézier** giữa 2 cột trên Desktop (`>= 640px`). |
| **REQ-02** | `PAIR_MATCHING` & `GRIDDLE_FLIP_MATCH` khóa cứng 1 chiều (`if (!activeLeft) return;`) và cho phép nối trùng 2 thẻ trái vào 1 thẻ phải. | Hỗ trợ chọn **2 chiều linh hoạt** (`Trái → Phải` và `Phải → Trái`) + kéo-thả; **hoán đổi 1-đối-1** tự động nhả cặp cũ nếu thẻ đích đã có chủ; trong `GRIDDLE_FLIP_MATCH` có nút **`✓ Check Matches / Chốt cặp đã ghép`** thay vì tự nộp tức thì ở cú chạm thứ 4. |
| **REQ-03** | Thẻ hình (`🐘🌿`, `🌳🪵`, `🐟✨`, `⚖️🍈`) hiển thị cỡ chữ `14px` quá nhỏ; thông báo bấm `Submit` khi chưa nối đủ chưa nói rõ số cặp. | Tự động nhận diện thẻ Emoji/Picture Card nâng cỡ hiển thị lên **`34px`**, khung cao `>= 68px`; hiện chip **`🔗 Matched: X / N pairs` (`Đã ghép: X / N cặp`)** và thông báo rõ số cặp đã nối khi bấm `Submit` sớm. |
| **REQ-04** | `2.419 / 3.038` bài tập & game lộ ký tự Markdown thô (`**trunk**`, ``**`scale`**``) trên giao diện và TTS có nguy cơ đọc chữ *"asterisk"*. | `<RichInlineText>` render sạch `100%` dấu `**` và `` ` `` thành từ khóa **in đậm / highlight pill** trên cả nền sáng & nền tối của toàn bộ `16/16` Engine; `stripInlineMarkdown()` lọc sạch trước khi đọc TTS. |
| **REQ-05** | `SORT_BUCKETS` (`84` bài) để thẻ đã phân loại vẫn nằm nguyên bên dưới; `TYPED_RESPONSE` (`313` bài) bị bàn phím di động tự viết hoa/gợi ý chính tả. | `SORT_BUCKETS` chuyển thẻ đã xếp vào hẳn trong Giỏ kèm nút `✕` gỡ nhanh + hỗ trợ chạm chọn thẻ $\rightarrow$ chạm Giỏ trên Mobile; `TYPED_RESPONSE` gắn `autoCapitalize="off" autoCorrect="off" spellCheck={false}`. |
| **REQ-06** | Trên Localhost/DEV, thanh `.lak-local-development-banner` (`z-index: 2000`, `26px`) che mất nửa trên tiêu đề & nút `×` đóng Drawer bài tập ERP. | Khi có `.lak-local-development-banner`, mọi `.ant-drawer-content-wrapper` bắt đầu từ `top: 26px; height: calc(100% - 26px)` — `drawerHeader.top >= banner.bottom`, nút `×` thoáng `100%`. |

---

## 2. Ma Trận Kiểm Thử 5 Trục Thực Tế (`5-Axis Real Test Matrix`)

1. **Trục 1 — Dữ Liệu Thật & Toàn Kho `3.038` Hoạt Động:** Quét tĩnh toàn bộ `3.038` bài trong `verifiedPublicActivities.json` qua `stripInlineMarkdown` / AST parser + chạy thật 16 bài đại diện cho đủ **8 Practice Engines + 8 Game Families**.
2. **Trục 2 — Cầu Nối Liên Thông ERP ↔ Hub (`localhost:3000` ↔ `localhost:3100`):** Mở trực tiếp từ cổng học viên `HV311` (`WP05`) trên `http://localhost:3000/english-exercises?sso_uid=HV311`, kiểm tra Drawer nhúng, chấm điểm từng câu qua `/api/practice-bridge/attempts/check-item` mà không tiêu tốn lượt làm thật của học sinh khi đang kiểm thử giao diện.
3. **Trục 3 — Phân Quyền 7 Roles RBAC:** Đảm bảo luồng Xem thử (`Preview Mode`) của `teacher` (`GV830`), `academic`, `admin` và luồng Làm bài (`Assigned Homework`) của `student` (`HV311`) giữ nguyên toàn bộ chốt bảo mật RBAC & chống nộp chéo `BG-20261207-03`.
4. **Trục 4 — Thiết Bị Kép (`1366×850` & `390×844`) & Kiểm Toán Thị Giác `Mid-Interaction`:**
   - Assert `Zero Overflow-X` (`scrollWidth <= innerWidth`) trên cả Desktop & Mobile cho toàn bộ 16 thể loại.
   - Assert `getComputedStyle` trên thẻ đã ghép cặp (`backgroundColor` và `borderColor` đổi đồng bộ ở cả 2 cột + SVG line hiển thị trên Desktop).
   - Assert **`0` ký tự `**` hoặc `` ` `` thô** trên DOM thực tế của cả 16 thể loại và chụp **16 bức ảnh `Mid-Interaction`**.
5. **Trục 5 — Zero Test-Data Residue:** Không ghi rác vào Firestore (`lakeducation-dev` / `lakeducationdb`); mọi dữ liệu test tạm (nếu có) được dọn sạch `100%` trong khối `finally`.
