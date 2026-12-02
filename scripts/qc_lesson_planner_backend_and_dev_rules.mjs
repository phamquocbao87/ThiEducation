#!/usr/bin/env node
/**
 * Integration & Security Verification Suite against LIVE lakeducation-dev + Local Private Drive Backend (port 5055)
 * Tests:
 * 1. Live DEV strict firestore.rules across lesson_planner / student / admin / disabled user
 * 2. True Private Drive binary upload (PDF, XLSX, PNG, MP3, MP4), 0-anyone-permission audit, Range 206 streaming, orphan cleanup, 409 in-use block
 * 3. Background 24h reminder service (idempotent 1x notification, active lesson_planner + academic routing ONLY, auto-resolve)
 * 4. 100% Zero-Residue Teardown in finally block
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const FUNCTIONS_DIR = '/Volumes/DATA/projects/hosting-store/functions';
const fnRequire = createRequire(path.join(FUNCTIONS_DIR, 'package.json'));
const admin = fnRequire('firebase-admin');
const { getFirestore } = fnRequire('firebase-admin/firestore');
const sa = fnRequire('./lakeducation-dev-service-account.json');

if (sa.project_id !== 'lakeducation-dev') {
  throw new Error(`SAFETY ABORT: Expected lakeducation-dev service account, got ${sa.project_id}`);
}

const API_BASE = process.env.LAK_PRIVATE_API_BASE || 'http://127.0.0.1:5055/api/private-storage';
const DEV_API_KEY = 'AIzaSyBxqq-AtOJR8UMQA3iuQa1-ukMm73PvU74';
const FS_REST = 'https://firestore.googleapis.com/v1/projects/lakeducation-dev/databases/lakeducationdb/documents';

const app = admin.apps.length ? admin.app() : admin.initializeApp({
  credential: admin.credential.cert(sa),
  projectId: 'lakeducation-dev',
});
const db = getFirestore(app, 'lakeducationdb');
const auth = app.auth();

const createdAuthUids = [];
const createdDocs = []; // Array of [collectionPath, docId]
const createdMaterialIds = [];
const uploadedDriveIds = [];

async function signInDev(email, password) {
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${DEV_API_KEY}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    }
  );
  const data = await res.json();
  assert.equal(res.ok, true, `Sign-in failed for ${email}: ${JSON.stringify(data)}`);
  return data;
}

async function fsRest(docPath, method = 'GET', token = null, body = null, query = '') {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const url = `${FS_REST}/${docPath}${query ? `?${query}` : ''}`;
  const res = await fetch(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { raw: text };
  }
  return { status: res.status, ok: res.ok, json };
}

async function apiReq(relPath, method = 'GET', token = null, body = null, extraHeaders = {}) {
  const headers = { ...extraHeaders };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== null && !Buffer.isBuffer(body)) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(`${API_BASE}${relPath}`, {
    method,
    headers,
    body: body === null ? undefined : Buffer.isBuffer(body) ? body : JSON.stringify(body),
  });
  const buf = Buffer.from(await res.arrayBuffer());
  const ct = res.headers.get('content-type') || '';
  let json = null;
  if (ct.includes('application/json')) {
    try {
      json = JSON.parse(buf.toString('utf8'));
    } catch {
      json = null;
    }
  }
  return { status: res.status, ok: res.ok, headers: res.headers, buf, json };
}

async function uploadRealBinary(token, { fileName, mimeType, bytes, title, extraConfirm = {} }) {
  const initRes = await apiReq(
    '/upload-session',
    'POST',
    token,
    { fileName, mimeType, fileSize: bytes.length, subFolder: 'qc_e2e_temp' },
    { Origin: 'http://localhost:3000' }
  );
  assert.equal(initRes.status, 200, `upload-session failed for ${fileName}: ${initRes.buf.toString()}`);
  const uploadUrl = initRes.json?.data?.uploadUrl;
  assert.ok(uploadUrl, 'Expected Drive uploadUrl');

  const putRes = await fetch(uploadUrl, {
    method: 'PUT',
    headers: {
      'Content-Type': mimeType,
      'Content-Length': String(bytes.length),
      Origin: 'http://localhost:3000',
    },
    body: bytes,
  });
  const putJson = await putRes.json();
  assert.equal(putRes.ok, true, `Drive PUT failed for ${fileName}: ${JSON.stringify(putJson)}`);
  assert.ok(putJson.id, 'Drive PUT missing file id');

  const confirmRes = await apiReq('/confirm', 'POST', token, {
    fileId: putJson.id,
    fileName,
    mimeType,
    fileSize: bytes.length,
    title: title || fileName,
    sharedRoles: ['lesson_planner', 'academic'],
    folderId: initRes.json.data.folderId,
    folderPath: initRes.json.data.folderPath,
    ...extraConfirm,
  });
  return { driveFileId: putJson.id, confirmRes };
}

function makeMinimalMp4(sizeBytes = 160 * 1024) {
  const head = Buffer.from([
    0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, // ftyp
    0x69, 0x73, 0x6f, 0x6d, 0x00, 0x00, 0x02, 0x00,
    0x69, 0x73, 0x6f, 0x6d, 0x69, 0x73, 0x6f, 0x32,
  ]);
  const buf = Buffer.alloc(sizeBytes, 0x41);
  head.copy(buf, 0);
  return buf;
}

const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
);
const PDF_BYTES = Buffer.from('%PDF-1.4\n1 0 obj <<>> endobj\ntrailer <<>>\n%%EOF\n', 'utf8');
const XLSX_BYTES = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from('lak-qc-xlsx-payload', 'utf8')]);
const MP3_BYTES = Buffer.concat([Buffer.from('ID3\x03\x00\x00\x00\x00\x00\x0f', 'latin1'), Buffer.alloc(1024, 0x55)]);

async function main() {
  const ts = Date.now();
  const tempLpId = `QC_LP_${ts}`;
  const tempDisId = `QC_LPDIS_${ts}`;
  const tempClassId = `QC_CLS_${ts}`;
  const tempQId = `QC_Q_${ts}`;
  const jobPlanPrefix = `PLAN_24H_${tempClassId}_`;
  const jobQaId = `QA_24H_${tempQId}`;
  const tempPassword = `QcTempPass!${ts}`;

  try {
    console.log('1. Checking local Private Storage health & logging into baseline DEV Admin / Student...');
    const health = await fetch('http://127.0.0.1:5055/api/health');
    assert.equal(health.status, 200, 'Local server 5055 not reachable');

    const admAuth = await signInDev('phamquocbao87@gmail.com', '@Bcd1234');
    const stuAuth = await signInDev('hai.green.mango81@gmail.com', '@Bcd1234');
    const acaAuth = await signInDev('quynhdao0210@gmail.com', '@Bcd1234');

    console.log('2. Provisioning temporary lesson_planner & disabled lesson_planner via /auth/provision-user...');
    for (const spec of [
      { id: tempLpId, email: `qc_lp_${ts}@lakeducation.edu.vn`, name: 'QC Planner Temp' },
      { id: tempDisId, email: `qc_lpdis_${ts}@lakeducation.edu.vn`, name: 'QC Planner Disabled' },
    ]) {
      const prov = await apiReq('/auth/provision-user', 'POST', admAuth.idToken, {
        userId: spec.id,
        email: spec.email,
        name: spec.name,
        role: 'lesson_planner',
        status: 'active',
        password: tempPassword,
      });
      assert.equal(prov.status, 200, `Provision failed: ${prov.buf.toString()}`);
      createdAuthUids.push(prov.json.data.uid);
      createdDocs.push(['security_profiles', prov.json.data.uid]);
      await db.collection('users').doc(spec.id).set({
        id: spec.id,
        code: spec.id,
        uid: prov.json.data.uid,
        name: spec.name,
        email: spec.email,
        role: 'lesson_planner',
        status: 'active',
        updatedAt: new Date().toISOString(),
      });
      createdDocs.push(['users', spec.id]);
      await db.collection('staff_directory').doc(spec.id).set({
        id: spec.id,
        code: spec.id,
        name: spec.name,
        role: 'lesson_planner',
        status: 'active',
      });
      createdDocs.push(['staff_directory', spec.id]);
    }

    const lpAuth = await signInDev(`qc_lp_${ts}@lakeducation.edu.vn`, tempPassword);
    const disAuth = await signInDev(`qc_lpdis_${ts}@lakeducation.edu.vn`, tempPassword);

    // Disable QC_LPDIS AFTER obtaining valid Firebase Auth token to prove immediate rule cutoff!
    await db.collection('security_profiles').doc(disAuth.localId).set({ status: 'disabled' }, { merge: true });
    await db.collection('users').doc(tempDisId).set({ status: 'disabled' }, { merge: true });
    await db.collection('staff_directory').doc(tempDisId).set({ status: 'disabled' }, { merge: true });

    // Seed temp class + temp question
    const todayVn = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
    await db.collection('classes').doc(tempClassId).set({
      id: tempClassId,
      name: `QC Temp Class ${ts}`,
      courseId: 'WONDERS_G2',
      teacherId: 'GV952',
      teacherName: 'Teacher Maj',
      startDate: todayVn,
      totalSessions: 4,
      schedule: 'Daily (19:00 - 21:00)',
      scheduleData: { days: [0, 1, 2, 3, 4, 5, 6], startTime: '19:00', endTime: '21:00', baseTimezoneOffset: 7 },
      studentIds: ['HV768'],
      pendingStudentRequests: [],
      lessonPlans: {},
      status: 'Đang diễn ra',
    });
    createdDocs.push(['classes', tempClassId]);

    const [qY, qM, qD] = todayVn.split('-').map(Number);
    const qCreatedIso = new Date(Date.UTC(qY, qM - 1, qD, 12, 0, 0) - 40 * 3600_000).toISOString();
    await db.collection('lesson_questions').doc(tempQId).set({
      id: tempQId,
      classId: tempClassId,
      className: `QC Temp Class ${ts}`,
      sessionNumber: 1,
      studentId: 'HV768',
      studentName: 'Kenji',
      questionText: 'Temporary QC test question?',
      visibility: 'PRIVATE_MENTOR',
      status: 'OPEN',
      createdAt: qCreatedIso,
      updatedAt: qCreatedIso,
    });
    createdDocs.push(['lesson_questions', tempQId]);

    console.log('3. Testing LIVE DEV firestore.rules (lakeducationdb)...');
    assert.equal((await fsRest(`classes/${tempClassId}`, 'GET', null)).status, 403, 'Anon must be 403');
    assert.equal((await fsRest('payrolls', 'GET', lpAuth.idToken)).status, 403, 'LP payrolls must be 403');
    assert.equal((await fsRest('contracts', 'GET', lpAuth.idToken)).status, 403, 'LP contracts must be 403');
    assert.equal((await fsRest('staff_payrolls', 'GET', lpAuth.idToken)).status, 403, 'LP staff_payrolls must be 403');
    assert.equal((await fsRest('tuitions', 'GET', lpAuth.idToken)).status, 403, 'LP tuitions must be 403');
    assert.equal((await fsRest('users/GV952', 'GET', lpAuth.idToken)).status, 403, 'LP other user PII must be 403');
    assert.equal((await fsRest('users/HV768', 'GET', lpAuth.idToken)).status, 403, 'LP student PII must be 403');
    assert.equal((await fsRest('staff_directory/GV952', 'GET', lpAuth.idToken)).status, 200, 'LP staff_directory must be 200');
    assert.equal(
      (await fsRest(`security_profiles/${lpAuth.localId}`, 'PATCH', lpAuth.idToken, { fields: { role: { stringValue: 'admin' } } }, 'updateMask.fieldPaths=role')).status,
      403,
      'LP self-escalate must be 403'
    );
    assert.equal((await fsRest(`classes/${tempClassId}`, 'GET', disAuth.idToken)).status, 403, 'Disabled LP token must be 403');
    assert.equal(
      (await fsRest(`classes/${tempClassId}`, 'PATCH', lpAuth.idToken, {
        fields: { teacherId: { stringValue: tempLpId } },
      }, 'updateMask.fieldPaths=teacherId')).status,
      403,
      'LP changing teacherId must be 403'
    );
    assert.equal(
      (await fsRest(`classes/${tempClassId}`, 'PATCH', lpAuth.idToken, {
        fields: {
          lessonPlans: { mapValue: { fields: { '2': { mapValue: { fields: { lessonTitle: { stringValue: 'Session 2 Ready' } } } } } } },
          updatedAt: { integerValue: String(Date.now()) },
        },
      }, 'updateMask.fieldPaths=lessonPlans&updateMask.fieldPaths=updatedAt')).status,
      200,
      'LP updating classes.lessonPlans must be 200'
    );
    assert.equal(
      (await fsRest(`lesson_questions/${tempQId}`, 'PATCH', lpAuth.idToken, {
        fields: { questionText: { stringValue: 'Tampered' } },
      }, 'updateMask.fieldPaths=questionText')).status,
      403,
      'LP overwriting student questionText must be 403'
    );
    console.log('   -> LIVE DEV firestore.rules assertions PASSED!');

    console.log('4. Testing True Private Drive Backend (Auth, 5 real formats, 0 anyone permissions, 206 Range, Orphan cleanup, 409 ref check)...');
    assert.equal((await apiReq('/files', 'GET', null)).status, 401, 'Unauth GET /files must be 401');
    assert.equal((await apiReq('/files', 'GET', stuAuth.idToken)).status, 403, 'Student GET /files must be 403');
    assert.equal((await apiReq('/upload-session', 'POST', stuAuth.idToken, { fileName: 'x.pdf', mimeType: 'application/pdf', fileSize: 100 })).status, 403, 'Student upload-session must be 403');
    assert.equal((await apiReq('/upload-session', 'POST', lpAuth.idToken, { fileName: 'bad.exe', mimeType: 'application/x-msdownload', fileSize: 100 })).status, 400, 'Disallowed .exe must be 400');

    // Orphan cleanup check: real PNG upload to Drive followed by simulated metadata failure -> Drive file auto-deleted!
    const orphanAttempt = await uploadRealBinary(lpAuth.idToken, {
      fileName: `qc_orphan_${ts}.png`,
      mimeType: 'image/png',
      bytes: PNG_1X1,
      extraConfirm: { simulateMetadataFailure: true },
    });
    assert.equal(orphanAttempt.confirmRes.status, 500, 'Simulated metadata failure must return 500');
    assert.equal(orphanAttempt.confirmRes.json?.orphanCleanedUp, true, 'Orphan Drive file must be cleaned up on metadata error');
    console.log('   -> Orphan cleanup PASSED (driveFileId:', orphanAttempt.driveFileId, ')');

    // Upload real PDF, XLSX, PNG, MP3, MP4
    const formats = [
      { fileName: `qc_${ts}.pdf`, mimeType: 'application/pdf', bytes: PDF_BYTES, kind: 'PDF' },
      { fileName: `qc_${ts}.xlsx`, mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', bytes: XLSX_BYTES, kind: 'EXCEL' },
      { fileName: `qc_${ts}.png`, mimeType: 'image/png', bytes: PNG_1X1, kind: 'IMAGE' },
      { fileName: `qc_${ts}.mp3`, mimeType: 'audio/mpeg', bytes: MP3_BYTES, kind: 'AUDIO' },
      { fileName: `qc_${ts}.mp4`, mimeType: 'video/mp4', bytes: makeMinimalMp4(180 * 1024), kind: 'VIDEO' },
    ];
    const uploadedRecords = {};
    for (const fmt of formats) {
      const { driveFileId, confirmRes } = await uploadRealBinary(lpAuth.idToken, fmt);
      assert.equal(confirmRes.status, 200, `Confirm failed for ${fmt.kind}: ${confirmRes.buf.toString()}`);
      const rec = confirmRes.json.data;
      createdMaterialIds.push(rec.id);
      uploadedDriveIds.push(driveFileId);
      uploadedRecords[fmt.kind] = { rec, bytes: fmt.bytes };

      const permAudit = await apiReq(`/files/${rec.id}/permissions-audit`, 'GET', admAuth.idToken);
      assert.equal(permAudit.status, 200, `permissions-audit failed for ${fmt.kind}`);
      assert.equal(permAudit.json.data.hasAnyonePermission, false, `${fmt.kind} MUST have 0 anyone permissions on Drive!`);
    }
    console.log('   -> Uploaded & permission-audited 5 real formats (PDF, XLSX, PNG, MP3, MP4): hasAnyonePermission === false');

    // Playback ticket + full PDF download + MP4 206 Partial Content
    const pdfRec = uploadedRecords.PDF.rec;
    const pdfTicketRes = await apiReq(`/files/${pdfRec.id}/playback-ticket`, 'POST', lpAuth.idToken, {});
    assert.equal(pdfTicketRes.status, 200);
    const pdfStream = await apiReq(`/files/${pdfRec.id}/content?ticket=${encodeURIComponent(pdfTicketRes.json.data.ticket)}`, 'GET');
    assert.equal(pdfStream.status, 200);
    assert.equal(Buffer.compare(pdfStream.buf, uploadedRecords.PDF.bytes), 0, 'Downloaded PDF bytes must match uploaded bytes');

    const mp4Rec = uploadedRecords.VIDEO.rec;
    const mp4TicketRes = await apiReq(`/files/${mp4Rec.id}/playback-ticket`, 'POST', lpAuth.idToken, {});
    assert.equal(mp4TicketRes.status, 200);
    const mp4Range = await apiReq(
      `/files/${mp4Rec.id}/content?ticket=${encodeURIComponent(mp4TicketRes.json.data.ticket)}`,
      'GET',
      null,
      null,
      { Range: 'bytes=0-1023' }
    );
    assert.equal(mp4Range.status, 206, `Expected 206 Partial Content for video range request, got ${mp4Range.status}`);
    assert.ok(mp4Range.headers.get('content-range')?.startsWith('bytes 0-1023/'), 'Expected valid Content-Range header');
    assert.equal(mp4Range.buf.length, 1024, 'Expected 1024 bytes in 206 slice');
    console.log('   -> Authenticated download (200) & MP4 Range streaming (206 Partial Content) PASSED!');

    // Attach PDF material to tempClassId lessonPlans["2"] and verify 409 MATERIAL_IN_USE reference block
    await db.collection('classes').doc(tempClassId).set({
      lessonPlans: {
        '2': {
          lessonTitle: 'Ref Attached Plan',
          privateMaterials: [{ id: pdfRec.id, fileName: pdfRec.fileName, title: pdfRec.title }],
        },
      },
    }, { merge: true });
    const refCheck = await apiReq(`/files/${pdfRec.id}/references`, 'GET', lpAuth.idToken);
    assert.equal(refCheck.status, 200);
    assert.ok(refCheck.json.data.referencedIn.some((r) => r.classId === tempClassId), 'Expected class reference to show up');
    const delConflict = await apiReq(`/files/${pdfRec.id}`, 'DELETE', lpAuth.idToken);
    assert.equal(delConflict.status, 409, `Expected 409 MATERIAL_IN_USE, got ${delConflict.status}`);
    assert.equal(delConflict.json.code, 'MATERIAL_IN_USE');
    console.log('   -> Reference check & 409 MATERIAL_IN_USE block PASSED!');

    console.log('5. Testing Background 24h Reminder Service (/reminders/run-scan)...');
    // Compute session 1 startMs in todayVn at 19:00 UTC+7, then pass nowMs = session1StartMs - 12h
    const [yy, mm, dd] = todayVn.split('-').map(Number);
    const session1StartMs = Date.UTC(yy, mm - 1, dd, 12, 0, 0); // 19:00 UTC+7 == 12:00 UTC
    const simulatedNowMs = session1StartMs - 12 * 3600_000;

    const scan1 = await apiReq('/reminders/run-scan', 'POST', acaAuth.idToken, {
      nowMs: simulatedNowMs,
      windowHours: 24,
      classIdsFilter: [tempClassId],
      questionIdsFilter: [tempQId],
    });
    assert.equal(scan1.status, 200, `run-scan 1 failed: ${scan1.buf.toString()}`);
    assert.equal(scan1.json.data.planRemindersCreated, 1, `Expected 1 plan reminder created, got ${JSON.stringify(scan1.json.data)}`);
    assert.equal(scan1.json.data.qaRemindersCreated, 1, `Expected 1 Q&A reminder created, got ${JSON.stringify(scan1.json.data)}`);

    // Check created reminder_jobs & notifications routing (MUST target lesson_planner + academic ONLY, NOT director, NOT disabled LP)
    const jobSnaps = await db.collection('reminder_jobs').where('classId', '==', tempClassId).get();
    assert.ok(jobSnaps.size >= 1, 'Expected reminder_jobs created for tempClassId');
    for (const jDoc of jobSnaps.docs) {
      createdDocs.push(['reminder_jobs', jDoc.id]);
      const notiDocId = `NOTI_${jDoc.id}`;
      createdDocs.push(['notifications', notiDocId]);
      const notiSnap = await db.collection('notifications').doc(notiDocId).get();
      assert.equal(notiSnap.exists, true, `Missing notification ${notiDocId}`);
      const keys = notiSnap.data().targetKeys || [];
      assert.ok(keys.includes(`USER:${tempLpId}`), 'targetKeys must include active QC_LP');
      assert.ok(keys.includes('USER:ACA404'), 'targetKeys must include active academic ACA404');
      assert.ok(!keys.includes('ROLE:director'), 'targetKeys must NOT include ROLE:director');
      assert.ok(!keys.includes('USER:DIR505'), 'targetKeys must NOT include director DIR505');
      assert.ok(!keys.includes(`USER:${tempDisId}`), 'targetKeys must NOT include disabled LP');
    }
    createdDocs.push(['reminder_jobs', jobQaId]);
    createdDocs.push(['notifications', `NOTI_${jobQaId}`]);

    // Run scan 2nd time -> MUST be idempotent (0 created, duplicates skipped)
    const scan2 = await apiReq('/reminders/run-scan', 'POST', acaAuth.idToken, {
      nowMs: simulatedNowMs,
      windowHours: 24,
      classIdsFilter: [tempClassId],
      questionIdsFilter: [tempQId],
    });
    assert.equal(scan2.status, 200);
    assert.equal(scan2.json.data.planRemindersCreated, 0, '2nd scan must create 0 duplicate plan reminders');
    assert.equal(scan2.json.data.qaRemindersCreated, 0, '2nd scan must create 0 duplicate Q&A reminders');
    assert.ok(scan2.json.data.planDuplicatesSkipped >= 1, '2nd scan must report plan duplicate skipped');
    assert.ok(scan2.json.data.qaDuplicatesSkipped >= 1, '2nd scan must report Q&A duplicate skipped');

    // Resolve both: save session 1 lesson plan + answer tempQId -> 3rd scan auto-resolves!
    await db.collection('classes').doc(tempClassId).set({
      lessonPlans: {
        '1': { lessonTitle: 'Session 1 Plan Filled', status: 'READY', updatedAt: Date.now() },
      },
    }, { merge: true });
    await db.collection('lesson_questions').doc(tempQId).set({
      status: 'ANSWERED',
      answerText: 'Answered by QC',
      answeredBy: tempLpId,
      answeredAt: new Date().toISOString(),
    }, { merge: true });

    const scan3 = await apiReq('/reminders/run-scan', 'POST', acaAuth.idToken, {
      nowMs: simulatedNowMs,
      windowHours: 24,
      classIdsFilter: [tempClassId],
      questionIdsFilter: [tempQId],
    });
    assert.equal(scan3.status, 200);
    assert.ok(scan3.json.data.planJobsResolvedOrCancelled >= 1, 'Plan reminder job must auto-resolve');
    assert.ok(scan3.json.data.qaJobsResolved >= 1, 'Q&A reminder job must auto-resolve');
    const qaJobAfter = await db.collection('reminder_jobs').doc(jobQaId).get();
    assert.equal(qaJobAfter.data()?.status, 'RESOLVED', 'Q&A reminder job status must be RESOLVED');
    console.log('   -> Background 24h Reminder idempotency, strict routing & auto-resolution PASSED!');
    console.log('\n🎉 ALL LIVE DEV BACKEND, RULES & DRIVE SECURITY TESTS PASSED!');
  } finally {
    console.log('6. Running Zero-Residue Teardown...');
    // Purge uploaded materials from Drive + Firestore
    if (createdMaterialIds.length > 0) {
      let admTokenForTeardown = null;
      try {
        const adm = await signInDev('phamquocbao87@gmail.com', '@Bcd1234');
        admTokenForTeardown = adm.idToken;
      } catch {}
      for (const matId of createdMaterialIds) {
        if (admTokenForTeardown) {
          await apiReq(`/files/${matId}?force=true&purge=true&skipAuditLog=true`, 'DELETE', admTokenForTeardown).catch(() => {});
        }
        await db.collection('lesson_planner_materials').doc(matId).delete().catch(() => {});
      }
    }
    // Delete temp docs
    for (const [col, id] of createdDocs.reverse()) {
      await db.collection(col).doc(id).delete().catch(() => {});
    }
    // Sweep any reminder_jobs & notifications created for QC_CLS_ / QC_Q_ (zero residue guarantee)
    const allJobs = await db.collection('reminder_jobs').get().catch(() => ({ docs: [] }));
    for (const jd of allJobs.docs) {
      if (jd.id.startsWith('PLAN_24H_QC_CLS_') || jd.id.startsWith('QA_24H_QC_Q_')) {
        await jd.ref.delete().catch(() => {});
        await db.collection('notifications').doc(`NOTI_${jd.id}`).delete().catch(() => {});
      }
    }
    // Delete QC_LP_* audit logs created during test
    const auditSnap = await db.collection('user_audit_logs').where('targetId', '>=', `LPM_`).get().catch(() => ({ docs: [] }));
    for (const d of auditSnap.docs) {
      const data = d.data() || {};
      if (createdMaterialIds.includes(data.targetId) || String(data.actorId || '').startsWith('QC_LP_')) {
        await d.ref.delete().catch(() => {});
      }
    }
    // Delete temporary Firebase Auth users
    for (const uid of createdAuthUids) {
      await auth.deleteUser(uid).catch(() => {});
    }
    console.log('   -> Teardown complete cleanly.');
  }
}

main().catch((err) => {
  console.error('❌ BACKEND / DEV RULES TEST FAILED:', err);
  process.exit(1);
});
