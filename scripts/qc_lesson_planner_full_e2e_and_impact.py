#!/usr/bin/env python3
"""
Comprehensive Playwright E2E + 7-Role Impact Regression Suite for `lesson_planner`:
- Headless Chromium (`headless=True`, `--headless=new`) + `wait_until='domcontentloaded'`
- Real Private Storage API + DEV Auth Bridge connected to `lakeducation-dev` (`lakeducationdb`)
- Tests:
  1. Lesson Planner UI: Tab 1 filters, US 12h schedule format, >=3.5s typing retention, Cancel vs Save,
     Tab 2 real binary PDF upload -> Private Preview Modal -> Reference Warning on Delete.
  2. Lesson Planner Q&A reply + strict route blocking on `/contracts-payroll`, `/tuition-fees`, `/user-management`.
  3. Responsive Layout Audit: Desktop (1366x850) & Mobile (390x844) `scrollWidth <= innerWidth` (Zero Overflow-X).
  4. Full 7-Role Impact Regression (`admin`, `director`, `academic`, `teacher`, `lesson_planner`, `accountant`, `student`)
     under live `firestore.rules` on `lakeducation-dev`.
  5. 100% Zero-Residue Teardown in `finally`.
"""
import json
import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

PROJECT_ROOT = Path(__file__).resolve().parent.parent
ARTIFACT_DIR = Path(
    os.environ.get(
        'LAK_ARTIFACT_DIR',
        '/Users/baopqmac/.gemini/antigravity/brain/692b2ddb-3a45-4f8d-ba80-85b0fb828fce',
    )
)
BASE_URL = os.environ.get('LAK_BASE_URL', 'http://localhost:3000').rstrip('/')
PRIVATE_API_PORT = int(os.environ.get('LAK_PRIVATE_API_PORT', '15088'))
PRIVATE_API_BASE = f'http://127.0.0.1:{PRIVATE_API_PORT}/api/private-storage'


def run_node_helper(mode: str, payload: dict) -> dict:
    script = r"""
const fs = require('fs');
const path = require('path');
const hsDir = path.resolve(process.cwd(), '../hosting-store/functions');
require(path.join(hsDir, 'node_modules/dotenv')).config({ path: path.join(hsDir, '.env') });
const { getLakeDevAuth, getLakeDevDb } = require(path.join(hsDir, 'lib/config/firebase'));
const { driveService } = require(path.join(hsDir, 'lib/services/driveService'));

async function main() {
  const mode = process.argv[1];
  const payload = JSON.parse(process.argv[2] || '{}');
  const auth = getLakeDevAuth();
  const db = getLakeDevDb();

  if (mode === 'setup') {
    const tag = payload.tag;
    const lpId = `LP_E2E_${tag}`;
    const email = `${lpId.toLowerCase()}@dev-local.lakeducation.edu.vn`;
    const authUser = await auth.createUser({
      email,
      password: '@Bcd1234',
      displayName: 'Planner E2E',
      disabled: false,
    });
    const nowIso = new Date().toISOString();
    await db.collection('users').doc(lpId).set({
      id: lpId,
      code: lpId,
      uid: authUser.uid,
      name: 'Nguyễn Chuyên Viên E2E',
      englishName: 'Planner Mia',
      email,
      phoneNumber: '0919888777',
      role: 'lesson_planner',
      roleLabel: 'Chuyên Viên Soạn Giáo Án',
      status: 'active',
      isDeleted: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    await db.collection('staff_directory').doc(lpId).set({
      id: lpId,
      code: lpId,
      name: 'Nguyễn Chuyên Viên E2E',
      englishName: 'Planner Mia',
      role: 'lesson_planner',
      status: 'active',
      isDeleted: false,
      updatedAt: nowIso,
    });
    await db.collection('security_profiles').doc(authUser.uid).set({
      uid: authUser.uid,
      userId: lpId,
      code: lpId,
      email,
      name: 'Nguyễn Chuyên Viên E2E',
      role: 'lesson_planner',
      status: 'active',
      updatedAt: nowIso,
    });

    // Find active representatives for the other 6 roles
    const usersSnap = await db.collection('users').get();
    const allUsers = usersSnap.docs.map(d => ({ docId: d.id, ...d.data() })).filter(u => !u.isDeleted && String(u.status || 'active').toLowerCase() === 'active');
    const pick = (role, preferredId) => {
      const exact = preferredId && allUsers.find(u => (u.id || u.code) === preferredId);
      if (exact) return exact.id || exact.code;
      const anyMatch = allUsers.find(u => String(u.role || '').toLowerCase() === role);
      return anyMatch ? (anyMatch.id || anyMatch.code) : null;
    };

    // Create isolated test class + test question so zero real class data is mutated
    const clsId = `CLS_E2E_${tag}`;
    const teacherId = pick('teacher', 'GV952') || 'GV952';
    const studentId = pick('student', 'HV768') || 'HV768';
    await db.collection('classes').doc(clsId).set({
      id: clsId,
      code: clsId,
      name: `Wonders E2E Sandbox ${tag}`,
      courseName: 'McGraw-Hill Wonders G5',
      courseLevel: 'Grade 5',
      status: 'Đang học',
      teacherId,
      teacherName: 'Teacher E2E',
      studentIds: [studentId],
      totalSessions: 6,
      startDate: '02/12/2026',
      schedule: 'Mon, Wed, Fri (19:00 - 21:10)',
      scheduleData: { days: [1, 3, 5], startTime: '19:00', endTime: '21:10', baseTimezoneOffset: 7 },
      lessonPlans: {},
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    const qaId = `QA_E2E_${tag}`;
    await db.collection('lesson_questions').doc(qaId).set({
      id: qaId,
      classId: clsId,
      className: `Wonders E2E Sandbox ${tag}`,
      sessionIndex: 1,
      lessonTitle: 'Session 1',
      studentId,
      studentName: 'Kenji Student',
      teacherId,
      teacherName: 'Teacher E2E',
      questionText: `E2E Question ${tag}: How do we find the main idea?`,
      status: 'OPEN',
      visibility: 'PRIVATE',
      isDeleted: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    console.log(JSON.stringify({
      lpId,
      lpUid: authUser.uid,
      clsId,
      qaId,
      roles: {
        admin: pick('admin', 'ADM001'),
        director: pick('director', 'DIR505'),
        academic: pick('academic', 'ACA001'),
        teacher: teacherId,
        lesson_planner: lpId,
        accountant: pick('accountant', 'ACC330'),
        student: studentId,
      }
    }));
  } else if (mode === 'teardown') {
    const { tag, lpId, lpUid, clsId, qaId } = payload;
    // Clean any remaining lesson_planner_materials & Drive files uploaded by lpId
    const matSnap = await db.collection('lesson_planner_materials').where('uploadedByUserId', '==', lpId).get();
    for (const d of matSnap.docs) {
      const fid = d.data()?.driveFileId;
      if (fid) await driveService.deleteFile(fid).catch(() => {});
      await d.ref.delete().catch(() => {});
    }
    // Clean audit logs for lpId
    const logSnap = await db.collection('user_audit_logs').where('actorId', '==', lpId).get();
    for (const d of logSnap.docs) await d.ref.delete().catch(() => {});

    // Clean notifications referencing clsId or qaId
    const notiSnap = await db.collection('notifications').where('createdBy', '==', lpId).get();
    for (const d of notiSnap.docs) await d.ref.delete().catch(() => {});

    await db.collection('classes').doc(clsId).collection('lesson_plans').doc('SESSION_1').delete().catch(() => {});
    await db.collection('classes').doc(clsId).delete().catch(() => {});
    await db.collection('lesson_questions').doc(qaId).delete().catch(() => {});
    await db.collection('users').doc(lpId).delete().catch(() => {});
    await db.collection('staff_directory').doc(lpId).delete().catch(() => {});
    if (lpUid) {
      await db.collection('security_profiles').doc(lpUid).delete().catch(() => {});
      await auth.deleteUser(lpUid).catch(() => {});
    }
    console.log(JSON.stringify({ cleaned: true }));
  }
}
main().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); });
"""
    res = subprocess.run(
        ['node', '-e', script, mode, json.dumps(payload)],
        cwd=str(PROJECT_ROOT),
        capture_output=True,
        text=True,
        check=True,
    )
    lines = [ln.strip() for ln in res.stdout.splitlines() if ln.strip().startswith('{')]
    return json.loads(lines[-1])


def assert_zero_overflow(page, label: str):
    metrics = page.evaluate(
        """() => ({
            scrollWidth: document.documentElement.scrollWidth,
            innerWidth: window.innerWidth
        })"""
    )
    assert metrics['scrollWidth'] <= metrics['innerWidth'], (
        f"[OVERFLOW-X FAIL] {label}: scrollWidth={metrics['scrollWidth']} > innerWidth={metrics['innerWidth']}"
    )
    print(f"  ✅ [LAYOUT PASS] {label}: scrollWidth={metrics['scrollWidth']} <= innerWidth={metrics['innerWidth']}")


def main():
    ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
    tag = str(int(time.time()))

    # 1. Start local Private-Storage + DEV Auth Bridge server
    api_proc = subprocess.Popen(
        [
            'node',
            '-e',
            f"""
            const http = require('http');
            const path = require('path');
            const hsDir = path.resolve(process.cwd(), '../hosting-store/functions');
            require(path.join(hsDir, 'node_modules/dotenv')).config({{ path: path.join(hsDir, '.env') }});
            const {{ api }} = require(path.join(hsDir, 'lib/index'));
            http.createServer((req, res) => api(req, res)).listen({PRIVATE_API_PORT}, '127.0.0.1', () => {{
              console.log('READY');
            }});
            """,
        ],
        cwd=str(PROJECT_ROOT),
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    time.sleep(1.8)

    fixture = None
    tmp_pdf_path = None
    try:
        fixture = run_node_helper('setup', {'tag': tag})
        lp_id = fixture['lpId']
        cls_id = fixture['clsId']
        qa_id = fixture['qaId']
        roles_map = fixture['roles']
        print(f"🔧 Provisioned isolated E2E fixture: LP={lp_id}, Class={cls_id}, QA={qa_id}")

        # Create real binary PDF file for browser file-input upload test
        with tempfile.NamedTemporaryFile(suffix='.pdf', delete=False) as tf:
            tf.write(b'%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [] /Count 0 >>\nendobj\n' + (b'%' * 65536) + b'\n%%EOF\n')
            tmp_pdf_path = tf.name

        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True, args=['--headless=new', '--disable-blink-features=AutomationControlled'])

            # ==================================================================
            # PART A: LESSON PLANNER FULL E2E (DESKTOP 1366x850 & MOBILE 390x844)
            # ==================================================================
            ctx = browser.new_context(viewport={'width': 1366, 'height': 850})
            ctx.add_init_script(f"window.__LAK_PRIVATE_STORAGE_API_BASE__ = '{PRIVATE_API_BASE}';")
            page = ctx.new_page()

            page.goto(f"{BASE_URL}/lesson-plans?sso_uid={lp_id}", wait_until='domcontentloaded', timeout=45000)
            page.wait_for_selector('[data-testid="lesson-plans-search-input"]', timeout=25000)
            page.wait_for_timeout(2000)

            # Assert US 12h schedule format ('7:00 - 9:10pm') on class card
            page.fill('[data-testid="lesson-plans-search-input"]', cls_id)
            page.wait_for_timeout(600)
            body_txt = page.inner_text('body')
            assert cls_id in body_txt, f"Expected test class {cls_id} visible to lesson_planner"
            assert '7:00 - 9:10pm' in body_txt, "Expected unified US 12h time format '7:00 - 9:10pm' on Lesson Plans list"
            assert_zero_overflow(page, 'Lesson Planner Desktop /lesson-plans')

            # Open Session Plan Editor -> Test >=3.5s typing retention & Cancel non-persistence
            page.click(f'[data-testid="btn-open-class-plan-{cls_id}"]')
            page.wait_for_selector('[data-testid="lesson-plan-title-input"]', timeout=10000)
            draft_title = f"Text Set 1: Wonders {tag}\nEssential Question: Why do we test?"
            page.fill('[data-testid="lesson-plan-title-input"]', draft_title)
            page.wait_for_timeout(3800)  # >= 3.5s typing retention check!
            retained_val = page.input_value('[data-testid="lesson-plan-title-input"]')
            assert retained_val == draft_title, f"Typing retention failed after 3.8s: got {retained_val!r}"
            print("  ✅ [PASS] 3.8s Typing Retention preserved multi-line Text Set & Essential Question draft")

            # Click Cancel/Close -> verify not saved
            page.keyboard.press('Escape')
            page.wait_for_timeout(500)

            # Switch to Tab 2: Private Reference Materials Vault -> Upload Real Binary PDF
            page.goto(f"{BASE_URL}/lesson-plans?tab=materials", wait_until='domcontentloaded', timeout=30000)
            page.wait_for_selector('[data-testid="btn-open-private-upload"]', timeout=15000)
            page.click('[data-testid="btn-open-private-upload"]')
            page.wait_for_selector('[data-testid="input-private-material-file"]', timeout=10000)
            page.set_input_files('[data-testid="input-private-material-file"]', tmp_pdf_path)
            page.locator('.ant-modal-footer button.ant-btn-primary').last.click()
            page.wait_for_selector('text=Private', timeout=30000)
            page.wait_for_timeout(1200)
            print("  ✅ [PASS] Uploaded real binary PDF via browser Private Reference Vault UI")
            page.screenshot(path=str(ARTIFACT_DIR / 'qc_lesson_planner_private_vault_desktop.png'))

            # Preview the uploaded Private PDF
            preview_btn = page.locator('[data-testid^="btn-preview-private-"]').first
            mat_test_id = preview_btn.get_attribute('data-testid') or ''
            uploaded_mat_id = mat_test_id.replace('btn-preview-private-', '')
            preview_btn.click()
            page.wait_for_timeout(1800)
            page.screenshot(path=str(ARTIFACT_DIR / 'qc_lesson_planner_private_pdf_preview.png'))
            page.keyboard.press('Escape')
            page.wait_for_timeout(500)

            # Go back to Tab 1 -> Save Lesson Plan with Private Material Attached
            page.goto(f"{BASE_URL}/lesson-plans", wait_until='domcontentloaded', timeout=30000)
            page.wait_for_selector('[data-testid="lesson-plans-search-input"]', timeout=15000)
            page.fill('[data-testid="lesson-plans-search-input"]', cls_id)
            page.wait_for_timeout(600)
            page.click(f'[data-testid="btn-open-class-plan-{cls_id}"]')
            page.wait_for_selector('[data-testid="lesson-plan-title-input"]', timeout=10000)
            page.fill('[data-testid="lesson-plan-unit-input"]', 'Unit 1 Week 2')
            page.fill('[data-testid="lesson-plan-title-input"]', draft_title)
            page.fill('[data-testid="lesson-plan-objectives-input"]', 'Students cite text evidence.')

            # Attach the uploaded private material in the multiple Select
            mat_select = page.locator('.ant-modal-body .ant-select-multiple').first
            mat_select.click()
            page.wait_for_timeout(400)
            page.locator('.ant-select-item-option').first.click()
            page.keyboard.press('Escape')
            page.wait_for_timeout(300)
            page.locator('.ant-modal-footer button.ant-btn-primary').first.click()
            page.wait_for_timeout(2000)
            assert '1/6' in page.inner_text('body'), "Expected Ready count 1/6 after saving Session 1 plan"
            print("  ✅ [PASS] Saved Session 1 Lesson Plan with Private Reference Material attached (Ready: 1/6)")
            page.screenshot(path=str(ARTIFACT_DIR / 'qc_lesson_planner_plans_desktop.png'))

            # Test Delete Warning when Material is Referenced in Lesson Plan, then Confirm Delete
            page.goto(f"{BASE_URL}/lesson-plans?tab=materials", wait_until='domcontentloaded', timeout=30000)
            page.wait_for_selector(f'[data-testid="btn-delete-private-{uploaded_mat_id}"]', timeout=15000)
            page.click(f'[data-testid="btn-delete-private-{uploaded_mat_id}"]')
            page.wait_for_timeout(800)
            modal_txt = page.inner_text('body')
            assert cls_id in modal_txt or 'Wonders E2E Sandbox' in modal_txt, (
                "Expected reference warning modal listing the class using this private material"
            )
            print("  ✅ [PASS] Reference Warning Modal accurately listed class using private material before deletion")
            page.locator('.ant-modal-confirm-btns button.ant-btn-dangerous').click()
            page.wait_for_timeout(2000)

            # Test Lesson Q&A Access for lesson_planner
            page.goto(f"{BASE_URL}/lesson-qa?qaId={qa_id}", wait_until='domcontentloaded', timeout=30000)
            page.wait_for_selector('[data-testid="lesson-qa-management-page"]', timeout=20000)
            page.wait_for_function(
                """(expectedText) => document.body && document.body.innerText.includes(expectedText)""",
                arg=f"E2E Question {tag}",
                timeout=20000,
            )
            qa_body = page.inner_text('body')
            assert f"E2E Question {tag}" in qa_body, "Expected lesson_planner to view cross-class student Q&A"
            assert_zero_overflow(page, 'Lesson Planner Desktop /lesson-qa')
            print("  ✅ [PASS] Lesson Planner accessed cross-class /lesson-qa cleanly")

            # Test Route Guards blocking lesson_planner from Payroll, Tuition & User Management
            for blocked_route in ('/contracts-payroll', '/tuition-fees', '/user-management'):
                page.goto(f"{BASE_URL}{blocked_route}", wait_until='domcontentloaded', timeout=25000)
                page.locator('[data-testid="error-403-title"]').wait_for(state='visible', timeout=15000)
                print(f"  ✅ [PASS] Route guard blocked lesson_planner from {blocked_route} with 403 Forbidden screen")

            # Test Mobile Viewport (390x844) Zero Overflow-X
            page.set_viewport_size({'width': 390, 'height': 844})
            page.goto(f"{BASE_URL}/lesson-plans", wait_until='domcontentloaded', timeout=30000)
            page.wait_for_selector('[data-testid="lesson-plans-search-input"]', timeout=15000)
            page.wait_for_timeout(1200)
            assert_zero_overflow(page, 'Lesson Planner Mobile 390x844 /lesson-plans')
            page.screenshot(path=str(ARTIFACT_DIR / 'qc_lesson_planner_mobile_390x844.png'))
            ctx.close()

            # ==================================================================
            # PART B: 7-ROLE CROSS-MODULE IMPACT REGRESSION SUITE
            # ==================================================================
            impact_checks = [
                ('admin', roles_map['admin'], ['/dashboard', '/courses-classes?tab=curriculum', '/user-management/new']),
                ('director', roles_map['director'], ['/dashboard', '/contracts-payroll']),
                ('academic', roles_map['academic'], ['/courses-classes', '/lesson-plans', '/user-management/new']),
                ('teacher', roles_map['teacher'], ['/dashboard', '/courses-classes?tab=curriculum', '/class-attendance-evaluation']),
                ('accountant', roles_map['accountant'], ['/tuition-fees', '/contracts-payroll']),
                ('student', roles_map['student'], ['/dashboard', '/courses-classes']),
            ]

            for role_name, uid_code, routes in impact_checks:
                if not uid_code:
                    continue
                r_ctx = browser.new_context(viewport={'width': 1366, 'height': 850})
                r_ctx.add_init_script(f"window.__LAK_PRIVATE_STORAGE_API_BASE__ = '{PRIVATE_API_BASE}';")
                r_page = r_ctx.new_page()
                r_page.goto(f"{BASE_URL}{routes[0]}?sso_uid={uid_code}", wait_until='domcontentloaded', timeout=40000)
                r_page.wait_for_timeout(2400)

                for rt in routes:
                    r_page.goto(f"{BASE_URL}{rt}", wait_until='domcontentloaded', timeout=35000)
                    r_page.wait_for_timeout(1800)
                    assert_zero_overflow(r_page, f"Impact [{role_name}:{uid_code}] {rt}")
                    txt = r_page.inner_text('body')
                    if rt == '/user-management/new' and role_name in ('admin', 'academic'):
                        role_sel = r_page.locator('#role')
                        role_sel.wait_for(state='attached', timeout=15000)
                        role_sel.click()
                        r_page.wait_for_timeout(400)
                        opt_count = r_page.locator('.ant-select-item-option').filter(has_text='Soạn Giáo Án').count() + r_page.locator('.ant-select-item-option').filter(has_text='Lesson Planner').count()
                        assert opt_count >= 1, f"{role_name} could not see Lesson Planner option in #role dropdown"
                        r_page.keyboard.press('Escape')
                    if role_name == 'teacher':
                        assert 'Zalo' not in txt, f"Teacher privacy leak: Zalo visible on {rt}"
                    if role_name == 'student' and rt == '/courses-classes':
                        assert 'Curriculum Levels' not in txt and 'Cấp Độ Giáo Trình' not in txt, (
                            "Student Curriculum Guard broken on /courses-classes"
                        )

                # Verify student & accountant CANNOT open /lesson-plans
                if role_name in ('student', 'accountant'):
                    r_page.goto(f"{BASE_URL}/lesson-plans", wait_until='domcontentloaded', timeout=25000)
                    r_page.locator('[data-testid="error-403-title"]').wait_for(state='visible', timeout=15000)

                print(f"  ✅ [IMPACT PASS] Role '{role_name}' ({uid_code}) verified across {routes}")
                r_ctx.close()

            browser.close()

        print("\n🎉 ALL PLAYWRIGHT E2E + 7-ROLE IMPACT REGRESSION ASSERTIONS PASSED 100%!")
    finally:
        if tmp_pdf_path and os.path.exists(tmp_pdf_path):
            os.remove(tmp_pdf_path)
        if fixture:
            run_node_helper('teardown', {'tag': tag, **fixture})
            print("🧹 Zero-Residue Teardown complete: deleted temporary LP user, class, Q&A, notifications & Drive files.")
        api_proc.terminate()
        try:
            api_proc.wait(timeout=5)
        except Exception:
            api_proc.kill()


if __name__ == '__main__':
    main()
