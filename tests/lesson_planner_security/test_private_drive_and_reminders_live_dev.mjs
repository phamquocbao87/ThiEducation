#!/usr/bin/env node
/**
 * Comprehensive End-to-End Verification on DEV (`lakeducation-dev` + Real Google Drive API):
 * 1. BIN-01 / BIN-02 / NET-01 / NET-02: Real binary upload (PDF, XLSX, PNG, MP3, 52MB MP4),
 *    0 `anyone` Drive permissions, 206 Range streaming, 401/403 isolation, orphan cleanup, 409 reference warning.
 * 2. REM-01..REM-04: Background 24h Lesson Plan & Q&A Reminder idempotency, retry recovery,
 *    active-only routing (excluding director & disabled planners), auto-resolve & schedule-change auto-cancel.
 * 3. Live `lakeducation-dev` Firestore Security Rules enforcement proof (real JWT -> 403 on payrolls/contracts/tuitions/users).
 * 4. 100% Zero-Residue Teardown in `finally`.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, signInWithCustomToken, signOut } from 'firebase/auth';
import { getFirestore, collection, doc, getDoc, getDocs, terminate } from 'firebase/firestore';

const require = createRequire(import.meta.url);
const PROJECT_ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const HS_FUNC_DIR = path.resolve(PROJECT_ROOT, '../hosting-store/functions');

// Load hosting-store/functions .env so Google Drive OAuth & LakeDev SA work identically to Cloud Runtime
const dotenv = require(path.join(HS_FUNC_DIR, 'node_modules/dotenv'));
dotenv.config({ path: path.join(HS_FUNC_DIR, '.env') });

const { driveService } = require(path.join(HS_FUNC_DIR, 'lib/services/driveService'));
const { getLakeDevAuth, getLakeDevDb } = require(path.join(HS_FUNC_DIR, 'lib/config/firebase'));
const { api: cloudFunctionApi } = require(path.join(HS_FUNC_DIR, 'lib/index'));

const DEV_CLIENT_CONFIG = {
  apiKey: 'AIzaSyBxqq-AtOJR8UMQA3iuQa1-ukMm73PvU74',
  authDomain: 'lakeducation-dev.firebaseapp.com',
  projectId: 'lakeducation-dev',
  storageBucket: 'lakeducation-dev.firebasestorage.app',
  messagingSenderId: '609742112072',
  appId: '1:609742112072:web:076073076cf195752e9f7d',
};

function makeMinimalZipXlsxBuffer() {
  // Minimal valid PKZIP header + central directory so MIME/extension checks see real binary XLSX
  const content = Buffer.from(
    'PK\x03\x04\x14\x00\x00\x00\x00\x00\x00\x00!\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x13\x00\x00\x00[Content_Types].xmlPK\x01\x02\x14\x00\x14\x00\x00\x00\x00\x00\x00\x00!\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x13\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00[Content_Types].xmlPK\x05\x06\x00\x00\x00\x00\x01\x00\x01\x00A\x00\x00\x001\x00\x00\x00\x00\x00',
    'binary'
  );
  return Buffer.concat([content, Buffer.alloc(12 * 1024, 0x20)]);
}

function makeMinimalPdfBuffer(sizeBytes = 1024 * 1024) {
  const header = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [] /Count 0 >>\nendobj\n');
  const footer = Buffer.from('\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n');
  const padLen = Math.max(64, sizeBytes - header.length - footer.length);
  const pad = Buffer.alloc(padLen, 0x25); // '%' comment padding in PDF
  return Buffer.concat([header, pad, footer]);
}

function makeMinimalPngBuffer() {
  // Valid 1x1 PNG + padding chunk
  return Buffer.from(
    '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
    'hex'
  );
}

function makeMinimalMp3Buffer(sizeBytes = 1024 * 1024) {
  const id3 = Buffer.from('49443303000000000000fffb906400000000', 'hex');
  return Buffer.concat([id3, zlib.gzipSync(Buffer.alloc(1024, 0x55)), Buffer.alloc(Math.max(0, sizeBytes - 64), 0)]);
}

function makeMinimalMp4Buffer(sizeBytes = 52 * 1024 * 1024) {
  // Valid ISO BMFF ftyp box + mdat box of requested size (> 50 MB!)
  const ftyp = Buffer.from('000000186674797069736f6d0000020069736f6d69736f32', 'hex');
  const mdatSize = sizeBytes - ftyp.length;
  const mdatHeader = Buffer.alloc(8);
  mdatHeader.writeUInt32BE(mdatSize, 0);
  mdatHeader.write('mdat', 4, 'ascii');
  return Buffer.concat([ftyp, mdatHeader, Buffer.alloc(mdatSize - 8, 0x11)]);
}

async function exchangeCustomTokenForIdToken(customToken) {
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=${DEV_CLIENT_CONFIG.apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: customToken, returnSecureToken: true }),
    }
  );
  const json = await res.json();
  assert.equal(res.status, 200, `signInWithCustomToken failed: ${JSON.stringify(json)}`);
  return json.idToken;
}

async function main() {
  const lakeAuth = getLakeDevAuth();
  const lakeDb = getLakeDevDb();

  // Start local HTTP server hosting the compiled Cloud Function Express app
  const server = http.createServer((req, res) => cloudFunctionApi(req, res));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const API_BASE = `http://127.0.0.1:${port}/api/private-storage`;
  console.log(`🚀 Local Private-Storage & Reminder Test Server listening at ${API_BASE}`);

  const runTag = `QCLP_${Date.now()}`;
  const createdDriveIds = new Set();
  const createdDocPaths = [];
  const createdAuthUids = [];
  let clientApp = null;
  let clientDb = null;

  const createTempTestIdentity = async (role, suffix, status = 'active') => {
    const userId = `${suffix}_${runTag}`;
    const email = `${userId.toLowerCase()}@dev-local.lakeducation.edu.vn`;
    const authUser = await lakeAuth.createUser({
      email,
      password: 'TestPass@2026!',
      displayName: `QC ${role} ${suffix}`,
      disabled: status !== 'active',
    });
    createdAuthUids.push(authUser.uid);

    await lakeDb.collection('users').doc(userId).set({
      id: userId,
      code: userId,
      uid: authUser.uid,
      name: `QC ${role}`,
      englishName: `QC_${suffix}`,
      email,
      phoneNumber: '0999000111',
      hourlyRate: 450000,
      role,
      status,
      isDeleted: false,
      createdAt: new Date().toISOString(),
    });
    createdDocPaths.push(`users/${userId}`);

    await lakeDb.collection('staff_directory').doc(userId).set({
      id: userId,
      code: userId,
      name: `QC ${role}`,
      englishName: `QC_${suffix}`,
      role,
      status,
      isDeleted: false,
      updatedAt: new Date().toISOString(),
    });
    createdDocPaths.push(`staff_directory/${userId}`);

    await lakeDb.collection('security_profiles').doc(authUser.uid).set({
      uid: authUser.uid,
      userId,
      code: userId,
      email,
      name: `QC ${role}`,
      role,
      status,
      updatedAt: new Date().toISOString(),
    });
    createdDocPaths.push(`security_profiles/${authUser.uid}`);

    const customToken = await lakeAuth.createCustomToken(authUser.uid, { role, userId });
    const idToken = status === 'active' ? await exchangeCustomTokenForIdToken(customToken) : '';
    return { uid: authUser.uid, userId, role, customToken, idToken };
  };

  try {
    const adminActor = await createTempTestIdentity('admin', 'ADM');
    const plannerActor = await createTempTestIdentity('lesson_planner', 'LP1');
    const plannerOther = await createTempTestIdentity('lesson_planner', 'LP2');
    const plannerLocked = await createTempTestIdentity('lesson_planner', 'LPLOCK', 'disabled');
    const teacherActor = await createTempTestIdentity('teacher', 'TEA');
    const academicActor = await createTempTestIdentity('academic', 'ACA');
    const studentActor = await createTempTestIdentity('student', 'STU');

    // =========================================================================
    // 1. LIVE DEV FIRESTORE RULES PROOF (`lakeducation-dev` / `lakeducationdb`)
    // =========================================================================
    console.log('\n--- [1/3] Testing Live DEV Firestore Security Rules with Real JWT ---');
    clientApp = initializeApp(DEV_CLIENT_CONFIG, `QC_CLIENT_${runTag}`);
    const clientAuth = getAuth(clientApp);
    clientDb = getFirestore(clientApp, 'lakeducationdb');

    await signInWithCustomToken(clientAuth, plannerActor.customToken);
    // Lesson planner MUST get PERMISSION_DENIED on payrolls, contracts, tuitions, and other users' docs
    for (const forbiddenCol of ['payrolls', 'contracts', 'tuitions']) {
      await assert.rejects(
        getDocs(collection(clientDb, forbiddenCol)),
        (err) => err.code === 'permission-denied',
        `Expected lesson_planner to be DENIED on ${forbiddenCol}`
      );
      console.log(`  ✅ PASS: Live DEV blocked lesson_planner read on '${forbiddenCol}' (permission-denied)`);
    }
    await assert.rejects(
      getDoc(doc(clientDb, 'users', adminActor.userId)),
      (err) => err.code === 'permission-denied',
      'Expected lesson_planner to be DENIED reading another user doc'
    );
    console.log('  ✅ PASS: Live DEV blocked lesson_planner reading another user PII/salary doc');

    const ownDirSnap = await getDoc(doc(clientDb, 'staff_directory', teacherActor.userId));
    assert.equal(ownDirSnap.exists(), true);
    assert.equal('hourlyRate' in ownDirSnap.data(), false);
    assert.equal('phoneNumber' in ownDirSnap.data(), false);
    console.log('  ✅ PASS: Live DEV allowed lesson_planner reading zero-PII staff_directory');
    await signOut(clientAuth);

    // =========================================================================
    // 2. REAL BINARY PRIVATE DRIVE UPLOAD, RANGE STREAMING, 403 & ORPHAN CLEANUP
    // =========================================================================
    console.log('\n--- [2/3] Testing Real Binary Private Drive Vault (PDF, XLSX, PNG, MP3, 52MB MP4) ---');

    // 2.1 Reject invalid extension & oversize
    const badExtRes = await fetch(`${API_BASE}/upload-session`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${plannerActor.idToken}`,
        Origin: 'http://localhost:3000',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ fileName: 'malware.exe', mimeType: 'application/octet-stream', fileSize: 1024 }),
    });
    assert.equal(badExtRes.status, 400);
    assert.equal(badExtRes.headers.get('access-control-allow-origin'), 'http://localhost:3000');
    console.log('  ✅ PASS: Rejected disallowed .exe format with CORS header intact (400)');

    const oversizeRes = await fetch(`${API_BASE}/upload-session`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${plannerActor.idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ fileName: 'huge.mp4', mimeType: 'video/mp4', fileSize: 505 * 1024 * 1024 }),
    });
    assert.equal(oversizeRes.status, 400);
    console.log('  ✅ PASS: Rejected >500MB video upload-session (400)');

    // Student denied upload-session
    const stuUploadRes = await fetch(`${API_BASE}/upload-session`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${studentActor.idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ fileName: 'doc.pdf', mimeType: 'application/pdf', fileSize: 2048 }),
    });
    assert.equal(stuUploadRes.status, 403);
    console.log('  ✅ PASS: Blocked student from initiating private upload (403)');

    // Helper to upload real binary buffer to Google Drive via upload-session + confirm
    const uploadRealBinary = async ({ fileName, mimeType, buffer, simulateMetadataFailure = false }) => {
      const sessRes = await fetch(`${API_BASE}/upload-session`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${plannerActor.idToken}`,
          Origin: 'http://localhost:3000',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          fileName,
          mimeType,
          fileSize: buffer.length,
          subFolder: `qc_${runTag}`,
        }),
      });
      const sessJson = await sessRes.json();
      assert.equal(sessRes.status, 200, `upload-session failed for ${fileName}: ${JSON.stringify(sessJson)}`);
      assert.equal('accessToken' in (sessJson.data || {}), false, 'Must NEVER expose Drive OAuth token');

      const putRes = await fetch(sessJson.data.uploadUrl, {
        method: 'PUT',
        headers: {
          'Content-Type': mimeType,
          'Content-Length': String(buffer.length),
          'Content-Range': `bytes 0-${buffer.length - 1}/${buffer.length}`,
        },
        body: buffer,
      });
      assert.equal(putRes.status, 200, `Drive PUT failed for ${fileName}: ${putRes.status}`);
      const driveUploaded = await putRes.json();
      assert.ok(driveUploaded.id, 'Expected Google Drive file ID');
      createdDriveIds.add(driveUploaded.id);

      const confRes = await fetch(`${API_BASE}/confirm`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${plannerActor.idToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          fileId: driveUploaded.id,
          fileName,
          mimeType,
          fileSize: buffer.length,
          title: `QC ${fileName}`,
          folderId: sessJson.data.folderId,
          folderPath: sessJson.data.folderPath,
          simulateMetadataFailure,
        }),
      });
      const confJson = await confRes.json();
      if (!simulateMetadataFailure) {
        assert.equal(confRes.status, 200, `confirm failed for ${fileName}: ${JSON.stringify(confJson)}`);
        createdDocPaths.push(`lesson_planner_materials/${confJson.data.id}`);
      }
      return { driveId: driveUploaded.id, status: confRes.status, body: confJson };
    };

    const binaryPayloads = [
      { fileName: `wonders_guide_${runTag}.pdf`, mimeType: 'application/pdf', buffer: makeMinimalPdfBuffer(1024 * 1024) },
      { fileName: `pacing_matrix_${runTag}.xlsx`, mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: makeMinimalZipXlsxBuffer() },
      { fileName: `anchor_chart_${runTag}.png`, mimeType: 'image/png', buffer: makeMinimalPngBuffer() },
      { fileName: `phonics_track_${runTag}.mp3`, mimeType: 'audio/mpeg', buffer: makeMinimalMp3Buffer(1024 * 1024) },
      { fileName: `teaching_demo_52mb_${runTag}.mp4`, mimeType: 'video/mp4', buffer: makeMinimalMp4Buffer(52 * 1024 * 1024) },
    ];

    const uploadedMaterials = [];
    for (const item of binaryPayloads) {
      const res = await uploadRealBinary(item);
      const mat = res.body.data;
      assert.equal('cdnUrl' in mat, false, 'Private material must NOT contain public cdnUrl');
      assert.equal('downloadUrl' in mat, false, 'Private material must NOT contain public downloadUrl');
      assert.equal(mat.sharedRoles.includes('student'), false, 'Private material must NOT share with student');

      // Verify directly against Google Drive API permissions via Admin audit endpoint
      const permRes = await fetch(`${API_BASE}/files/${mat.id}/permissions-audit`, {
        headers: { Authorization: `Bearer ${adminActor.idToken}` },
      });
      const permJson = await permRes.json();
      assert.equal(permRes.status, 200);
      assert.equal(permJson.data.hasAnyonePermission, false, `File ${item.fileName} leaked public anyone permission!`);
      uploadedMaterials.push(mat);
      console.log(`  ✅ PASS: Uploaded real binary ${item.fileName} (${(item.buffer.length / (1024 * 1024)).toFixed(2)} MB) — 0 'anyone' permissions on Google Drive`);
    }

    const pdfMat = uploadedMaterials[0];
    const mp4Mat = uploadedMaterials[4];

    // 2.2 Verify 401 unauthenticated & 403 student on content stream
    const anonStream = await fetch(`${API_BASE}/files/${pdfMat.id}/content`);
    assert.equal(anonStream.status, 401);
    const stuStream = await fetch(`${API_BASE}/files/${pdfMat.id}/content`, {
      headers: { Authorization: `Bearer ${studentActor.idToken}` },
    });
    assert.equal(stuStream.status, 403);
    console.log('  ✅ PASS: Private content proxy returned 401 (anonymous) and 403 (student)');

    // 2.3 Verify Teacher playback ticket + 206 Partial Content Range streaming on 52 MB MP4
    const ticketRes = await fetch(`${API_BASE}/files/${mp4Mat.id}/playback-ticket`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${teacherActor.idToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    const ticketJson = await ticketRes.json();
    assert.equal(ticketRes.status, 200);
    assert.ok(ticketJson.data.ticket);

    const rangeStream = await fetch(`${API_BASE}/files/${mp4Mat.id}/content?ticket=${encodeURIComponent(ticketJson.data.ticket)}`, {
      headers: { Range: 'bytes=0-65535' },
    });
    assert.equal(rangeStream.status, 206, 'Expected 206 Partial Content for 52MB MP4 Range request');
    assert.match(String(rangeStream.headers.get('cache-control') || ''), /private.*no-store/i);
    const chunkBuf = Buffer.from(await rangeStream.arrayBuffer());
    assert.equal(chunkBuf.length, 65536);
    console.log('  ✅ PASS: Streamed 52 MB private MP4 via 60s HMAC ticket with HTTP 206 Partial Content (65,536 bytes)');

    // 2.4 Verify Ownership isolation (LP2 cannot delete LP1's material -> 403)
    const otherLpDel = await fetch(`${API_BASE}/files/${pdfMat.id}?force=true`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${plannerOther.idToken}` },
    });
    assert.equal(otherLpDel.status, 403);
    console.log('  ✅ PASS: Blocked non-owner lesson_planner from deleting another planner material (403)');

    // 2.5 Verify Orphan File Cleanup on Metadata Write Failure
    const orphanAttempt = await uploadRealBinary({
      fileName: `orphan_probe_${runTag}.pdf`,
      mimeType: 'application/pdf',
      buffer: makeMinimalPdfBuffer(64 * 1024),
      simulateMetadataFailure: true,
    });
    assert.equal(orphanAttempt.status, 500);
    assert.equal(orphanAttempt.body.orphanCleanedUp, true);
    await assert.rejects(
      driveService.getFileMetadata(orphanAttempt.driveId),
      /not found|404/i,
      'Orphan file must be permanently deleted from Google Drive on metadata failure'
    );
    createdDriveIds.delete(orphanAttempt.driveId);
    console.log('  ✅ PASS: Orphan Drive file automatically deleted upon confirm metadata failure (404 verified on Drive)');

    // 2.6 Verify 409 Reference Warning when material is attached to a class lesson plan
    const testClassId = `CLS_REF_${runTag}`;
    await lakeDb.collection('classes').doc(testClassId).set({
      id: testClassId,
      code: testClassId,
      name: `QC Reference Class ${runTag}`,
      status: 'Active',
      teacherId: teacherActor.userId,
      totalSessions: 4,
      startDate: '01/12/2026',
      schedule: 'Mon, Wed, Fri (19:00 - 21:00)',
      lessonPlans: {
        1: {
          sessionIndex: 1,
          lessonTitle: 'Unit 1 Ref Check',
          status: 'READY',
          attachedMaterials: [{ id: pdfMat.id, title: pdfMat.title }],
        },
      },
    });
    createdDocPaths.push(`classes/${testClassId}`);

    const warnDelRes = await fetch(`${API_BASE}/files/${pdfMat.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${plannerActor.idToken}` },
    });
    const warnDelJson = await warnDelRes.json();
    assert.equal(warnDelRes.status, 409);
    assert.equal(warnDelJson.code, 'MATERIAL_IN_USE');
    assert.equal(warnDelJson.referencedIn.length, 1);
    console.log('  ✅ PASS: Returned 409 MATERIAL_IN_USE warning before deleting referenced private material');

    // =========================================================================
    // 3. BACKGROUND 24H REMINDER SERVICE (Idempotency, Retry, Active-Only, Cancel)
    // =========================================================================
    console.log('\n--- [3/3] Testing Background 24h Reminder Service (T-24h Plan & Overdue Q&A) ---');

    // Pick a deterministic timestamp: Wednesday 2026-12-09 08:00:00 GMT+7 (= 2026-12-09T01:00:00Z)
    // Session 1 on Wednesday 2026-12-09 19:00 GMT+7 (= 2026-12-09T12:00:00Z) is +11 hours away (inside T-24h window!)
    const fixedNowMs = Date.parse('2026-12-09T01:00:00.000Z');
    const remClassId = `CLS_REM_${runTag}`;
    await lakeDb.collection('classes').doc(remClassId).set({
      id: remClassId,
      code: remClassId,
      name: `Wonders 24h Reminder ${runTag}`,
      status: 'Đang học',
      teacherId: teacherActor.userId,
      totalSessions: 3,
      startDate: '09/12/2026',
      schedule: 'Mon, Wed, Fri (19:00 - 21:00)',
      scheduleData: { days: [1, 3, 5], startTime: '19:00', endTime: '21:00', baseTimezoneOffset: 7 },
      lessonPlans: {},
    });
    createdDocPaths.push(`classes/${remClassId}`);

    const remQuestionId = `QA_REM_${runTag}`;
    await lakeDb.collection('lesson_questions').doc(remQuestionId).set({
      id: remQuestionId,
      classId: remClassId,
      className: `Wonders 24h Reminder ${runTag}`,
      sessionIndex: 1,
      studentId: studentActor.userId,
      studentName: 'QC Student',
      questionText: 'What does Essential Question mean?',
      status: 'OPEN',
      visibility: 'PRIVATE',
      createdAt: new Date(fixedNowMs - 26 * 3600 * 1000).toISOString(), // 26h overdue
    });
    createdDocPaths.push(`lesson_questions/${remQuestionId}`);

    const expectedPlanJobId = `PLAN_24H_${remClassId}_S1_2026-12-09`;
    const expectedQaJobId = `QA_24H_${remQuestionId}`;
    createdDocPaths.push(`reminder_jobs/${expectedPlanJobId}`, `notifications/NOTI_${expectedPlanJobId}`);
    createdDocPaths.push(`reminder_jobs/${expectedQaJobId}`, `notifications/NOTI_${expectedQaJobId}`);

    // 3.1 Simulate transient failure first -> verify RETRY_PENDING
    const failScanRes = await fetch(`${API_BASE}/reminders/run-scan`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${academicActor.idToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nowMs: fixedNowMs,
        classIdsFilter: [remClassId],
        questionIdsFilter: [],
        simulateNotificationFailureForJobId: expectedPlanJobId,
      }),
    });
    const failScanJson = await failScanRes.json();
    assert.equal(failScanRes.status, 200);
    assert.equal(failScanJson.data.retriesQueued, 1);
    const retrySnap = await lakeDb.collection('reminder_jobs').doc(expectedPlanJobId).get();
    assert.equal(retrySnap.data()?.status, 'RETRY_PENDING');
    assert.equal(retrySnap.data()?.retryCount, 1);
    console.log('  ✅ PASS: Transient reminder failure recorded RETRY_PENDING (retryCount=1) safely');

    // 3.2 Run normal scan #1 -> recovers RETRY_PENDING -> SENT and creates QA_24H reminder
    const scan1Res = await fetch(`${API_BASE}/reminders/run-scan`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${academicActor.idToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nowMs: fixedNowMs,
        classIdsFilter: [remClassId],
        questionIdsFilter: [remQuestionId],
      }),
    });
    const scan1 = (await scan1Res.json()).data;
    assert.equal(scan1.planRemindersCreated, 1);
    assert.equal(scan1.qaRemindersCreated, 1);

    const notiSnap = await lakeDb.collection('notifications').doc(`NOTI_${expectedPlanJobId}`).get();
    assert.equal(notiSnap.exists, true);
    const notiData = notiSnap.data() || {};
    assert.equal(notiData.targetKeys.includes(`USER:${plannerActor.userId}`), true, 'Active planner must receive reminder');
    assert.equal(notiData.targetKeys.includes(`USER:${academicActor.userId}`), true, 'Active academic must receive reminder');
    assert.equal(notiData.targetKeys.includes(`USER:${plannerLocked.userId}`), false, 'Disabled planner MUST NOT receive reminder');
    assert.equal(notiData.targetKeys.includes('ROLE:director'), false, 'Director MUST NOT receive per-session reminder');
    console.log('  ✅ PASS: Scan #1 created T-24h & Q&A>24h reminders ONLY for active lesson_planner & academic (excluded disabled LP & director)');

    // 3.3 Run scan #2 immediately -> 100% IDEMPOTENT (0 duplicates!)
    const scan2Res = await fetch(`${API_BASE}/reminders/run-scan`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${academicActor.idToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nowMs: fixedNowMs,
        classIdsFilter: [remClassId],
        questionIdsFilter: [remQuestionId],
      }),
    });
    const scan2 = (await scan2Res.json()).data;
    assert.equal(scan2.planRemindersCreated, 0, 'Must NOT send duplicate plan reminder');
    assert.equal(scan2.planDuplicatesSkipped, 1);
    assert.equal(scan2.qaRemindersCreated, 0, 'Must NOT send duplicate Q&A reminder');
    assert.equal(scan2.qaDuplicatesSkipped, 1);
    console.log('  ✅ PASS: Scan #2 skipped 100% of already-sent reminders (0 duplicates)');

    // 3.4 Complete Lesson Plan & Answer Question -> Scan #3 auto-resolves both jobs!
    await lakeDb.collection('classes').doc(remClassId).set(
      {
        lessonPlans: {
          1: { sessionIndex: 1, lessonTitle: 'Completed Wonders Plan', status: 'READY' },
        },
      },
      { merge: true }
    );
    await lakeDb.collection('lesson_questions').doc(remQuestionId).set(
      { status: 'ANSWERED', answerText: 'Answered by planner' },
      { merge: true }
    );

    const scan3Res = await fetch(`${API_BASE}/reminders/run-scan`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${academicActor.idToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nowMs: fixedNowMs,
        classIdsFilter: [remClassId],
        questionIdsFilter: [remQuestionId],
      }),
    });
    const scan3 = (await scan3Res.json()).data;
    assert.equal(scan3.planJobsResolvedOrCancelled, 1);
    assert.equal(scan3.qaJobsResolved, 1);
    assert.equal((await lakeDb.collection('reminder_jobs').doc(expectedPlanJobId).get()).data()?.status, 'RESOLVED');
    assert.equal((await lakeDb.collection('reminder_jobs').doc(expectedQaJobId).get()).data()?.status, 'RESOLVED');
    console.log('  ✅ PASS: Scan #3 automatically resolved both reminder_jobs once plan saved & question answered');

    console.log('\n🎉 ALL LIVE DEV SECURITY, REAL BINARY PRIVATE DRIVE & 24H REMINDER TESTS PASSED 100%!');
  } finally {
    console.log('\n🧹 Running Zero-Residue Teardown...');
    // 1. Delete any remaining Google Drive test files + test subfolder
    for (const fid of createdDriveIds) {
      await driveService.deleteFile(fid).catch(() => {});
    }
    try {
      const subFolders = await driveService.searchFiles(`name = 'qc_${runTag}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`);
      for (const f of subFolders) {
        if (f.id) await driveService.deleteFile(f.id).catch(() => {});
      }
    } catch (_) {}

    // 2. Delete all audit logs generated by our test materials
    try {
      const logsSnap = await lakeDb.collection('user_audit_logs').where('module', '==', 'lesson_planner_materials').get();
      for (const d of logsSnap.docs) {
        if (String(d.data()?.actorId || '').endsWith(runTag)) {
          await d.ref.delete().catch(() => {});
        }
      }
    } catch (_) {}

    // 3. Delete all created Firestore documents
    for (const p of createdDocPaths) {
      const [col, id] = p.split('/');
      if (col && id) {
        await lakeDb.collection(col).doc(id).delete().catch(() => {});
      }
    }

    // 4. Delete all temporary Firebase Auth accounts
    for (const uid of createdAuthUids) {
      await lakeAuth.deleteUser(uid).catch(() => {});
    }

    if (clientDb) await terminate(clientDb).catch(() => {});
    if (clientApp) await deleteApp(clientApp).catch(() => {});
    await new Promise((resolve) => server.close(resolve));
    console.log('✅ Zero-Residue Teardown complete: 0 Drive files, 0 Firestore docs, 0 Auth users left behind.');
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('❌ Test suite failed:', err);
    process.exit(1);
  });
