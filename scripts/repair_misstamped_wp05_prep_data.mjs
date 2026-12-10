#!/usr/bin/env node
/**
 * BG-20261209-01 — Safe Timetable Lesson Plan Date & Pre-Class Reading Log Repair Script
 *
 * Default target: DEV (`lakeducation-dev` / `lakeducationdb`).
 * HARD SAFETY GUARD: Refuses to run on PROD unless BOTH `--env=prod` AND `--confirm-prod-approved` are passed.
 *
 * What it repairs for target classes (default `--classes=LH007`):
 * 1. Corrects misstamped `lessonPlans[i].date` (where `!plan.isManualDate` and stored date != timetable date of `sessionIndex`)
 *    to the authoritative timetable date (`DD/MM/YYYY`) from `generateClassSessionDates`.
 * 2. Re-evaluates `lesson_reading_logs` for those repaired sessions:
 *    - Recomputes `sessionStartMs` using `resolveLessonPlanSessionStartMs(cls, correctedPlan, { explicitDateOnly: true })`.
 *    - If `Date.parse(log.firstOpenedAt) <= trueSessionStartMs` and `preClassActiveSeconds === 0 && postClassActiveSeconds > 0`
 *      (meaning the student genuinely studied BEFORE the real class start time, and was only bucketed into `postClassActiveSeconds`
 *      because the misstamped `plan.date` had shifted `sessionStartMs` 24h early), restores `preClassActiveSeconds = totalActiveSeconds`
 *      and `postClassActiveSeconds = 0`.
 *    - Reconciles `questionsCount` and `notesCount` from actual non-deleted `lesson_questions` and `lesson_student_notes`.
 *    - Recomputes `prepStatus` and `prepScore` via `evaluatePrepStatus`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import {
  generateClassSessionDates,
  resolveLessonPlanSessionStartMs,
} from '../src/shared/utils/classSessionUtils.js';
import {
  computeMinRequiredSeconds,
  evaluatePrepStatus,
  summarizeMaterialsProgress,
} from '../src/modules/lesson-reader/models/lessonReader.model.js';

const require = createRequire(import.meta.url);
const PROJECT_ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const fnRequire = createRequire(path.resolve(PROJECT_ROOT, '../hosting-store/functions/package.json'));
const admin = fnRequire('firebase-admin');
const { getFirestore } = fnRequire('firebase-admin/firestore');

const args = process.argv.slice(2);
const getArg = (prefix, fallback) => {
  const hit = args.find((a) => a.startsWith(`${prefix}=`));
  return hit ? hit.slice(prefix.length + 1) : fallback;
};
const env = getArg('--env', 'dev').toLowerCase();
const dryRun = args.includes('--dry-run');
const minSession = Math.max(1, Number(getArg('--min-session', '1')) || 1);
const targetClassIds = getArg('--classes', 'LH007')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

if (env === 'prod' && !args.includes('--confirm-prod-approved')) {
  console.error('❌ SAFETY ABORT: Refusing to mutate PROD without --confirm-prod-approved flag.');
  process.exit(1);
}
if (!['dev', 'prod'].includes(env)) {
  console.error(`❌ Unknown --env=${env}. Expected dev or prod.`);
  process.exit(1);
}

const saPath =
  env === 'prod'
    ? path.resolve(PROJECT_ROOT, '../hosting-store/functions/lakeducation-prod-service-account.json')
    : path.resolve(PROJECT_ROOT, '../hosting-store/functions/lakeducation-dev-service-account.json');
const expectedProject = env === 'prod' ? 'lakeducation' : 'lakeducation-dev';

const sa = JSON.parse(fs.readFileSync(saPath, 'utf8'));
if (sa.project_id !== expectedProject) {
  throw new Error(`SAFETY ABORT: Expected ${expectedProject}, got ${sa.project_id}`);
}

const app = admin.initializeApp(
  { credential: admin.credential.cert(sa), projectId: expectedProject },
  `REPAIR_BG_20261209_01_${env.toUpperCase()}`
);
const db = getFirestore(app, 'lakeducationdb');
db.settings({ ignoreUndefinedProperties: true });

const toIso = (dStr) => {
  const s = String(dStr || '').trim();
  const mDmy = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (mDmy) return `${mDmy[3]}-${mDmy[2].padStart(2, '0')}-${mDmy[1].padStart(2, '0')}`;
  const mIso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (mIso) return `${mIso[1]}-${mIso[2].padStart(2, '0')}-${mIso[3].padStart(2, '0')}`;
  return s;
};

async function run() {
  console.log(`🔧 [BG-20261209-01] Environment: ${expectedProject} | dryRun=${dryRun} | classes=${targetClassIds.join(',')}`);

  const [qSnap, nSnap] = await Promise.all([
    db.collection('lesson_questions').get(),
    db.collection('lesson_student_notes').get(),
  ]);
  const allQuestions = qSnap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((q) => !q.isDeleted);
  const allNotes = nSnap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((n) => !n.isDeleted);

  const report = { repairedPlans: [], repairedLogs: [] };

  for (const classId of targetClassIds) {
    const clsRef = db.collection('classes').doc(classId);
    const clsSnap = await clsRef.get();
    if (!clsSnap.exists) {
      console.warn(`  ⚠️ Class ${classId} not found, skipping.`);
      continue;
    }
    const cls = { id: clsSnap.id, ...clsSnap.data() };
    const lessonPlans = { ...(cls.lessonPlans || {}) };
    const maxIdx = Math.max(
      Number(cls.totalSessions) || 12,
      ...Object.keys(lessonPlans).map(Number).filter(Boolean),
      24
    );
    const schedList = generateClassSessionDates(cls, maxIdx, false);

    let classPlansChanged = false;
    const repairedSubSessions = [];
    for (const [key, plan] of Object.entries(lessonPlans)) {
      if (!plan || plan.isManualDate) continue;
      const sIdx = Number(plan.sessionIndex || key);
      if (sIdx < minSession) continue;
      const matched = schedList.find((s) => Number(s.sessionIndex) === sIdx);
      if (!matched?.date) continue;
      if (toIso(plan.date) !== toIso(matched.date)) {
        report.repairedPlans.push({
          classId,
          sessionIndex: sIdx,
          oldDate: plan.date,
          newDate: matched.date,
        });
        const nextPlan = {
          ...plan,
          date: matched.date,
          isManualDate: false,
        };
        lessonPlans[key] = nextPlan;
        repairedSubSessions.push({ sIdx, nextPlan });
        classPlansChanged = true;
      } else {
        repairedSubSessions.push({ sIdx, nextPlan: plan, syncSubOnly: true });
      }
    }

    if (!dryRun) {
      if (classPlansChanged) {
        await clsRef.set({ lessonPlans }, { merge: true });
      }
      for (const item of repairedSubSessions) {
        const subRef = clsRef.collection('lesson_plans').doc(`SESSION_${item.sIdx}`);
        const subSnap = await subRef.get();
        if (subSnap.exists) {
          const subData = subSnap.data() || {};
          if (toIso(subData.date) !== toIso(item.nextPlan.date)) {
            await subRef.set({ date: item.nextPlan.date, isManualDate: false }, { merge: true });
          }
        }
      }
    }

    const updatedCls = { ...cls, lessonPlans };
    const logsSnap = await db
      .collection('lesson_reading_logs')
      .where('classId', '==', classId)
      .get();

    for (const logDoc of logsSnap.docs) {
      const log = { id: logDoc.id, ...logDoc.data() };
      const sIdx = Number(log.sessionIndex) || 1;
      if (sIdx < minSession) continue;
      const plan = lessonPlans[sIdx] || lessonPlans[String(sIdx)];
      if (!plan) continue;

      const trueStartMs = resolveLessonPlanSessionStartMs(updatedCls, plan, {
        explicitDateOnly: true,
      });
      const firstOpenedMs = Date.parse(log.firstOpenedAt || '');
      const totalSec =
        Number(log.totalActiveSeconds) ||
        (Number(log.preClassActiveSeconds) || 0) + (Number(log.postClassActiveSeconds) || 0);

      let nextPre = Number(log.preClassActiveSeconds) || 0;
      let nextPost = Number(log.postClassActiveSeconds) || 0;

      if (
        trueStartMs &&
        Number.isFinite(firstOpenedMs) &&
        firstOpenedMs > 0 &&
        firstOpenedMs <= trueStartMs &&
        nextPre === 0 &&
        nextPost > 0
      ) {
        nextPre = totalSec;
        nextPost = 0;
      }

      const realQaCount = allQuestions.filter(
        (q) =>
          String(q.classId) === classId &&
          Number(q.sessionIndex) === sIdx &&
          String(q.studentId) === String(log.studentId)
      ).length;
      const realNotesCount = allNotes.filter(
        (n) =>
          String(n.classId) === classId &&
          Number(n.sessionIndex) === sIdx &&
          String(n.studentId) === String(log.studentId)
      ).length;

      const nextQaCount = Math.max(Number(log.questionsCount) || 0, realQaCount);
      const nextNotesCount = Math.max(Number(log.notesCount) || 0, realNotesCount);

      const attachedMaterials = Array.isArray(plan.attachedMaterials) ? plan.attachedMaterials : [];
      const matSummary = summarizeMaterialsProgress(attachedMaterials, log.materialLogs || {});
      const minReq =
        Number(log.minRequiredSeconds) ||
        computeMinRequiredSeconds(Array.isArray(plan.objectives) ? plan.objectives.length : 0);

      const evalRes = evaluatePrepStatus({
        preClassActiveSeconds: nextPre,
        postClassActiveSeconds: nextPost,
        maxScrollPercent: Number(log.maxScrollPercent) || 0,
        minRequiredSeconds: minReq,
        materialsTotalCount: matSummary.materialsTotalCount,
        materialsCompletedCount: matSummary.materialsCompletedCount,
        materialActiveSeconds: matSummary.materialActiveSeconds,
        materialRatio: matSummary.materialRatio,
      });

      const changed =
        nextPre !== (Number(log.preClassActiveSeconds) || 0) ||
        nextPost !== (Number(log.postClassActiveSeconds) || 0) ||
        nextQaCount !== (Number(log.questionsCount) || 0) ||
        nextNotesCount !== (Number(log.notesCount) || 0) ||
        evalRes.prepStatus !== log.prepStatus ||
        evalRes.prepScore !== log.prepScore ||
        log.sessionDate !== plan.date ||
        log.sessionStartMs !== trueStartMs;

      if (changed) {
        report.repairedLogs.push({
          logId: log.id,
          studentId: log.studentId,
          sessionIndex: sIdx,
          firstOpenedAt: log.firstOpenedAt,
          oldStatus: `${log.prepStatus} (${log.prepScore}%)`,
          newStatus: `${evalRes.prepStatus} (${evalRes.prepScore}%)`,
          oldPrePost: `${log.preClassActiveSeconds || 0}s / ${log.postClassActiveSeconds || 0}s`,
          newPrePost: `${nextPre}s / ${nextPost}s`,
          questionsCount: nextQaCount,
          notesCount: nextNotesCount,
        });

        if (!dryRun) {
          await logDoc.ref.set(
            {
              sessionDate: plan.date,
              sessionStartMs: trueStartMs,
              preClassActiveSeconds: nextPre,
              postClassActiveSeconds: nextPost,
              totalActiveSeconds: nextPre + nextPost,
              materialsTotalCount: matSummary.materialsTotalCount,
              materialsCompletedCount: matSummary.materialsCompletedCount,
              materialActiveSeconds: matSummary.materialActiveSeconds,
              questionsCount: nextQaCount,
              notesCount: nextNotesCount,
              prepStatus: evalRes.prepStatus,
              prepScore: evalRes.prepScore,
              updatedAt: new Date().toISOString(),
            },
            { merge: true }
          );
        }
      }
    }
  }

  console.log(JSON.stringify(report, null, 2));
  await app.delete();
}

run().catch((err) => {
  console.error('❌ Repair failed:', err);
  process.exit(1);
});
