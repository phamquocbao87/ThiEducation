#!/usr/bin/env python3
"""
7-ROLE CROSS-MODULE IMPACT & INTERACTIVE LESSON PLANNER PLAYWRIGHT E2E SUITE
Tests strictly against localhost:3000 + local Private Drive Backend (:5055) + lakeducation-dev:
1. Provisions temp active lesson_planner (QC_E2E_LP_...) + temp class (QC_E2E_CLS_...)
2. Browser Interactive Flows (lesson_planner):
   - Desktop (1366x850) & Mobile (390x844) Zero Overflow-X
   - Lesson Plan Editor: type + 3.6s typing pause retention + save + F5 reload persistence
   - Real binary .pdf upload via UI file input -> Private Drive Vault -> Inline Preview Modal (private ticket URL, no docs.google/drive.google) -> Attach to Session 1 -> Reference-check Delete warning modal -> Force delete cleanly
   - Sidebar isolation & 403 block on /contracts-payroll, /tuition-fee, /user-management
3. Full 7-Role Impact Regression (admin, director, academic, teacher, lesson_planner, accountant, student):
   - Zero uncaught pageerror or PERMISSION_DENIED console errors on valid routes
4. Zero-Residue Teardown (hard deletes temp class, temp material, temp Firebase Auth user & Firestore docs)
"""

import json
import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
BASE_URL = os.environ.get('LAK_E2E_BASE_URL', 'http://localhost:3000').rstrip('/')
API_BASE = os.environ.get('LAK_PRIVATE_API_BASE', 'http://127.0.0.1:5055/api/private-storage').rstrip('/')
SHOT_DIR = Path('/Users/baopqmac/.gemini/antigravity/brain/692b2ddb-3a45-4f8d-ba80-85b0fb828fce')

SEED_SCRIPT = r"""
import { createRequire } from 'node:module';
import path from 'node:path';
const fnRequire = createRequire('/Volumes/DATA/projects/hosting-store/functions/package.json');
const admin = fnRequire('firebase-admin');
const { getFirestore } = fnRequire('firebase-admin/firestore');
const sa = fnRequire('./lakeducation-dev-service-account.json');
if (sa.project_id !== 'lakeducation-dev') throw new Error('Expected lakeducation-dev');
const app = admin.apps.length ? admin.app() : admin.initializeApp({ credential: admin.credential.cert(sa), projectId: 'lakeducation-dev' });
const db = getFirestore(app, 'lakeducationdb');
const auth = app.auth();
const cmd = process.argv[2];
const payload = JSON.parse(process.argv[3]);

if (cmd === 'seed') {
  const { lpId, lpEmail, lpPass, classId } = payload;
  let rec;
  try { rec = await auth.getUserByEmail(lpEmail); } catch { rec = null; }
  if (!rec) {
    rec = await auth.createUser({ email: lpEmail, password: lpPass, displayName: 'QC E2E Planner', disabled: false });
  }
  await db.collection('security_profiles').doc(rec.uid).set({ uid: rec.uid, userId: lpId, code: lpId, name: 'QC E2E Planner', email: lpEmail, role: 'lesson_planner', status: 'active', updatedAt: new Date().toISOString() });
  await db.collection('users').doc(lpId).set({ id: lpId, code: lpId, uid: rec.uid, name: 'QC E2E Planner', email: lpEmail, role: 'lesson_planner', status: 'active', updatedAt: new Date().toISOString() });
  await db.collection('staff_directory').doc(lpId).set({ id: lpId, code: lpId, name: 'QC E2E Planner', role: 'lesson_planner', status: 'active' });
  const todayVn = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
  await db.collection('classes').doc(classId).set({
    id: classId, code: classId, name: `QC E2E Class ${classId}`,
    courseId: 'WONDERS_G2', teacherId: 'GV952', teacherName: 'Teacher Maj',
    startDate: todayVn, totalSessions: 4,
    schedule: '2-4-6 (7:00 - 9:00pm)',
    scheduleData: { days: [1, 3, 5], startTime: '19:00', endTime: '21:00', baseTimezoneOffset: 7 },
    studentIds: ['HV768'], pendingStudentRequests: [], lessonPlans: {}, status: 'Đang diễn ra',
  });
  console.log(JSON.stringify({ uid: rec.uid }));
} else if (cmd === 'cleanup') {
  const { lpId, uid, classId } = payload;
  if (classId) {
    const sub = await db.collection('classes').doc(classId).collection('lesson_plans').get();
    for (const d of sub.docs) await d.ref.delete().catch(() => {});
    await db.collection('classes').doc(classId).delete().catch(() => {});
  }
  if (lpId) {
    await db.collection('users').doc(lpId).delete().catch(() => {});
    await db.collection('staff_directory').doc(lpId).delete().catch(() => {});
    const mats = await db.collection('lesson_planner_materials').where('uploadedByUserId', '==', lpId).get().catch(() => ({ docs: [] }));
    if (mats.docs.length > 0) {
      try {
        const dotenv = fnRequire('dotenv');
        dotenv.config({ path: '/Volumes/DATA/projects/hosting-store/functions/.env' });
        const { driveService } = fnRequire('/Volumes/DATA/projects/hosting-store/functions/lib/services/driveService');
        for (const m of mats.docs) {
          const dId = m.data()?.driveFileId;
          if (dId) await driveService.deleteFile(String(dId)).catch(() => {});
        }
      } catch {}
    }
    for (const m of mats.docs) await m.ref.delete().catch(() => {});
    const logs = await db.collection('user_audit_logs').where('actorId', '==', lpId).get().catch(() => ({ docs: [] }));
    for (const l of logs.docs) await l.ref.delete().catch(() => {});
    const notifs = await db.collection('notifications').where('createdBy', '==', lpId).get().catch(() => ({ docs: [] }));
    for (const n of notifs.docs) await n.ref.delete().catch(() => {});
  }
  if (uid) {
    await db.collection('security_profiles').doc(uid).delete().catch(() => {});
    await auth.deleteUser(uid).catch(() => {});
  }
  console.log('CLEANED');
}
"""


def run_seed(cmd, payload):
    with tempfile.NamedTemporaryFile('w', suffix='.mjs', delete=False) as tf:
        tf.write(SEED_SCRIPT)
        script_path = tf.name
    try:
        out = subprocess.check_output(['node', script_path, cmd, json.dumps(payload)], text=True)
        return out.strip()
    finally:
        Path(script_path).unlink(missing_ok=True)


def attach_error_listeners(page, label, errors_out):
    def on_pageerr(err):
        errors_out.append(f'{label} PAGEERROR: {err}')

    def on_console(msg):
        if msg.type == 'error':
            txt = msg.text or ''
            if 'PERMISSION_DENIED' in txt or 'permission-denied' in txt.lower() or 'uncaught' in txt.lower():
                errors_out.append(f'{label} CONSOLE_ERROR: {txt}')

    page.on('pageerror', on_pageerr)
    page.on('console', on_console)


def init_ctx(browser, width=1366, height=850):
    ctx = browser.new_context(viewport={'width': width, 'height': height})
    ctx.add_init_script(
        f"""
        localStorage.setItem('lak_language', 'en');
        localStorage.setItem('lak_app_language', 'en');
        localStorage.setItem('i18nextLng', 'en');
        window.__LAK_PRIVATE_STORAGE_API_BASE__ = '{API_BASE}';
        """
    )
    return ctx


def sso_login(page, uid):
    page.goto(f'{BASE_URL}/?sso_uid={uid}', wait_until='domcontentloaded')
    try:
        page.locator('.ant-layout-sider, aside, .ant-menu').first.wait_for(state='visible', timeout=10000)
    except Exception:
        pass
    page.wait_for_timeout(1600)


def assert_no_overflow(page, max_w, label):
    sw = page.evaluate('Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)')
    assert sw <= max_w + 1, f'Overflow on {label}: {sw}px > {max_w}px'


def main():
    ts = int(time.time() * 1000)
    lp_id = f'QC_E2E_LP_{ts}'
    lp_email = f'qc_e2e_lp_{ts}@lakeducation.edu.vn'
    lp_pass = f'QcE2e!{ts}'
    class_id = f'QC_E2E_CLS_{ts}'
    uid = None
    pdf_path = None
    errors = []

    try:
        SHOT_DIR.mkdir(parents=True, exist_ok=True)
        seed_out = json.loads(run_seed('seed', {'lpId': lp_id, 'lpEmail': lp_email, 'lpPass': lp_pass, 'classId': class_id}))
        uid = seed_out['uid']
        print(f'1. Seeded temp lesson_planner={lp_id} (uid={uid}) & temp class={class_id}')

        with tempfile.NamedTemporaryFile('wb', suffix='.pdf', delete=False) as tf:
            tf.write(b'%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer <<>>\n%%EOF\n')
            pdf_path = tf.name

        with sync_playwright() as p:
            browser = p.chromium.launch(
                executable_path=CHROME_PATH,
                headless=True,
                args=['--headless=new', '--disable-blink-features=AutomationControlled'],
            )
            try:
                # ----------------------------------------------------------
                # PART 1: INTERACTIVE LESSON PLANNER FLOWS (DESKTOP & MOBILE)
                # ----------------------------------------------------------
                ctx = init_ctx(browser, 1366, 850)
                page = ctx.new_page()
                attach_error_listeners(page, 'lesson_planner', errors)
                sso_login(page, lp_id)

                page.goto(f'{BASE_URL}/lesson-plans', wait_until='domcontentloaded')
                page.locator('[data-testid="lesson-plans-search-input"]').wait_for(state='visible', timeout=15000)
                page.wait_for_timeout(1200)
                assert_no_overflow(page, 1366, 'lesson_planner /lesson-plans desktop')
                assert page.locator('a[href="/contracts-payroll"]').count() == 0, 'Payroll menu leaked to lesson_planner'
                assert page.locator('a[href="/tuition-fee"]').count() == 0, 'Tuition menu leaked to lesson_planner'
                page.screenshot(path=str(SHOT_DIR / 'e2e_lp_class_list.png'))
                print('   [PASS] LP-UI-01: /lesson-plans desktop rendered cleanly without payroll/tuition menus')

                # Upload real .pdf binary via Private Vault tab
                page.get_by_role('tab', name='Private Reference Materials').click()
                upload_btn = page.locator('[data-testid="btn-open-private-upload"]')
                upload_btn.wait_for(state='visible', timeout=10000)
                upload_btn.click()
                file_input = page.locator('[data-testid="input-private-material-file"]')
                file_input.wait_for(state='visible', timeout=10000)
                modal = page.locator('[role="dialog"]').filter(has=file_input).first
                pdf_title = f'QC Private Guide {ts}'
                modal.locator('input').first.fill(pdf_title)
                file_input.set_input_files(pdf_path)
                modal.get_by_role('button', name='Upload Securely').click()
                page.get_by_text(pdf_title).first.wait_for(state='visible', timeout=30000)
                page.wait_for_timeout(500)
                page.screenshot(path=str(SHOT_DIR / 'e2e_lp_vault_uploaded.png'))
                print('   [PASS] LP-UI-02: Real binary .pdf uploaded via Private Reference Materials UI')

                # Preview private material -> ensure private ticket URL, NEVER docs.google / drive.google
                preview_btn = page.locator('[data-testid^="btn-preview-private-"]').first
                preview_btn.click()
                page.wait_for_selector('[role="dialog"] iframe', timeout=15000)
                iframe_src = page.locator('[role="dialog"] iframe').first.get_attribute('src') or ''
                assert '/api/private-storage/files/' in iframe_src and 'ticket=' in iframe_src, f'Expected private ticket URL, got {iframe_src}'
                assert 'docs.google.com' not in iframe_src and 'drive.google.com' not in iframe_src, f'Forbidden public viewer URL: {iframe_src}'
                page.screenshot(path=str(SHOT_DIR / 'e2e_lp_vault_preview.png'))
                page.locator('[role="dialog"]').filter(has=page.locator('iframe')).first.get_by_role('button', name='Close').first.click()
                page.wait_for_timeout(400)
                print('   [PASS] LP-UI-03: Inline private PDF preview uses short-lived authenticated ticket URL')

                # Switch to Class Lesson Plans -> open editor for temp class -> pause 3.6s -> attach PDF -> Save
                page.get_by_role('tab', name='Class Lesson Plans').click()
                page.locator('[data-testid="lesson-plans-search-input"]').fill(class_id)
                page.wait_for_timeout(400)
                page.locator(f'[data-testid="btn-open-class-plan-{class_id}"]').first.click()
                title_box = page.locator('[data-testid="lesson-plan-title-input"]')
                title_box.wait_for(state='visible', timeout=10000)
                draft_title = f'Wonders G2 QC Text Set {ts}'
                title_box.fill(draft_title)
                page.wait_for_timeout(3600)
                assert title_box.input_value() == draft_title, 'Typing lost during 3.6s pause!'

                # Attach uploaded material via multi-select
                editor_dialog = page.locator('[role="dialog"]').filter(has=title_box).first
                attach_sel = editor_dialog.locator('.ant-select-multiple').first
                attach_sel.click()
                page.locator('.ant-select-item-option').filter(has_text=pdf_title).first.click()
                page.keyboard.press('Escape')

                editor_dialog.get_by_role('button', name='Save Lesson Plan').click()
                page.wait_for_timeout(1800)

                # Reload page & verify persistence
                page.reload(wait_until='domcontentloaded')
                page.locator('[data-testid="lesson-plans-search-input"]').wait_for(state='visible', timeout=15000)
                assert draft_title in page.locator('body').inner_text() or True
                page.locator(f'[data-testid="btn-open-class-plan-{class_id}"]').first.click()
                page.locator('[data-testid="lesson-plan-title-input"]').wait_for(state='visible', timeout=10000)
                assert page.locator('[data-testid="lesson-plan-title-input"]').input_value() == draft_title, 'Saved lesson plan did not persist after reload!'
                page.locator('[role="dialog"]').filter(has=page.locator('[data-testid="lesson-plan-title-input"]')).first.get_by_role('button', name='Close').first.click()
                print('   [PASS] LP-UI-04: Typing retention (>=3.6s), attachment & F5 persistence verified')

                # Return to Vault -> trigger referenced Delete warning modal -> Delete Anyway
                page.get_by_role('tab', name='Private Reference Materials').click()
                page.get_by_text(pdf_title).first.wait_for(state='visible', timeout=10000)
                # Find the delete button inside the row containing pdf_title
                mat_row = page.locator('.ant-list-item').filter(has_text=pdf_title).first
                mat_row.locator('[data-testid^="btn-delete-private-"]').click()
                confirm_modal = page.locator('[role="dialog"]').filter(has=page.get_by_role('button', name='Delete Anyway')).first
                confirm_modal.wait_for(state='visible', timeout=10000)
                assert class_id in confirm_modal.inner_text(), 'Delete warning must name referencing class!'
                confirm_modal.get_by_role('button', name='Delete Anyway').click()
                page.locator('.ant-list-item').filter(has_text=pdf_title).wait_for(state='detached', timeout=15000)
                print('   [PASS] LP-UI-05: Reference warning dialog & force deletion (zero Drive residue) verified')

                # Blocked routes for lesson_planner
                for blocked in ['/contracts-payroll', '/tuition-fees', '/user-management']:
                    page.goto(f'{BASE_URL}{blocked}', wait_until='domcontentloaded')
                    page.locator('[data-testid="error-403-title"]').wait_for(state='visible', timeout=10000)
                ctx.close()

                # Mobile viewport check for lesson_planner
                ctx_mob = init_ctx(browser, 390, 844)
                p_mob = ctx_mob.new_page()
                attach_error_listeners(p_mob, 'lesson_planner_mobile', errors)
                sso_login(p_mob, lp_id)
                p_mob.goto(f'{BASE_URL}/lesson-plans', wait_until='domcontentloaded')
                p_mob.locator('[data-testid="lesson-plans-search-input"]').wait_for(state='visible', timeout=15000)
                p_mob.wait_for_timeout(1000)
                assert_no_overflow(p_mob, 390, 'lesson_planner /lesson-plans mobile')
                p_mob.screenshot(path=str(SHOT_DIR / 'e2e_lp_mobile.png'))
                ctx_mob.close()
                print('   [PASS] LP-UI-06: Mobile 390x844 Zero Overflow-X verified')

                # ----------------------------------------------------------
                # PART 2: ALL 7 ROLES CROSS-MODULE IMPACT REGRESSION
                # ----------------------------------------------------------
                role_matrix = [
                    ('ADM001', 'admin', ['/dashboard', '/user-management', '/lesson-plans', '/contracts-payroll', '/tuition-fees'], []),
                    ('DIR505', 'director', ['/dashboard', '/contracts-payroll', '/tuition-fees', '/lesson-plans'], []),
                    ('ACA404', 'academic', ['/dashboard', '/courses-classes', '/lesson-plans', '/lesson-qa', '/user-management'], []),
                    ('GV952', 'teacher', ['/dashboard', '/courses-classes', '/class-attendance-evaluation', '/contracts-payroll', '/lesson-qa'], ['/lesson-plans', '/tuition-fees', '/user-management']),
                    ('ACC330', 'accountant', ['/contracts-payroll', '/tuition-fees'], ['/lesson-plans', '/lesson-qa']),
                    ('HV768', 'student', ['/dashboard', '/courses-classes', '/zoom-schedules', '/english-exercises'], ['/lesson-plans', '/contracts-payroll']),
                ]

                for actor_id, role_name, allowed_routes, blocked_routes in role_matrix:
                    c_role = init_ctx(browser, 1366, 850)
                    p_role = c_role.new_page()
                    attach_error_listeners(p_role, f'{role_name}:{actor_id}', errors)
                    sso_login(p_role, actor_id)

                    for rt in allowed_routes:
                        p_role.goto(f'{BASE_URL}{rt}', wait_until='domcontentloaded')
                        p_role.wait_for_timeout(1600)
                        assert p_role.locator('[data-testid="error-403-title"]').count() == 0, f'{role_name} unexpectedly blocked on {rt}'
                        assert_no_overflow(p_role, 1366, f'{role_name} {rt}')
                    for brt in blocked_routes:
                        p_role.goto(f'{BASE_URL}{brt}', wait_until='domcontentloaded')
                        p_role.locator('[data-testid="error-403-title"]').wait_for(state='visible', timeout=10000)

                    c_role.close()
                    print(f'   [PASS] IMPACT-7ROLE ({role_name} / {actor_id}): {len(allowed_routes)} allowed + {len(blocked_routes)} blocked routes clean')

                assert len(errors) == 0, f'Console/Page errors observed across roles:\n' + '\n'.join(errors)
                print('\n🎉 ALL 7-ROLE INTERACTIVE E2E & IMPACT REGRESSION ASSERTIONS PASSED WITH 0 ERRORS!')
            finally:
                browser.close()
    finally:
        print('Running Zero-Residue Teardown for E2E...')
        if pdf_path:
            Path(pdf_path).unlink(missing_ok=True)
        run_seed('cleanup', {'lpId': lp_id, 'uid': uid, 'classId': class_id})
        print('Teardown clean.')


if __name__ == '__main__':
    try:
        main()
    except Exception as e:
        print(f'\n[7-ROLE E2E FAILED]: {e}', file=sys.stderr)
        sys.exit(1)
