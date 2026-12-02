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

let raw = '';
process.stdin.setEncoding('utf-8');
process.stdin.on('data', (chunk) => {
  raw += chunk;
});

process.stdin.on('end', () => {
  try {
    const payload = raw ? JSON.parse(raw) : {};
    const cmd = String(payload?.toolCall?.args?.CommandLine || '');

    // Chỉ kiểm tra khi lệnh gọi trực tiếp `firebase deploy` (bỏ qua firestore:rules/indexes thuần túy hoặc lệnh đã chuỗi hóa test:deploy-gate)
    const isFirebaseHostingDeploy =
      /\bfirebase\s+deploy\b/i.test(cmd) &&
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
