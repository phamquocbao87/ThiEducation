#!/usr/bin/env node
/**
 * 1-Command Emergency Rollback for DEV Firestore Rules (lakeducation-dev / lakeducationdb)
 *
 * Strictly hardcoded to `lakeducation-dev` ONLY. Refuses to touch any other project.
 * Usage:
 *   node scripts/restore_dev_firestore_rules.mjs [--rules-file docs/security/dev_firestore_rules_backup.rules]
 */
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const PROJECT_ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const ALLOWED_PROJECT_ID = 'lakeducation-dev';
const TARGET_DATABASE_ID = 'lakeducationdb';

const rulesArgIdx = process.argv.indexOf('--rules-file');
const rulesRelPath = rulesArgIdx !== -1 && process.argv[rulesArgIdx + 1]
  ? process.argv[rulesArgIdx + 1]
  : 'docs/security/dev_firestore_rules_backup.rules';
const rulesFullPath = path.resolve(PROJECT_ROOT, rulesRelPath);

if (!fs.existsSync(rulesFullPath)) {
  console.error(`❌ Rules file not found: ${rulesFullPath}`);
  process.exit(1);
}

async function getFirebaseCliToken() {
  const firebaseBin = execSync('which firebase', { encoding: 'utf8' }).trim();
  const firebaseRoot = fs.realpathSync(firebaseBin).replace(/\/lib\/bin\/firebase\.js$/, '');
  const fbAuth = require(path.join(firebaseRoot, 'lib/auth'));
  const projAcc = fbAuth.getProjectDefaultAccount(PROJECT_ROOT) || fbAuth.getGlobalDefaultAccount();
  if (!projAcc?.tokens?.refresh_token) {
    throw new Error('No Firebase CLI account authenticated for ThiEducation.');
  }
  const tokObj = await fbAuth.getAccessToken(projAcc.tokens.refresh_token, projAcc.tokens.scopes);
  return tokObj.access_token;
}

export async function deployRulesToLakeDev(rulesContent, label = 'rollback') {
  if (ALLOWED_PROJECT_ID !== 'lakeducation-dev') {
    throw new Error('SAFETY ABORT: Only lakeducation-dev is permitted.');
  }
  const token = await getFirebaseCliToken();

  // 1. Create new ruleset on lakeducation-dev
  const createRsRes = await fetch(
    `https://firebaserules.googleapis.com/v1/projects/${ALLOWED_PROJECT_ID}/rulesets`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        source: {
          files: [
            {
              name: 'firestore.rules',
              content: rulesContent,
            },
          ],
        },
      }),
    }
  );
  const rsJson = await createRsRes.json();
  if (!createRsRes.ok || !rsJson.name) {
    throw new Error(`Failed to compile/create ruleset (${createRsRes.status}): ${JSON.stringify(rsJson)}`);
  }

  // 2. Patch release cloud.firestore/lakeducationdb
  const releaseName = `projects/${ALLOWED_PROJECT_ID}/releases/cloud.firestore/${TARGET_DATABASE_ID}`;
  const patchRelRes = await fetch(
    `https://firebaserules.googleapis.com/v1/${releaseName}`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        release: {
          name: releaseName,
          rulesetName: rsJson.name,
        },
      }),
    }
  );
  const relJson = await patchRelRes.json();
  if (!patchRelRes.ok) {
    throw new Error(`Failed to update release (${patchRelRes.status}): ${JSON.stringify(relJson)}`);
  }

  console.log(`✅ [${label}] Deployed ruleset ${rsJson.name} -> ${releaseName}`);
  return { rulesetName: rsJson.name, release: relJson };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const content = fs.readFileSync(rulesFullPath, 'utf8');
  deployRulesToLakeDev(content, `RESTORE:${path.basename(rulesFullPath)}`)
    .catch((err) => {
      console.error('❌ Restore failed:', err);
      process.exit(1);
    });
}
