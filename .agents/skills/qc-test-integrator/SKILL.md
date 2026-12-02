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

## 3. Mandatory 4-Step Procedure After Every Task

1. **Assign a Unique Test Case ID:**
   - Features: `FT-YYYYMMDD-NN`
   - User Feedback: `FB-YYYYMMDD-NN`
   - Bug Fixes: `BG-YYYYMMDD-NN`
2. **Register Into Shared Master Files:**
   ```bash
   node scripts/register_test_case.mjs \
     --id "<TEST_ID>" \
     --category "<NEW_FEATURE|USER_FEEDBACK|BUG_FIX>" \
     --role "<student|teacher|academic|director|accountant|admin>" \
     --route "<route_path>" \
     --title "<short_business_title>" \
     --assert "<concrete_expected_behavior>" \
     --source "<spec_or_feedback_source>"
   ```
3. **Implement Real E2E Assertion in Master Runner:**
   - Add an executable Playwright assertion block inside `scripts/qc_master_pre_post_deploy_suite.py` referencing `<TEST_ID>` (remember `run_master_deploy_gate.mjs` enforces 1-to-1 ID presence in BOTH `MASTER_DEPLOY_TEST_CASES.md` AND `qc_master_pre_post_deploy_suite.py`!).
   - Follow strict headless rules (`headless=True`, `--headless=new`, `wait_until='domcontentloaded'`, Zero Test-Data Residue in `finally`).
4. **Execute Full Cumulative Gate & Certify Stamp:**
   ```bash
   npm run test:deploy-gate
   ```
   Confirm `🎉 [MASTER DEPLOY GATE PASS]` and `docs/quality/.deploy_gate_stamp.json` updated cleanly.
