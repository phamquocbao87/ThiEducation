---
name: qc-test-integrator
description: >-
  Dedicated QA Test Case & Cumulative Regression Integrator Agent workflow for LAK EDUCATION.
  Activate immediately whenever a new feature (function), user feedback adjustment, or bug fix
  is completed, or before running any deployment. Registers new test cases into the shared
  Master Deploy Test Suite (docs/quality/MASTER_DEPLOY_TEST_CASES.md & master_test_registry.json),
  writes executable E2E assertions into scripts/qc_master_pre_post_deploy_suite.py, and certifies
  the pre-deploy stamp via npm run test:deploy-gate.
---

# QC Test Integrator & Master Deploy Gatekeeper (`qc-test-integrator`)

Every completed **New Function (`NEW_FEATURE`)**, **User Feedback (`USER_FEEDBACK`)**, or **Bug Fix (`BUG_FIX`)** MUST pass through this workflow so that no change ever ships without permanent regression protection in the shared Master Test Case file.

## 1. Architecture of the Shared Master Test Suite

1. **Human-Readable Shared Master Test File:** [`docs/quality/MASTER_DEPLOY_TEST_CASES.md`](../../docs/quality/MASTER_DEPLOY_TEST_CASES.md)
2. **Structured Test Registry (1-to-1 Parity Checked):** [`docs/quality/master_test_registry.json`](../../docs/quality/master_test_registry.json)
3. **Executable Master E2E Runner:** [`scripts/qc_master_pre_post_deploy_suite.py`](../../scripts/qc_master_pre_post_deploy_suite.py)
4. **Hard Gate Orchestrator & Cryptographic Stamp:** [`scripts/run_master_deploy_gate.mjs`](../../scripts/run_master_deploy_gate.mjs) (`npm run test:deploy-gate`)
5. **System Hook Guard:** [`.agents/hooks.json`](../hooks.json) -> [`scripts/pre_deploy_hook_guard.mjs`](../../scripts/pre_deploy_hook_guard.mjs) (blocks raw `firebase deploy` if `src/` changed after the last `PASS` stamp).

## 2. Standing Subagent Pattern (Recommended in Active Sessions)

In an active development session, define and keep a standing `qc-test-integrator` subagent idle (`0` token cost while waiting). Whenever the main agent finishes implementing a feature, user feedback item, or bug fix, message `qc-test-integrator` with:
- Category (`NEW_FEATURE` | `USER_FEEDBACK` | `BUG_FIX`)
- Source document / user request summary
- Modified files & target routes / RBAC roles

## 3. Mandatory 5-Step Procedure (Analysis -> Impact -> Test Cases -> Master Suite -> Gate)

1. **Analyze Task & Identify Core Test Cases:**
   - Classify task: `NEW_FEATURE` (`FT-YYYYMMDD-NN`), `USER_FEEDBACK` (`FB-YYYYMMDD-NN`), or `BUG_FIX` (`BG-YYYYMMDD-NN`).
   - Design core test cases covering happy path, edge cases, 7-role RBAC scoping, Desktop/Mobile responsive (`Zero Overflow-X`), and binary payload / real domain checks where applicable.
2. **Run Impact Analysis (`rg` / Dependency Trace):**
   - Trace all callers, shared services/hooks/models, Firestore collections/rules, and sibling routes/roles affected by the modified files.
   - List every impacted screen, role, or downstream calculation (e.g., changing `lessonReader.model.js` impacts `ConductScoreService`, `LessonOverviewCompactCard`, `StudentClassMaterialsCard`).
3. **Generate Related Impact Test Cases:**
   - For each impacted area at risk of regression, create dedicated related test cases (`<TEST_ID>-IMP1`, `<TEST_ID>-IMP2`, ... or linked `BG`/`FT` IDs) so indirect side effects are also covered.
4. **Register & Implement in Shared Master Test Suite:**
   - Register both core and related impact test cases into the shared master suite:
     ```bash
     node scripts/register_test_case.mjs \
       --id "<TEST_ID>" \
       --category "<NEW_FEATURE|USER_FEEDBACK|BUG_FIX>" \
       --role "<student|teacher|academic|director|accountant|admin>" \
       --route "<route_path>" \
       --title "<short_business_title>" \
       --assert "<concrete_expected_behavior_and_impact_scope>" \
       --source "<spec_or_feedback_source>"
     ```
   - Add executable Playwright assertions into `scripts/qc_master_pre_post_deploy_suite.py` for every registered ID (`run_master_deploy_gate.mjs` enforces 1-to-1 parity between `MASTER_DEPLOY_TEST_CASES.md` and `qc_master_pre_post_deploy_suite.py`).
   - **Tách riêng 1-to-1 từng Test ID:** Cấm gộp nhiều bug hoặc nhiều pha audit lớn dưới 1 ID đại diện; mỗi ID đã đăng ký bắt buộc có hàm kiểm tra và thông báo `[PASS] <ID>` riêng trong `qc_master_pre_post_deploy_suite.py` ở chế độ `--readonly` an toàn cho cả DEV lẫn PROD.
   - **Kiểm thử 3 lớp không phụ thuộc Cloud (`tests/full_flow/`):**
     1. **Unit Model (`node --test`):** Chỉ import trực tiếp `models/*.js` & pure utils (tránh import Service dính Vite/extensionless `firebase` hoặc `dayjs/plugin/...` gây `ERR_MODULE_NOT_FOUND` trong Node thuần).
     2. **Emulator Rules (`firebase emulators:exec --config firebase.rules-test.json --only auth,firestore`):** Bắt buộc seed đủ `security_profiles/{auth_uid}`, `staff_directory/{user_code}` (không lộ `familyId`) và `users/{user_code}`, dùng REST `:runQuery` để xác thực luật `list` có bộ lọc `where`.
     3. **Browser E2E đa vai trò (`qc_master_pre_post_deploy_suite.py`):** Kiểm tra URL clean `?sso_uid=`, phân quyền giao diện 7 Roles, `0` residue `[TEST:` và `Zero Overflow-X` trên `1366px`, `768px`, `390px`.
   - Follow strict headless rules (`headless=True`, `--headless=new`, `wait_until='domcontentloaded'`, Zero Test-Data Residue in `finally`).
5. **Execute Full Cumulative Gate & Certify Stamp:**
   ```bash
   npm run test:deploy-gate
   ```
   Confirm `🎉 [MASTER DEPLOY GATE PASS]` and `docs/quality/.deploy_gate_stamp.json` updated cleanly.
