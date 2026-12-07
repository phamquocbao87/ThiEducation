#!/usr/bin/env node
/**
 * Provision & Sync Real Firebase Auth Accounts + security_profiles + staff_directory
 * STRICTLY ONLY ON DEV PROJECT `lakeducation-dev` / DATABASE `lakeducationdb`.
 *
 * - Never touches `lakeducation` or `lakeducation-backup`.
 * - Ensures every representative user across all 7 roles (plus any existing active LP/users in DEV `users`)
 *   has a real Firebase Auth account on `lakeducation-dev`, a matching `security_profiles/{firebaseAuthUid}` doc,
 *   `uid` linked on `users/{userId}`, and a stripped zero-PII record in `staff_directory/{userId}`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const PROJECT_ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SA_PATH = path.resolve(PROJECT_ROOT, '../hosting-store/functions/lakeducation-dev-service-account.json');

const admin = require(path.resolve(PROJECT_ROOT, 'zoom-sync-service/node_modules/firebase-admin'));
const { getFirestore } = require(path.resolve(PROJECT_ROOT, 'zoom-sync-service/node_modules/firebase-admin/lib/firestore'));

if (!fs.existsSync(SA_PATH)) {
  console.error('❌ Missing DEV service account:', SA_PATH);
  process.exit(1);
}

const sa = JSON.parse(fs.readFileSync(SA_PATH, 'utf8'));
if (sa.project_id !== 'lakeducation-dev') {
  throw new Error(`SAFETY ABORT: Expected lakeducation-dev, got ${sa.project_id}`);
}

const app = admin.initializeApp(
  {
    credential: admin.credential.cert(sa),
    projectId: 'lakeducation-dev',
  },
  'SYNC_DEV_SECURITY'
);

const auth = app.auth();
const db = getFirestore(app, 'lakeducationdb');
db.settings({ ignoreUndefinedProperties: true });

const DEV_TEST_PASSWORD = process.env.LAK_DEV_TEST_PASSWORD || '@Bcd1234';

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

async function ensureAuthAccount(userId, userData) {
  const cleanEmail = String(userData.email || '').trim().toLowerCase() || `${userId.toLowerCase()}@dev-local.lakeducation.edu.vn`;
  const isActive = !userData.isDeleted && String(userData.status || 'active').toLowerCase() === 'active';

  let authRecord = null;
  try {
    authRecord = await auth.getUserByEmail(cleanEmail);
  } catch (err) {
    if (err?.code !== 'auth/user-not-found') throw err;
  }

  if (!authRecord) {
    authRecord = await auth.createUser({
      email: cleanEmail,
      password: DEV_TEST_PASSWORD,
      displayName: userData.englishName || userData.name || userId,
      disabled: !isActive,
    });
  } else {
    // Keep existing uid and sync displayName / disabled flag; set standard DEV password for testability on DEV only
    authRecord = await auth.updateUser(authRecord.uid, {
      displayName: userData.englishName || userData.name || userId,
      disabled: !isActive,
      password: DEV_TEST_PASSWORD,
    });
  }
  return { uid: authRecord.uid, email: cleanEmail, isActive };
}

async function main() {
  console.log('🔐 Syncing DEV Firebase Auth, security_profiles, and staff_directory on lakeducation-dev...');

  const usersSnap = await db.collection('users').get();
  const usersList = usersSnap.docs.map(d => ({ docId: d.id, ...d.data() }));
  console.log(`📋 Found ${usersList.length} documents in DEV users collection.`);

  // Step 1: Write stripped staff_directory for EVERY user (fast batching)
  let dirCount = 0;
  let batch = db.batch();
  let batchOps = 0;
  for (const u of usersList) {
    const userId = String(u.id || u.code || u.docId).trim();
    const safeDoc = buildSafeStaffDirectoryDoc(userId, u);
    batch.set(db.collection('staff_directory').doc(userId), safeDoc, { merge: true });
    batchOps += 1;
    dirCount += 1;
    if (batchOps >= 400) {
      await batch.commit();
      batch = db.batch();
      batchOps = 0;
    }
  }
  if (batchOps > 0) await batch.commit();
  console.log(`✅ Synced ${dirCount} zero-PII records into staff_directory.`);

  // Step 2: Provision Firebase Auth + security_profiles for all staff (admin, director, academic, teacher, lesson_planner, accountant) + key representative students (and any existing users with email)
  const targetRolesForAll = new Set(['admin', 'director', 'academic', 'teacher', 'lesson_planner', 'accountant']);
  const priorityStudentIds = new Set([
    'HV196', 'HV463', 'HV768', 'HV801', 'HV891', 'STU303',
    // WP05 (LH007) full student roster
    'HV311', 'HV555', 'HV595', 'HV747', 'HV848', 'HV895', 'HV972',
  ]);
  let provisionedCount = 0;
  let studentSampleCount = 0;

  for (const u of usersList) {
    const userId = String(u.id || u.code || u.docId).trim();
    const role = String(u.role || 'student').toLowerCase();
    const shouldProvision =
      targetRolesForAll.has(role) ||
      priorityStudentIds.has(userId.toUpperCase()) ||
      (role === 'student' && !u.isDeleted && String(u.status || 'active').toLowerCase() === 'active' && studentSampleCount < 15);

    if (!shouldProvision) continue;
    if (role === 'student') studentSampleCount += 1;

    try {
      const { uid, email, isActive } = await ensureAuthAccount(userId, u);
      const profilePayload = {
        uid,
        userId,
        code: u.code || userId,
        name: u.name || userId,
        email,
        role,
        status: isActive ? 'active' : (u.isDeleted ? 'deleted' : (u.status || 'disabled')),
        updatedAt: new Date().toISOString(),
      };
      await db.collection('security_profiles').doc(uid).set(profilePayload, { merge: true });
      await db.collection('users').doc(u.docId).set({ uid, ...(u.email ? {} : { email }) }, { merge: true });
      provisionedCount += 1;
    } catch (err) {
      console.warn(`⚠️ Skipped Auth provision for ${userId}:`, err?.message || err);
    }
  }

  console.log(`✅ Provisioned ${provisionedCount} Firebase Auth + security_profiles identities on lakeducation-dev.`);

  // Check if at least 1 active lesson_planner exists on DEV for reference, without leaving unrequested test noise
  const activeLp = usersList.filter(u => u.role === 'lesson_planner' && !u.isDeleted);
  console.log(`ℹ️ Active lesson_planner accounts currently in DEV:`, activeLp.map(u => ({ id: u.id, email: u.email })));

  await app.delete();
}

main().catch(err => {
  console.error('❌ Fatal sync error:', err);
  process.exit(1);
});
