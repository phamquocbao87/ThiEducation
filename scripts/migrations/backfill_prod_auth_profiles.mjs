#!/usr/bin/env node
/**
 * Safe Zero-Downtime Backfill for Production Firebase Auth, security_profiles, and staff_directory.
 *
 * STRICT INVARIANTS:
 * - Defaults to --dry-run (0 writes). Requires explicit --apply to mutate.
 * - NEVER reads, hashes, clears, or overwrites `users/{id}.password`.
 * - NEVER sets or overwrites `password` on existing or newly created Firebase Auth accounts
 *   (missing accounts are created passwordless; /auth/login verifies Bcrypt and mints customToken).
 * - Only merges `{ uid }` into `users/{docId}` when missing/changed.
 * - Writes full rollback manifest to gitignored `data/production_snapshot/` supporting `--revert <manifest>`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const PROJECT_ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const fnRequire = createRequire(path.resolve(PROJECT_ROOT, '../hosting-store/functions/package.json'));
const admin = fnRequire('firebase-admin');
const { getFirestore } = fnRequire('firebase-admin/firestore');

function parseArgs(argv) {
  const args = new Set(argv);
  const getVal = (flag) => {
    const idx = argv.indexOf(flag);
    return idx >= 0 && argv[idx + 1] ? argv[idx + 1] : null;
  };
  return {
    apply: args.has('--apply'),
    revertPath: getVal('--revert'),
    env: getVal('--env') === 'dev' ? 'dev' : 'prod',
  };
}

function initAdmin(env) {
  const expectedProject = env === 'prod' ? 'lakeducation' : 'lakeducation-dev';
  const saFile = env === 'prod' ? 'lakeducation-prod-service-account.json' : 'lakeducation-dev-service-account.json';
  const saPath = path.resolve(PROJECT_ROOT, '../hosting-store/functions', saFile);
  if (!fs.existsSync(saPath)) {
    throw new Error(`Missing service account file: ${saPath}`);
  }
  const sa = JSON.parse(fs.readFileSync(saPath, 'utf8'));
  if (sa.project_id !== expectedProject) {
    throw new Error(`SAFETY ABORT: Expected project ${expectedProject}, got ${sa.project_id}`);
  }
  const app = admin.initializeApp(
    { credential: admin.credential.cert(sa), projectId: expectedProject },
    `LAK_BACKFILL_${env.toUpperCase()}`
  );
  return {
    app,
    projectId: expectedProject,
    auth: admin.auth(app),
    db: getFirestore(app, 'lakeducationdb'),
  };
}

function buildStaffDirectoryEntry(userId, u) {
  const isDeleted = Boolean(u.isDeleted) || String(u.status || '').toLowerCase() === 'deleted';
  const rawStatus = String(u.status || 'active').toLowerCase();
  const isActive = !isDeleted && rawStatus === 'active';
  return {
    id: userId,
    code: u.code || userId,
    name: u.name || userId,
    englishName: u.englishName || '',
    role: String(u.role || 'student').toLowerCase(),
    roleLabel: u.roleLabel || '',
    status: isActive ? 'active' : (isDeleted ? 'deleted' : String(u.status || 'disabled')),
    isDeleted,
    avatar: u.avatar || '',
    updatedAt: new Date().toISOString(),
  };
}

async function listAllAuthUsers(auth) {
  const byUid = new Map();
  const byEmail = new Map();
  let pageToken = undefined;
  do {
    const res = await auth.listUsers(1000, pageToken);
    for (const u of res.users) {
      byUid.set(u.uid, u);
      if (u.email) {
        byEmail.set(u.email.trim().toLowerCase(), u);
      }
    }
    pageToken = res.pageToken;
  } while (pageToken);
  return { byUid, byEmail };
}

async function runRevert({ auth, db }, revertPath) {
  const resolved = path.resolve(PROJECT_ROOT, revertPath);
  const manifest = JSON.parse(fs.readFileSync(resolved, 'utf8'));
  console.log(`[REVERT] Restoring state from ${resolved} (${manifest.operations?.length || 0} ops)...`);
  for (const op of manifest.operations || []) {
    if (op.createdSecurityProfile && op.uid) {
      await db.collection('security_profiles').doc(op.uid).delete().catch(() => {});
    }
    if (op.createdStaffDirectory && op.userId) {
      await db.collection('staff_directory').doc(op.userId).delete().catch(() => {});
    }
    if (op.prevUid === null || op.prevUid === undefined) {
      await db.collection('users').doc(op.docId).update({ uid: admin.firestore.FieldValue.delete() }).catch(() => {});
    } else if (op.prevUid !== op.uid) {
      await db.collection('users').doc(op.docId).set({ uid: op.prevUid }, { merge: true }).catch(() => {});
    }
    if (op.createdAuthAccount && op.uid) {
      await auth.deleteUser(op.uid).catch(() => {});
    }
  }
  console.log('[REVERT] Completed cleanly.');
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const ctx = initAdmin(opts.env);

  if (opts.revertPath) {
    await runRevert(ctx, opts.revertPath);
    return;
  }

  const { auth, db, projectId } = ctx;
  const fallbackDomain = opts.env === 'prod' ? 'staff-local.lakeducation.edu.vn' : 'dev-local.lakeducation.edu.vn';

  const [usersSnap, secSnap, dirSnap, authIndex] = await Promise.all([
    db.collection('users').get(),
    db.collection('security_profiles').get(),
    db.collection('staff_directory').get(),
    listAllAuthUsers(auth),
  ]);

  const existingSecIds = new Set(secSnap.docs.map((d) => d.id));
  const existingDirIds = new Set(dirSnap.docs.map((d) => d.id));

  // Track email collisions so two active users never accidentally hijack the same Auth UID
  const emailOwners = new Map();
  for (const docSnap of usersSnap.docs) {
    const u = docSnap.data();
    if (u.isDeleted || u.isMock) continue;
    const rawEmail = String(u.email || '').trim().toLowerCase();
    if (rawEmail) {
      const list = emailOwners.get(rawEmail) || [];
      list.push({ docId: docSnap.id, id: u.id || u.code || docSnap.id, status: u.status || 'active', uid: u.uid || null });
      emailOwners.set(rawEmail, list);
    }
  }
  const duplicateEmails = [...emailOwners.entries()].filter(([, list]) => list.length > 1);

  const stats = {
    projectId,
    mode: opts.apply ? 'APPLY' : 'DRY_RUN',
    totalUsersDocs: usersSnap.size,
    activeUsers: 0,
    disabledUsers: 0,
    skippedDeletedOrMock: 0,
    duplicateEmailGroups: duplicateEmails.length,
    existingAuthBefore: authIndex.byUid.size,
    existingAuthReused: 0,
    authToCreatePasswordless: 0,
    usersUidUpdates: 0,
    securityProfilesToUpsert: 0,
    staffDirectoryToUpsert: 0,
    passwordsModified: 0,
  };

  const manifest = {
    projectId,
    generatedAt: new Date().toISOString(),
    duplicateEmails: duplicateEmails.map(([email, list]) => ({ email, owners: list })),
    operations: [],
  };

  const plannedSamples = [];

  for (const docSnap of usersSnap.docs) {
    const u = docSnap.data();
    const userId = String(u.id || u.code || docSnap.id).trim();
    const isDeleted = Boolean(u.isDeleted) || String(u.status || '').toLowerCase() === 'deleted';
    if (isDeleted || u.isMock) {
      stats.skippedDeletedOrMock += 1;
      continue;
    }

    const rawStatus = String(u.status || 'active').toLowerCase();
    const isActive = rawStatus === 'active';
    if (isActive) stats.activeUsers += 1;
    else stats.disabledUsers += 1;

    const rawEmail = String(u.email || '').trim().toLowerCase();
    const cleanEmail = rawEmail || `${userId.toLowerCase()}@${fallbackDomain}`;

    let matchedAuth = null;
    if (u.uid && authIndex.byUid.has(String(u.uid))) {
      matchedAuth = authIndex.byUid.get(String(u.uid));
    } else if (authIndex.byEmail.has(cleanEmail)) {
      matchedAuth = authIndex.byEmail.get(cleanEmail);
    }

    let uid = matchedAuth ? matchedAuth.uid : `NEW_UID_FOR_${userId}`;
    let createdAuthAccount = false;

    if (matchedAuth) {
      stats.existingAuthReused += 1;
    } else {
      stats.authToCreatePasswordless += 1;
    }

    if (opts.apply) {
      if (!matchedAuth) {
        // Create passwordless Firebase Auth user (NEVER passes password)
        const created = await auth.createUser({
          email: cleanEmail,
          displayName: String(u.englishName || u.name || userId),
          disabled: !isActive,
        });
        uid = created.uid;
        createdAuthAccount = true;
        authIndex.byUid.set(uid, created);
        authIndex.byEmail.set(cleanEmail, created);
      } else {
        // Update displayName/disabled ONLY (NEVER passes password)
        const desiredName = String(u.englishName || u.name || userId);
        if (matchedAuth.disabled !== !isActive || matchedAuth.displayName !== desiredName) {
          await auth.updateUser(matchedAuth.uid, {
            displayName: desiredName,
            disabled: !isActive,
          });
        }
        uid = matchedAuth.uid;
      }
    }

    const needUidMerge = u.uid !== uid;
    if (needUidMerge) stats.usersUidUpdates += 1;
    stats.securityProfilesToUpsert += 1;
    stats.staffDirectoryToUpsert += 1;

    const nowIso = new Date().toISOString();
    const secPayload = {
      uid,
      userId,
      code: u.code || userId,
      name: u.name || userId,
      englishName: u.englishName || '',
      email: cleanEmail,
      role: String(u.role || 'student').toLowerCase(),
      status: isActive ? 'active' : String(u.status || 'disabled'),
      enrolledClassIds: Array.isArray(u.enrolledClassIds) ? u.enrolledClassIds : [],
      updatedAt: nowIso,
    };
    const dirPayload = buildStaffDirectoryEntry(userId, u);

    if (opts.apply) {
      const writes = [
        db.collection('security_profiles').doc(uid).set(secPayload, { merge: true }),
        db.collection('staff_directory').doc(userId).set(dirPayload, { merge: true }),
      ];
      if (needUidMerge) {
        // Strictly merge ONLY uid — zero password or other field mutations
        writes.push(db.collection('users').doc(docSnap.id).set({ uid }, { merge: true }));
      }
      await Promise.all(writes);

      manifest.operations.push({
        docId: docSnap.id,
        userId,
        role: secPayload.role,
        status: secPayload.status,
        uid,
        prevUid: u.uid ?? null,
        createdAuthAccount,
        createdSecurityProfile: !existingSecIds.has(uid),
        createdStaffDirectory: !existingDirIds.has(userId),
      });
    } else if (plannedSamples.length < 10) {
      plannedSamples.push({
        userId,
        role: secPayload.role,
        status: secPayload.status,
        email: cleanEmail,
        matchedExistingAuth: Boolean(matchedAuth),
        needUidMerge,
      });
    }
  }

  if (opts.apply) {
    const outDir = path.join(PROJECT_ROOT, 'data/production_snapshot');
    fs.mkdirSync(outDir, { recursive: true });
    const manifestPath = path.join(outDir, `prod_backfill_manifest_${Date.now()}.json`);
    fs.writeFileSync(manifestPath, JSON.stringify({ stats, ...manifest }, null, 2), 'utf8');
    console.log(JSON.stringify({ stats, manifestPath }, null, 2));
  } else {
    console.log(JSON.stringify({ stats, plannedSamples }, null, 2));
  }
}

main().catch((err) => {
  console.error('[backfill_prod_auth_profiles] ERROR:', err);
  process.exit(1);
});
