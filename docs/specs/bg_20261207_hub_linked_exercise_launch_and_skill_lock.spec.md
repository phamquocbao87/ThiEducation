# SPEC: Sửa Triệt Để Lỗi Mở Bài Tập `HUB_LINKED` Rỗng Trên Mobile / Dashboard, Khóa Bảo Vệ `ExercisePlayerModal` & Chặn Nộp Chéo Sai `lakSkillId` (`BG-20261207-03`)

- **Mã tài liệu:** `BG-20261207-03`
- **Phân loại:** `BUG_FIX` (Mức độ: `P0 / L3` — Ảnh hưởng trực tiếp việc làm bài tập về nhà của học viên lớp `WP05` `LH007` và toàn bộ đề `HUB_LINKED`)
- **Nguồn báo lỗi:** Phản hồi thực tế từ phụ huynh / giáo viên lớp `WP05` (`07/12/2026 22:19`: học viên mở bài `[Grade 5] Multiple-meaning words with pictures` không thấy câu hỏi, bấm `Submit` 1 chạm là có điểm & khóa lượt làm).
- **Phạm vi tác động (`Rule 02` Impact Assessment):**
  1. `ThiEducation`:
     - `src/modules/exercises/ExercisesPage.jsx` (3 nhánh mở bài bị sót `handleOpenExercise` + làm sạch `returnUrl`/`playAssignmentId`).
     - `src/modules/exercises/components/ExercisePlayerModal.jsx` (chốt chặn giao diện khi đề là `HUB_LINKED` hoặc đề `INTERACTIVE` rỗng câu hỏi).
     - `src/modules/exercises/services/ExerciseAttemptService.js` (chốt chặn dữ liệu cấm ghi `0/0` điểm cho đề `HUB_LINKED` hoặc đề `INTERACTIVE` `0` câu hỏi).
     - `src/shared/practice-hub/PracticeHubBridgeService.js` (chờ `await auth.authStateReady()` trước khi đọc `auth.currentUser` chống hụt phiên khi mở nhanh từ deep-link `?playAssignmentId=...` hoặc F5).
     - `scripts/sync_dev_security_profiles.mjs` & `scripts/recover_wp05_invalid_attempts.mjs` (đồng bộ tài khoản `WP05` về DEV & kịch bản khôi phục lượt làm bài bị lỗi cho học viên `WP05`).
  2. `LakExerciseHub`:
     - `src/App.jsx`, `src/modules/player/SkillPracticeStepper.jsx`, `src/modules/player/games/MultiSceneGamePlayer.jsx` (khóa phiên làm bài tập được giao đúng với `targetSkillId`, bấm `Back` quay về ERP thay vì rơi ra danh mục Lớp 1 vẫn mang theo `assignmentId`).
  3. `hosting-store/functions`:
     - `src/controllers/lakPracticeBridgeController.ts` (ký `targetSkillId` vào `hubSessionToken` và chặn cứng HTTP `400` tại `/attempts/submit` nếu `lakSkillId` nộp lên khác `asgData.hubRef.lakSkillId`).

---

## 1. Phân Tích Nguyên Nhân Gốc Rễ (`Root-Cause Summary`)

1. **Lỗi #1 (ERP UI Launch Bypass trên Mobile & Dashboard Desktop/Mobile):**
   - Trong `ExercisesPage.jsx`, bảng Desktop (`studentColumns` dòng `883`, `authorColumns` dòng `617`) gọi `handleOpenExercise()`, nhưng **3 nhánh khác** gọi thẳng `setPlaying()`:
     - Thẻ Học viên trên Mobile (`< 768px`, dòng `1494`).
     - Luồng bấm *Start Exercise / Làm Bài Trực Tuyến* từ Trang chủ Học viên `/dashboard` điều hướng sang `/english-exercises?playAssignmentId=...` (`useEffect` dòng `247` — bị trên **cả Desktop lẫn Mobile**).
     - Nút *Preview / Xem Thử* của Giáo viên trên Mobile (`< 768px`, dòng `1114`).
2. **Lỗi #2 (Thiếu Hàng Rào Phòng Thủ ở `ExercisePlayerModal` & `ExerciseAttemptService`):**
   - Đề `HUB_LINKED` lưu `questions: []` trên ERP. Khi lọt vào `ExercisePlayerModal`, `isManualNoteExercise()` trả `false`, nên modal chỉ hiện đoạn `description` Markdown thô + `0` câu hỏi + nút `Submit` mở sẵn. Bấm `Submit` tạo ngay bản ghi `GRADED` (`0/0` điểm, `1★ +10 XP`) và tiêu mất `1/1 attempts` (trường hợp bé `HV311` Kelvin lớp `WP05`).
3. **Lỗi #3 (Nộp Chéo Sai `lakSkillId` Trên `LakExerciseHub` & `practice-bridge`):**
   - Khi mở bài tập được giao trên `LakExerciseHub`, nếu học sinh bấm nút `Back` trong `SkillPracticeStepper` (`onBack={() => setActiveActivity(null)}`), giao diện thoát ra danh mục `SkillCatalogView` nhưng `user.assignmentId` vẫn giữ nguyên trong `HubSessionContext`. Học sinh chọn bài Lớp 1 `LAK-G1-PUB-002` làm xong vẫn được `submitAttempt` ghi hoàn thành `100/100` cho bài Lớp 5 `LAK-G5-PUB-114` (trường hợp bé `HV555` Charlotte lớp `WP05`).

---

## 2. Thiết Kế Kỹ Thuật 4 Lớp Khóa Triệt Để

### Lớp 1: Đồng Nhất 100% Luồng Mở Bài Qua `handleOpenExercise` & Chống Đua Auth (`ThiEducation`)
- Chuyển toàn bộ 3 điểm còn gọi `setPlaying` (`Mobile Student Start`, `Dashboard ?playAssignmentId=...`, `Mobile Author Preview`) sang gọi `handleOpenExercise`.
- Trong `useEffect` xử lý `playAssignmentId`:
  - Chờ `!loading && currentUser?.role && assignments.length > 0`.
  - Dùng `handledPlayIdRef` chống gọi kép trong React StrictMode; xóa sạch `playAssignmentId` khỏi URL trước khi mở Hub (giữ nguyên các tham số khác như `qcTest=1`) để `returnUrl` trên Mobile không lặp lại `playAssignmentId` khi bấm *Quay lại Lớp học*.
  - Bổ sung fallback dựng đối tượng `exercise` tối thiểu từ `assignment.hubRef` nếu `items` chưa có bản ghi, đồng thời chặn mở nếu bài tập đã quá hạn (`overdue`) hoặc đã hết lượt (`count >= attemptsAllowed`).
- Trong `PracticeHubBridgeService.createSignedLaunchUrl`:
  - Gọi `if (typeof auth?.authStateReady === 'function') await auth.authStateReady();` trước khi kiểm tra `auth?.currentUser` và chuẩn hóa `returnUrl` đã loại bỏ `playAssignmentId`.

### Lớp 2: Khóa Bảo Vệ Kép `ExercisePlayerModal` & `ExerciseAttemptService` (`Defense-in-Depth`)
- `ExercisePlayerModal`:
  - Nếu `isHubLinkedExercise(exercise) || Boolean(assignment?.hubRef?.lakSkillId)`: ẩn nút `Submit`, hiển thị thẻ dẫn hướng rõ ràng và nút chính **`🚀 Mở Bài Tập Trên LAK Hub` / `🚀 Open on LAK Hub`** gọi `onLaunchHub`.
  - Nếu là đề `INTERACTIVE` nhưng `questions.length === 0`: khóa `disabled` nút `Submit` kèm cảnh báo đề chưa có câu hỏi.
- `ExerciseAttemptService.submit`:
  - Ném lỗi chặn cứng nếu `isHubLinkedExercise(exercise) || Boolean(assignment?.hubRef?.lakSkillId)` hoặc đề `INTERACTIVE` có `questions.length === 0`.

### Lớp 3: Khóa Cứng `lakSkillId === targetSkillId` Trên `LakExerciseHub` & `practice-bridge`
- `LakExerciseHub/src/App.jsx`:
  - Xác định `isLockedHomeworkSession = Boolean(user?.assignmentId && user?.targetSkillId && !user?.forcePreview && user?.role === 'student')`.
  - Khi `isLockedHomeworkSession === true`: bấm `onBack` từ trình làm bài sẽ quay thẳng về ERP (`handleReturnToErp()`) thay vì mở danh mục chọn bài khác; nếu không tìm thấy `targetSkillId`, hiển thị cảnh báo rõ ràng thay vì rơi về danh mục Lớp 1.
- `SkillPracticeStepper.jsx` & `MultiSceneGamePlayer.jsx`:
  - Chỉ truyền `assignmentId` & `exerciseId` khi `!user?.targetSkillId || activity?.lakSkillId === user.targetSkillId`.
- `hosting-store/functions/src/controllers/lakPracticeBridgeController.ts`:
  - Đính kèm `targetSkillId` vào `hubSessionToken`.
  - Trong `submitAttempt`: khi nộp theo `assignmentId` (`!isPreview`), đối chiếu `expectedSkillId = String(asgData.hubRef?.lakSkillId || session.targetSkillId || '').trim()`; nếu `expectedSkillId && expectedSkillId !== lakSkillId` $\rightarrow$ trả HTTP `400` từ chối ghi điểm sai bài.

### Lớp 4: Khôi Phục Lượt Làm Bài Lớp `WP05` (`scripts/recover_wp05_invalid_attempts.mjs`)
- Hỗ trợ `--env=dev|prod` và `--dry-run|--apply`:
  - Đánh dấu `isDeleted: true`, `deletedAt`, `deletedReason: 'BG-20261207-03: Invalid empty/mismatched attempt before HUB_LINKED launch & skill-lock fix'` cho các bản ghi `exercise_attempts` thuộc `asg_1796656519114_0_yk0t` bị `autoTotal === 0` (`HV311` Kelvin) hoặc lệch `lakSkillId !== 'LAK-G5-PUB-114'` (`HV555` Charlotte).

---

## 3. Ma Trận Kiểm Thử Thực Tế 5 Trục (`5-Axis Real Test Matrix`)

1. **Trục 1 — Unit & Guard Invariants (`node --test`):**
   - Kiểm chứng `ExerciseAttemptService.submit` chặn cứng đề `HUB_LINKED` và đề `INTERACTIVE` `0` câu hỏi, vẫn cho phép đề `MANUAL_NOTE` và đề `INTERACTIVE` có câu hỏi nộp bình thường.
   - Kiểm chứng `lakPracticeBridgeController.submitAttempt` trả HTTP `400` khi nộp `LAK-G1-PUB-002` vào `assignmentId` của `LAK-G5-PUB-114`.
2. **Trục 2 — Dữ Liệu Sync 1-to-1 Từ PROD Về DEV & Tái Hiện Thực Tế Lớp `WP05` (`LH007`):**
   - Đồng bộ dữ liệu thật từ PROD về DEV (`LH007`, `GV830`, `HV311..HV972`, `ex_1796656516469_0_io7s`, `asg_1796656519114_0_yk0t`).
   - Chạy `recover_wp05_invalid_attempts.mjs --env=dev --apply` mở lại `0/1 attempts` cho `HV311` (Kelvin) & `HV555` (Charlotte) trên DEV.
   - Xác minh cả `HV311` & `HV595` mở bài `LAK-G5-PUB-114` thành công từ:
     - **(a) Mobile `390×844` `/english-exercises` $\rightarrow$ bấm `Start Practice`** $\rightarrow$ chuyển thẳng sang `LakExerciseHub` hiện đúng 10 câu nối thẻ hình `Multiple-meaning words with pictures` (tuyệt đối không mở Modal rỗng!).
     - **(b) Desktop `1366×840` `/dashboard` $\rightarrow$ bấm `Start Exercise` (`?playAssignmentId=...`)** $\rightarrow$ mở ngay Drawer nhúng `LakExerciseHub` có đủ 10 câu hỏi!
     - **(c) Mobile `390×844` `/dashboard` $\rightarrow$ bấm `Start Exercise` (`?playAssignmentId=...`)** $\rightarrow$ mở thẳng `LakExerciseHub` toàn màn hình, bấm `Back to Class` quay về `/english-exercises` sạch không lặp URL!
3. **Trục 3 — Phân Quyền 7 Roles (`Rule 04`):**
   - `student` (`HV311`) chỉ thấy bài lớp `WP05` (`LH007`); `teacher` (`GV830` Ms. Aira) bấm `Preview` trên Mobile `390×844` mở đúng `LakExerciseHub` chế độ Preview (0 tạo điểm rác), ẩn 100% Học phí & Zalo; `accountant` (`ACC330`) bị cô lập khỏi Practice Hub.
4. **Trục 4 — Thiết Bị Kép Responsive & Song Ngữ (`VI/EN` • `1366×840` & `390×844`):**
   - Assert `Zero Overflow-X` (`scrollWidth <= innerWidth`) trên cả Desktop `1366px` và Mobile `390px` ở cả `VI` và `EN`, nút chạm cao `>= 40px`.
5. **Trục 5 — `qc-test-integrator`, Master Deploy Gate & Zero-Residue Teardown:**
   - Đăng ký `BG-20261207-03` vào `master_test_registry.json` + `MASTER_DEPLOY_TEST_CASES.md`, cài assert tự động vào `scripts/qc_master_pre_post_deploy_suite.py`, dọn sạch 100% dữ liệu test trong `finally:`, chạy `npm run build:ci && npm run test:deploy-gate` đạt `100% PASS` và cập nhật `docs/quality/BUG_REGISTRY.md`.
