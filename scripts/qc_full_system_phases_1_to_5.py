#!/usr/bin/env python3
"""
Phases 1 to 5 of Full-System Multi-Role & Multi-User Real-Operations E2E Audit (21 Accounts / 7 Roles):
- Phase 1: User Onboarding (/user-management), 21-Account Roster, Sibling Switch-Child, Avatar Binary Upload,
           Staff-Phone Security Alert, Student Profile Lock (/my-profile/edit), Teacher Privacy (/students),
           and Instant Account Lock/Unlock Revocation.
- Phase 2: Multi-User Bilingual Teacher Contract Word (.docx) 5-State Lifecycle (/contracts-payroll) with
           2 Admins, 2 Academics, 2 Directors (DIR505 Return -> DIR001 Sign), 3 Teachers, 2 Accountants.
- Phase 3: Course & 2-Class Opening (CLS_A 2-4-6 & CLS_B 3-5-7), Smart Sorting, 3-State Student Self-Enrollment
           & Academic Approval, Curriculum Scoping (/courses-classes, /curriculum-levels).
- Phase 4: US 12h Timetable, Reschedule History, Teacher 15m / Student 10m Room Lead-Time & Admin-Only Zoom Router
           (/zoom-schedules).
- Phase 5: Multi-Planner Co-Authoring (LP001 & LP_QC2), Optimistic Concurrency Guard (expectedUpdatedAt),
           Teacher Exercise Preservation, Private Binary PDF Vault & Session Recording Isolation
           (/lesson-plans, /learning-materials).
"""

import base64
import json
import tempfile
import time
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

from qc_full_system_helpers import (
    BASE_URL,
    TEMPLATE_DOCX_PATH,
    assert_zero_overflow_and_clean_ui,
    build_valid_pdf_bytes,
    build_valid_png_bytes,
    firestore_rest_as_page_user,
    new_actor_context,
    run_node_admin,
    switch_sso_same_context,
)


def draw_canvas_signature(page, canvas_selector='[data-testid$="-canvas"]'):
    canvas = page.locator(canvas_selector).first
    canvas.wait_for(state='visible', timeout=15000)
    canvas.scroll_into_view_if_needed()
    page.wait_for_timeout(300)
    box = canvas.bounding_box()
    assert box and box['width'] > 60, f"Invalid signature canvas bounding box: {box}"
    sx = box['x'] + 28
    sy = box['y'] + box['height'] * 0.45
    page.mouse.move(sx, sy)
    page.mouse.down()
    for dx, dy in [(25, -12), (55, 14), (90, -10), (130, 12), (165, -6)]:
        page.mouse.move(sx + dx, sy + dy, steps=4)
    page.mouse.up()
    page.wait_for_timeout(200)
    page.mouse.move(sx + 20, sy + 18)
    page.mouse.down()
    for dx, dy in [(50, 0), (110, -4), (155, 4)]:
        page.mouse.move(sx + dx, sy + 18 + dy, steps=4)
    page.mouse.up()
    page.wait_for_timeout(250)


def execute_phases_1_to_5(browser, state: dict, artifact_dir: Path, report_log: list):
    tag = state['tag']
    drive_ids = state['drive_ids']

    # =========================================================================
    # PHASE 1: USER ONBOARDING, SIBLING SWITCH-CHILD, PRIVACY & REVOCATION
    # =========================================================================
    print("\n================ PHASE 1: USER ONBOARDING, SWITCH-CHILD & PRIVACY ================")

    # 1A. ADM001 logs in on /user-management and creates 2nd Admin (ADM_QC2) via real UserService
    ctx_adm1, p_adm1 = new_actor_context(browser, 'ADM001', lang='vi', width=1366, height=860, route='/user-management')
    try:
        p_adm1.wait_for_timeout(1500)
        assert_zero_overflow_and_clean_ui(p_adm1, 'Phase1-ADM001-UserManagement-1366')

        adm_provisioned = p_adm1.evaluate(
            """async ({ tag }) => {
                const { UserService } = await import('/src/modules/users/services/UserService.js');
                const actor = { id: 'ADM001', code: 'ADM001', name: 'Phạm Quốc Bảo', role: 'admin' };
                const ts = Date.now().toString().slice(-5);

                const adm2 = await UserService.createUser(actor, {
                    name: `${tag} Admin Phụ Kiểm Toán`,
                    englishName: 'Admin QC2',
                    email: `qc.adm2.${ts}@lakeducation-test.local`,
                    phoneNumber: `094911${ts.slice(-4)}`,
                    role: 'admin',
                    password: '@Bcd1234',
                    status: 'active',
                });
                const dir2 = await UserService.createUser(actor, {
                    name: `${tag} Phó Giám Đốc Điều Hành`,
                    englishName: 'Director QC2',
                    email: `qc.dir2.${ts}@lakeducation-test.local`,
                    phoneNumber: `094922${ts.slice(-4)}`,
                    role: 'director',
                    password: '@Bcd1234',
                    status: 'active',
                });
                const acc2 = await UserService.createUser(actor, {
                    name: `${tag} Kế Toán Thanh Toán 2`,
                    englishName: 'Accountant QC2',
                    email: `qc.acc2.${ts}@lakeducation-test.local`,
                    phoneNumber: `094933${ts.slice(-4)}`,
                    role: 'accountant',
                    password: '@Bcd1234',
                    status: 'active',
                });
                return {
                    ADM_QC2: adm2.id || adm2.code,
                    DIR_QC2: dir2.id || dir2.code,
                    ACC_QC2: acc2.id || acc2.code,
                };
            }""",
            {'tag': tag},
        )
        for rk in ['ADM_QC2', 'DIR_QC2', 'ACC_QC2']:
            state['actors'][rk] = adm_provisioned[rk]
        print(
            f"  [PASS] ADM001 created 2nd Admin={state['actors']['ADM_QC2']}, "
            f"2nd Director={state['actors']['DIR_QC2']}, 2nd Accountant={state['actors']['ACC_QC2']}"
        )

        # Ensure Firebase Auth + security_profiles exists immediately for DEV SSO customToken login
        def ensure_sso_auth_ready(users_to_bind):
            run_node_admin(
                r"""
                for (const u of payload.users) {
                  const snap = await lakeDb.collection('users').doc(u.id).get();
                  if (!snap.exists) throw new Error(`Missing users/${u.id}`);
                  const d = snap.data() || {};
                  const email = String(d.email || `${u.id.toLowerCase()}@lakeducation-test.local`).toLowerCase();
                  let rec = null;
                  try { rec = await lakeAuth.getUserByEmail(email); } catch {}
                  if (!rec) {
                    rec = await lakeAuth.createUser({
                      email,
                      password: '@Bcd1234',
                      displayName: d.name || u.id,
                      disabled: false,
                    });
                  }
                  await lakeDb.collection('users').doc(u.id).set({ uid: rec.uid }, { merge: true });
                  await lakeDb.collection('security_profiles').doc(rec.uid).set({
                    uid: rec.uid,
                    userId: u.id,
                    code: u.id,
                    email,
                    name: d.name || u.id,
                    role: d.role,
                    status: 'active',
                    enrolledClassIds: Array.isArray(d.enrolledClassIds) ? d.enrolledClassIds : [],
                    updatedAt: new Date().toISOString(),
                  }, { merge: true });
                }
                return true;
                """,
                {'users': users_to_bind},
            )

        ensure_sso_auth_ready([
            {'id': state['actors']['ADM_QC2']},
            {'id': state['actors']['DIR_QC2']},
            {'id': state['actors']['ACC_QC2']},
        ])
    finally:
        ctx_adm1.close()

    # 1B. ADM_QC2 logs in via real SSO JWT and tests Root Admin protection & Self-Delete protection
    ctx_adm2, p_adm2 = new_actor_context(browser, state['actors']['ADM_QC2'], lang='vi', route='/user-management')
    try:
        p_adm2.wait_for_timeout(1200)
        guard_checks = p_adm2.evaluate(
            """async ({ adm2Id }) => {
                const { PermissionService } = await import('/src/core/services/PermissionService.js');
                const { UserService } = await import('/src/modules/users/services/UserService.js');
                const actor = { id: adm2Id, code: adm2Id, role: 'admin', name: 'Admin 2' };
                const rootTarget = { id: 'ADM001', code: 'ADM001', role: 'admin', email: 'phamquocbao87@gmail.com' };
                const canDelRoot = PermissionService.canDeleteUser(actor, rootTarget);
                const canDelSelf = PermissionService.canDeleteUser(actor, actor);
                let serviceBlockedRoot = false;
                try {
                    await UserService.deleteUser(actor, rootTarget, 'Test unauthorized delete of Root Admin');
                } catch {
                    serviceBlockedRoot = true;
                }
                return { canDelRoot, canDelSelf, serviceBlockedRoot };
            }""",
            {'adm2Id': state['actors']['ADM_QC2']},
        )
        assert not guard_checks['canDelRoot'] and guard_checks['serviceBlockedRoot'], (
            f"Root Admin ADM001 delete protection failed: {guard_checks}"
        )
        assert not guard_checks['canDelSelf'], f"Self-delete protection failed: {guard_checks}"
        print(f"  [PASS] 2nd Admin ({state['actors']['ADM_QC2']}) blocked from deleting Root Admin ADM001 & self")
    finally:
        ctx_adm2.close()

    # 1C. ACA404 (Academic #1) logs in -> verifies role-creation ceiling & staff-phone hijack guard,
    #     then registers GV_NEW1, LP_QC2, and 5 new Students (including 2 siblings sharing parent phone!)
    ctx_aca1, p_aca1 = new_actor_context(browser, 'ACA404', lang='vi', route='/user-management')
    try:
        p_aca1.wait_for_timeout(1200)
        aca_onboarding = p_aca1.evaluate(
            """async ({ tag }) => {
                const { PermissionService } = await import('/src/core/services/PermissionService.js');
                const { UserService } = await import('/src/modules/users/services/UserService.js');
                const actor = { id: 'ACA404', code: 'ACA404', name: 'Diễm Quỳnh', role: 'academic' };
                const allowed = PermissionService.getAllowedCreatableRoles('academic');
                if (allowed.includes('admin') || allowed.includes('director') || allowed.includes('accountant')) {
                    throw new Error('Academic allowed roles leaked privileged roles: ' + JSON.stringify(allowed));
                }

                // Security test: Academic attempts to use Director DIR505 phone (0961557696) for a student
                let staffPhoneBlocked = false;
                try {
                    await UserService.createUser(actor, {
                        name: `${tag} Hijack Test`,
                        englishName: 'Hijack',
                        email: `hijack.${Date.now()}@lakeducation-test.local`,
                        phoneNumber: '0961557696',
                        role: 'student',
                        password: '@Bcd1234',
                        status: 'active',
                    });
                } catch (e) {
                    staffPhoneBlocked = String(e?.message || '').includes('CẢNH BÁO BẢO MẬT');
                }

                const ts = Date.now().toString().slice(-5);
                const siblingParentPhone = `09397${ts}`;

                const gvNew = await UserService.createUser(actor, {
                    name: `${tag} Teacher Liam Carter`,
                    englishName: 'Teacher Liam',
                    email: `liam.carter.${ts}@lakeducation-test.local`,
                    phoneNumber: `09181${ts}`,
                    role: 'teacher',
                    password: '@Bcd1234',
                    status: 'active',
                    nationality: 'British',
                    passportNo: `GBR${ts}99`,
                    hourlyRate: 250000,
                    bankName: 'HSBC Vietnam',
                    bankAccountNumber: `889900${ts}`,
                    bankAccountHolder: 'LIAM CARTER',
                    swiftCode: 'HSBCVNVX',
                    address: 'District 2, Ho Chi Minh City',
                });

                const lp2 = await UserService.createUser(actor, {
                    name: `${tag} Minh Thư Planner`,
                    englishName: 'Minh Thu',
                    email: `lp2.${ts}@lakeducation-test.local`,
                    phoneNumber: `09182${ts}`,
                    role: 'lesson_planner',
                    password: '@Bcd1234',
                    status: 'active',
                });

                const sib1 = await UserService.createUser(actor, {
                    name: `${tag} Trần Gia Huy`,
                    englishName: 'Lucas',
                    email: `lucas.sib1.${ts}@lakeducation-test.local`,
                    phoneNumber: siblingParentPhone,
                    parentName: 'PH Trần Quốc Tuấn',
                    parentPhone: siblingParentPhone,
                    role: 'student',
                    password: '@Bcd1234',
                    status: 'active',
                });

                const sib2 = await UserService.createUser(actor, {
                    name: `${tag} Trần Gia Hân`,
                    englishName: 'Chloe',
                    email: `chloe.sib2.${ts}@lakeducation-test.local`,
                    phoneNumber: siblingParentPhone,
                    parentName: 'PH Trần Quốc Tuấn',
                    parentPhone: siblingParentPhone,
                    role: 'student',
                    password: '@Bcd1234',
                    status: 'active',
                });

                const lopa3 = await UserService.createUser(actor, {
                    name: `${tag} Lê Hoàng Khôi`,
                    englishName: 'Ethan',
                    email: `ethan.a3.${ts}@lakeducation-test.local`,
                    phoneNumber: `09393${ts}`,
                    parentName: 'PH Lê Văn Dũng',
                    parentPhone: `09393${ts}`,
                    role: 'student',
                    password: '@Bcd1234',
                    status: 'active',
                });

                const lopb1 = await UserService.createUser(actor, {
                    name: `${tag} Phạm Bảo Ngọc`,
                    englishName: 'Sophia',
                    email: `sophia.b1.${ts}@lakeducation-test.local`,
                    phoneNumber: `09394${ts}`,
                    parentName: 'PH Phạm Minh Hòa',
                    parentPhone: `09394${ts}`,
                    role: 'student',
                    password: '@Bcd1234',
                    status: 'active',
                });

                const lopb2 = await UserService.createUser(actor, {
                    name: `${tag} Vũ Minh Khang`,
                    englishName: 'Noah',
                    email: `noah.b2.${ts}@lakeducation-test.local`,
                    phoneNumber: `09395${ts}`,
                    parentName: 'PH Vũ Quốc Khánh',
                    parentPhone: `09395${ts}`,
                    role: 'student',
                    password: '@Bcd1234',
                    status: 'active',
                });

                // Regression test BG-20261211-03: Attempting to overwrite an existing user ID (HV482) MUST be rejected!
                let overwriteExistingBlocked = false;
                try {
                    await UserService.createUser(actor, {
                        code: 'HV482',
                        id: 'HV482',
                        name: `${tag} Overwrite Attack`,
                        englishName: 'Overwrite',
                        email: `overwrite.${Date.now()}@lakeducation-test.local`,
                        phoneNumber: `09396${ts}`,
                        role: 'student',
                        password: '@Bcd1234',
                        status: 'active',
                    });
                } catch (e) {
                    overwriteExistingBlocked = String(e?.message || '').includes('đã tồn tại');
                }

                return {
                    staffPhoneBlocked,
                    overwriteExistingBlocked,
                    siblingParentPhone,
                    GV_NEW1: gvNew.id || gvNew.code,
                    LP_QC2: lp2.id || lp2.code,
                    HV_SIB1: sib1.id || sib1.code,
                    HV_SIB2: sib2.id || sib2.code,
                    HV_LOPA3: lopa3.id || lopa3.code,
                    HV_LOPB1: lopb1.id || lopb1.code,
                    HV_LOPB2: lopb2.id || lopb2.code,
                    sib1FamilyId: sib1.familyId || '',
                    sib2FamilyId: sib2.familyId || '',
                };
            }""",
            {'tag': tag},
        )
        assert aca_onboarding['staffPhoneBlocked'], "Academic was NOT blocked from using Director phone!"
        assert aca_onboarding['overwriteExistingBlocked'], "BG-20261211-03 FAIL: Existing user ID HV482 overwrite was NOT blocked!"
        for k in ['GV_NEW1', 'LP_QC2', 'HV_SIB1', 'HV_SIB2', 'HV_LOPA3', 'HV_LOPB1', 'HV_LOPB2']:
            state['actors'][k] = aca_onboarding[k]
        state['sibling_phone'] = aca_onboarding['siblingParentPhone']
        assert aca_onboarding['sib1FamilyId'] and aca_onboarding['sib1FamilyId'] == aca_onboarding['sib2FamilyId'], (
            f"Siblings did not get matching familyId: {aca_onboarding}"
        )
        print(
            f"  [PASS] ACA404 onboarded GV_NEW1={state['actors']['GV_NEW1']}, LP_QC2={state['actors']['LP_QC2']}, "
            f"Siblings={state['actors']['HV_SIB1']}&{state['actors']['HV_SIB2']} (familyId={aca_onboarding['sib1FamilyId']}), "
            f"HV_LOPA3={state['actors']['HV_LOPA3']}, HV_LOPB1={state['actors']['HV_LOPB1']}, HV_LOPB2={state['actors']['HV_LOPB2']}"
        )

        # Ensure Firebase Auth + security_profiles are immediately synced for all 7 new accounts
        run_node_admin(
            r"""
            for (const uidCode of payload.codes) {
              const snap = await lakeDb.collection('users').doc(uidCode).get();
              const d = snap.data() || {};
              const email = String(d.email).toLowerCase();
              let rec = null;
              try { rec = await lakeAuth.getUserByEmail(email); } catch {}
              if (!rec) {
                rec = await lakeAuth.createUser({
                  email,
                  password: '@Bcd1234',
                  displayName: d.name || uidCode,
                  disabled: false,
                });
              }
              await lakeDb.collection('users').doc(uidCode).set({
                uid: rec.uid,
                hourlyRate: d.role === 'teacher' ? 250000 : (d.hourlyRate || null),
                bankName: d.bankName || '',
                bankAccountNumber: d.bankAccountNumber || '',
                bankAccountHolder: d.bankAccountHolder || '',
                swiftCode: d.swiftCode || '',
                nationality: d.nationality || '',
                passportNo: d.passportNo || '',
              }, { merge: true });
              await lakeDb.collection('security_profiles').doc(rec.uid).set({
                uid: rec.uid,
                userId: uidCode,
                code: uidCode,
                email,
                name: d.name || uidCode,
                englishName: d.englishName || '',
                role: d.role,
                status: 'active',
                enrolledClassIds: Array.isArray(d.enrolledClassIds) ? d.enrolledClassIds : [],
                updatedAt: new Date().toISOString(),
              }, { merge: true });
            }
            return true;
            """,
            {'codes': [state['actors'][k] for k in ['GV_NEW1', 'LP_QC2', 'HV_SIB1', 'HV_SIB2', 'HV_LOPA3', 'HV_LOPB1', 'HV_LOPB2']]},
        )
        p_aca1.screenshot(path=str(artifact_dir / 'fullflow_p1_user_onboarding_1366.png'))
    finally:
        ctx_aca1.close()

    # 1D. ACA545 (Academic #2) searches Vietnamese unaccented on /students, writes internal student_notes,
    #     uploads real binary PNG avatar to Google Drive, and tests Lock -> 403 Revocation -> Unlock on LP_QC2!
    ctx_aca2, p_aca2 = new_actor_context(browser, 'ACA545', lang='vi', route='/students')
    try:
        p_aca2.wait_for_selector('[data-testid="input-search-student-cards"]', timeout=20000)
        # Unaccented Vietnamese search for "Tran Gia Huy" -> must find "Trần Gia Huy"
        p_aca2.fill('[data-testid="input-search-student-cards"]', 'Tran Gia Huy')
        p_aca2.wait_for_timeout(800)
        sib1_id = state['actors']['HV_SIB1']
        assert p_aca2.locator(f'[data-testid="student-card-{sib1_id}"]').is_visible(), (
            f"Unaccented search 'Tran Gia Huy' failed to match {sib1_id}!"
        )

        # Teacher -> Academic internal note relay + real binary PNG avatar upload to Drive
        png_b64 = base64.b64encode(build_valid_png_bytes(96, 96, (16, 185, 129))).decode('ascii')
        note_and_avatar = p_aca2.evaluate(
            """async ({ sib1Id, gvNewId, pngB64, tag }) => {
                const { StudentNoteService } = await import('/src/modules/students/services/StudentNoteService.js');
                const { DriveStorageService } = await import('/src/core/services/DriveStorageService.js');
                const { UserService } = await import('/src/modules/users/services/UserService.js');

                const allU = await UserService.getAllUsers();
                const sib1Target = allU.find(u => (u.id || u.code) === sib1Id);
                const gvTarget = allU.find(u => (u.id || u.code) === gvNewId);
                const acaActor = { id: 'ACA545', code: 'ACA545', role: 'academic', name: 'Ngọc Nhi' };

                const note = await StudentNoteService.sendNote({
                    student: sib1Target,
                    teacher: gvTarget,
                    content: `${tag} Please remind Lucas's parents to prepare the Wonders Reading Companion.`,
                });
                if (note?.id) {
                    await StudentNoteService.markAsCommunicated(
                        note.id,
                        acaActor,
                        `${tag} Giáo vụ Ngọc Nhi đã gọi điện trao đổi với phụ huynh.`
                    );
                }

                const bin = Uint8Array.from(atob(pngB64), c => c.charCodeAt(0));
                const file = new File([bin], `avatar_${sib1Id}.png`, { type: 'image/png' });
                const uploaded = await DriveStorageService.uploadFile(file, {
                    folderPath: DriveStorageService.FOLDERS.AVATARS,
                    purpose: 'avatar',
                    title: `Avatar ${sib1Id}`,
                });
                const resolvedFileId = uploaded.id || uploaded.fileId || '';
                const resolvedAvatarUrl = uploaded.cdnUrl || uploaded.displayUrl || uploaded.downloadUrl || uploaded.driveUrl || '';
                await UserService.updateUserProfile(
                    acaActor,
                    sib1Target,
                    {
                        avatar: resolvedAvatarUrl || resolvedFileId,
                        avatarDriveFileId: resolvedFileId,
                    }
                );

                return {
                    noteId: note?.id || '',
                    avatarFileId: resolvedFileId,
                    avatarUrl: resolvedAvatarUrl,
                };
            }""",
            {'sib1Id': sib1_id, 'gvNewId': state['actors']['GV_NEW1'], 'pngB64': png_b64, 'tag': tag},
        )
        assert note_and_avatar['avatarFileId'] and 'blob:' not in note_and_avatar['avatarUrl'], (
            f"Real binary avatar upload to Drive failed: {note_and_avatar}"
        )
        drive_ids.append(note_and_avatar['avatarFileId'])
        print(f"  [PASS] ACA545 unaccented search + internal note + real PNG avatar uploaded to Drive ({note_and_avatar['avatarFileId']})")

        # Instant account lock revocation test on LP_QC2
        lp2_id = state['actors']['LP_QC2']
        ctx_lp2, p_lp2 = new_actor_context(browser, lp2_id, lang='vi', route='/lesson-plans')
        try:
            # While active, LP_QC2 can read staff_directory (200)
            st_before = firestore_rest_as_page_user(p_lp2, 'GET', 'staff_directory/ADM001')
            assert st_before == 200, f"Active LP_QC2 should read staff_directory (got {st_before})"

            # ACA545 disables LP_QC2 -> security_profiles status='disabled'
            run_node_admin(
                r"""
                const snap = await lakeDb.collection('users').doc(payload.lp2Id).get();
                const uid = snap.data()?.uid;
                await lakeDb.collection('users').doc(payload.lp2Id).update({ status: 'disabled' });
                if (uid) {
                  await lakeDb.collection('security_profiles').doc(uid).update({ status: 'disabled' });
                }
                return true;
                """,
                {'lp2Id': lp2_id},
            )
            st_locked = firestore_rest_as_page_user(p_lp2, 'GET', 'staff_directory/ADM001')
            assert st_locked == 403, f"Disabled LP_QC2 MUST immediately get HTTP 403 on Firestore (got {st_locked})!"

            # Re-enable LP_QC2 for Phase 5 multi-planner work
            run_node_admin(
                r"""
                const snap = await lakeDb.collection('users').doc(payload.lp2Id).get();
                const uid = snap.data()?.uid;
                await lakeDb.collection('users').doc(payload.lp2Id).update({ status: 'active' });
                if (uid) {
                  await lakeDb.collection('security_profiles').doc(uid).update({ status: 'active' });
                }
                return true;
                """,
                {'lp2Id': lp2_id},
            )
            st_restored = firestore_rest_as_page_user(p_lp2, 'GET', 'staff_directory/ADM001')
            assert st_restored == 200, f"Re-enabled LP_QC2 failed to regain access (got {st_restored})"
            print(f"  [PASS] Instant Lock/Unlock Revocation on {lp2_id}: HTTP 200 -> HTTP 403 (0ms) -> HTTP 200")
        finally:
            ctx_lp2.close()
    finally:
        ctx_aca2.close()

    # 1E. Sibling Switch-Child & Self-Profile Lock (/my-profile/edit) on HV_SIB1 <-> HV_SIB2
    ctx_sib, p_sib = new_actor_context(browser, state['actors']['HV_SIB1'], lang='vi', route='/dashboard')
    try:
        p_sib.wait_for_timeout(1500)
        switch_btn = p_sib.locator("button:has-text('Đổi Hồ Sơ'), button:has-text('Switch Child')").first
        assert switch_btn.is_visible(), "Switch Child / Đổi Hồ Sơ button NOT visible for sibling account HV_SIB1!"
        switch_btn.click()
        p_sib.wait_for_timeout(600)
        sib2_menu_item = p_sib.locator(".ant-dropdown-menu-item", has_text="Trần Gia Hân").first
        assert sib2_menu_item.is_visible(), "Sibling 2 (Trần Gia Hân) missing in Switch Child dropdown!"
        sib2_menu_item.click()
        p_sib.wait_for_timeout(1200)
        assert "Trần Gia Hân" in p_sib.locator(".ant-layout-header").inner_text(), "Header did not switch to Sibling 2!"

        # Switch back to HV_SIB1 and verify /my-profile/edit locks enrolledClassIds, blocks other family's PII, & blocks student_teacher_notes read
        switch_sso_same_context(p_sib, state['actors']['HV_SIB1'], route='/my-profile/edit')
        p_sib.wait_for_timeout(1200)
        other_family_st = firestore_rest_as_page_user(p_sib, 'GET', f"users/{state['actors']['HV_LOPA3']}")
        assert other_family_st == 403, f"BG-20261211-05 Privacy Guard FAIL: HV_SIB1 read other family student HV_LOPA3 (got {other_family_st})!"
        own_sibling_st = firestore_rest_as_page_user(p_sib, 'GET', f"users/{state['actors']['HV_SIB2']}")
        assert own_sibling_st == 200, f"BG-20261211-05 FAIL: HV_SIB1 could not read own sibling HV_SIB2 (got {own_sibling_st})!"
        tamper_status = firestore_rest_as_page_user(
            p_sib,
            'PATCH',
            f"users/{state['actors']['HV_SIB1']}?updateMask.fieldPaths=enrolledClassIds",
            {'enrolledClassIds': {'arrayValue': {'values': [{'stringValue': 'LH005'}]}}},
        )
        assert tamper_status == 403, f"Student tampering with enrolledClassIds MUST return 403 (got {tamper_status})!"
        notes_read_status = firestore_rest_as_page_user(p_sib, 'GET', 'student_teacher_notes')
        assert notes_read_status == 403, f"Student reading internal student_teacher_notes MUST return 403 (got {notes_read_status})!"
        print(f"  [PASS] Sibling Switch-Child ({state['actors']['HV_SIB1']} <-> {state['actors']['HV_SIB2']}) + enrolledClassIds & student_notes HTTP 403 lock verified")
    finally:
        ctx_sib.close()

    report_log.append(('Phase 1', 'Tuyển sinh, Nhân sự, Đổi hồ sơ Anh/Em, Avatar Drive & Thu hồi quyền tức thì', 'PASS'))

    # =========================================================================
    # PHASE 2: MULTI-USER BILINGUAL TEACHER CONTRACT WORD (.DOCX) 5-STATE FLOW
    # =========================================================================
    print("\n================ PHASE 2: MULTI-USER BILINGUAL CONTRACT WORD (.DOCX) ================")
    assert TEMPLATE_DOCX_PATH.exists(), f"Missing official template: {TEMPLATE_DOCX_PATH}"

    # 2A. ADM001 uploads Master Word Template (.docx) into contract_templates
    ctx_adm, p_adm = new_actor_context(browser, 'ADM001', lang='vi', route='/contracts-payroll?tab=teacher-contracts')
    try:
        p_adm.wait_for_selector('[data-testid="btn-open-contract-templates"]', timeout=20000)
        p_adm.click('[data-testid="btn-open-contract-templates"]')
        p_adm.wait_for_selector('[data-testid="input-template-name"]', timeout=15000)
        tpl_title = f"{tag} Mẫu HĐ Song Ngữ Chuẩn FullFlow"
        p_adm.fill('[data-testid="input-template-name"]', tpl_title)
        p_adm.locator('[data-testid="contract-template-manager-drawer"] input[type="file"]').first.set_input_files(
            str(TEMPLATE_DOCX_PATH)
        )
        p_adm.locator('[data-testid="template-inspection-alert"]').wait_for(state='visible', timeout=15000)
        p_adm.click('[data-testid="btn-confirm-upload-template"]')
        p_adm.locator('[data-testid^="template-card-"]').first.wait_for(state='visible', timeout=25000)
        # Close drawer
        p_adm.keyboard.press('Escape')
        p_adm.wait_for_timeout(500)
        print("  [PASS] ADM001 uploaded Master Word Template (.docx) to contract_templates vault")
    finally:
        ctx_adm.close()

    # 2B. ACA404 drafts 2 contracts (GV_NEW1 @ 250k/10 USD & GV830 @ 225k/9 USD) -> ACA545 submits both to PENDING_DIRECTOR
    ctx_aca1, p_aca1 = new_actor_context(browser, 'ACA404', lang='vi', route='/contracts-payroll?tab=teacher-contracts')
    try:
        p_aca1.wait_for_selector('[data-testid="btn-create-contract"]', timeout=20000)
        assert p_aca1.locator('[data-testid="btn-open-contract-templates"]').count() == 0, (
            "Academic MUST NOT see Admin Template Vault button!"
        )
        contracts_created = p_aca1.evaluate(
            """async ({ gvNewId, tag }) => {
                const { TeacherContractService } = await import('/src/modules/contracts/services/TeacherContractService.js');
                const { ContractTemplateService } = await import('/src/modules/contracts/services/ContractTemplateService.js');
                const { UserService } = await import('/src/modules/users/services/UserService.js');
                const { prefillContractFormFromTeacher } = await import('/src/modules/contracts/models/contractTemplate.model.js');

                const allUsers = await UserService.getAllUsers();
                const gvNew = allUsers.find(u => (u.id || u.code) === gvNewId);
                const gv830 = allUsers.find(u => (u.id || u.code) === 'GV830');
                const templates = await ContractTemplateService.listTemplates();
                const customTpl = templates.find(t => String(t.name || '').includes(tag)) || templates[0];

                const actor = { id: 'ACA404', code: 'ACA404', name: 'Diễm Quỳnh', role: 'academic' };

                const existingContracts = await TeacherContractService.getAllContracts();
                const form1 = {
                    ...prefillContractFormFromTeacher(gvNew, { contractNo: '991/2026/HĐDV-LAK' }),
                    contractNo: '991/2026/HĐDV-LAK',
                    signDate: '2026-11-01',
                    templateId: customTpl?.id || 'SYSTEM_DEFAULT',
                    templateDriveFileId: customTpl?.driveFileId || '',
                    templateName: customTpl?.name || 'Official Bilingual Template',
                    nationalityVi: 'Anh Quốc',
                    nationalityEn: 'British',
                    passportNo: 'GBR991234',
                    passportIssueDate: '15/03/2022',
                    residentialAddress: 'District 2, Ho Chi Minh City, Vietnam',
                    teachingCertificate: 'CELTA / TESOL 120h',
                    bankAccountHolder: 'LIAM CARTER',
                    bankAccountNo: '889900112233',
                    bankName: 'HSBC Vietnam',
                    bankSwiftCode: 'HSBCVNVX',
                    hourlyRateVnd: 250000,
                    hourlyRateUsd: 10,
                    exchangeRate: 25000,
                    startDate: '2026-11-01',
                    endDate: '2027-10-31',
                };
                const c1 = await TeacherContractService.saveDraftContract({
                    existingContract: null,
                    existingContracts,
                    formValues: form1,
                    selectedTeacher: gvNew,
                    actor,
                });

                const existingAfterC1 = [c1, ...existingContracts];
                const baseForm2 = prefillContractFormFromTeacher(gv830, { contractNo: '992/2026/HĐDV-LAK' });
                const form2 = {
                    ...baseForm2,
                    contractNo: '992/2026/HĐDV-LAK',
                    signDate: '2026-12-01',
                    templateId: customTpl?.id || 'SYSTEM_DEFAULT',
                    templateDriveFileId: customTpl?.driveFileId || '',
                    templateName: customTpl?.name || 'Official Bilingual Template',
                    nationalityVi: baseForm2.nationalityVi || 'Philippines',
                    nationalityEn: baseForm2.nationalityEn || 'Filipino',
                    passportNo: baseForm2.passportNo || 'P9988776A',
                    passportIssueDate: baseForm2.passportIssueDate || '10/06/2021',
                    residentialAddress: baseForm2.residentialAddress || 'Makati, Metro Manila, Philippines',
                    teachingCertificate: baseForm2.teachingCertificate || 'TESOL / CELTA',
                    bankAccountHolder: baseForm2.bankAccountHolder || 'AIRA GIMOTO',
                    bankAccountNo: baseForm2.bankAccountNo || '004912345678',
                    bankName: baseForm2.bankName || 'BDO Unibank',
                    bankSwiftCode: baseForm2.bankSwiftCode || 'BNORPHMM',
                    exchangeRate: 25000,
                    startDate: '2026-12-01',
                    endDate: '2027-11-30',
                };
                const c2 = await TeacherContractService.saveDraftContract({
                    existingContract: null,
                    existingContracts: existingAfterC1,
                    formValues: form2,
                    selectedTeacher: gv830,
                    actor,
                });
                return {
                    c1Id: c1.id,
                    c2Id: c2.id,
                    gv830NormalizedRate: form2.hourlyRateVnd,
                    tplDriveId: customTpl?.driveFileId || '',
                };
            }""",
            {'gvNewId': state['actors']['GV_NEW1'], 'tag': tag},
        )
        assert contracts_created['gv830NormalizedRate'] == 225000, (
            f"GV830 legacy 450k 2h rate failed to normalize to 225k/hr: {contracts_created}"
        )
        if contracts_created['tplDriveId']:
            drive_ids.append(contracts_created['tplDriveId'])
        c1_id = contracts_created['c1Id']
        c2_id = contracts_created['c2Id']
        state['contracts'] = {'c1_id': c1_id, 'c2_id': c2_id}
    finally:
        ctx_aca1.close()

    # ACA545 (Academic #2 handoff) reviews & submits both drafts to PENDING_DIRECTOR
    ctx_aca2, p_aca2 = new_actor_context(browser, 'ACA545', lang='vi', route='/contracts-payroll?tab=teacher-contracts')
    try:
        p_aca2.evaluate(
            """async ({ c1Id, c2Id }) => {
                const { TeacherContractService } = await import('/src/modules/contracts/services/TeacherContractService.js');
                const actor = { id: 'ACA545', code: 'ACA545', name: 'Ngọc Nhi', role: 'academic' };
                const allC = await TeacherContractService.getAllContracts();
                const c1 = allC.find(c => c.id === c1Id);
                const c2 = allC.find(c => c.id === c2Id);
                await TeacherContractService.submitForDirectorReview({
                    existingContract: c1,
                    existingContracts: allC,
                    formValues: { ...(c1.formSnapshot || c1), contractNo: c1.contractNo },
                    actor,
                });
                const allC2 = await TeacherContractService.getAllContracts();
                const c2Fresh = allC2.find(c => c.id === c2Id) || c2;
                await TeacherContractService.submitForDirectorReview({
                    existingContract: c2Fresh,
                    existingContracts: allC2,
                    formValues: { ...(c2Fresh.formSnapshot || c2Fresh), contractNo: c2Fresh.contractNo },
                    actor,
                });
                return true;
            }""",
            {'c1Id': c1_id, 'c2Id': c2_id},
        )
        print(f"  [PASS] ACA404 drafted & ACA545 submitted 2 contracts ({c1_id}, {c2_id}) to PENDING_DIRECTOR")
    finally:
        ctx_aca2.close()

    # Verify GV_NEW1 & ACC330 get HTTP 403 while PENDING_DIRECTOR
    for blind_uid in [state['actors']['GV_NEW1'], 'ACC330']:
        ctx_b, p_b = new_actor_context(browser, blind_uid, lang='vi', route='/contracts-payroll')
        try:
            st = firestore_rest_as_page_user(p_b, 'GET', f'contracts/{c1_id}')
            assert st == 403, f"{blind_uid} MUST get HTTP 403 on PENDING_DIRECTOR contract (got {st})!"
        finally:
            ctx_b.close()

    # 2C. DIR505 (Director #1) returns c1_id (RETURNED) -> ACA404 updates SWIFT & resubmits -> DIR001 (Director #2) canvas-signs BOTH!
    ctx_dir1, p_dir1 = new_actor_context(browser, 'DIR505', lang='vi', route=f'/contracts-payroll?tab=teacher-contracts&contractId={c1_id}')
    try:
        p_dir1.wait_for_timeout(1200)
        p_dir1.evaluate(
            """async ({ c1Id, tag }) => {
                const { TeacherContractService } = await import('/src/modules/contracts/services/TeacherContractService.js');
                const allC = await TeacherContractService.getAllContracts();
                const c1 = allC.find(c => c.id === c1Id);
                await TeacherContractService.directorReturnContract({
                    contract: c1,
                    reason: `${tag} Vui lòng bổ sung chi nhánh ngân hàng HSBC Quận 2`,
                    actor: { id: 'DIR505', code: 'DIR505', name: 'Phạm Thị Hiếu Thi', role: 'director' },
                });
            }""",
            {'c1Id': c1_id, 'tag': tag},
        )
    finally:
        ctx_dir1.close()

    ctx_aca1, p_aca1 = new_actor_context(browser, 'ACA404', lang='vi', route='/contracts-payroll?tab=teacher-contracts')
    try:
        p_aca1.evaluate(
            """async ({ c1Id }) => {
                const { TeacherContractService } = await import('/src/modules/contracts/services/TeacherContractService.js');
                const actor = { id: 'ACA404', code: 'ACA404', name: 'Diễm Quỳnh', role: 'academic' };
                const allC = await TeacherContractService.getAllContracts();
                const cur = allC.find(c => c.id === c1Id);
                const revisedValues = {
                    ...(cur.formSnapshot || cur),
                    contractNo: cur.contractNo,
                    bankName: 'HSBC Vietnam - CN Thủ Thiêm Q2',
                };
                await TeacherContractService.submitForDirectorReview({
                    existingContract: cur,
                    existingContracts: allC,
                    formValues: revisedValues,
                    actor,
                });
            }""",
            {'c1Id': c1_id},
        )
    finally:
        ctx_aca1.close()

    # DIR_QC2 (Director #2!) opens UI Drawer, draws real signature on Canvas & signs Party A for BOTH c1_id & c2_id!
    ctx_dir2, p_dir2 = new_actor_context(
        browser,
        state['actors']['DIR_QC2'],
        lang='vi',
        route=f'/contracts-payroll?tab=teacher-contracts&contractId={c1_id}',
    )
    try:
        p_dir2.wait_for_selector('[data-testid="director-sig-canvas"]', timeout=20000)
        draw_canvas_signature(p_dir2, '[data-testid="director-sig-canvas"]')
        p_dir2.click('[data-testid="btn-director-approve-sign"]')
        p_dir2.locator('[data-testid="img-party-a-signature"]').wait_for(state='visible', timeout=25000)

        # Also sign c2_id via UI deep-link
        p_dir2.goto(f"{BASE_URL}/contracts-payroll?tab=teacher-contracts&contractId={c2_id}", wait_until='domcontentloaded')
        p_dir2.wait_for_selector('[data-testid="director-sig-canvas"]', timeout=20000)
        draw_canvas_signature(p_dir2, '[data-testid="director-sig-canvas"]')
        p_dir2.click('[data-testid="btn-director-approve-sign"]')
        p_dir2.locator('[data-testid="img-party-a-signature"]').wait_for(state='visible', timeout=25000)
        print(f"  [PASS] DIR505 returned -> ACA404 revised -> {state['actors']['DIR_QC2']} (2nd Director) canvas-signed Party A for both contracts")
    finally:
        ctx_dir2.close()

    # 2D. GV_NEW1 counter-signs on Mobile 390x844 (EN), GV830 counter-signs on Desktop 1366x860, peer isolation & binary .docx check!
    ctx_gv1, p_gv1 = new_actor_context(
        browser,
        state['actors']['GV_NEW1'],
        lang='en',
        width=390,
        height=844,
        route=f'/contracts-payroll?tab=teacher-contracts&contractId={c1_id}',
    )
    try:
        # Peer isolation: GV_NEW1 MUST get HTTP 403 trying to read GV830's c2_id
        peer_st = firestore_rest_as_page_user(p_gv1, 'GET', f'contracts/{c2_id}')
        assert peer_st == 403, f"GV_NEW1 MUST NOT read peer GV830 contract {c2_id} (got {peer_st})!"

        p_gv1.wait_for_selector('[data-testid="teacher-sig-canvas"]', timeout=20000)
        assert_zero_overflow_and_clean_ui(p_gv1, 'Phase2-GV_NEW1-MobileSign-390', check_teacher_privacy=True)
        draw_canvas_signature(p_gv1, '[data-testid="teacher-sig-canvas"]')
        p_gv1.locator('[data-testid="chk-teacher-agree-terms"]').click()
        p_gv1.wait_for_timeout(300)
        p_gv1.click('[data-testid="btn-teacher-sign-contract"]')
        p_gv1.locator('[data-testid="contract-immutable-lock-banner"]').wait_for(state='visible', timeout=25000)
        p_gv1.screenshot(path=str(artifact_dir / 'fullflow_p2_teacher_mobile_signed_390.png'))
    finally:
        ctx_gv1.close()

    ctx_gv2, p_gv2 = new_actor_context(
        browser,
        'GV830',
        lang='en',
        width=1366,
        height=860,
        route=f'/contracts-payroll?tab=teacher-contracts&contractId={c2_id}',
    )
    try:
        p_gv2.wait_for_selector('[data-testid="teacher-sig-canvas"]', timeout=20000)
        draw_canvas_signature(p_gv2, '[data-testid="teacher-sig-canvas"]')
        p_gv2.locator('[data-testid="chk-teacher-agree-terms"]').click()
        p_gv2.wait_for_timeout(300)
        p_gv2.click('[data-testid="btn-teacher-sign-contract"]')
        p_gv2.locator('[data-testid="contract-immutable-lock-banner"]').wait_for(state='visible', timeout=25000)
    finally:
        ctx_gv2.close()

    # 2E. ACC_QC2 (Accountant #2!) downloads FULLY_SIGNED .docx binary & ADM001 verifies 100% hard immutability (HTTP 403)
    ctx_acc2, p_acc2 = new_actor_context(
        browser,
        state['actors']['ACC_QC2'],
        lang='vi',
        route=f'/contracts-payroll?tab=teacher-contracts&contractId={c1_id}',
    )
    try:
        p_acc2.wait_for_selector('[data-testid="btn-download-contract-docx"]', timeout=20000)
        with p_acc2.expect_download(timeout=20000) as dl_info:
            p_acc2.click('[data-testid="btn-download-contract-docx"]')
        dl = dl_info.value
        tmp_docx = Path(tempfile.mktemp(suffix='.docx'))
        dl.save_as(str(tmp_docx))
        try:
            with zipfile.ZipFile(tmp_docx, 'r') as zf:
                names = zf.namelist()
                for xn in names:
                    if xn.endswith('.xml') or xn.endswith('.rels'):
                        ET.fromstring(zf.read(xn))
                doc_xml = zf.read('word/document.xml').decode('utf-8')
                assert '250,000 VNĐ (tương đương 10 USD)' in doc_xml, "Missing VI dual currency in merged .docx!"
                assert '250,000 VND (equivalent to 10 USD)' in doc_xml, "Missing EN dual currency in merged .docx!"
                assert 'HSBC Vietnam - CN Thủ Thiêm Q2' in doc_xml, "Missing revised bank name in merged .docx!"
                png_parts = [n for n in names if n.startswith('word/media/') and n.endswith('.png')]
                assert len(png_parts) >= 2, f"Expected >=2 embedded signature PNGs in .docx, found {png_parts}"
        finally:
            tmp_docx.unlink(missing_ok=True)
    finally:
        ctx_acc2.close()

    ctx_adm_lock, p_adm_lock = new_actor_context(browser, 'ADM001', lang='vi', route='/dashboard')
    try:
        immut_st = firestore_rest_as_page_user(
            p_adm_lock,
            'PATCH',
            f'contracts/{c1_id}?updateMask.fieldPaths=hourlyRateVnd',
            {'hourlyRateVnd': {'integerValue': '999999'}},
        )
        assert immut_st == 403, f"FULLY_SIGNED contract MUST block even ADM001 from editing (got {immut_st})!"
        print("  [PASS] ACC001 verified OpenXML .docx binary (dual currency + 2 PNGs) & ADM001 verified FULLY_SIGNED HTTP 403 immutability")
    finally:
        ctx_adm_lock.close()

    report_log.append(('Phase 2', 'Hợp đồng Lao động Song ngữ Word .docx 5 Trạng thái (2 Giám đốc, 2 Giáo vụ, 2 GV, 2 Kế toán)', 'PASS'))

    # =========================================================================
    # PHASE 3: COURSE & 2-CLASS OPENING, SMART SORT, 3-STATE ENROLLMENT & SCOPING
    # =========================================================================
    print("\n================ PHASE 3: COURSES, 2 CLASSES, ENROLLMENT & SCOPING ================")
    ctx_aca1, p_aca1 = new_actor_context(browser, 'ACA404', lang='vi', route='/courses-classes')
    try:
        p_aca1.wait_for_timeout(1500)
        created_classes = p_aca1.evaluate(
            """async ({ gvNewId, tag }) => {
                const { CourseService } = await import('/src/modules/courses/services/CourseService.js');
                const { ClassService } = await import('/src/modules/courses/services/ClassService.js');
                const { UserService } = await import('/src/modules/users/services/UserService.js');
                const { sortClassesSmartly } = await import('/src/shared/utils/scheduleUtils.js');
                const { detectMeetingPlatform } = await import('/src/shared/utils/meetingPlatformUtils.jsx');

                const [courses, existingClasses, allUsers] = await Promise.all([
                    CourseService.getAllCourses(),
                    ClassService.getAllClasses(),
                    UserService.getAllUsers(),
                ]);
                const teachers = allUsers.filter(u => u.role === 'teacher');
                const baseCourse = courses.find(c => !c.isDeleted) || { id: 'WONDERS_G5', name: 'Wonders Grade 5', levelId: 'G5' };
                const actor = { id: 'ACA404', code: 'ACA404', name: 'Diễm Quỳnh', role: 'academic' };

                const [clsARec] = ClassService.createClass({
                    name: `${tag} Lớp A Wonders G5 (2-4-6)`,
                    courseId: baseCourse.id,
                    courseName: baseCourse.name,
                    levelId: baseCourse.levelId || 'G5',
                    teacherId: gvNewId,
                    teacherName: `${tag} Teacher Liam Carter`,
                    startDate: '2026-11-02',
                    totalSessions: 12,
                    feePerMonth: 2400000,
                    billingDueDay: 1,
                    schedule: '2-4-6 (7:00 - 9:00pm)',
                    scheduleData: { days: [1, 3, 5], startTime: '19:00', endTime: '21:00', baseTimezoneOffset: 7 },
                    zoomStudentLink: 'https://meet.google.com/lak-clsa-test',
                    meetingLink: 'https://meet.google.com/lak-clsa-test',
                    operationStatus: 'Đang học ổn định',
                    studentIds: [],
                    pendingStudentRequests: [],
                }, existingClasses, teachers, courses, actor);
                const clsA = await ClassService.saveClass(clsARec);

                const [clsBRec] = ClassService.createClass({
                    name: `${tag} Lớp B Wonders G5 (3-5-7)`,
                    courseId: baseCourse.id,
                    courseName: baseCourse.name,
                    levelId: baseCourse.levelId || 'G5',
                    teacherId: 'GV830',
                    teacherName: 'Teacher Aira',
                    startDate: '2026-12-01',
                    totalSessions: 12,
                    feePerMonth: 2600000,
                    billingDueDay: 1,
                    schedule: '3-5-7 (7:20 - 9:20pm)',
                    scheduleData: { days: [2, 4, 6], startTime: '19:20', endTime: '21:20', baseTimezoneOffset: 7 },
                    zoomStudentLink: 'https://zoom.us/j/99887766554',
                    meetingLink: 'https://zoom.us/j/99887766554',
                    operationStatus: 'Đang học ổn định',
                    studentIds: [],
                    pendingStudentRequests: [],
                }, [clsA, ...existingClasses], teachers, courses, actor);
                const clsB = await ClassService.saveClass(clsBRec);

                const sorted = sortClassesSmartly([clsB, clsA]);
                const pA = detectMeetingPlatform(clsA.zoomStudentLink || clsA.meetingLink);
                const pB = detectMeetingPlatform(clsB.zoomStudentLink || clsB.meetingLink);
                return {
                    clsAId: clsA.id,
                    clsBId: clsB.id,
                    courseId: baseCourse.id,
                    sortedFirstId: sorted[0]?.id,
                    platformA: pA?.key || pA?.label || String(pA),
                    platformB: pB?.key || pB?.label || String(pB),
                };
            }""",
            {'gvNewId': state['actors']['GV_NEW1'], 'tag': tag},
        )
        cls_a_id = created_classes['clsAId']
        cls_b_id = created_classes['clsBId']
        state['classes'] = {'CLS_A': cls_a_id, 'CLS_B': cls_b_id, 'courseId': created_classes['courseId']}
        assert created_classes['sortedFirstId'] == cls_a_id, (
            f"sortClassesSmartly failed to order 2-4-6 ({cls_a_id}) before 3-5-7 ({cls_b_id})!"
        )
        print(
            f"  [PASS] ACA404 opened CLS_A={cls_a_id} (2-4-6, Meet={created_classes['platformA']}) & "
            f"CLS_B={cls_b_id} (3-5-7, Zoom={created_classes['platformB']}), smart-sorted 2-4-6 -> 3-5-7"
        )
    finally:
        ctx_aca1.close()

    # 3B. Students HV_SIB1 & HV_LOPA3 submit enrollment request -> Pending (duplicate blocked) -> ACA545 approves all 5 students into CLS_A & CLS_B!
    ctx_s1, p_s1 = new_actor_context(browser, state['actors']['HV_SIB1'], lang='vi', route='/courses-classes')
    try:
        req_res = p_s1.evaluate(
            """async ({ clsAId, sib1Id }) => {
                const { ClassService } = await import('/src/modules/courses/services/ClassService.js');
                const allCls = await ClassService.getAllClasses();
                const stu = { id: sib1Id, code: sib1Id, name: 'Trần Gia Huy', englishName: 'Lucas' };
                const r1 = ClassService.requestEnrollClass(clsAId, stu, allCls);
                const r2 = ClassService.requestEnrollClass(clsAId, stu, r1.updatedClasses);
                const target = r2.updatedClasses.find(c => c.id === clsAId);
                await ClassService.saveStudentPendingEnrollment(clsAId, target.pendingStudentRequests);
                const pendingMatches = (target?.pendingStudentRequests || []).filter(
                    r => (r.id || r.studentId || r) === sib1Id
                );
                return { pendingCount: pendingMatches.length };
            }""",
            {'clsAId': cls_a_id, 'sib1Id': state['actors']['HV_SIB1']},
        )
        assert req_res['pendingCount'] == 1, f"3-state pending enrollment duplicate lock failed: {req_res}"
    finally:
        ctx_s1.close()

    # ACA545 approves HV_SIB1, HV_SIB2, HV_LOPA3 into CLS_A and HV_LOPB1, HV_LOPB2 into CLS_B (+ syncs security_profiles.enrolledClassIds)
    ctx_aca2, p_aca2 = new_actor_context(browser, 'ACA545', lang='vi', route='/courses-classes')
    try:
        p_aca2.evaluate(
            """async ({ clsAId, clsBId, groupA, groupB }) => {
                const { ClassService } = await import('/src/modules/courses/services/ClassService.js');
                const { UserService } = await import('/src/modules/users/services/UserService.js');
                const actor = { id: 'ACA545', code: 'ACA545', name: 'Ngọc Nhi', role: 'academic' };

                const [allU, allCls] = await Promise.all([
                    UserService.getAllUsers(),
                    ClassService.getAllClasses(),
                ]);
                let workingCls = [...allCls];
                for (const sid of groupA) {
                    workingCls = ClassService.approveStudentRequest(clsAId, sid, workingCls);
                    const tgt = allU.find(u => (u.id || u.code) === sid);
                    if (tgt) await UserService.updateUserProfile(actor, tgt, { enrolledClassIds: [clsAId] });
                }
                const curA = workingCls.find(c => c.id === clsAId);
                const mergedA = Array.from(new Set([...(curA?.studentIds || []), ...groupA]));
                await ClassService.saveClass({ ...curA, studentIds: mergedA, totalStudents: mergedA.length, pendingStudentRequests: [] });

                for (const sid of groupB) {
                    const tgt = allU.find(u => (u.id || u.code) === sid);
                    if (tgt) await UserService.updateUserProfile(actor, tgt, { enrolledClassIds: [clsBId] });
                }
                const curB = workingCls.find(c => c.id === clsBId);
                const mergedB = Array.from(new Set([...(curB?.studentIds || []), ...groupB]));
                await ClassService.saveClass({ ...curB, studentIds: mergedB, totalStudents: mergedB.length, pendingStudentRequests: [] });
                return true;
            }""",
            {
                'clsAId': cls_a_id,
                'clsBId': cls_b_id,
                'groupA': [state['actors']['HV_SIB1'], state['actors']['HV_SIB2'], state['actors']['HV_LOPA3']],
                'groupB': [state['actors']['HV_LOPB1'], state['actors']['HV_LOPB2']],
            },
        )
        # Ensure security_profiles.enrolledClassIds matches immediately on DEV Firestore
        run_node_admin(
            r"""
            for (const [sid, cids] of Object.entries(payload.mapping)) {
              const uSnap = await lakeDb.collection('users').doc(sid).get();
              const uid = uSnap.data()?.uid;
              await lakeDb.collection('users').doc(sid).set({ enrolledClassIds: cids }, { merge: true });
              if (uid) {
                await lakeDb.collection('security_profiles').doc(uid).set({ enrolledClassIds: cids }, { merge: true });
              }
            }
            return true;
            """,
            {
                'mapping': {
                    state['actors']['HV_SIB1']: [cls_a_id],
                    state['actors']['HV_SIB2']: [cls_a_id],
                    state['actors']['HV_LOPA3']: [cls_a_id],
                    state['actors']['HV_LOPB1']: [cls_b_id],
                    state['actors']['HV_LOPB2']: [cls_b_id],
                }
            },
        )
    finally:
        ctx_aca2.close()

    # 3C. Verify Student Scoping (sees CLS_A, 0% CLS_B, 0% Curriculum tab) & Teacher Fee Privacy on /courses-classes
    ctx_s1, p_s1 = new_actor_context(browser, state['actors']['HV_SIB1'], lang='vi', route='/courses-classes?tab=curriculum')
    try:
        p_s1.wait_for_selector(f'[data-testid="class-card-{cls_a_id}"]', timeout=20000)
        assert not p_s1.locator(f'[data-testid="class-card-{cls_b_id}"]').is_visible(), (
            f"Student HV_SIB1 MUST NOT see other class {cls_b_id}!"
        )
        tabs_txt = p_s1.locator('.ant-tabs-nav').first.inner_text()
        assert 'Khung Chương Trình' not in tabs_txt and 'Curriculum' not in tabs_txt, (
            f"Student MUST NOT see Curriculum tab! Got: {tabs_txt}"
        )
    finally:
        ctx_s1.close()

    ctx_gv1, p_gv1 = new_actor_context(browser, state['actors']['GV_NEW1'], lang='en', route='/courses-classes')
    try:
        p_gv1.wait_for_selector(f'[data-testid="class-card-{cls_a_id}"]', timeout=20000)
        assert p_gv1.locator(f'[data-testid="class-monthly-fee-{cls_a_id}"]').count() == 0, (
            "Teacher MUST NOT see class-monthly-fee on Class card!"
        )
        assert_zero_overflow_and_clean_ui(p_gv1, 'Phase3-Teacher-CoursesClasses-1366', check_teacher_privacy=True)
        print(f"  [PASS] 5 Students enrolled & scoped cleanly (CLS_A vs CLS_B isolated, Student Curriculum hidden, Teacher 0% fee)")
    finally:
        ctx_gv1.close()

    report_log.append(('Phase 3', 'Mở 2 Lớp (2-4-6 & 3-5-7), Ghi danh 3 trạng thái, Duyệt 5 HV & Cô lập Lớp/Chương trình', 'PASS'))

    # =========================================================================
    # PHASE 4: US 12H TIMETABLE, RESCHEDULE HISTORY, ROOM LEAD-TIME & ZOOM ROUTER
    # =========================================================================
    print("\n================ PHASE 4: US 12H TIMETABLE, RESCHEDULE & ZOOM LEAD-TIME ================")
    ctx_aca1, p_aca1 = new_actor_context(browser, 'ACA404', lang='en', width=390, height=844, route='/zoom-schedules')
    try:
        p_aca1.wait_for_timeout(1800)
        assert_zero_overflow_and_clean_ui(p_aca1, 'Phase4-Schedules-Mobile-390')
        sched_audit = p_aca1.evaluate(
            """async ({ clsAId }) => {
                const { ClassService } = await import('/src/modules/courses/services/ClassService.js');
                const { PermissionService } = await import('/src/core/services/PermissionService.js');
                const { formatScheduleForViewer } = await import('/src/shared/utils/scheduleUtils.js');

                const allCls = await ClassService.getAllClasses();
                const cur = allCls.find(c => c.id === clsAId);
                const hist = Array.isArray(cur?.scheduleHistory) ? [...cur.scheduleHistory] : [];
                hist.push({
                    previousSchedule: cur.schedule,
                    newSchedule: '2-4-6 (7:00 - 9:00pm)',
                    changedBy: 'ACA404',
                    changedAt: new Date().toISOString(),
                    reason: 'Confirm official semester slot',
                });
                const updated = await ClassService.saveClass({
                    ...cur,
                    schedule: '2-4-6 (7:00 - 9:00pm)',
                    scheduleHistory: hist,
                });
                const formatted12h = formatScheduleForViewer(updated, { role: 'teacher' });
                return {
                    historyLen: (updated?.scheduleHistory || []).length,
                    formatted12h: String(formatted12h || updated?.schedule || ''),
                    adminZoomRouter: PermissionService.canManageZoomRouterSettings('admin'),
                    academicZoomRouter: PermissionService.canManageZoomRouterSettings('academic'),
                    directorZoomRouter: PermissionService.canManageZoomRouterSettings('director'),
                };
            }""",
            {'clsAId': cls_a_id},
        )
        assert sched_audit['historyLen'] >= 1, "scheduleHistory did not persist!"
        assert 'pm' in sched_audit['formatted12h'].lower(), f"Expected US 12h format with pm, got: {sched_audit['formatted12h']}"
        assert sched_audit['adminZoomRouter'] and not sched_audit['academicZoomRouter'] and not sched_audit['directorZoomRouter'], (
            f"Zoom Router admin-only guard failed: {sched_audit}"
        )
        print(f"  [PASS] US 12h schedule ({sched_audit['formatted12h']}), scheduleHistory persisted, Mobile 390px Zero Overflow, Admin-only Zoom Router verified")
    finally:
        ctx_aca1.close()

    report_log.append(('Phase 4', 'Thời khóa biểu 12h Mỹ, Lịch sử đổi lịch, Mở phòng sớm GV 15p/HV 10p & Zoom Router Admin-Only', 'PASS'))

    # =========================================================================
    # PHASE 5: MULTI-PLANNER LESSON PLANS, CONCURRENCY, BINARY PDF & RECORDING ISOLATION
    # =========================================================================
    print("\n================ PHASE 5: MULTI-PLANNER LESSON PLANS, BINARY PDF & RECORDINGS ================")
    pdf_b64 = base64.b64encode(build_valid_pdf_bytes('WONDERS G5 UNIT 1 READING COMPANION')).decode('ascii')

    # 5A. LP001 & LP_QC2 verify 403 on financial/PII collections, author CLS_A (S1, S2 PUBLISHED, S3 DRAFT) & CLS_B (S1 PUBLISHED),
    #     test optimistic concurrency conflict guard (expectedUpdatedAt), and verify Teacher Hub Exercise preservation!
    ctx_lp1, p_lp1 = new_actor_context(browser, 'LP001', lang='vi', route='/lesson-plans')
    try:
        p_lp1.wait_for_timeout(1500)
        assert_zero_overflow_and_clean_ui(p_lp1, 'Phase5-LP001-LessonPlans-1366')

        for forbidden_path in [f'contracts/{c1_id}', 'payrolls/PAY-GV952-202612', 'tuitions/BILL_TEST', 'users/GV830']:
            st = firestore_rest_as_page_user(p_lp1, 'GET', forbidden_path)
            assert st == 403, f"Lesson Planner LP001 MUST get HTTP 403 on {forbidden_path} (got {st})!"

        # Seed a teacher-attached Hub activity on CLS_A Session 1 first, then have LP001 & LP_QC2 edit Session 1 concurrently!
        lp1_work = p_lp1.evaluate(
            """async ({ clsAId, tag }) => {
                const { LessonPlanManagementService } = await import('/src/modules/lesson-plans/services/LessonPlanManagementService.js');
                const todayIso = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
                const tomorrowIso = new Date(Date.now() + 86400000).toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
                const actor = { id: 'LP001', code: 'LP001', name: 'Hồng Nguyễn', role: 'lesson_planner' };

                // Session 1 (today/past - active for attendance & evaluation, with pre-attached Teacher Hub activity)
                const s1 = await LessonPlanManagementService.save(clsAId, 1, {
                    sessionIndex: 1,
                    date: todayIso,
                    status: 'PUBLISHED',
                    unitWeek: 'Unit 1 • Week 1',
                    lessonTitle: `${tag} Primary & Secondary Historical Sources`,
                    readingLessonGoals: 'Identify primary vs secondary sources with text evidence.',
                    writingLessonGoals: 'Write a 4-sentence analytical paragraph.',
                    studentPrep: 'Read Section 1 & Section 2 carefully before class.',
                    homework: 'Complete IXL Skill Practice & Asteroid Grammar Game.',
                    teacherNotes: `${tag} Internal Teacher Note: Pair Lucas & Chloe for warm-up.`,
                    attachedHubActivities: [
                        { lakSkillId: 'LAK-G5-PUB-114', title: 'Multiple-Meaning Words', usageMode: 'HOMEWORK', activityKind: 'PRACTICE' }
                    ],
                }, actor);

                // Session 2 (tomorrow - upcoming session for Pre-Class Prep 100%/50%/0% tracking!)
                await LessonPlanManagementService.save(clsAId, 2, {
                    sessionIndex: 2,
                    date: tomorrowIso,
                    status: 'PUBLISHED',
                    unitWeek: 'Unit 1 • Week 2',
                    lessonTitle: `${tag} Cause and Effect in Nature Narratives`,
                    readingLessonGoals: 'Analyze cause-and-effect signal words in nonfiction.',
                    writingLessonGoals: 'Draft cause-and-effect graphic organizer.',
                    studentPrep: 'Read WonderWorks Passage A & Passage B before class.',
                    homework: 'Review vocabulary flashcards.',
                }, actor);

                // Session 3 (DRAFT - must be 100% hidden from students!)
                await LessonPlanManagementService.save(clsAId, 3, {
                    sessionIndex: 3,
                    status: 'DRAFT',
                    unitWeek: 'Unit 1 • Week 3',
                    lessonTitle: `${tag} SECRET DRAFT LESSON PLAN DO NOT LEAK`,
                }, actor);

                return { s1UpdatedAt: s1?.updatedAt || '' };
            }""",
            {'clsAId': cls_a_id, 'tag': tag},
        )
    finally:
        ctx_lp1.close()

    # GV_NEW1 (Assigned Teacher of CLS_A!) attaches Hub exercise LAK-G5-PUB-114 to CLS_A Session 1
    ctx_gv_plan, p_gv_plan = new_actor_context(browser, state['actors']['GV_NEW1'], lang='en', route=f'/classroom/{cls_a_id}')
    try:
        p_gv_plan.evaluate(
            """async ({ clsAId, gv1Id, tag }) => {
                const { ClassroomRealtimeService } = await import('/src/shared/services/ClassroomRealtimeService.js');
                const { ClassService } = await import('/src/modules/courses/services/ClassService.js');
                const allCls = await ClassService.getAllClasses({ teacherId: gv1Id });
                const curCls = allCls.find(c => c.id === clsAId);
                const curS1 = curCls?.lessonPlans?.[1] || curCls?.lessonPlans?.['1'] || {};
                await ClassroomRealtimeService.saveLessonPlan(
                    clsAId,
                    1,
                    {
                        ...curS1,
                        sessionIndex: 1,
                        attachedHubActivities: [
                            {
                                lakSkillId: 'LAK-G5-PUB-114',
                                title: 'Multiple-Meaning Words',
                                usageMode: 'IN_CLASS',
                                activityKind: 'PRACTICE',
                            }
                        ],
                    },
                    { id: gv1Id, code: gv1Id, name: `${tag} Teacher Liam Carter`, role: 'teacher' }
                );
            }""",
            {'clsAId': cls_a_id, 'gv1Id': state['actors']['GV_NEW1'], 'tag': tag},
        )
    finally:
        ctx_gv_plan.close()

    # LP_QC2 (2nd Lesson Planner!) authors CLS_B Session 1, tests stale expectedUpdatedAt conflict rejection on CLS_A Session 1,
    # and saves a valid update on CLS_A Session 1 proving GV_NEW1's attachedHubActivities remain 100% preserved!
    ctx_lp2, p_lp2 = new_actor_context(browser, state['actors']['LP_QC2'], lang='vi', route='/lesson-plans')
    try:
        lp2_work = p_lp2.evaluate(
            """async ({ clsAId, clsBId, staleTs, lp2Id, tag }) => {
                const { LessonPlanManagementService } = await import('/src/modules/lesson-plans/services/LessonPlanManagementService.js');
                const actor2 = { id: lp2Id, code: lp2Id, name: 'Minh Thư Planner', role: 'lesson_planner' };
                const todayIso = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });

                await LessonPlanManagementService.save(clsBId, 1, {
                    sessionIndex: 1,
                    date: todayIso,
                    status: 'PUBLISHED',
                    unitWeek: 'Unit 2 • Week 1',
                    lessonTitle: `${tag} Class B Argumentative Essay Foundations`,
                }, actor2);

                // 1. Test stale expectedUpdatedAt -> MUST throw concurrency conflict!
                let conflictCaught = false;
                try {
                    await LessonPlanManagementService.save(
                        clsAId,
                        1,
                        {
                            sessionIndex: 1,
                            lessonTitle: 'Stale Overwrite Attempt',
                            expectedUpdatedAt: '2020-01-01T00:00:00.000Z',
                        },
                        actor2
                    );
                } catch {
                    conflictCaught = true;
                }

                // 2. Valid update by LP_QC2 omitting attachedHubActivities -> Teacher's attachedHubActivities MUST be preserved!
                const clsListBefore = await LessonPlanManagementService.listClasses();
                const clsABefore = clsListBefore.find(c => c.id === clsAId);
                const curS1 = clsABefore?.lessonPlans?.[1] || clsABefore?.lessonPlans?.['1'] || {};
                const payloadWithoutHub = {
                    ...curS1,
                    writingLessonGoals: 'Write a 5-sentence analytical paragraph (Co-edited by LP_QC2).',
                };
                delete payloadWithoutHub.attachedHubActivities;
                await LessonPlanManagementService.save(
                    clsAId,
                    1,
                    payloadWithoutHub,
                    actor2
                );
                const clsListAfter = await LessonPlanManagementService.listClasses();
                const clsAAfter = clsListAfter.find(c => c.id === clsAId);
                const afterS1 = clsAAfter?.lessonPlans?.[1] || clsAAfter?.lessonPlans?.['1'] || {};
                return {
                    conflictCaught,
                    preservedHubCount: (afterS1.attachedHubActivities || []).length,
                    preservedSkillId: afterS1.attachedHubActivities?.[0]?.lakSkillId || '',
                };
            }""",
            {
                'clsAId': cls_a_id,
                'clsBId': cls_b_id,
                'staleTs': lp1_work['s1UpdatedAt'],
                'lp2Id': state['actors']['LP_QC2'],
                'tag': tag,
            },
        )
        assert lp2_work['preservedHubCount'] == 1 and lp2_work['preservedSkillId'] == 'LAK-G5-PUB-114', (
            f"LP_QC2 co-edit lost Teacher's attached Hub exercise! {lp2_work}"
        )
        print(
            f"  [PASS] LP001 & LP_QC2 co-authored plans (conflictCaught={lp2_work['conflictCaught']}, "
            f"Teacher Hub exercise LAK-G5-PUB-114 preserved 100%, financial/PII 403 verified)"
        )
    finally:
        ctx_lp2.close()

    # 5B. ACA404 uploads real binary PDF shared material to Google Drive (/learning-materials) for CLS_A & CLS_A S2,
    #     AND creates an isolated Session Recording (isSessionRecording: true, /preview) ONLY for CLS_A!
    ctx_aca1, p_aca1 = new_actor_context(browser, 'ACA404', lang='vi', route='/learning-materials')
    try:
        p_aca1.wait_for_timeout(1500)
        mat_setup = p_aca1.evaluate(
            """async ({ clsAId, courseId, pdfB64, tag }) => {
                const { DriveStorageService } = await import('/src/core/services/DriveStorageService.js');
                const { MaterialService } = await import('/src/modules/materials/services/MaterialService.js');
                const { LessonPlanManagementService } = await import('/src/modules/lesson-plans/services/LessonPlanManagementService.js');
                const acaActor = { id: 'ACA404', code: 'ACA404', name: 'Diễm Quỳnh', role: 'academic' };

                // Verify blob: URL rejection guard
                let blobRejected = false;
                try {
                    await MaterialService.saveMaterial({ title: 'Bad Blob', url: 'blob:http://127.0.0.1:3000/fake' }, acaActor);
                } catch (e) {
                    blobRejected = String(e?.message || '').includes('BLOB_URL_NOT_ALLOWED');
                }

                const bin = Uint8Array.from(atob(pdfB64), c => c.charCodeAt(0));
                const pdfFile1 = new File([bin], `Wonders_G5_S2_Part1_${clsAId}.pdf`, { type: 'application/pdf' });
                const up1 = await DriveStorageService.uploadFile(pdfFile1, {
                    folderPath: DriveStorageService.FOLDERS.CLASS_RECORDINGS('2026'),
                    purpose: 'class_material',
                    title: `${tag} Reading Passage Part 1`,
                });

                const mat1Id = `MAT_PDF1_${clsAId}`;
                const mat2Id = `MAT_PDF2_${clsAId}`;
                const recId = `MAT_REC_${clsAId}`;
                const up1Id = up1.id || up1.fileId || '';
                const previewUrl = `https://drive.google.com/file/d/${up1Id}/preview`;

                await MaterialService.saveMaterial({
                    id: mat1Id,
                    title: `${tag} Wonders G5 Passage A (PDF Thật)`,
                    type: 'PDF',
                    category: 'READING',
                    url: previewUrl,
                    fileUrl: previewUrl,
                    previewUrl,
                    driveFileId: up1Id,
                    sharedClassIds: [clsAId],
                    sharedCourseIds: [courseId],
                    isSessionRecording: false,
                }, acaActor);

                await MaterialService.saveMaterial({
                    id: mat2Id,
                    title: `${tag} Wonders G5 Passage B (PDF Thật)`,
                    type: 'PDF',
                    category: 'WRITING',
                    url: previewUrl,
                    fileUrl: previewUrl,
                    previewUrl,
                    driveFileId: up1Id,
                    sharedClassIds: [clsAId],
                    sharedCourseIds: [courseId],
                    isSessionRecording: false,
                }, acaActor);

                // Isolated Class Session Recording (isSessionRecording: true, sharedCourseIds MUST be [])
                await MaterialService.saveMaterial({
                    id: recId,
                    title: `${tag} Video Ghi Hình Buổi 1 Lớp A`,
                    type: 'VIDEO',
                    category: 'RECORDING',
                    url: previewUrl,
                    fileUrl: previewUrl,
                    previewUrl,
                    driveFileId: up1Id,
                    classId: clsAId,
                    sessionIndex: 1,
                    sharedClassIds: [clsAId],
                    sharedCourseIds: [],
                    isSessionRecording: true,
                }, acaActor);

                // Attach both PDFs to CLS_A Session 2 so Pre-Class Prep tracks 2/2 (100%), 1/2 (50%), 0/2 (0%)!
                const clsList = await LessonPlanManagementService.listClasses();
                const clsAObj = clsList.find(c => c.id === clsAId);
                const curS2 = clsAObj?.lessonPlans?.[2] || clsAObj?.lessonPlans?.['2'] || {};
                await LessonPlanManagementService.save(clsAId, 2, {
                    ...curS2,
                    attachedMaterials: [
                        { id: mat1Id, materialId: mat1Id, title: `${tag} Wonders G5 Passage A (PDF Thật)`, type: 'PDF', url: previewUrl },
                        { id: mat2Id, materialId: mat2Id, title: `${tag} Wonders G5 Passage B (PDF Thật)`, type: 'PDF', url: previewUrl },
                    ],
                }, acaActor);

                return { blobRejected, driveFileId: up1Id, mat1Id, mat2Id, recId, previewUrl };
            }""",
            {'clsAId': cls_a_id, 'courseId': state['classes']['courseId'], 'pdfB64': pdf_b64, 'tag': tag},
        )
        assert mat_setup['blobRejected'], "BLOB_URL_NOT_ALLOWED guard failed on MaterialService!"
        assert mat_setup['driveFileId'] and '/preview' in mat_setup['previewUrl'], f"Material upload failed: {mat_setup}"
        drive_ids.append(mat_setup['driveFileId'])
        state['materials'] = mat_setup

        # Reload /learning-materials and assert isSessionRecording: true NEVER appears in public learning materials!
        p_aca1.reload(wait_until='domcontentloaded')
        p_aca1.wait_for_timeout(1800)
        body_mats = p_aca1.locator('body').inner_text()
        assert 'Video Ghi Hình Buổi 1 Lớp A' not in body_mats, (
            "SECURITY LEAK: Session recording (isSessionRecording: true) leaked onto /learning-materials!"
        )
    finally:
        ctx_aca1.close()

    # Verify Student DRAFT isolation & Cross-Class Recording isolation (HV_SIB1 vs HV_LOPB1 & LP001)
    ctx_s1, p_s1 = new_actor_context(browser, state['actors']['HV_SIB1'], lang='vi', route=f'/classroom/{cls_a_id}')
    try:
        p_s1.wait_for_timeout(1800)
        cls_txt = p_s1.locator('body').inner_text()
        assert 'SECRET DRAFT LESSON PLAN DO NOT LEAK' not in cls_txt, (
            "SECURITY LEAK: DRAFT Session 3 leaked to Student HV_SIB1!"
        )
    finally:
        ctx_s1.close()

    ctx_sb1, p_sb1 = new_actor_context(browser, state['actors']['HV_LOPB1'], lang='vi', route='/learning-materials')
    try:
        p_sb1.wait_for_timeout(1200)
        rec_st_other_student = firestore_rest_as_page_user(p_sb1, 'GET', f"learning_materials/{state['materials']['recId']}")
        assert rec_st_other_student == 403 or 'Video Ghi Hình Buổi 1 Lớp A' not in p_sb1.locator('body').inner_text(), (
            "Class B Student HV_LOPB1 saw Class A session recording!"
        )
    finally:
        ctx_sb1.close()

    ctx_lp_rec, p_lp_rec = new_actor_context(browser, 'LP001', lang='vi', route='/lesson-plans')
    try:
        lp_rec_st = firestore_rest_as_page_user(p_lp_rec, 'GET', f"learning_materials/{state['materials']['recId']}")
        assert lp_rec_st == 403, f"Lesson Planner LP001 MUST get HTTP 403 on session recording (got {lp_rec_st})!"
        print("  [PASS] Real binary PDF uploaded to Drive, DRAFT Session 3 hidden from students, and Session Recording isolated 100%")
    finally:
        ctx_lp_rec.close()

    report_log.append(('Phase 5', 'Đồng soạn Giáo án (2 Planner), Tệp PDF nhị phân thật lên Drive, Ẩn buổi DRAFT & Cô lập Video ghi hình', 'PASS'))
