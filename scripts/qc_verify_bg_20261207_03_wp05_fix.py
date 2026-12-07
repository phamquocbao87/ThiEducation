#!/usr/bin/env python3
"""
BG-20261207-03 — Comprehensive Desktop + Mobile E2E Verification with Synced Real WP05 Data
Verifies on http://localhost:3000 <-> http://localhost:3100 (connected to lakeducation-dev):
  1. Recovered WP05 student HV311 (Kelvin) shows 0/1 attempts & Start Practice on Mobile 390x844.
  2. Mobile 390x844 /english-exercises -> Start Practice opens real 10-item LAK-G5-PUB-114 on LakExerciseHub
     (Zero empty ExercisePlayerModal, Zero Overflow-X, Back button returns cleanly to /english-exercises).
  3. Mobile 390x844 /dashboard -> Start Exercise (?playAssignmentId=...) opens real LAK-G5-PUB-114 & returns cleanly with zero URL loop.
  4. Desktop 1366x840 /dashboard -> Start Exercise (?playAssignmentId=...) on HV555 (Charlotte) opens embedded Drawer
     with real 10-item LAK-G5-PUB-114 (Zero empty ExercisePlayerModal, Zero Overflow-X).
  5. Cross-skill anti-tamper guard: submitting LAK-G1-PUB-002 against LAK-G5-PUB-114 assignment returns HTTP 400.
  6. Full 10-question PAIR_MATCHING completion on temporary [TEST:BG-20261207-03] assignment -> 100/100 Graded sync to Teacher Aira (GV830),
     plus GV830 Mobile 390x844 Preview button & Teacher Privacy Guard (0 Fee / 0 Zalo).
  7. 100% Zero-Residue Teardown in finally.
"""
import json
import subprocess
import urllib.error
import urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ERP_URL = 'http://localhost:3000'
HUB_URL = 'http://localhost:3100'
PROJECT_ROOT = Path('/Volumes/DATA/projects/ThiEducation')
ARTIFACT_DIR = Path('/Users/baopqmac/.gemini/antigravity/brain/3b094c3c-76b9-4d3b-8ebe-c041f25bc0bc')

REAL_WP05_ASG_ID = 'asg_1796656519114_0_yk0t'
TEST_EX_ID = 'ex_test_bg_20261207_03_wp05'
TEST_ASG_ID = 'asg_test_bg_20261207_03_wp05'


def assert_zero_overflow(page, label: str):
    dims = page.evaluate('() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth })')
    assert dims['sw'] <= dims['iw'] + 1, f'[OVERFLOW FAIL] {label}: {dims}'
    print(f'  [PASS] Zero Overflow-X ({label}): {dims["sw"]}px <= {dims["iw"]}px')


def init_ctx(ctx, lang: str = 'en'):
    ctx.add_init_script(
        f"""
        localStorage.setItem('lak_language', '{lang}');
        localStorage.setItem('lak_app_language', '{lang}');
        localStorage.setItem('i18nextLng', '{lang}');
        sessionStorage.setItem('lak_token_upgrade_deferred', '1');
        """
    )


def login_local_erp(page, uid: str):
    page.goto(f'{ERP_URL}/?sso_uid={uid}', wait_until='domcontentloaded', timeout=30000)
    page.wait_for_timeout(3500)


def run_test_fixture_op(action: str) -> str:
    js = f"""
import fs from 'node:fs';
import path from 'node:path';
import {{ createRequire }} from 'node:module';

const req = createRequire('/Volumes/DATA/projects/hosting-store/functions/package.json');
const {{ getLakeDevDb, getPracticeHubDbByEnv }} = req('./lib/config/firebase.js');
const lakeDb = getLakeDevDb();
const hubDb = getPracticeHubDbByEnv('dev');

if ('{action}' === 'seed') {{
  const nowIso = new Date().toISOString();
  await lakeDb.collection('exercises').doc('{TEST_EX_ID}').set({{
    id: '{TEST_EX_ID}',
    title: '[TEST:BG-20261207-03:20261207] [Grade 5] Multiple-meaning words with pictures',
    description: 'Many English words are **homographs**!',
    exerciseMode: 'HUB_LINKED',
    level: 'WONDERS-G5',
    hubRef: {{
      lakSkillId: 'LAK-G5-PUB-114',
      title: 'Multiple-meaning words with pictures',
      curriculumLevel: 'WONDERS-G5',
      activityKind: 'PRACTICE',
      engineArchetype: 'PAIR_MATCHING',
      itemCount: 10,
      totalPoints: 100,
      contentVersion: 3,
    }},
    manualContent: '',
    externalUrl: '',
    questions: [],
    attemptsAllowed: 1,
    dueAt: '2026-12-09T21:00',
    status: 'PUBLISHED',
    isDeleted: false,
    createdBy: 'GV830',
    createdByName: 'Teacher Aira',
    createdAt: nowIso,
    updatedAt: nowIso,
  }});
  await lakeDb.collection('exercise_assignments').doc('{TEST_ASG_ID}').set({{
    id: '{TEST_ASG_ID}',
    exerciseId: '{TEST_EX_ID}',
    title: '[TEST:BG-20261207-03:20261207] [Grade 5] Multiple-meaning words with pictures',
    exerciseMode: 'HUB_LINKED',
    hubRef: {{
      lakSkillId: 'LAK-G5-PUB-114',
      title: 'Multiple-meaning words with pictures',
      curriculumLevel: 'WONDERS-G5',
      activityKind: 'PRACTICE',
      engineArchetype: 'PAIR_MATCHING',
      itemCount: 10,
      totalPoints: 100,
    }},
    scopeType: 'class',
    classId: 'LH007',
    className: 'WP05 G5 Ms. Aira/246 7:20-9:20 pm',
    targetStudentIds: ['HV311'],
    targetStudentNames: ['Dinh Thien Khang'],
    targetStudents: [{{ id: 'HV311', code: 'HV311', name: 'Dinh Thien Khang', englishName: 'Kelvin' }}],
    assignedBy: 'Teacher Aira',
    assignedById: 'GV830',
    assignedByRole: 'teacher',
    dueAt: '2026-12-09T21:00',
    attemptsAllowed: 1,
    notes: '',
    status: 'OPEN',
    createdAt: nowIso,
    isDeleted: false,
  }});
  console.log('SEED_TEST_OK');
}} else if ('{action}' === 'get_secret_answers') {{
  const sec = await hubDb.collection('activities_secrets').doc('LAK-G5-PUB-114').get();
  const ansMap = sec.data()?.answerKeyByItemId || {{}};
  const responses = {{}};
  for (const [itemId, itemSec] of Object.entries(ansMap)) {{
    responses[itemId] = {{ matchedPairs: itemSec.correctPairs || {{}} }};
  }}
  console.log(JSON.stringify(responses));
}} else if ('{action}' === 'cleanup') {{
  const attSnap = await lakeDb.collection('exercise_attempts').where('assignmentId', '==', '{TEST_ASG_ID}').get();
  for (const d of attSnap.docs) await d.ref.delete();
  await lakeDb.collection('exercise_assignments').doc('{TEST_ASG_ID}').delete().catch(() => {{}});
  await lakeDb.collection('exercises').doc('{TEST_EX_ID}').delete().catch(() => {{}});

  const sumSnap = await lakeDb.collection('student_practice_summaries').where('isQcTest', '==', true).get();
  for (const d of sumSnap.docs) await d.ref.delete();
  const hAtt = await hubDb.collection('practice_attempts').where('isQcTest', '==', true).get();
  for (const d of hAtt.docs) await d.ref.delete();
  const hMas = await hubDb.collection('skill_mastery').where('isQcTest', '==', true).get();
  for (const d of hMas.docs) await d.ref.delete();
  console.log('CLEANUP_TEST_OK');
}}
process.exit(0);
"""
    res = subprocess.run(
        ['node', '--input-type=module', '-e', js],
        cwd='/Volumes/DATA/projects/hosting-store/functions',
        capture_output=True,
        text=True,
        check=True,
    )
    return res.stdout.strip()


def post_hub_submit(token: str, payload: dict) -> tuple[int, dict]:
    req = urllib.request.Request(
        f'{HUB_URL}/api/practice-bridge/attempts/submit',
        data=json.dumps(payload).encode('utf-8'),
        headers={
            'Content-Type': 'application/json',
            'Authorization': f'Bearer {token}',
        },
        method='POST',
    )
    try:
        resp = urllib.request.urlopen(req, timeout=15)
        return resp.status, json.loads(resp.read().decode('utf-8'))
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode('utf-8'))


def main():
    print('🚀 [BG-20261207-03] Running Full Desktop + Mobile E2E Verification on Real Synced WP05 Data...')
    run_test_fixture_op('seed')
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(
                headless=True,
                args=['--headless=new', '--disable-blink-features=AutomationControlled'],
            )

            # 1. MOBILE 390x844: Real WP05 Student HV311 (Kelvin) -> /english-exercises -> Start Practice
            ctx_mob = browser.new_context(viewport={'width': 390, 'height': 844})
            init_ctx(ctx_mob, 'en')
            p_mob = ctx_mob.new_page()
            login_local_erp(p_mob, 'HV311')
            p_mob.goto(f'{ERP_URL}/english-exercises', wait_until='domcontentloaded', timeout=30000)

            start_btn = p_mob.locator(f'[data-testid="btn-start-assignment-mobile-{REAL_WP05_ASG_ID}"]')
            start_btn.wait_for(state='visible', timeout=20000)
            assert not start_btn.is_disabled(), 'HV311 recovered WP05 Start Practice button must be enabled (0/1 attempts)!'
            btn_box = start_btn.bounding_box()
            assert btn_box and btn_box['height'] >= 40, f'Mobile touch target must be >= 40px, got {btn_box}'
            assert_zero_overflow(p_mob, 'Mobile 390x844 Student /english-exercises (HV311)')

            start_btn.click()
            p_mob.wait_for_url('**/localhost:3100/**', timeout=20000)
            hub_player = p_mob.locator('[data-testid="player-LAK-G5-PUB-114"]')
            hub_player.wait_for(state='visible', timeout=20000)
            assert p_mob.locator('[data-testid="btn-submit-exercise-player"]').count() == 0
            player_txt = hub_player.inner_text()
            assert 'trunk' in player_txt and 'scale' in player_txt, f'Expected real 10-question homographs content, got: {player_txt[:200]}'
            back_btn = p_mob.locator('[data-testid="btn-back-to-catalog"]')
            assert 'Back to Assigned Exercises' in back_btn.inner_text(), (
                f'Expected locked homework Back label, got: {back_btn.inner_text()}'
            )
            assert_zero_overflow(p_mob, 'Mobile 390x844 LakExerciseHub Player LAK-G5-PUB-114')
            p_mob.screenshot(path=str(ARTIFACT_DIR / 'fix_1_mobile_390_hv311_real_10q_hub_player.png'))
            print('  [PASS] Mobile 390x844 /english-exercises -> Start Practice opened real 10Q LAK-G5-PUB-114!')

            # Click Back inside player -> must return cleanly to /english-exercises (NOT Grade 1 catalog!)
            back_btn.click()
            p_mob.wait_for_url('**/localhost:3000/english-exercises**', timeout=15000)
            assert 'playAssignmentId' not in p_mob.url
            print('  [PASS] Locked homework Back button returned cleanly to ERP /english-exercises!')

            # 2. MOBILE 390x844: Dashboard -> Start Exercise (?playAssignmentId=...)
            p_mob.goto(f'{ERP_URL}/dashboard', wait_until='domcontentloaded', timeout=30000)
            dash_hw_btn = p_mob.locator(f'[data-testid="btn-do-homework-{REAL_WP05_ASG_ID}"]')
            dash_hw_btn.wait_for(state='visible', timeout=20000)
            dash_hw_btn.click()
            p_mob.wait_for_url('**/localhost:3100/**', timeout=20000)
            p_mob.locator('[data-testid="player-LAK-G5-PUB-114"]').wait_for(state='visible', timeout=20000)
            p_mob.locator('[data-testid="btn-return-to-erp"]').click()
            p_mob.wait_for_url('**/localhost:3000/english-exercises**', timeout=15000)
            p_mob.wait_for_timeout(1200)
            assert 'localhost:3000/english-exercises' in p_mob.url and 'playAssignmentId' not in p_mob.url
            print('  [PASS] Mobile 390x844 Dashboard -> Start Exercise launched Hub & returned with 0 URL loop!')
            ctx_mob.close()

            # 3. DESKTOP 1366x840: Real WP05 Student HV555 (Charlotte) -> Dashboard -> Start Exercise (?playAssignmentId=...)
            ctx_desk = browser.new_context(viewport={'width': 1366, 'height': 840})
            init_ctx(ctx_desk, 'en')
            p_desk = ctx_desk.new_page()
            login_local_erp(p_desk, 'HV555')
            p_desk.goto(f'{ERP_URL}/dashboard', wait_until='domcontentloaded', timeout=30000)
            dash_btn_desk = p_desk.locator(f'[data-testid="btn-do-homework-{REAL_WP05_ASG_ID}"]')
            dash_btn_desk.wait_for(state='visible', timeout=20000)
            dash_btn_desk.click()

            iframe_el = p_desk.locator('[data-testid="iframe-assigned-hub-player"]')
            iframe_el.wait_for(state='visible', timeout=20000)
            assert p_desk.locator('[data-testid="btn-submit-exercise-player"]').count() == 0
            hub_frame = p_desk.frame_locator('[data-testid="iframe-assigned-hub-player"]')
            hub_frame.locator('[data-testid="player-LAK-G5-PUB-114"]').wait_for(state='visible', timeout=20000)
            assert_zero_overflow(p_desk, 'Desktop 1366x840 Embedded LAK Hub Drawer from Dashboard')
            p_desk.screenshot(path=str(ARTIFACT_DIR / 'fix_2_desktop_dashboard_deeplink_hub_drawer.png'))
            print('  [PASS] Desktop 1366x840 Dashboard -> Start Exercise opened Embedded LAK Hub Drawer with 10Q!')

            # 4. CROSS-SKILL ANTI-TAMPER GUARD (Server rejects LAK-G1-PUB-002 against LAK-G5-PUB-114 assignment)
            # Launch temporary TEST_ASG_ID as HV311 with qcTest=1 to extract hubSessionToken & verify 400 + 200 grading
            ctx_hv = browser.new_context(viewport={'width': 1366, 'height': 840})
            init_ctx(ctx_hv, 'en')
            p_hv = ctx_hv.new_page()
            login_local_erp(p_hv, 'HV311')
            p_hv.goto(f'{ERP_URL}/english-exercises?qcTest=1', wait_until='domcontentloaded', timeout=30000)
            test_start_btn = p_hv.locator(f'[data-testid="btn-start-assignment-{TEST_ASG_ID}"]')
            test_start_btn.wait_for(state='visible', timeout=20000)
            test_start_btn.click()

            p_hv.locator('[data-testid="iframe-assigned-hub-player"]').wait_for(state='visible', timeout=20000)
            frame_hv = p_hv.frame_locator('[data-testid="iframe-assigned-hub-player"]')
            frame_hv.locator('[data-testid="player-LAK-G5-PUB-114"]').wait_for(state='visible', timeout=20000)

            child_frame = next(f for f in p_hv.frames if 'localhost:3100' in f.url)
            raw_sess = child_frame.evaluate("sessionStorage.getItem('lak_exercise_hub_session_v1')")
            hub_token = json.loads(raw_sess)['hubSessionToken']

            bad_code, bad_res = post_hub_submit(
                hub_token,
                {
                    'lakSkillId': 'LAK-G1-PUB-002',
                    'idempotencyKey': 'tamper_wrong_skill_test',
                    'responsesByItemId': {},
                    'durationSec': 25,
                    'classId': 'LH007',
                    'assignmentId': TEST_ASG_ID,
                    'exerciseId': TEST_EX_ID,
                    'mode': 'STUDENT',
                    'isQcTest': True,
                },
            )
            assert bad_code == 400, f'Expected HTTP 400 for cross-skill tamper, got {bad_code}: {bad_res}'
            print(f'  [PASS] Cross-Skill Anti-Tamper Guard rejected LAK-G1-PUB-002 with HTTP 400: {bad_res.get("error")}')

            # Now submit the REAL 10 answers for LAK-G5-PUB-114 -> must succeed 100/100 and sync to ERP!
            correct_responses = json.loads(run_test_fixture_op('get_secret_answers'))
            ok_code, ok_res = post_hub_submit(
                hub_token,
                {
                    'lakSkillId': 'LAK-G5-PUB-114',
                    'idempotencyKey': 'valid_g5_114_run',
                    'responsesByItemId': correct_responses,
                    'durationSec': 95,
                    'classId': 'LH007',
                    'assignmentId': TEST_ASG_ID,
                    'exerciseId': TEST_EX_ID,
                    'mode': 'STUDENT',
                    'isQcTest': True,
                },
            )
            assert ok_code == 200 and ok_res.get('success'), f'Expected 200 on valid LAK-G5-PUB-114 submit, got {ok_code}: {ok_res}'
            assert ok_res['data']['accuracyPct'] == 100, f'Expected 100% accuracy, got {ok_res}'
            print('  [PASS] Valid 10/10 LAK-G5-PUB-114 submission graded 100/100 and synced to ERP!')

            # Clicking Back inside iframe closes Drawer via LAK_HUB_CLOSE_DRAWER postMessage!
            frame_hv.locator('[data-testid="btn-back-to-catalog"]').click()
            p_hv.wait_for_timeout(600)
            assert p_hv.locator('[data-testid="iframe-assigned-hub-player"]').count() == 0
            print('  [PASS] Clicking Back inside Desktop Embedded Drawer closed Drawer cleanly!')
            ctx_hv.close()

            # 5. TEACHER GV830 (Ms. Aira) Mobile 390x844 Preview + Submissions Check + Strict Privacy Guard
            ctx_gv = browser.new_context(viewport={'width': 390, 'height': 844})
            init_ctx(ctx_gv, 'en')
            p_gv = ctx_gv.new_page()
            login_local_erp(p_gv, 'GV830')
            p_gv.goto(f'{ERP_URL}/english-exercises?qcTest=1', wait_until='domcontentloaded', timeout=30000)
            p_gv.wait_for_timeout(2200)
            gv_body = p_gv.locator('body').inner_text()
            assert 'zalo' not in gv_body.lower() and 'tuition' not in gv_body.lower(), 'Teacher Privacy Guard failed!'
            assert_zero_overflow(p_gv, 'Mobile 390x844 Teacher GV830 /english-exercises')

            # Teacher clicks Student Submissions tab -> sees Kelvin 100/100 pts!
            p_gv.get_by_role('tab', name='Student Submissions').click()
            p_gv.wait_for_timeout(1000)
            sub_txt = p_gv.locator('body').inner_text()
            assert 'Kelvin' in sub_txt and '100/100' in sub_txt, f'Teacher Aira must see Kelvin 100/100 submission, got: {sub_txt[:500]}'
            p_gv.screenshot(path=str(ARTIFACT_DIR / 'fix_3_teacher_aira_mobile_kelvin_100_100.png'))
            print('  [PASS] Teacher Aira (GV830) Mobile 390x844 sees Kelvin 100/100 Graded submission & 0 Privacy leaks!')

            # Teacher reloads /english-exercises (Exercise Bank active by default) -> clicks Mobile Preview button -> launches LakExerciseHub Preview!
            p_gv.goto(f'{ERP_URL}/english-exercises?qcTest=1', wait_until='domcontentloaded', timeout=30000)
            ex_card_gv = p_gv.locator('.ant-card-small').filter(has_text='[TEST:BG-20261207-03:20261207]').first
            ex_card_gv.wait_for(state='visible', timeout=20000)
            ex_card_gv.get_by_role('button', name='Preview').click()
            p_gv.wait_for_url('**/localhost:3100/**', timeout=20000)
            p_gv.locator('[data-testid="player-LAK-G5-PUB-114"]').wait_for(state='visible', timeout=20000)
            print('  [PASS] Teacher Aira Mobile 390x844 Preview launched real LAK-G5-PUB-114 on LakExerciseHub!')
            ctx_gv.close()

            browser.close()
            print('🎉 ALL 7 E2E CHECKS PASSED 100% ON DESKTOP & MOBILE WITH REAL SYNCED WP05 DATA!')
    finally:
        print('🧹 Running Zero-Residue Teardown...')
        print(run_test_fixture_op('cleanup'))


if __name__ == '__main__':
    main()
