#!/usr/bin/env node
/**
 * Antigravity Lifecycle PreToolUse Hook Guard — LAK EDUCATION
 * Chặn cứng mọi lệnh `firebase deploy` trực tiếp nếu mã nguồn hiện tại trong `src/`
 * chưa được xác thực PASS qua File Test Case Chung (`npm run test:deploy-gate`).
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { computeSrcFingerprint } from './run_master_deploy_gate.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const STAMP_PATH = path.join(ROOT, 'docs/quality/.deploy_gate_stamp.json');
const PROD_RULES_CUTOVER_PATH = path.join(ROOT, 'docs/quality/.prod_rules_cutover_approved.json');

let raw = '';
process.stdin.setEncoding('utf-8');
process.stdin.on('data', (chunk) => {
  raw += chunk;
});

process.stdin.on('end', () => {
  try {
    const payload = raw ? JSON.parse(raw) : {};
    const cmd = String(payload?.toolCall?.args?.CommandLine || '');

    // [CỔNG KHÓA CỨNG BẢO VỆ PROD RULES]: Chặn mọi lệnh `firebase deploy` đẩy `firestore` / `firestore:rules`
    // lên `prod` (`lakeducation` hoặc mặc định không truyền `--project`) nếu chưa mở chốt cắt chuyển Phase 2!
    const isFirebaseCmd = /\bfirebase\s+deploy\b/i.test(cmd);
    const touchesFirestoreRules =
      isFirebaseCmd &&
      (!/--only\b/i.test(cmd) || /--only\s+[^\s]*firestore/i.test(cmd));
    const targetsNonProd = /--project\s+(dev|lakeducation-dev|backup|lakeducation-backup|hosting-store-api|lak-exercise-hub|lak-exercise-hub-dev)\b/i.test(cmd);

    if (touchesFirestoreRules && !targetsNonProd) {
      let cutoverApproved = false;
      if (fs.existsSync(PROD_RULES_CUTOVER_PATH)) {
        try {
          const parsed = JSON.parse(fs.readFileSync(PROD_RULES_CUTOVER_PATH, 'utf-8'));
          cutoverApproved = parsed?.approved === true;
        } catch {
          cutoverApproved = false;
        }
      }
      if (!cutoverApproved) {
        process.stdout.write(
          JSON.stringify({
            decision: 'deny',
            reason:
              '🚫 [CHẶN ĐẨY FIRESTORE RULES LÊN PROD]: Lệnh `firebase deploy` đang nhắm tới Firestore Rules của Production (`lakeducation`) khi chưa mở chốt Phase 2 (`docs/quality/.prod_rules_cutover_approved.json`). Sử dụng `scripts/restore_firestore_rules.mjs --project prod` khi có lệnh cắt chuyển chính thức từ Sếp Bảo!',
          })
        );
        return;
      }
    }

    // Chỉ kiểm tra khi lệnh gọi trực tiếp `firebase deploy` (bỏ qua firestore:rules/indexes thuần túy hoặc lệnh đã chuỗi hóa test:deploy-gate)
    const isExternalProjectDeploy = /--project\s+(hosting-store-api|lak-exercise-hub|lak-exercise-hub-dev)\b/i.test(cmd);
    const isFirebaseHostingDeploy =
      /\bfirebase\s+deploy\b/i.test(cmd) &&
      !isExternalProjectDeploy &&
      !/--only\s+firestore:(rules|indexes)\s*$/i.test(cmd) &&
      !/\b(test:deploy-gate|run_master_deploy_gate\.mjs)\b/.test(cmd) &&
      !/\bnpm\s+run\s+deploy\b/.test(cmd);

    if (!isFirebaseHostingDeploy) {
      process.stdout.write(JSON.stringify({ decision: 'allow' }));
      return;
    }

    if (!fs.existsSync(STAMP_PATH)) {
      process.stdout.write(
        JSON.stringify({
          decision: 'deny',
          reason:
            '🚫 [CHẶN DEPLOY]: Chưa có dấu chứng nhận vượt qua File Test Case Chung (docs/quality/MASTER_DEPLOY_TEST_CASES.md). Bắt buộc chạy `npm run test:deploy-gate` (hoặc dùng `npm run deploy:*`) trước khi deploy!',
        })
      );
      return;
    }

    const stamp = JSON.parse(fs.readFileSync(STAMP_PATH, 'utf-8'));
    const currentFingerprint = computeSrcFingerprint(ROOT);
    const ageMinutes = (Date.now() - new Date(stamp.verifiedAt || 0).getTime()) / 60000;

    if (stamp.status !== 'PASSED' || stamp.srcTreeFingerprint !== currentFingerprint) {
      process.stdout.write(
        JSON.stringify({
          decision: 'deny',
          reason:
            '🚫 [CHẶN DEPLOY]: Mã nguồn `src/` hoặc File Test Case Chung đã thay đổi kể từ lần test cuối! Bắt buộc gọi Agent `qc-test-integrator` tích hợp Test Case mới và chạy lại `npm run test:deploy-gate` đạt 100% PASS trước khi deploy.',
        })
      );
      return;
    }

    if (ageMinutes > 45) {
      process.stdout.write(
        JSON.stringify({
          decision: 'deny',
          reason: `🚫 [CHẶN DEPLOY]: Chứng nhận kiểm thử đã quá 45 phút (${Math.round(ageMinutes)}p). Vui lòng chạy lại \`npm run test:deploy-gate\` 1 lần nữa trước khi deploy!`,
        })
      );
      return;
    }

    process.stdout.write(JSON.stringify({ decision: 'allow' }));
  } catch {
    process.stdout.write(JSON.stringify({ decision: 'allow' }));
  }
});
