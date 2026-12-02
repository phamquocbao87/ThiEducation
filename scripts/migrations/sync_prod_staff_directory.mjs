#!/usr/bin/env node
/**
 * Additive Zero-PII Migration: Sync `staff_directory` on Production (`lakeducation` / `lakeducationdb`).
 * - Strictly `{ merge: true }` on `staff_directory/{userId}` ONLY.
 * - Never modifies `users` or `firestore.rules` on PROD.
 * - Strips 100% of salary, contracts, tuition, phone numbers, passwords, and IXL credentials.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const PROJECT_ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const SA_PATH = path.resolve(PROJECT_ROOT, '../hosting-store/functions/lakeducation-prod-service-account.json');
const fnRequire = createRequire(path.resolve(PROJECT_ROOT, '../hosting-store/functions/package.json'));
const admin = fnRequire('firebase-admin');
const { getFirestore } = fnRequire('firebase-admin/firestore');

const sa = JSON.parse(fs.readFileSync(SA_PATH, 'utf8'));
if (sa.project_id !== 'lakeducation') {
  throw new Error(`SAFETY ABORT: Expected lakeducation service account, got ${sa.project_id}`);
}

const app = admin.initializeApp(
  {
    credential: admin.credential.cert(sa),
    projectId: 'lakeducation',
  },
  'SYNC_PROD_STAFF_DIRECTORY'
);
const db = getFirestore(app, 'lakeducationdb');
db.settings({ ignoreUndefinedProperties: true });

function buildSafeStaffDirectoryDoc(userId, u) {
  const isDeleted = Boolean(u.isDeleted) || String(u.status || '').toLowerCase() === 'deleted';
  const status = isDeleted ? 'deleted' : (u.status || 'active');
  return {
    id: userId,
    code: u.code || userId,
    name: u.name || userId,
    englishName: u.englishName || '',
    role: u.role || 'student',
    roleLabel: u.roleLabel || '',
    status,
    isDeleted,
    avatar: u.avatar || '',
    updatedAt: new Date().toISOString(),
  };
}

async function main() {
  const snap = await db.collection('users').get();
  const list = snap.docs
    .map((d) => ({ docId: d.id, ...d.data() }))
    .filter((u) => !u.isMock);

  let batch = db.batch();
  let ops = 0;
  let total = 0;

  for (const u of list) {
    const userId = String(u.id || u.code || u.docId).trim();
    if (!userId) continue;
    batch.set(db.collection('staff_directory').doc(userId), buildSafeStaffDirectoryDoc(userId, u), { merge: true });
    ops += 1;
    total += 1;
    if (ops >= 400) {
      await batch.commit();
      batch = db.batch();
      ops = 0;
    }
  }
  if (ops > 0) await batch.commit();
  console.log(`✅ Synced ${total} zero-PII records into PROD lakeducation/lakeducationdb staff_directory.`);
  await app.delete();
}

main().catch((err) => {
  console.error('❌ PROD staff_directory sync failed:', err);
  process.exit(1);
});
