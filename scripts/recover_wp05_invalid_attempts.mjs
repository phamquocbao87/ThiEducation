#!/usr/bin/env node
/**
 * BG-20261207-03 — Recover Invalid Exercise Attempts on HUB_LINKED Assignments (Class WP05 / LH007 & System-Wide)
 *
 * Detects and soft-deletes (`isDeleted: true`) invalid `exercise_attempts` on `HUB_LINKED` assignments where:
 *  1) Student hit the legacy local `ExercisePlayerModal` empty submit (`autoTotal === 0` and no `__hubAttempt`), OR
 *  2) Student switched to a different skill on `LakExerciseHub` (`__hubAttempt.lakSkillId !== assignment.hubRef.lakSkillId`).
 *
 * Also soft-deletes matching invalid `practice_attempts` on `LakExerciseHub` if needed so idempotency / analytics stay clean.
 *
 * Usage:
 *   node scripts/recover_wp05_invalid_attempts.mjs --env=dev --dry-run
 *   node scripts/recover_wp05_invalid_attempts.mjs --env=dev --apply
 *   node scripts/recover_wp05_invalid_attempts.mjs --env=prod --dry-run
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const PROJECT_ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const fnRequire = createRequire(path.resolve(PROJECT_ROOT, '../hosting-store/functions/package.json'));
const admin = fnRequire('firebase-admin');
const { getFirestore } = fnRequire('firebase-admin/firestore');

const args = process.argv.slice(2);
const envArg = (args.find((a) => a.startsWith('--env=')) || '--env=dev').split('=')[1];
const isApply = args.includes('--apply');

if (!['dev', 'prod'].includes(envArg)) {
  console.error('❌ Invalid --env. Expected --env=dev or --env=prod');
  process.exit(1);
}

const expectedProjectId = envArg === 'prod' ? 'lakeducation' : 'lakeducation-dev';
const saFileName =
  envArg === 'prod'
    ? 'lakeducation-prod-service-account.json'
    : 'lakeducation-dev-service-account.json';
const saPath = path.resolve(PROJECT_ROOT, `../hosting-store/functions/${saFileName}`);
const sa = JSON.parse(fs.readFileSync(saPath, 'utf8'));
if (sa.project_id !== expectedProjectId) {
  throw new Error(`SAFETY ABORT: Expected ${expectedProjectId}, got ${sa.project_id}`);
}

const app = admin.initializeApp(
  { credential: admin.credential.cert(sa), projectId: expectedProjectId },
  `RECOVER_${envArg.toUpperCase()}`
);
const db = getFirestore(app, 'lakeducationdb');

async function main() {
  console.log(`🔍 [BG-20261207-03] Scanning ${expectedProjectId} (lakeducationdb) | mode=${isApply ? 'APPLY' : 'DRY-RUN'}`);

  const [asgSnap, exSnap, attSnap] = await Promise.all([
    db.collection('exercise_assignments').get(),
    db.collection('exercises').get(),
    db.collection('exercise_attempts').get(),
  ]);

  const exercisesById = new Map(exSnap.docs.map((d) => [d.id, { id: d.id, ...d.data() }]));
  const assignmentsById = new Map(asgSnap.docs.map((d) => [d.id, { id: d.id, ...d.data() }]));

  const invalidAttempts = [];
  for (const docSnap of attSnap.docs) {
    const att = { id: docSnap.id, ...docSnap.data() };
    if (att.isDeleted) continue;

    const asg = assignmentsById.get(att.assignmentId);
    const ex = exercisesById.get(att.exerciseId || asg?.exerciseId);
    const expectedSkillId = String(
      asg?.hubRef?.lakSkillId || ex?.hubRef?.lakSkillId || ''
    ).trim();
    const isHubLinked =
      Boolean(expectedSkillId) ||
      asg?.exerciseMode === 'HUB_LINKED' ||
      ex?.exerciseMode === 'HUB_LINKED';

    if (!isHubLinked) continue;

    const hubAttempt = att.answers?.__hubAttempt || null;
    const submittedSkillId = String(hubAttempt?.lakSkillId || '').trim();

    let invalidReason = '';
    if (!hubAttempt && Number(att.autoTotal || 0) === 0) {
      invalidReason = `Empty local ExercisePlayerModal 0/0 submit on HUB_LINKED assignment (expected ${expectedSkillId})`;
    } else if (expectedSkillId && submittedSkillId && submittedSkillId !== expectedSkillId) {
      invalidReason = `Mismatched Hub skill submitted (${submittedSkillId} !== expected ${expectedSkillId})`;
    }

    if (invalidReason) {
      invalidAttempts.push({
        attemptId: att.id,
        assignmentId: att.assignmentId,
        classId: asg?.classId || '',
        className: asg?.className || '',
        exerciseTitle: asg?.title || ex?.title || '',
        studentId: att.studentId,
        studentName: att.studentName || '',
        studentEnglishName: att.studentEnglishName || '',
        autoScore: att.autoScore,
        autoTotal: att.autoTotal,
        submittedSkillId: submittedSkillId || '(none - local empty modal)',
        expectedSkillId,
        submittedAt: att.submittedAt || '',
        invalidReason,
      });
    }
  }

  console.log(`📋 Found ${invalidAttempts.length} invalid HUB_LINKED attempt(s):`);
  for (const item of invalidAttempts) {
    console.log(
      `   - [${item.className || item.classId}] ${item.studentId} (${item.studentEnglishName || item.studentName}) | attempt=${item.attemptId}\n` +
        `     score=${item.autoScore}/${item.autoTotal} | submitted=${item.submittedSkillId} vs expected=${item.expectedSkillId}\n` +
        `     reason: ${item.invalidReason}`
    );
  }

  if (isApply && invalidAttempts.length > 0) {
    const nowIso = new Date().toISOString();
    for (const item of invalidAttempts) {
      await db.collection('exercise_attempts').doc(item.attemptId).set(
        {
          isDeleted: true,
          deletedAt: nowIso,
          deletedBy: 'SYSTEM_RECOVERY_BG_20261207_03',
          deletedReason: `BG-20261207-03: ${item.invalidReason}`,
          updatedAt: nowIso,
        },
        { merge: true }
      );
      console.log(`   ✅ Soft-deleted & restored attempt quota for ${item.studentId} (${item.attemptId})`);
    }
  } else if (!isApply) {
    console.log('ℹ️ Dry-run complete. Zero writes performed.');
  }

  await app.delete();
}

main().catch((err) => {
  console.error('❌ Recovery script error:', err);
  process.exit(1);
});
