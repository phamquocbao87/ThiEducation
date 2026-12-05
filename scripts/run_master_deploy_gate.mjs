#!/usr/bin/env node
/**
 * MASTER DEPLOY GATE ORCHESTRATOR — LAK EDUCATION
 * Cổng khóa chốt bắt buộc trước mọi lệnh Deploy:
 *   1. Kiểm toán đồng bộ 1-đối-1 giữa:
 *      - docs/quality/master_test_registry.json
 *      - docs/quality/MASTER_DEPLOY_TEST_CASES.md
 *      - scripts/qc_master_pre_post_deploy_suite.py
 *      (Mọi Test ID đã đăng ký bắt buộc phải có mặt trong cả file Markdown chung lẫn code test Python!)
 *   2. Chạy verify_deployment_safety.mjs & test_classroom_model.mjs
 *   3. Đảm bảo server http://localhost:3000 đang mở (tự bật tạm nếu chưa chạy)
 *   4. Chạy trọn vẹn scripts/qc_master_pre_post_deploy_suite.py
 *   5. Ghi dấu chứng nhận SHA-256 của toàn bộ cây thư mục src/ vào docs/quality/.deploy_gate_stamp.json
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import net from 'net';
import { spawn, execFileSync } from 'child_process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const REGISTRY_PATH = path.join(ROOT, 'docs/quality/master_test_registry.json');
const MASTER_MD_PATH = path.join(ROOT, 'docs/quality/MASTER_DEPLOY_TEST_CASES.md');
const SUITE_PY_PATH = path.join(ROOT, 'scripts/qc_master_pre_post_deploy_suite.py');
const STAMP_PATH = path.join(ROOT, 'docs/quality/.deploy_gate_stamp.json');

export function computeSrcFingerprint(rootDir = ROOT) {
  const hash = crypto.createHash('sha256');
  const walk = (dir) => {
    const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const ent of entries) {
      if (ent.name === '.DS_Store') continue;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        walk(full);
      } else if (ent.isFile()) {
        hash.update(path.relative(rootDir, full));
        hash.update(fs.readFileSync(full));
      }
    }
  };
  walk(path.join(rootDir, 'src'));
  for (const extra of [REGISTRY_PATH, MASTER_MD_PATH, SUITE_PY_PATH]) {
    if (fs.existsSync(extra)) {
      hash.update(path.relative(rootDir, extra));
      hash.update(fs.readFileSync(extra));
    }
  }
  return hash.digest('hex');
}

function checkPortOpen(port = 3000) {
  return new Promise((resolve) => {
    const sock = net.createConnection({ port, host: 'localhost' });
    sock.setTimeout(1500);
    sock.on('connect', () => {
      sock.destroy();
      resolve(true);
    });
    sock.on('error', () => {
      sock.destroy();
      resolve(false);
    });
    sock.on('timeout', () => {
      sock.destroy();
      resolve(false);
    });
  });
}

async function waitForPort(port = 3000, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await checkPortOpen(port)) return true;
    await new Promise((r) => setTimeout(r, 400));
  }
  return false;
}

async function main() {
  console.log('🛡️  [MASTER DEPLOY GATE] Bước 1/4: Kiểm toán tính toàn vẹn File Test Case Chung...');
  if (!fs.existsSync(REGISTRY_PATH) || !fs.existsSync(MASTER_MD_PATH) || !fs.existsSync(SUITE_PY_PATH)) {
    console.error('❌ Thiếu 1 trong 3 tệp cốt lõi: master_test_registry.json, MASTER_DEPLOY_TEST_CASES.md, qc_master_pre_post_deploy_suite.py');
    process.exit(1);
  }

  const registry = JSON.parse(fs.readFileSync(REGISTRY_PATH, 'utf-8'));
  const mdText = fs.readFileSync(MASTER_MD_PATH, 'utf-8');
  const pyText = fs.readFileSync(SUITE_PY_PATH, 'utf-8');

  const missingInMd = [];
  const missingInPy = [];
  for (const tc of registry.testCases || []) {
    if (!mdText.includes(tc.id)) missingInMd.push(tc.id);
    if (!pyText.includes(tc.id)) missingInPy.push(tc.id);
  }

  if (missingInMd.length > 0 || missingInPy.length > 0) {
    console.error('❌ [CHẶN DEPLOY] Phát hiện Test Case chưa được tích hợp đầy đủ:');
    if (missingInMd.length > 0) console.error('   - Thiếu trong MASTER_DEPLOY_TEST_CASES.md:', missingInMd.join(', '));
    if (missingInPy.length > 0) console.error('   - Thiếu code kiểm thử thực tế trong qc_master_pre_post_deploy_suite.py:', missingInPy.join(', '));
    process.exit(1);
  }
  console.log(`  ✅ Đồng bộ 100%: ${registry.testCases.length}/${registry.testCases.length} Test Cases có đủ đặc tả & code E2E.`);

  console.log('🛡️  [MASTER DEPLOY GATE] Bước 2/4: Chạy kiểm toán Multi-Hosting & Unit Model...');
  execFileSync('node', ['scripts/verify_deployment_safety.mjs'], { cwd: ROOT, stdio: 'inherit' });
  execFileSync('node', ['scripts/test_classroom_model.mjs'], { cwd: ROOT, stdio: 'inherit' });
  execFileSync('node', ['--test', 'tests/attendance/test_evaluation_date_and_sort.mjs'], { cwd: ROOT, stdio: 'inherit' });
  execFileSync('node', ['--test', 'tests/zoom/test_zoom_live_resilience.mjs'], { cwd: ROOT, stdio: 'inherit' });

  let spawnedVite = null;
  try {
    const isRunning = await checkPortOpen(3000);
    if (!isRunning) {
      console.log('⚡ [MASTER DEPLOY GATE] Port 3000 chưa mở -> Khởi động tạm Vite Dev Server...');
      spawnedVite = spawn('npx', ['vite', '--port', '3000'], { cwd: ROOT, stdio: 'ignore' });
      const ready = await waitForPort(3000, 20000);
      if (!ready) {
        throw new Error('Không thể khởi động Vite trên http://localhost:3000 trong 20s.');
      }
    }

    console.log('🛡️  [MASTER DEPLOY GATE] Bước 3/4: Chạy trọn bộ E2E File Test Case Chung (qc_master_pre_post_deploy_suite.py)...');
    const extraArgs = process.argv.slice(2);
    execFileSync('python3', ['scripts/qc_master_pre_post_deploy_suite.py', ...extraArgs], {
      cwd: ROOT,
      stdio: 'inherit',
    });

    console.log('🛡️  [MASTER DEPLOY GATE] Bước 4/4: Cấp dấu chứng nhận Pre-Deploy Stamp khớp mã nguồn src/...');
    const fingerprint = computeSrcFingerprint(ROOT);
    const stamp = {
      status: 'PASSED',
      verifiedTestCount: registry.testCases.length,
      srcTreeFingerprint: fingerprint,
      verifiedAt: new Date().toISOString(),
    };
    fs.writeFileSync(STAMP_PATH, JSON.stringify(stamp, null, 2) + '\n', 'utf-8');
    console.log(`🎉 [MASTER DEPLOY GATE PASS] Đã xác thực ${registry.testCases.length} Test Cases • Hash: ${fingerprint.slice(0, 12)}...`);
  } finally {
    if (spawnedVite) {
      spawnedVite.kill('SIGTERM');
    }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error('❌ [MASTER DEPLOY GATE FAILED]:', err.message || err);
    process.exit(1);
  });
}
