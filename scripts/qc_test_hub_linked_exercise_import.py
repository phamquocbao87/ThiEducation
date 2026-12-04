#!/usr/bin/env python3
"""
5-Axis Closed-Loop E2E Verification — FT-20261204-01
Tests the complete Teacher -> LakExerciseHub Import -> Class Assignment -> Student Direct Play -> Auto-Synced Submissions workflow:
  1) Teacher GV952 opens Create Exercise -> selects "Import LAK Hub" -> imports LAK-G5-PUB-062 ("Put the sentences in order")
  2) Teacher assigns the imported exercise to class LH004 (where Student HV196 Subin is enrolled) with attemptsAllowed = 1
  3) Student HV196 opens /english-exercises (verifying 0 toast errors) -> clicks Start -> opens directly into player-LAK-G5-PUB-062
  4) Student completes all 10 items -> Server Grader grades 100/100 -> syncs immediately to `exercise_attempts` -> row locks at 1/1
  5) Server-side attemptsAllowed guard rejects a 2nd attempt submission with HTTP 403
  6) Teacher GV952 opens Student Submissions tab -> sees Subin's 100/100 Graded submission & LAK Hub Review summary!
  7) Mobile 390x844 Zero Overflow-X check on Create Exercise -> Import LAK Hub
  8) Zero-Residue Teardown across BOTH `lakeducation-dev` and `lak-exercise-hub-dev`!
"""

import json
import subprocess
import urllib.error
import urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ERP_URL = 'http://localhost:3000'
HUB_URL = 'http://localhost:3100'
SHOT_DIR = Path('/Users/baopqmac/.gemini/antigravity/brain/692b2ddb-3a45-4f8d-ba80-85b0fb828fce/lak_exercise_hub_evidence')
MARKER_TITLE = '[QC-TEST] FT-20261204-01 Put the sentences in order'


def assert_zero_overflow(page, label):
    dims = page.evaluate('() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth })')
    assert dims['sw'] <= dims['iw'] + 1, f'[OVERFLOW FAIL] {label}: {dims}'


def login_erp(page, uid):
    page.goto(f'{ERP_URL}/?sso_uid={uid}', wait_until='domcontentloaded', timeout=30000)
    page.wait_for_function(
        """async () => {
            const { auth } = await import('/src/core/services/firebase.js');
            return Boolean(auth?.currentUser);
        }""",
        timeout=15000,
    )
    page.wait_for_timeout(1200)


def teardown_test_artifacts():
    cleanup_js = f"""
      import {{ createRequire }} from 'module';
      const req = createRequire('/Volumes/DATA/projects/hosting-store/functions/package.json');
      const {{ getLakeDevDb, getPracticeHubDbByEnv }} = req('./lib/config/firebase.js');

      async function run() {{
        const lakeDb = getLakeDevDb();
        const hubDb = getPracticeHubDbByEnv('dev');
        let exIds = [];
        let asgIds = [];

        const exSnap = await lakeDb.collection('exercises').get();
        for (const d of exSnap.docs) {{
          if (String(d.data()?.title || '').includes('[QC-TEST] FT-20261204-01')) {{
            exIds.push(d.id);
            await d.ref.delete();
          }}
        }}

        const asgSnap = await lakeDb.collection('exercise_assignments').get();
        for (const d of asgSnap.docs) {{
          if (String(d.data()?.title || '').includes('[QC-TEST] FT-20261204-01') || exIds.includes(d.data()?.exerciseId)) {{
            asgIds.push(d.id);
            await d.ref.delete();
          }}
        }}

        const attSnap = await lakeDb.collection('exercise_attempts').get();
        let delErpAtt = 0;
        for (const d of attSnap.docs) {{
          const dt = d.data() || {{}};
          if (dt.isQcTest === true || asgIds.includes(dt.assignmentId) || exIds.includes(dt.exerciseId)) {{
            await d.ref.delete();
            delErpAtt++;
          }}
        }}

        const sumSnap = await lakeDb.collection('student_practice_summaries').where('isQcTest', '==', true).get();
        for (const d of sumSnap.docs) await d.ref.delete();

        const hAttSnap = await hubDb.collection('practice_attempts').where('isQcTest', '==', true).get();
        for (const d of hAttSnap.docs) await d.ref.delete();

        const hMasSnap = await hubDb.collection('skill_mastery').where('isQcTest', '==', true).get();
        for (const d of hMasSnap.docs) await d.ref.delete();

        console.log(`[Teardown FT-20261204-01] Deleted ${{exIds.length}} exercises, ${{asgIds.length}} assignments, ${{delErpAtt}} ERP attempts, ${{hAttSnap.size}} Hub attempts.`);
        process.exit(0);
      }}
      run().catch((e) => {{ console.error(e); process.exit(1); }});
    """
    subprocess.run(
        ['node', '--input-type=module', '-e', cleanup_js],
        cwd='/Volumes/DATA/projects/hosting-store/functions',
        check=True,
        timeout=30,
    )


def main():
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    teardown_test_artifacts()
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True, args=['--headless=new', '--disable-blink-features=AutomationControlled'])

            # 1. TEACHER GV952: Import LAK-G5-PUB-062 in Create Exercise Modal & Assign to LH004
            ctx_gv = browser.new_context(viewport={'width': 1366, 'height': 840})
            ctx_gv.add_init_script("localStorage.setItem('lak_language', 'en'); localStorage.setItem('lak_app_language', 'en'); localStorage.setItem('i18nextLng', 'en'); sessionStorage.setItem('lak_token_upgrade_deferred', '1');")
            p_gv = ctx_gv.new_page()
            login_erp(p_gv, 'GV952')
            p_gv.goto(f'{ERP_URL}/english-exercises?qcTest=1', wait_until='domcontentloaded', timeout=30000)
            p_gv.wait_for_timeout(2200)

            p_gv.get_by_role('button', name='Create Exercise').click()
            p_gv.locator('[data-testid="segmented-exercise-mode"]').wait_for(state='visible', timeout=10000)
            p_gv.locator('[data-testid="mode-hub-linked"]').click()
            picker = p_gv.locator('[data-testid="hub-catalog-picker-panel"]')
            picker.wait_for(state='visible', timeout=10000)

            # Search & select LAK-G5-PUB-062 ("Put the sentences in order")
            p_gv.locator('[data-testid="hub-picker-search-input"]').fill('Put the sentences')
            p_gv.wait_for_timeout(400)
            p_gv.locator('[data-testid="btn-select-hub-LAK-G5-PUB-062"]').click()
            p_gv.wait_for_timeout(300)

            title_inp = p_gv.locator('[data-testid="input-exercise-title"]')
            assert 'Put the sentences in order' in title_inp.input_value()
            title_inp.fill(MARKER_TITLE)
            p_gv.screenshot(path=str(SHOT_DIR / '09_modal_import_lak_hub_desktop.png'))

            # Mobile 390x844 responsive check on Builder Modal
            p_gv.set_viewport_size({'width': 390, 'height': 844})
            p_gv.wait_for_timeout(400)
            assert_zero_overflow(p_gv, 'ExerciseBuilderModal Import LAK Hub Mobile 390px')
            p_gv.set_viewport_size({'width': 1366, 'height': 840})
            p_gv.wait_for_timeout(300)

            p_gv.locator('[data-testid="btn-save-exercise"]').click()
            p_gv.wait_for_timeout(1500)

            # Filter bank for our newly created exercise & click Assign
            p_gv.locator('input[placeholder*="Search exercise"]').first.fill('FT-20261204-01')
            p_gv.wait_for_timeout(500)
            row_txt = p_gv.locator('body').inner_text()
            assert '🚀 LAK Hub • 10' in row_txt, f'Expected LAK Hub • 10 badge, got: {row_txt[:400]}'

            p_gv.locator('[data-testid^="btn-assign-exercise-"]').first.click()
            dist_btn = p_gv.locator('[data-testid="btn-confirm-distribute-exercise"]')
            dist_btn.wait_for(state='visible', timeout=10000)
            p_gv.wait_for_timeout(300)
            # Only open dropdown if LH004 isn't already pre-selected!
            if dist_btn.is_disabled():
                cls_select = p_gv.locator('.ant-modal .ant-select').first
                cls_select.click()
                p_gv.wait_for_timeout(350)
                lh004_opt = p_gv.locator('.ant-select-item-option').filter(has_text='LH004')
                if lh004_opt.count() == 0:
                    lh004_opt = p_gv.locator('.ant-select-item-option').first
                lh004_opt.first.click()
                p_gv.keyboard.press('Escape')
                p_gv.wait_for_timeout(300)
            dist_btn.click()
            p_gv.wait_for_timeout(1500)
            p_gv.keyboard.press('Escape')

            # 2. STUDENT HV196 (Subin in LH004): sees assigned exercise -> Start -> plays directly -> 100/100!
            ctx_stu = browser.new_context(viewport={'width': 1366, 'height': 840})
            ctx_stu.add_init_script("localStorage.setItem('lak_language', 'en'); localStorage.setItem('lak_app_language', 'en'); localStorage.setItem('i18nextLng', 'en'); sessionStorage.setItem('lak_token_upgrade_deferred', '1');")
            p_stu = ctx_stu.new_page()
            login_erp(p_stu, 'HV196')
            p_stu.goto(f'{ERP_URL}/english-exercises?qcTest=1', wait_until='domcontentloaded', timeout=30000)
            p_stu.wait_for_timeout(2400)

            # Verify ZERO "Unable to load exercises data" error toast!
            err_msgs = p_stu.locator('.ant-message-error').all_inner_texts()
            assert len(err_msgs) == 0, f'Unexpected student load error toast: {err_msgs}'

            p_stu.locator('input[placeholder*="Search"]').first.fill('FT-20261204-01')
            p_stu.wait_for_timeout(500)
            start_btn = p_stu.locator('[data-testid^="btn-start-assignment-"]').first
            start_btn.wait_for(state='visible', timeout=10000)
            asg_testid = start_btn.get_attribute('data-testid')
            asg_id = asg_testid.replace('btn-start-assignment-', '')

            start_btn.click()
            iframe_el = p_stu.locator('[data-testid="iframe-assigned-hub-player"]')
            iframe_el.wait_for(state='visible', timeout=15000)
            hub_frame = p_stu.frame_locator('[data-testid="iframe-assigned-hub-player"]')

            # Must open DIRECTLY into player-LAK-G5-PUB-062 with Assigned Homework badge!
            hub_frame.locator('[data-testid="player-LAK-G5-PUB-062"]').wait_for(state='visible', timeout=15000)
            hub_frame.locator('[data-testid="badge-assigned-exercise"]').wait_for(state='visible', timeout=10000)

            for i in range(1, 11):
                hub_frame.locator(f'[data-testid="activity-item-g5_seq_{i}"]').wait_for(state='visible', timeout=10000)
                for s in range(1, 5):
                    hub_frame.locator(f'[data-testid="tile-g5_seq_{i}-sent_{s}"]').click()
                hub_frame.locator('[data-testid="btn-submit-single-item"]').click()
            hub_frame.locator('[data-testid="server-grade-result-card"]').wait_for(state='visible', timeout=15000)
            p_stu.screenshot(path=str(SHOT_DIR / '10_student_assigned_hub_direct_play_100pct.png'))

            # Grab hubSessionToken from iframe sessionStorage to test server-side attemptsAllowed (1/1) guard!
            hub_sess_raw = iframe_el.element_handle().content_frame().evaluate("() => sessionStorage.getItem('lak_exercise_hub_session_v1')")
            hub_sess = json.loads(hub_sess_raw)

            p_stu.locator('.ant-drawer-close').first.click()
            p_stu.wait_for_timeout(1200)

            # Verify row now shows 1/1 and Attempt Limit Reached (disabled)!
            stu_table = p_stu.locator('table').inner_text()
            assert '1/1' in stu_table, f'Expected 1/1 attempts after completion, got: {stu_table}'
            assert start_btn.is_disabled(), 'Expected Start button to become disabled after reaching 1/1 attempt limit!'

            # Verify Server Grader blocks a 2nd attempt over attemptsAllowed = 1 with HTTP 403!
            blocked_403 = False
            try:
                req_over = urllib.request.Request(
                    f'{HUB_URL}/api/practice-bridge/attempts/submit',
                    data=json.dumps({
                        'lakSkillId': 'LAK-G5-PUB-062',
                        'idempotencyKey': 'over_limit_second_try',
                        'assignmentId': asg_id,
                        'responsesByItemId': {},
                        'isQcTest': True,
                    }).encode('utf-8'),
                    headers={
                        'Content-Type': 'application/json',
                        'Authorization': f"Bearer {hub_sess['hubSessionToken']}",
                    },
                    method='POST',
                )
                urllib.request.urlopen(req_over, timeout=10)
            except urllib.error.HTTPError as e:
                blocked_403 = (e.code == 403)
            assert blocked_403, 'Server Grader must reject attempts exceeding attemptsAllowed with HTTP 403!'
            ctx_stu.close()

            # 3. TEACHER GV952: Verify Student Submissions tab shows Subin's auto-graded 100 pts!
            p_gv.goto(f'{ERP_URL}/english-exercises?qcTest=1', wait_until='domcontentloaded', timeout=30000)
            p_gv.wait_for_timeout(2200)
            p_gv.locator('.ant-tabs-tab').nth(1).click()
            p_gv.wait_for_timeout(1200)
            p_gv.locator('input[placeholder*="Search"]:visible').first.fill('FT-20261204-01')
            p_gv.wait_for_timeout(600)
            sub_body = p_gv.locator('body').inner_text()
            assert 'Subin' in sub_body and '100 pts' in sub_body and 'Graded' in sub_body, (
                f'Expected Subin 100 pts Graded in Teacher Submissions, got: {sub_body[:600]}'
            )
            p_gv.screenshot(path=str(SHOT_DIR / '11_teacher_submissions_auto_synced_100pts.png'))

            # Open Review modal -> verify LAK Hub Server-Graded Result summary card!
            p_gv.locator('[data-testid^="btn-review-submission-"]').first.click()
            rev_card = p_gv.locator('[data-testid="review-hub-attempt-summary"]')
            rev_card.wait_for(state='visible', timeout=10000)
            assert 'Accuracy: 100% (10/10)' in rev_card.inner_text()
            p_gv.screenshot(path=str(SHOT_DIR / '12_teacher_review_modal_hub_summary.png'))
            ctx_gv.close()

            browser.close()
        print('=== [PASS] FT-20261204-01 HUB_LINKED IMPORT -> ASSIGN -> DIRECT PLAY -> AUTO-SUBMISSIONS 100% ===')
    finally:
        teardown_test_artifacts()


if __name__ == '__main__':
    main()
