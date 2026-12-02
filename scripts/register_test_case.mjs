#!/usr/bin/env node
/**
 * CLI Công Cụ Dành Cho Agent Tích Hợp Kiểm Thử (`qc-test-integrator`)
 * Ghi nhận hạng mục mới (NEW_FEATURE | USER_FEEDBACK | BUG_FIX) vào:
 *   1) docs/quality/master_test_registry.json
 *   2) docs/quality/MASTER_DEPLOY_TEST_CASES.md (Bảng Lịch Sử Tích Lũy Bổ Sung)
 *
 * Ví dụ:
 *   node scripts/register_test_case.mjs \
 *     --id "FB-20261202-01" \
 *     --category "USER_FEEDBACK" \
 *     --role "student" \
 *     --route "/english-exercises" \
 *     --title "Cho phép lọc bài tập theo tuần" \
 *     --assert "Dropdown lọc tuần hiển thị và lọc chính xác danh sách bài tập" \
 *     --source "Feedback Zalo Phụ huynh 02/12/2026"
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const REGISTRY_PATH = path.join(ROOT, 'docs/quality/master_test_registry.json');
const MASTER_MD_PATH = path.join(ROOT, 'docs/quality/MASTER_DEPLOY_TEST_CASES.md');

function parseArgs(argv) {
  const out = {};
  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const val = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : 'true';
      out[key] = val;
    }
  }
  return out;
}

const args = parseArgs(process.argv);
const required = ['id', 'category', 'role', 'route', 'title', 'assert'];
for (const req of required) {
  if (!args[req]) {
    console.error(`❌ Thiếu tham số bắt buộc --${req}`);
    process.exit(1);
  }
}

const validCategories = ['NEW_FEATURE', 'USER_FEEDBACK', 'BUG_FIX', 'INFRA_SECURITY'];
const category = String(args.category).toUpperCase();
if (!validCategories.includes(category)) {
  console.error(`❌ --category phải thuộc: ${validCategories.join(', ')}`);
  process.exit(1);
}

const registry = JSON.parse(fs.readFileSync(REGISTRY_PATH, 'utf-8'));
const today = new Date().toISOString().slice(0, 10);
const entry = {
  id: String(args.id).trim(),
  category,
  sourceRef: String(args.source || 'Incremental Task').trim(),
  role: String(args.role).trim(),
  route: String(args.route).trim(),
  title: String(args.title).trim(),
  assertionSummary: String(args.assert).trim(),
  addedAt: today,
};

const existingIdx = registry.testCases.findIndex((tc) => tc.id === entry.id);
if (existingIdx >= 0) {
  registry.testCases[existingIdx] = entry;
} else {
  registry.testCases.push(entry);
}
registry.updatedAt = new Date().toISOString();
fs.writeFileSync(REGISTRY_PATH, JSON.stringify(registry, null, 2) + '\n', 'utf-8');

// Đồng bộ vào docs/quality/MASTER_DEPLOY_TEST_CASES.md nếu mã ID chưa xuất hiện trong file Markdown
let md = fs.readFileSync(MASTER_MD_PATH, 'utf-8');
if (!md.includes(`**${entry.id}**`)) {
  const sectionHeader = '### PHẦN D — Các Hạng Mục Tính Năng Mới, Feedback & Bugfix Bổ Sung Tích Lũy';
  const row = `| **${entry.id}** | \`${entry.category}\` | \`${entry.role}\` | \`${entry.route}\` | ${entry.title} | ${entry.assertionSummary} |`;
  if (!md.includes(sectionHeader)) {
    md =
      md.trimEnd() +
      `\n\n---\n\n${sectionHeader}\n\n| Mã TC | Phân Loại | Vai Trò | Màn Hình | Nội Dung Nghiệp Vụ | Tiêu Chuẩn PASS |\n| :---: | :---: | :---: | :--- | :--- | :--- |\n${row}\n`;
  } else {
    md = md.trimEnd() + `\n${row}\n`;
  }
  fs.writeFileSync(MASTER_MD_PATH, md, 'utf-8');
}

console.log(
  `✅ [QC-TEST-INTEGRATOR] Đã ghi nhận Test Case [${entry.id}] (${entry.category}) vào master_test_registry.json & MASTER_DEPLOY_TEST_CASES.md!`
);
console.log(
  `👉 Bước tiếp theo bắt buộc: Bổ sung hàm assert có gắn nhãn [${entry.id}] vào scripts/qc_master_pre_post_deploy_suite.py và chạy 'npm run test:deploy-gate'.`
);
