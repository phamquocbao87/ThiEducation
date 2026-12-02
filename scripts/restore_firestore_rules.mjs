#!/usr/bin/env node
/**
 * 1-Command Firestore Rules Deploy & Instant Emergency Rollback (`prod` | `dev`)
 *
 * Strictly allowlisted to:
 *   - `dev`  -> `lakeducation-dev` (database `lakeducationdb`)
 *   - `prod` -> `lakeducation`     (database `lakeducationdb`)
 *
 * Examples:
 *   1) Instant PROD Emergency Rollback (< 3s API call, points directly to original ruleset `ebac6c2c`):
 *      node scripts/restore_firestore_rules.mjs --project prod
 *
 *   2) Instant PROD Rollback by compiling `docs/security/prod_firestore_rules_original.rules`:
 *      node scripts/restore_firestore_rules.mjs --project prod --rules-file docs/security/prod_firestore_rules_original.rules
 *
 *   3) Controlled Stage 2a / 2b PROD Cutover (requires explicit `--confirm-prod-cutover`):
 *      node scripts/restore_firestore_rules.mjs --project prod --rules-file firestore.prod.stage2a.rules --confirm-prod-cutover
 */
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const PROJECT_ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

const PROJECT_MAP = {
  dev: {
    projectId: 'lakeducation-dev',
    databaseId: 'lakeducationdb',
    defaultRulesFile: 'docs/security/dev_firestore_rules_backup.rules',
    originalRulesetId: null,
  },
  prod: {
    projectId: 'lakeducation',
    databaseId: 'lakeducationdb',
    defaultRulesFile: 'docs/security/prod_firestore_rules_original.rules',
    originalRulesetId: 'projects/lakeducation/rulesets/ebac6c2c-de50-4446-8b78-dab69e1991a0',
  },
};

function getArg(flag) {
  const idx = process.argv.indexOf(flag);
  return idx !== -1 && process.argv[idx + 1] ? process.argv[idx + 1] : null;
}

async function getFirebaseCliToken() {
  const firebaseBin = execSync('which firebase', { encoding: 'utf8' }).trim();
  const firebaseRoot = fs.realpathSync(firebaseBin).replace(/\/lib\/bin\/firebase\.js$/, '');
  const fbAuth = require(path.join(firebaseRoot, 'lib/auth'));
  const projAcc = fbAuth.getProjectDefaultAccount(PROJECT_ROOT) || fbAuth.getGlobalDefaultAccount();
  if (!projAcc?.tokens?.refresh_token) {
    throw new Error('No Firebase CLI account authenticated.');
  }
  const tokObj = await fbAuth.getAccessToken(projAcc.tokens.refresh_token, projAcc.tokens.scopes);
  return tokObj.access_token;
}

export async function switchFirestoreRules({
  envKey = 'dev',
  rulesFilePath = null,
  rulesetNameOverride = null,
  confirmProdCutover = false,
}) {
  const target = PROJECT_MAP[envKey];
  if (!target) {
    throw new Error(`SAFETY ABORT: Invalid --project "${envKey}". Allowed: dev | prod.`);
  }

  const isOriginalProdRollback =
    envKey === 'prod' &&
    (!rulesFilePath || rulesFilePath.endsWith('prod_firestore_rules_original.rules'));

  if (envKey === 'prod' && !isOriginalProdRollback && !confirmProdCutover) {
    throw new Error(
      'SAFETY BLOCK: Deploying non-rollback rules to PROD requires explicit `--confirm-prod-cutover`.'
    );
  }

  const t0 = Date.now();
  const token = await getFirebaseCliToken();
  let targetRulesetName = rulesetNameOverride;

  if (!targetRulesetName && isOriginalProdRollback && !rulesFilePath && target.originalRulesetId) {
    targetRulesetName = target.originalRulesetId;
  }

  if (!targetRulesetName) {
    const resolvedPath = path.resolve(PROJECT_ROOT, rulesFilePath || target.defaultRulesFile);
    if (!fs.existsSync(resolvedPath)) {
      throw new Error(`Rules file not found: ${resolvedPath}`);
    }
    const content = fs.readFileSync(resolvedPath, 'utf8');
    const createRes = await fetch(
      `https://firebaserules.googleapis.com/v1/projects/${target.projectId}/rulesets`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source: { files: [{ name: 'firestore.rules', content }] },
        }),
      }
    );
    const rsJson = await createRes.json();
    if (!createRes.ok || !rsJson.name) {
      throw new Error(`Failed to compile ruleset (${createRes.status}): ${JSON.stringify(rsJson)}`);
    }
    targetRulesetName = rsJson.name;
  }

  const releaseName = `projects/${target.projectId}/releases/cloud.firestore/${target.databaseId}`;
  const patchRes = await fetch(`https://firebaserules.googleapis.com/v1/${releaseName}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      release: { name: releaseName, rulesetName: targetRulesetName },
    }),
  });
  const relJson = await patchRes.json();
  if (!patchRes.ok) {
    throw new Error(`Failed to patch release (${patchRes.status}): ${JSON.stringify(relJson)}`);
  }

  const elapsedMs = Date.now() - t0;
  console.log(
    `✅ [${envKey.toUpperCase()}] Active ruleset switched to ${targetRulesetName} on ${releaseName} in ${elapsedMs}ms`
  );
  return { rulesetName: targetRulesetName, elapsedMs, release: relJson };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const envKey = (getArg('--project') || 'dev').toLowerCase();
  const rulesFilePath = getArg('--rules-file');
  const rulesetNameOverride = getArg('--ruleset');
  const confirmProdCutover = process.argv.includes('--confirm-prod-cutover');

  switchFirestoreRules({ envKey, rulesFilePath, rulesetNameOverride, confirmProdCutover }).catch((err) => {
    console.error('❌ Rules switch failed:', err.message || err);
    process.exit(1);
  });
}
