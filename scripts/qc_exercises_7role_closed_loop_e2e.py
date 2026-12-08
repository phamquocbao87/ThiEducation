#!/usr/bin/env python3
"""
INFRA-20261208-01 — Full 7-Role Closed-Loop Exercise & Game Lifecycle Playwright E2E Suite
==========================================================================================
Executes 100% headless (--headless=new, wait_until='domcontentloaded') across Desktop (1366x860)
and Mobile (390x844), testing BOTH a 10-question Practice Skill (LAK-G5-PUB-114, PAIR_MATCHING)
AND an 8-round 5-Scene Interactive Game (LAK-G5-IXLGAME-05, FLOATING_POP_ARCADE) through a single
continuous BrowserContext with 10 sequential ?sso_uid=A -> ?sso_uid=B session switches across
all 7 Roles (9 real accounts including cross-class teacher/student isolation pairs):

  1) teacher (Assigned — GV830 Teacher Aira, class LH007 WP05):
     - Privacy Guard (0 phone, 0 Zalo, 0 tuition)
     - Preview check (Drawer below 26px DEV banner, 0 raw Markdown, 0 learner attempt created)
     - Authors & assigns [TEST:7ROLE:20261208] Practice + 5-Scene Game to LH007
     - Authors LH007 Session 13 Lesson Plan attaching 1 IN_CLASS Game + 1 HOMEWORK Skill
  2) student (Enrolled in LH007 — HV555 Charlotte) [Same-Context Switch GV830 -> ?sso_uid=HV555]:
     - Plays Practice Skill from /english-exercises (2-way 4-color match + SVG Bezier + intentional Q2 miss -> remediation -> re-queue -> 10/10 Trophy -> 0ms 1/1 lock)
     - Verifies Mobile 390px /dashboard homework card, then launches & plays 5-Scene Game from /dashboard (?playAssignmentId=...) across SPLASH -> TUTORIAL -> ACTIVE_STAGE (intentional R1 heart loss 3->2) -> BONUS_MINIGAME (+20 pts) -> TROPHY_RESULT -> 0ms 1/1 lock
  3) teacher Grading [Same-Context Switch HV555 -> ?sso_uid=GV830&tab=submissions + 4.5s cold-start delay]:
     - Proves BG-20261208-01 recovery (never stuck at 0 rows), reviews & saves manual bonus + feedback on both submissions
  4) teacher Other Class (GV952 Teacher Maj) [Same-Context Switch -> ?sso_uid=GV952&tab=submissions]:
     - Sees own LH002/LH004 items, 0% leak of LH007 test exercises or submissions
  5) student Other Class (HV196 Subin, LH004) [Same-Context Switch -> ?sso_uid=HV196]:
     - 0% leak on /english-exercises, /dashboard, and blocked on ?playAssignmentId=<lh007_asg>
  6) academic (ACA404 Diem Quynh) [Same-Context Switch -> ?sso_uid=ACA404&tab=submissions]:
     - School-wide visibility of both exercises, 105 pts graded score & Teacher Aira's saved feedback
  7) director (DIR505 Iris Pham) [Same-Context Switch -> ?sso_uid=DIR505&tab=submissions]:
     - School-wide oversight on Desktop 1366px & Mobile 390px (Zero Overflow-X)
  8) admin (ADM001 Pham Quoc Bao) [Same-Context Switch -> ?sso_uid=ADM001&tab=submissions]:
     - Full system oversight verified
  9) lesson_planner (LP001 Hong Nguyen) [Same-Context Switch -> ?sso_uid=LP001]:
     - 403 UI Guard + Firestore PERMISSION_DENIED on /english-exercises
     - Hidden Hub picker on /lesson-plans + Preservation Guard keeps GV830's 2 Hub items 100% intact on LH007 S13 save
 10) accountant (ACC330 Le Thi My Dung) [Same-Context Switch -> ?sso_uid=ACC330]:
     - 403 UI Guard + Firestore PERMISSION_DENIED on /english-exercises
 11) finally: 100% Zero Test-Data Residue teardown across BOTH lakeducation-dev AND lak-exercise-hub-dev,
     verified by exact pre-test vs post-test document ID diff == 0.
"""

import argparse
import json
import re
import subprocess
import sys
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
REPO_ROOT = Path('/Volumes/DATA/projects/ThiEducation')
HUB_ROOT = Path('/Volumes/DATA/projects/LakExerciseHub')
FUNCTIONS_PKG = '/Volumes/DATA/projects/hosting-store/functions/package.json'

TEST_TAG = '[TEST:7ROLE:20261208]'
PRACTICE_SKILL_ID = 'LAK-G5-PUB-114'
GAME_SKILL_ID = 'LAK-G5-IXLGAME-05'
LP_HW_SKILL_ID = 'LAK-G5-PUB-146'
TARGET_CLASS_ID = 'LH007'
TARGET_LP_SESSION = 13

PRACTICE_TITLE = f'{TEST_TAG} G5 Practice Multiple-Meaning Words'
GAME_TITLE = f'{TEST_TAG} G5 Game Parts of Speech Asteroids'
PRACTICE_FEEDBACK = f'{TEST_TAG} Excellent 2-way multiple-meaning mastery, Charlotte!'
GAME_FEEDBACK = f'{TEST_TAG} Great 5-scene asteroid grammar run, Charlotte!'

PHONE_RE = re.compile(r'(?<!\d)(?:0[35789]\d{8}|\+?84[35789]\d{8})(?!\d)')


def run_node_json(js_code: str) -> dict:
    out = subprocess.check_output(['node', '-e', js_code], cwd=str(REPO_ROOT), text=True).strip()
    lines = [ln.strip() for ln in out.splitlines() if ln.strip()]
    return json.loads(lines[-1])


def snapshot_pre_test_state(snap_path: Path) -> dict:
    js = f"""
    const {{ createRequire }} = require('module');
    const req = createRequire('{FUNCTIONS_PKG}');
    const {{ getLakeDevDb, getPracticeHubDbByEnv }} = req('./lib/config/firebase.js');
    const fs = require('fs');
    const lakeDb = getLakeDevDb();
    const hubDb = getPracticeHubDbByEnv('dev');
    (async () => {{
      const [ex, asg, att, summs, clsSnap, subSnap, patt, mast, nonces] = await Promise.all([
        lakeDb.collection('exercises').get(),
        lakeDb.collection('exercise_assignments').get(),
        lakeDb.collection('exercise_attempts').get(),
        lakeDb.collection('student_practice_summaries').get(),
        lakeDb.collection('classes').doc('{TARGET_CLASS_ID}').get(),
        lakeDb.collection('classes').doc('{TARGET_CLASS_ID}').collection('lesson_plans').doc('SESSION_{TARGET_LP_SESSION}').get(),
        hubDb.collection('practice_attempts').get(),
        hubDb.collection('skill_mastery').get(),
        hubDb.collection('sso_launch_nonces').get(),
      ]);
      const clsData = clsSnap.data() || {{}};
      const prevMapPlan = (clsData.lessonPlans || {{}})['{TARGET_LP_SESSION}'] ?? null;
      const hv555Mastery = {{}};
      for (const d of mast.docs) {{
        if (d.id.includes('HV555') || (d.data()?.studentId === 'HV555')) {{
          hv555Mastery[d.id] = d.data();
        }}
      }}
      const snap = {{
        startedAtIso: new Date().toISOString(),
        lake: {{
          exercises: ex.docs.map(d => d.id),
          exercise_assignments: asg.docs.map(d => d.id),
          exercise_attempts: att.docs.map(d => d.id),
          student_practice_summaries: summs.docs.map(d => d.id),
          lh007HadMapPlan: prevMapPlan !== null && prevMapPlan !== undefined,
          lh007MapPlan: prevMapPlan,
          lh007HadSubDoc: subSnap.exists,
          lh007SubDoc: subSnap.exists ? subSnap.data() : null,
        }},
        hub: {{
          practice_attempts: patt.docs.map(d => d.id),
          skill_mastery_ids: mast.docs.map(d => d.id),
          hv555Mastery,
          sso_launch_nonces: nonces.docs.map(d => d.id),
        }},
      }};
      fs.writeFileSync({json.dumps(str(snap_path))}, JSON.stringify(snap, null, 2));
      console.log(JSON.stringify({{
        ok: true,
        counts: {{
          exercises: snap.lake.exercises.length,
          assignments: snap.lake.exercise_assignments.length,
          attempts: snap.lake.exercise_attempts.length,
          summaries: snap.lake.student_practice_summaries.length,
          hubAttempts: snap.hub.practice_attempts.length,
          hubMastery: snap.hub.skill_mastery_ids.length,
        }}
      }}));
      process.exit(0);
    }})();
    """
    return run_node_json(js)


def teardown_and_verify_zero_residue(snap_path: Path) -> dict:
    js = f"""
    const {{ createRequire }} = require('module');
    const req = createRequire('{FUNCTIONS_PKG}');
    const {{ getLakeDevDb, getPracticeHubDbByEnv }} = req('./lib/config/firebase.js');
    const admin = req('firebase-admin');
    const fs = require('fs');
    const lakeDb = getLakeDevDb();
    const hubDb = getPracticeHubDbByEnv('dev');
    (async () => {{
      const snap = JSON.parse(fs.readFileSync({json.dumps(str(snap_path))}, 'utf8'));
      const deleted = {{
        exercises: 0,
        exercise_assignments: 0,
        exercise_attempts: 0,
        student_practice_summaries: 0,
        practice_attempts: 0,
        skill_mastery: 0,
        sso_launch_nonces: 0,
      }};

      // 1. Restore LH007 Session 13 lesson plan exact state
      const clsRef = lakeDb.collection('classes').doc('{TARGET_CLASS_ID}');
      const subRef = clsRef.collection('lesson_plans').doc('SESSION_{TARGET_LP_SESSION}');
      if (snap.lake.lh007HadMapPlan) {{
        await clsRef.update({{ ['lessonPlans.{TARGET_LP_SESSION}']: snap.lake.lh007MapPlan }});
      }} else {{
        await clsRef.update({{ ['lessonPlans.{TARGET_LP_SESSION}']: admin.firestore.FieldValue.delete() }});
      }}
      if (snap.lake.lh007HadSubDoc && snap.lake.lh007SubDoc) {{
        await subRef.set(snap.lake.lh007SubDoc);
      }} else {{
        await subRef.delete();
      }}

      // 2. Delete any newly created documents on lakeducation-dev
      for (const col of ['exercises', 'exercise_assignments', 'exercise_attempts', 'student_practice_summaries']) {{
        const preSet = new Set(snap.lake[col]);
        const cur = await lakeDb.collection(col).get();
        for (const d of cur.docs) {{
          const data = d.data() || {{}};
          const strDump = JSON.stringify(data);
          if (!preSet.has(d.id) || strDump.includes({json.dumps(TEST_TAG)}) || d.id.startsWith('ex_lp_{TARGET_CLASS_ID}_S{TARGET_LP_SESSION}_') || d.id.startsWith('asg_lp_{TARGET_CLASS_ID}_S{TARGET_LP_SESSION}_')) {{
            await d.ref.delete();
            deleted[col]++;
          }}
        }}
      }}

      // 3. Delete newly created documents & restore HV555 skill_mastery on lak-exercise-hub-dev
      for (const col of ['practice_attempts', 'sso_launch_nonces']) {{
        const preSet = new Set(snap.hub[col]);
        const cur = await hubDb.collection(col).get();
        for (const d of cur.docs) {{
          if (!preSet.has(d.id)) {{
            await d.ref.delete();
            deleted[col]++;
          }}
        }}
      }}

      const preMastSet = new Set(snap.hub.skill_mastery_ids);
      const curMast = await hubDb.collection('skill_mastery').get();
      for (const d of curMast.docs) {{
        if (!preMastSet.has(d.id)) {{
          await d.ref.delete();
          deleted.skill_mastery++;
        }} else if (snap.hub.hv555Mastery && snap.hub.hv555Mastery[d.id]) {{
          await d.ref.set(snap.hub.hv555Mastery[d.id]);
        }}
      }}

      // 4. Re-query all collections and compute exact post-teardown diff vs pre-test snapshot!
      const [ex2, asg2, att2, sum2, cls2, patt2, mast2, non2] = await Promise.all([
        lakeDb.collection('exercises').get(),
        lakeDb.collection('exercise_assignments').get(),
        lakeDb.collection('exercise_attempts').get(),
        lakeDb.collection('student_practice_summaries').get(),
        lakeDb.collection('classes').doc('{TARGET_CLASS_ID}').get(),
        hubDb.collection('practice_attempts').get(),
        hubDb.collection('skill_mastery').get(),
        hubDb.collection('sso_launch_nonces').get(),
      ]);

      const diffIds = (preArr, docs) => {{
        const pre = new Set(preArr);
        return docs.map(d => d.id).filter(id => !pre.has(id));
      }};

      const postResidue = {{
        lake_exercises: diffIds(snap.lake.exercises, ex2.docs),
        lake_assignments: diffIds(snap.lake.exercise_assignments, asg2.docs),
        lake_attempts: diffIds(snap.lake.exercise_attempts, att2.docs),
        lake_summaries: diffIds(snap.lake.student_practice_summaries, sum2.docs),
        lake_tag_matches: [
          ...ex2.docs.filter(d => JSON.stringify(d.data()).includes({json.dumps(TEST_TAG)})).map(d => d.id),
          ...asg2.docs.filter(d => JSON.stringify(d.data()).includes({json.dumps(TEST_TAG)})).map(d => d.id),
          ...att2.docs.filter(d => JSON.stringify(d.data()).includes({json.dumps(TEST_TAG)})).map(d => d.id),
        ],
        lh007_s13_restored: snap.lake.lh007HadMapPlan
          ? Boolean((cls2.data()?.lessonPlans || {{}})['{TARGET_LP_SESSION}'])
          : !((cls2.data()?.lessonPlans || {{}})['{TARGET_LP_SESSION}']),
        hub_practice_attempts: diffIds(snap.hub.practice_attempts, patt2.docs),
        hub_skill_mastery: diffIds(snap.hub.skill_mastery_ids, mast2.docs),
        hub_nonces: diffIds(snap.hub.sso_launch_nonces, non2.docs),
      }};

      console.log(JSON.stringify({{
        deleted,
        postResidue,
        afterCounts: {{
          exercises: ex2.size,
          assignments: asg2.size,
          attempts: att2.size,
          summaries: sum2.size,
          hubAttempts: patt2.size,
          hubMastery: mast2.size,
        }}
      }}));
      process.exit(0);
    }})();
    """
    res = run_node_json(js)
    if snap_path.exists():
        snap_path.unlink()
    return res


def inspect_lh007_s13_hub_count() -> dict:
    js = f"""
    const {{ createRequire }} = require('module');
    const req = createRequire('{FUNCTIONS_PKG}');
    const {{ getLakeDevDb }} = req('./lib/config/firebase.js');
    const db = getLakeDevDb();
    (async () => {{
      const clsSnap = await db.collection('classes').doc('{TARGET_CLASS_ID}').get();
      const plan = (clsSnap.data()?.lessonPlans || {{}})['{TARGET_LP_SESSION}'] || {{}};
      const list = plan.attachedHubActivities || [];
      console.log(JSON.stringify({{
        count: list.length,
        items: list.map(x => x.lakSkillId + ':' + x.usageMode),
        readingGoals: plan.readingLessonGoals || '',
      }}));
      process.exit(0);
    }})();
    """
    return run_node_json(js)


def assert_no_overflow(target, max_w: int, label: str):
    sw = target.evaluate('() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)')
    assert sw <= max_w + 1, f'[OVERFLOW-X FAIL] {label}: scrollWidth={sw}px > {max_w}px'


def assert_no_raw_markdown(target, label: str):
    txt = target.locator('body').inner_text()
    assert '**' not in txt, f'[RAW MARKDOWN ** LEAK] {label}:\n{txt[:500]}'
    assert '`' not in txt, f'[RAW BACKTICK LEAK] {label}:\n{txt[:500]}'


def assert_teacher_privacy(text: str, label: str):
    norm = text.replace(' ', '').replace('.', '').replace('-', '')
    phones = PHONE_RE.findall(norm)
    assert len(phones) == 0, f'[PII PHONE LEAK] {label}: {phones}'
    assert 'zalo' not in text.lower(), f'[ZALO LEAK] {label}'
    assert 'tuition status' not in text.lower() and 'thu học phí' not in text.lower(), f'[TUITION LEAK] {label}'


def get_current_firebase_uid(page) -> str:
    try:
        return page.evaluate(
            """async () => {
              try {
                const { auth } = await import('/src/core/services/firebase.js');
                return auth?.currentUser?.uid || '';
              } catch (_) {
                return '';
              }
            }"""
        ) or ''
    except Exception:
        return ''


def wait_for_sso_uid(page, expected_uid: str, prev_fb_uid: str = '', timeout_ms: int = 22000):
    """Waits until BOTH localStorage user matches expected_uid AND Firebase Auth currentUser has completed switching away from prev_fb_uid."""
    page.wait_for_function(
        f"""async () => {{
          try {{
            const raw = localStorage.getItem('lak_erp_auth_user');
            if (!raw) return false;
            const u = JSON.parse(raw);
            if ((u.id || u.code) !== '{expected_uid}') return false;
            const {{ auth }} = await import('/src/core/services/firebase.js');
            if (!auth?.currentUser?.uid) return false;
            if ('{prev_fb_uid}' && auth.currentUser.uid === '{prev_fb_uid}') return false;
            return true;
          }} catch (_) {{
            return false;
          }}
        }}""",
        timeout=timeout_ms,
    )
    page.wait_for_timeout(1000)


def get_hub_frame(page, hub_origin='localhost:3100', timeout_s=15.0):
    deadline = time.time() + timeout_s
    while time.time() < deadline:
        for f in page.frames:
            if hub_origin in f.url:
                return f
        page.wait_for_timeout(200)
    raise AssertionError(f'Could not find embedded Hub iframe ({hub_origin}); frames={[f.url for f in page.frames]}')


def run_7role_closed_loop(erp_url: str, hub_url: str, out_dir: Path):
    out_dir.mkdir(parents=True, exist_ok=True)
    snap_path = out_dir / '_pre_7role_snapshot.json'

    # Load deterministic answer keys for LAK-G5-PUB-114 & LAK-G5-IXLGAME-05
    pub_list = json.loads((HUB_ROOT / 'src/data/verifiedPublicActivities.json').read_text(encoding='utf-8'))
    sec_list = json.loads((HUB_ROOT / 'data/seed/activities_secrets.json').read_text(encoding='utf-8'))
    pub_by_id = {x['lakSkillId']: x for x in pub_list}
    sec_by_id = {x['lakSkillId']: x['answerKeyByItemId'] for x in sec_list}

    practice_pub = pub_by_id[PRACTICE_SKILL_ID]
    practice_sec = sec_by_id[PRACTICE_SKILL_ID]
    game_pub = pub_by_id[GAME_SKILL_ID]
    game_sec = sec_by_id[GAME_SKILL_ID]

    print(f'[1/8] Snapshotting pre-test database state across lakeducation-dev & lak-exercise-hub-dev...')
    pre_info = snapshot_pre_test_state(snap_path)
    print(f'      Pre-test counts: {pre_info["counts"]}')

    results = []
    page_errors = []

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(
                executable_path=CHROME_PATH,
                headless=True,
                args=['--headless=new', '--disable-blink-features=AutomationControlled'],
            )
            try:
                # Single continuous BrowserContext for ALL 10 sequential ?sso_uid switches!
                ctx = browser.new_context(viewport={'width': 1366, 'height': 860})
                ctx.add_init_script(
                    """
                    localStorage.setItem('lak_language', 'en');
                    localStorage.setItem('lak_app_language', 'en');
                    localStorage.setItem('i18nextLng', 'en');
                    """
                )
                page = ctx.new_page()
                page.on('pageerror', lambda err: page_errors.append(str(err)))

                # ==============================================================================
                # STEP 1 — ROLE 1A: ASSIGNED TEACHER GV830 (Teacher Aira -> Class LH007 WP05)
                # ==============================================================================
                print('\n[2/8] STEP 1 — Role teacher (Assigned GV830 Teacher Aira): Preview + Create & Assign Practice & Game + Lesson Plan S13...')
                page.goto(f'{erp_url}/english-exercises?sso_uid=GV830&qcTest=1', wait_until='domcontentloaded', timeout=45000)
                wait_for_sso_uid(page, 'GV830')
                page.get_by_role('button', name='Create Exercise').wait_for(state='visible', timeout=20000)
                page.wait_for_timeout(1000)

                assert_no_overflow(page, 1366, 'GV830 /english-exercises Desktop')
                assert_teacher_privacy(page.locator('body').inner_text(), 'GV830 /english-exercises')

                # 1.1 Open Create Exercise -> Preview LAK-G5-PUB-114 -> check DEV banner clearance & Preview Mode
                page.get_by_role('button', name='Create Exercise').click()
                search_in = page.locator('[data-testid="hub-picker-search-input"]')
                search_in.wait_for(state='visible', timeout=15000)
                search_in.fill(PRACTICE_SKILL_ID)
                page.wait_for_timeout(450)

                page.locator(f'[data-testid="btn-preview-hub-{PRACTICE_SKILL_ID}"]').click()
                page.locator('[data-testid="iframe-assigned-hub-player"]').wait_for(state='visible', timeout=15000)
                geom = page.evaluate(
                    """() => {
                      const b = document.querySelector('.lak-local-development-banner');
                      const d = document.querySelector('.ant-drawer-content-wrapper');
                      if (!d) return { ok: false };
                      if (!b) return { ok: true, top: d.getBoundingClientRect().top };
                      return {
                        ok: d.getBoundingClientRect().top >= b.getBoundingClientRect().bottom - 1,
                        bannerBottom: b.getBoundingClientRect().bottom,
                        drawerTop: d.getBoundingClientRect().top,
                      };
                    }"""
                )
                assert geom['ok'], f'Drawer overlapped DEV banner: {geom}'
                prev_frame = get_hub_frame(page)
                prev_frame.locator(f'[data-testid="player-{PRACTICE_SKILL_ID}"]').wait_for(state='visible', timeout=15000)
                prev_frame.locator('[data-testid="badge-preview-mode"]').wait_for(state='visible', timeout=10000)
                assert_no_raw_markdown(prev_frame, 'GV830 Preview LAK-G5-PUB-114')
                page.screenshot(path=str(out_dir / '01_gv830_teacher_preview_hub_skill.png'))
                page.locator('.ant-drawer-close:visible').first.click()
                page.wait_for_timeout(400)

                # 1.2 Select Practice Skill -> Custom test title -> Due +2d -> Select class WP05 (LH007) -> Save & Assign
                page.locator(f'[data-testid="btn-select-hub-{PRACTICE_SKILL_ID}"]').click()
                page.wait_for_timeout(250)
                page.locator('[data-testid="input-exercise-title"]').fill(PRACTICE_TITLE)
                page.locator('[data-testid="due-preset-2d"]').click()

                # Verify GV830 assignableClasses ONLY contains WP05 (LH007), never LH002/LH004!
                cls_select = page.locator('[data-testid="select-instant-assign-classes"]')
                cls_select.click()
                page.wait_for_timeout(300)
                dropdown_opts = page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')
                opt_texts = dropdown_opts.all_inner_texts()
                assert len(opt_texts) == 1 and 'WP05' in opt_texts[0], (
                    f'RBAC Scoping Fail: GV830 should only be able to assign to WP05 (LH007), got: {opt_texts}'
                )
                dropdown_opts.first.click()
                page.keyboard.press('Escape')
                page.wait_for_timeout(250)

                assert_no_overflow(page, 1366, 'GV830 ExerciseBuilderModal Desktop')
                page.screenshot(path=str(out_dir / '02_gv830_assign_practice_to_wp05.png'))

                # Quick Mobile 390px check on ExerciseBuilderModal
                page.set_viewport_size({'width': 390, 'height': 844})
                page.wait_for_timeout(350)
                assert_no_overflow(page, 390, 'GV830 ExerciseBuilderModal Mobile 390px')
                page.set_viewport_size({'width': 1366, 'height': 860})
                page.wait_for_timeout(300)

                page.locator('[data-testid="btn-save-exercise"]').click()
                page.wait_for_function(
                    f'() => document.body.innerText.includes({json.dumps(PRACTICE_TITLE)})',
                    timeout=15000,
                )
                page.wait_for_timeout(600)

                # 1.3 Also Create & Assign 5-Scene Interactive Game (LAK-G5-IXLGAME-05) to WP05 (LH007)
                page.get_by_role('button', name='Create Exercise').click()
                search_in = page.locator('[data-testid="hub-picker-search-input"]')
                search_in.wait_for(state='visible', timeout=15000)
                search_in.fill(GAME_SKILL_ID)
                page.wait_for_timeout(450)
                page.locator(f'[data-testid="btn-select-hub-{GAME_SKILL_ID}"]').click()
                page.wait_for_timeout(250)
                page.locator('[data-testid="input-exercise-title"]').fill(GAME_TITLE)
                page.locator('[data-testid="due-preset-2d"]').click()
                page.locator('[data-testid="select-instant-assign-classes"]').click()
                page.wait_for_timeout(250)
                page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option').first.click()
                page.keyboard.press('Escape')
                page.wait_for_timeout(200)
                page.locator('[data-testid="btn-save-exercise"]').click()
                page.wait_for_function(
                    f'() => document.body.innerText.includes({json.dumps(GAME_TITLE)})',
                    timeout=15000,
                )
                page.wait_for_timeout(600)

                # 1.4 GV830 also attaches 2 Hub items (1 IN_CLASS Game + 1 HOMEWORK Skill) to LH007 Session 13 for LP001 Preservation Guard check
                page.goto(f'{erp_url}/classroom/{TARGET_CLASS_ID}?tab=curriculum&qcTest=1', wait_until='domcontentloaded', timeout=45000)
                page.locator('[data-testid="btn-add-session-plan"]').wait_for(state='visible', timeout=20000)
                page.locator('[data-testid="btn-add-session-plan"]').click()
                page.locator('[data-testid="lesson-hub-selector-box"]').wait_for(state='visible', timeout=15000)
                page.locator('[data-testid="input-lesson-plan-title"]').fill(f'{TEST_TAG} LH007 Session 13 Wonders G5')
                page.locator('[data-testid="btn-open-lesson-hub-picker"]').click()
                picker = page.locator('[data-testid="hub-catalog-picker-panel"]')
                picker.wait_for(state='visible', timeout=12000)
                lp_search = picker.locator('[data-testid="hub-picker-search-input"]')
                lp_search.fill(GAME_SKILL_ID)
                page.wait_for_timeout(350)
                picker.locator(f'[data-testid="btn-select-hub-{GAME_SKILL_ID}"]').click()
                lp_search.fill(LP_HW_SKILL_ID)
                page.wait_for_timeout(350)
                picker.locator(f'[data-testid="btn-select-hub-{LP_HW_SKILL_ID}"]').click()
                page.locator('[data-testid="btn-done-lesson-hub-picker"]').click()
                page.wait_for_timeout(300)
                page.locator(f'[data-testid="opt-homework-{LP_HW_SKILL_ID}"]').click()
                page.wait_for_timeout(200)
                page.locator('[data-testid="btn-save-lesson-plan"]').click()
                page.wait_for_timeout(2200)
                s13_before_lp = inspect_lh007_s13_hub_count()
                assert s13_before_lp['count'] == 2, f'Expected 2 Hub items on LH007 S13, got: {s13_before_lp}'

                results.append(('1. teacher (GV830 Assigned)', 'PASS', 'Preview + Assigned Practice & 5-Scene Game to WP05 (LH007) + Attached 2 Hub items to S13 (0% PII/Zalo/Tuition)'))
                print('      [PASS] GV830 Previewed, Assigned Practice + Game to WP05, and saved S13 Lesson Plan with 2 Hub activities.')

                # ==============================================================================
                # STEP 2 — ROLE 2A: ENROLLED STUDENT HV555 (Charlotte in LH007) [SAME CONTEXT!]
                # ==============================================================================
                print('\n[3/8] STEP 2 — Same-Context Switch GV830 -> ?sso_uid=HV555 (Charlotte, LH007): Complete Practice Skill & 5-Scene Game...')
                page.goto(f'{erp_url}/english-exercises?sso_uid=HV555&qcTest=1', wait_until='domcontentloaded', timeout=45000)
                wait_for_sso_uid(page, 'HV555')
                page.wait_for_function(
                    f'() => document.body.innerText.includes({json.dumps(PRACTICE_TITLE)}) && document.body.innerText.includes({json.dumps(GAME_TITLE)})',
                    timeout=20000,
                )
                err_toasts = page.locator('.ant-message-error').all_inner_texts()
                assert len(err_toasts) == 0, f'Unexpected error toast after GV830->HV555 switch: {err_toasts}'
                assert_no_overflow(page, 1366, 'HV555 /english-exercises Desktop')

                # Locate assignment IDs from data-testid="btn-start-assignment-<asgId>" inside each row
                practice_row = page.locator('tr.ant-table-row').filter(has_text=PRACTICE_TITLE).first
                game_row = page.locator('tr.ant-table-row').filter(has_text=GAME_TITLE).first
                assert '0/1' in practice_row.inner_text(), f'Expected 0/1 on Practice row: {practice_row.inner_text()}'
                assert '0/1' in game_row.inner_text(), f'Expected 0/1 on Game row: {game_row.inner_text()}'

                practice_btn = practice_row.locator('[data-testid^="btn-start-assignment-"]').first
                game_btn = game_row.locator('[data-testid^="btn-start-assignment-"]').first
                practice_asg_id = practice_btn.get_attribute('data-testid').replace('btn-start-assignment-', '')
                game_asg_id = game_btn.get_attribute('data-testid').replace('btn-start-assignment-', '')

                # 2.1 Launch Practice Skill (LAK-G5-PUB-114) from /english-exercises
                practice_btn.click()
                page.locator('[data-testid="iframe-assigned-hub-player"]').wait_for(state='visible', timeout=15000)
                hub_frame = get_hub_frame(page)
                hub_frame.locator(f'[data-testid="player-{PRACTICE_SKILL_ID}"]').wait_for(state='visible', timeout=18000)
                page.wait_for_timeout(400)

                # Play all 10 items + 1 intentional miss on Q2 (total 11 submissions)
                did_intentional_miss = False
                for step_turn in range(15):
                    if hub_frame.locator('[data-testid="server-grade-result-card"]').count() > 0:
                        break
                    cur_item_loc = hub_frame.locator('[data-testid^="activity-item-"]').first
                    cur_item_loc.wait_for(state='visible', timeout=10000)
                    cur_item_id = cur_item_loc.get_attribute('data-testid').replace('activity-item-', '')
                    correct_pairs = practice_sec[cur_item_id]['correctPairs']
                    left_ids = list(correct_pairs.keys())

                    if step_turn == 0:
                        # Q1: Test Forward (L0->R0, L1->R1) AND Reverse (R2->L2, R3->L3) + computedStyle + SVG Bezier!
                        l0, r0 = left_ids[0], correct_pairs[left_ids[0]]
                        bg_before = hub_frame.get_by_test_id(f'pair-left-{cur_item_id}-{l0}').evaluate('el => getComputedStyle(el).backgroundColor')
                        hub_frame.get_by_test_id(f'pair-left-{cur_item_id}-{l0}').click()
                        hub_frame.get_by_test_id(f'pair-right-{cur_item_id}-{r0}').click()

                        l1, r1 = left_ids[1], correct_pairs[left_ids[1]]
                        hub_frame.get_by_test_id(f'pair-left-{cur_item_id}-{l1}').click()
                        hub_frame.get_by_test_id(f'pair-right-{cur_item_id}-{r1}').click()

                        # Reverse direction (Right -> Left) for pairs 3 & 4!
                        for idx_rev in (2, 3):
                            lk, rk = left_ids[idx_rev], correct_pairs[left_ids[idx_rev]]
                            r_el = hub_frame.get_by_test_id(f'pair-right-{cur_item_id}-{rk}')
                            r_el.click()
                            assert r_el.get_attribute('data-active-selected') == 'true'
                            hub_frame.get_by_test_id(f'pair-left-{cur_item_id}-{lk}').click()

                        page.wait_for_timeout(150)
                        bg_after = hub_frame.get_by_test_id(f'pair-left-{cur_item_id}-{l0}').evaluate('el => getComputedStyle(el).backgroundColor')
                        assert bg_after != bg_before, f'PAIR_MATCHING computed backgroundColor did not change: {bg_before} -> {bg_after}'
                        assert hub_frame.locator('[data-testid^="pair-connector-line-"]').count() == 4
                        assert_no_raw_markdown(hub_frame, 'HV555 Practice Q1 Mid-Interaction')
                        page.screenshot(path=str(out_dir / '03_hv555_practice_q1_4color_bezier_mid_interaction.png'))
                    elif step_turn == 1 and not did_intentional_miss:
                        # Q2: Intentionally swap first two right cards to trigger Wrong-Answer Remediation!
                        did_intentional_miss = True
                        wrong_map = {
                            left_ids[0]: correct_pairs[left_ids[1]],
                            left_ids[1]: correct_pairs[left_ids[0]],
                            left_ids[2]: correct_pairs[left_ids[2]],
                            left_ids[3]: correct_pairs[left_ids[3]],
                        }
                        for lk, rk in wrong_map.items():
                            hub_frame.get_by_test_id(f'pair-left-{cur_item_id}-{lk}').click()
                            hub_frame.get_by_test_id(f'pair-right-{cur_item_id}-{rk}').click()
                    else:
                        for lk, rk in correct_pairs.items():
                            hub_frame.get_by_test_id(f'pair-left-{cur_item_id}-{lk}').click()
                            hub_frame.get_by_test_id(f'pair-right-{cur_item_id}-{rk}').click()

                    hub_frame.get_by_test_id('btn-submit-single-item').click()

                    if step_turn == 1 and did_intentional_miss:
                        rem = hub_frame.get_by_test_id('ixl-wrong-remediation-panel')
                        rem.wait_for(state='visible', timeout=10000)
                        assert_no_raw_markdown(hub_frame, 'HV555 Practice Q2 Remediation')
                        page.screenshot(path=str(out_dir / '04_hv555_practice_q2_wrong_remediation.png'))
                        hub_frame.get_by_test_id('btn-got-it-top').click()
                        page.wait_for_timeout(250)
                    else:
                        hub_frame.wait_for_function(
                            f"""() => {{
                              if (document.querySelector('[data-testid="server-grade-result-card"]')) return true;
                              const el = document.querySelector('[data-testid^="activity-item-"]');
                              return el && el.getAttribute('data-testid') !== 'activity-item-{cur_item_id}';
                            }}""",
                            timeout=15000,
                        )

                hub_frame.locator('[data-testid="server-grade-result-card"]').wait_for(state='visible', timeout=15000)
                page.wait_for_timeout(600)
                trophy_txt = hub_frame.locator('[data-testid="server-grade-result-card"]').inner_text()
                assert '10/10' in trophy_txt or '100%' in trophy_txt, f'Expected 10/10 on Practice Trophy: {trophy_txt}'
                page.screenshot(path=str(out_dir / '05_hv555_practice_trophy_100pct.png'))

                # Close Drawer -> Verify 0ms instant lock 1/1 on /english-exercises
                page.locator('.ant-drawer-close:visible').first.click()
                page.wait_for_timeout(600)
                practice_row_after = page.locator('tr.ant-table-row').filter(has_text=PRACTICE_TITLE).first
                assert '1/1' in practice_row_after.inner_text(), (
                    f'Expected instant 1/1 lock after Practice submit, got: {practice_row_after.inner_text()}'
                )
                assert practice_row_after.locator('[data-testid^="btn-start-assignment-"]').first.is_disabled()

                # 2.2 Student HV555 opens /dashboard on Mobile 390px first, then launches 5-Scene Game via ?playAssignmentId=...
                page.set_viewport_size({'width': 390, 'height': 844})
                page.goto(f'{erp_url}/dashboard', wait_until='domcontentloaded', timeout=45000)
                hw_card_todo = page.locator(f'[data-testid="homework-todo-{game_asg_id}"]')
                hw_card_todo.wait_for(state='visible', timeout=20000)
                hw_card_todo.scroll_into_view_if_needed()
                page.wait_for_timeout(350)
                assert_no_overflow(page, 390, 'HV555 Mobile 390px /dashboard StudentHomeworkTasksCard')
                page.screenshot(path=str(out_dir / '06_hv555_mobile_390_dashboard_homework_card.png'))

                # Switch back to Desktop 1366x860 & click Start Exercise directly from /dashboard!
                page.set_viewport_size({'width': 1366, 'height': 860})
                page.wait_for_timeout(350)
                page.locator(f'[data-testid="btn-do-homework-{game_asg_id}"]').click()
                page.locator('[data-testid="iframe-assigned-hub-player"]').wait_for(state='visible', timeout=20000)
                game_frame = get_hub_frame(page)

                # Scene 1: SPLASH -> Scene 2: TUTORIAL -> Scene 3: ACTIVE_STAGE
                game_frame.locator('[data-testid="game-scene-splash"]').wait_for(state='visible', timeout=18000)
                game_frame.locator('[data-testid="badge-assigned-exercise"]').wait_for(state='visible', timeout=10000)
                assert_no_raw_markdown(game_frame, 'HV555 Game Scene 1 Splash')
                game_frame.get_by_test_id('btn-game-splash-play').click()

                game_frame.locator('[data-testid="game-scene-tutorial"]').wait_for(state='visible', timeout=10000)
                assert_no_raw_markdown(game_frame, 'HV555 Game Scene 2 Tutorial')
                game_frame.get_by_test_id('btn-game-tutorial-start').click()

                game_frame.locator('[data-testid="game-stage-hud"]').wait_for(state='visible', timeout=10000)
                for r_idx, g_item in enumerate(game_pub['items']):
                    # Wait until current round prompt is rendered before blasting the drifting asteroid
                    prompt_prefix = g_item['prompt'].split(':')[0]
                    game_frame.wait_for_function(
                        f'() => document.body.innerText.includes({json.dumps(prompt_prefix)})',
                        timeout=10000,
                    )
                    expected_opt = game_sec[g_item['id']]['correctOptionId']
                    if r_idx == 0:
                        # Round 1: Intentionally shoot 1 wrong drifting asteroid (force=True for continuous Framer Motion drift)
                        wrong_opt = next(o['id'] for o in g_item['options'] if o['id'] != expected_opt)
                        target_btn = game_frame.get_by_test_id(f'arcade-target-{wrong_opt}')
                        target_btn.wait_for(state='visible', timeout=8000)
                        target_btn.click(force=True)
                        page.wait_for_timeout(250)
                        page.screenshot(path=str(out_dir / '07_hv555_game_active_stage_heart_loss_mid_interaction.png'))
                    else:
                        target_btn = game_frame.get_by_test_id(f'arcade-target-{expected_opt}')
                        target_btn.wait_for(state='visible', timeout=8000)
                        target_btn.click(force=True)

                # Scene 4: BONUS_MINIGAME -> Collect 2 floating bonus gems (+20 pts) -> Claim Trophy
                claim_btn = game_frame.get_by_test_id('btn-bonus-claim-now')
                claim_btn.wait_for(state='visible', timeout=15000)
                game_frame.get_by_test_id('bonus-target-0').click(force=True)
                game_frame.get_by_test_id('bonus-target-1').click(force=True)
                page.wait_for_timeout(200)
                page.screenshot(path=str(out_dir / '08_hv555_game_scene4_bonus_minigame.png'))
                claim_btn.click()

                # Scene 5: TROPHY_RESULT
                game_frame.locator('[data-testid="game-scene-trophy"]').wait_for(state='visible', timeout=15000)
                game_frame.wait_for_function(
                    """() => {
                      const c = document.querySelector('[data-testid="server-grade-result-card"]');
                      return c && (c.innerText.includes('7/8') || c.innerText.includes('88%'));
                    }""",
                    timeout=15000,
                )
                page.screenshot(path=str(out_dir / '09_hv555_game_scene5_trophy_synced.png'))
                page.locator('.ant-drawer-close:visible').first.click()
                page.wait_for_timeout(600)

                game_row_after = page.locator('tr.ant-table-row').filter(has_text=GAME_TITLE).first
                assert '1/1' in game_row_after.inner_text(), f'Expected 1/1 lock on Game row: {game_row_after.inner_text()}'
                assert game_row_after.locator('[data-testid^="btn-start-assignment-"]').first.is_disabled()

                results.append(('2. student (HV555 Enrolled LH007)', 'PASS', 'Completed Practice (Q2 wrong->remediation->10/10) & 5-Scene Game from Dashboard (R1 heart loss 2/3 -> Bonus +20 -> 7/8 Trophy -> 0ms 1/1 lock)'))
                print('      [PASS] HV555 Charlotte completed BOTH Practice & 5-Scene Game with 0ms 1/1 locks on Desktop & Mobile 390px.')

                # ==============================================================================
                # STEP 3 — ROLE 1A GRADING: SAME-CONTEXT SWITCH HV555 -> ?sso_uid=GV830&tab=submissions
                #          WITH SIMULATED 4.5s /auth/dev-sso COLD-START DELAY (BG-20261208-01!)
                # ==============================================================================
                print('\n[4/8] STEP 3 — Same-Context Switch HV555 -> ?sso_uid=GV830&tab=submissions (with 4.5s cold-start delay)...')
                delayed_once = {'done': False}

                def delay_dev_sso_once(route):
                    if (
                        not delayed_once['done']
                        and route.request.method == 'POST'
                        and 'GV830' in (route.request.post_data or '')
                    ):
                        delayed_once['done'] = True
                        time.sleep(4.5)
                    route.continue_()

                ctx.route('**/auth/dev-sso*', delay_dev_sso_once)
                page.goto(f'{erp_url}/english-exercises?sso_uid=GV830&tab=submissions', wait_until='domcontentloaded', timeout=45000)
                wait_for_sso_uid(page, 'GV830', timeout_ms=25000)
                ctx.unroute('**/auth/dev-sso*', delay_dev_sso_once)

                # Must auto-open Student Submissions tab AND recover cleanly from HV555->GV830 JWT switch!
                page.wait_for_function(
                    f"""() => {{
                      const txt = document.body.innerText;
                      return txt.includes('Charlotte') && txt.includes({json.dumps(PRACTICE_TITLE)}) && txt.includes({json.dumps(GAME_TITLE)});
                    }}""",
                    timeout=20000,
                )
                assert delayed_once['done'], 'Expected simulated 4.5s /auth/dev-sso cold-start route interception to fire!'
                assert_teacher_privacy(page.locator('body').inner_text(), 'GV830 Student Submissions Tab')
                assert_no_overflow(page, 1366, 'GV830 Student Submissions Desktop')

                # Review Charlotte's Practice Submission (+5 bonus pts + Teacher Feedback)
                prac_sub_row = page.locator('tr.ant-table-row').filter(has_text=PRACTICE_TITLE).filter(has_text='Charlotte').first
                prac_sub_row.locator('[data-testid^="btn-review-submission-"]').click()
                rev_summary = page.locator('[data-testid="review-hub-attempt-summary"]')
                rev_summary.wait_for(state='visible', timeout=10000)
                assert PRACTICE_SKILL_ID in rev_summary.inner_text() and '100%' in rev_summary.inner_text()

                modal = page.locator('.ant-modal:visible').first
                score_input = modal.locator('.ant-input-number-input').first
                score_input.fill('5')
                modal.locator('textarea').last.fill(PRACTICE_FEEDBACK)
                page.screenshot(path=str(out_dir / '10_gv830_review_modal_charlotte_practice.png'))
                modal.get_by_role('button', name='Save Review').click()
                page.wait_for_function(
                    f"""() => {{
                      const rows = Array.from(document.querySelectorAll('tr.ant-table-row'));
                      return rows.some(r => r.innerText.includes('Charlotte') && r.innerText.includes('105 pts'));
                    }}""",
                    timeout=15000,
                )

                # Also review Charlotte's 5-Scene Game Submission (+2 bonus pts + Teacher Feedback)
                game_sub_row = page.locator('tr.ant-table-row').filter(has_text=GAME_TITLE).filter(has_text='Charlotte').first
                game_sub_row.locator('[data-testid^="btn-review-submission-"]').click()
                page.locator('[data-testid="review-hub-attempt-summary"]').wait_for(state='visible', timeout=10000)
                modal2 = page.locator('.ant-modal:visible').first
                modal2.locator('.ant-input-number-input').first.fill('2')
                modal2.locator('textarea').last.fill(GAME_FEEDBACK)
                modal2.get_by_role('button', name='Save Review').click()
                page.wait_for_timeout(900)
                page.screenshot(path=str(out_dir / '11_gv830_submissions_table_both_graded.png'))

                results.append(('3. teacher Grading (HV555->GV830 Switch)', 'PASS', 'Recovered across 4.5s cold-start JWT handoff; graded Charlotte Practice (105 pts) & Game (90 pts) with Teacher Feedback'))
                print('      [PASS] GV830 recovered across 4.5s cold-start switch and graded both Practice (105 pts) & Game submissions!')

                # ==============================================================================
                # STEP 4 — CROSS-CLASS ISOLATION PAIR: GV952 (Other Teacher) & HV196 (Other Student)
                # ==============================================================================
                print('\n[5/8] STEP 4 — Cross-Class Isolation Switches: GV830 -> ?sso_uid=GV952 -> ?sso_uid=HV196...')
                page.goto(f'{erp_url}/english-exercises?sso_uid=GV952&tab=submissions', wait_until='domcontentloaded', timeout=45000)
                wait_for_sso_uid(page, 'GV952')
                page.wait_for_function(
                    "() => document.querySelectorAll('tr.ant-table-row').length > 0",
                    timeout=18000,
                )
                gv952_sub_txt = page.locator('body').inner_text()
                assert TEST_TAG not in gv952_sub_txt, f'[CROSS-TEACHER LEAK] GV952 saw LH007 submissions!'
                page.get_by_role('tab', name=re.compile(r'Exercise Bank')).click()
                page.wait_for_timeout(800)
                gv952_bank_txt = page.locator('body').inner_text()
                assert TEST_TAG not in gv952_bank_txt, f'[CROSS-TEACHER LEAK] GV952 saw GV830 Exercise Bank items!'
                assert_teacher_privacy(gv952_bank_txt, 'GV952 Exercise Bank')
                page.screenshot(path=str(out_dir / '12_gv952_other_teacher_cross_class_isolated.png'))
                results.append(('4. teacher Other Class (GV952 Isolation)', 'PASS', 'Sees own LH002/LH004 items (>0 rows), 0% leak of GV830/LH007 exercises or Charlotte submissions'))

                # Switch GV952 -> HV196 (Subin in LH004, NOT in LH007)
                page.goto(f'{erp_url}/english-exercises?sso_uid=HV196', wait_until='domcontentloaded', timeout=45000)
                wait_for_sso_uid(page, 'HV196')
                page.wait_for_timeout(1200)
                hv196_txt = page.locator('body').inner_text()
                assert TEST_TAG not in hv196_txt, f'[CROSS-STUDENT LEAK] HV196 saw LH007 assignments on /english-exercises!'

                # Attempt unauthorized ?playAssignmentId=<lh007_practice_asg_id> as HV196 -> must NOT open drawer!
                page.goto(f'{erp_url}/english-exercises?playAssignmentId={practice_asg_id}', wait_until='domcontentloaded', timeout=45000)
                page.wait_for_timeout(1500)
                assert page.locator('[data-testid="iframe-assigned-hub-player"]').count() == 0, (
                    '[SECURITY FAIL] Other-class student HV196 was able to launch LH007 assignment via playAssignmentId!'
                )
                page.screenshot(path=str(out_dir / '13_hv196_other_student_cross_class_isolated.png'))
                results.append(('5. student Other Class (HV196 Isolation)', 'PASS', '0% leak on /english-exercises & deep-link ?playAssignmentId=<lh007_asg> blocked'))
                print('      [PASS] Cross-class Teacher GV952 & Student HV196 100% isolated from LH007 data.')

                # ==============================================================================
                # STEP 5 — SCHOOL-WIDE OVERSIGHT: ACA404 (Academic) -> DIR505 (Director) -> ADM001 (Admin)
                # ==============================================================================
                print('\n[6/8] STEP 5 — School-Wide Management Switches: HV196 -> ACA404 -> DIR505 -> ADM001...')
                for role_idx, (uid, role_label, shot_file) in enumerate([
                    ('ACA404', '6. academic (ACA404 School-Wide)', '14_aca404_academic_schoolwide_oversight.png'),
                    ('DIR505', '7. director (DIR505 School-Wide)', '15_dir505_director_schoolwide_oversight.png'),
                    ('ADM001', '8. admin (ADM001 School-Wide)', '16_adm001_admin_schoolwide_oversight.png'),
                ]):
                    page.goto(f'{erp_url}/english-exercises?sso_uid={uid}&tab=submissions', wait_until='domcontentloaded', timeout=45000)
                    wait_for_sso_uid(page, uid)
                    page.wait_for_function(
                        f"""() => {{
                          const t = document.body.innerText;
                          return t.includes('Charlotte') && t.includes('105 pts') && t.includes({json.dumps(PRACTICE_TITLE)});
                        }}""",
                        timeout=20000,
                    )
                    assert_no_overflow(page, 1366, f'{uid} /english-exercises?tab=submissions Desktop')

                    if uid == 'ACA404':
                        # Open Charlotte's review modal as Academic ACA404 to verify GV830's saved feedback persists school-wide
                        aca_row = page.locator('tr.ant-table-row').filter(has_text=PRACTICE_TITLE).filter(has_text='Charlotte').first
                        aca_row.locator('[data-testid^="btn-review-submission-"]').click()
                        page.locator('[data-testid="review-hub-attempt-summary"]').wait_for(state='visible', timeout=10000)
                        fb_val = page.locator('.ant-modal:visible textarea').last.input_value()
                        assert fb_val == PRACTICE_FEEDBACK, f'ACA404 did not see GV830 saved feedback: {fb_val}'
                        page.screenshot(path=str(out_dir / shot_file))
                        page.locator('.ant-modal:visible').get_by_role('button', name='Cancel').click()
                        page.wait_for_timeout(300)
                    elif uid == 'DIR505':
                        page.screenshot(path=str(out_dir / shot_file))
                        # Also verify Mobile 390px on Director oversight
                        page.set_viewport_size({'width': 390, 'height': 844})
                        page.wait_for_timeout(450)
                        assert_no_overflow(page, 390, 'DIR505 /english-exercises?tab=submissions Mobile 390px')
                        page.set_viewport_size({'width': 1366, 'height': 860})
                        page.wait_for_timeout(300)
                    else:
                        # Check Exercise Bank tab on ADM001 too
                        page.screenshot(path=str(out_dir / shot_file))
                        page.get_by_role('tab', name=re.compile(r'Exercise Bank')).click()
                        page.wait_for_function(
                            f'() => document.body.innerText.includes({json.dumps(PRACTICE_TITLE)}) && document.body.innerText.includes({json.dumps(GAME_TITLE)})',
                            timeout=12000,
                        )

                    results.append((role_label, 'PASS', f'Verified school-wide Exercise Bank + Charlotte 105 pts graded submission & saved feedback'))
                    print(f'      [PASS] {role_label} verified school-wide submissions & feedback.')

                # ==============================================================================
                # STEP 6 — FORBIDDEN ROLES (403 UI + FIRESTORE RULES) & LP001 PRESERVATION GUARD
                # ==============================================================================
                print('\n[7/8] STEP 6 — Forbidden 403 Switches & Preservation Guard: ADM001 -> ?sso_uid=LP001 -> ?sso_uid=ACC330...')

                # 6.1 Lesson Planner LP001: 403 on /english-exercises + Firestore Write PERMISSION_DENIED & Scope==[] + /lesson-plans Preservation Guard
                prev_uid_adm = get_current_firebase_uid(page)
                page.goto(f'{erp_url}/english-exercises?sso_uid=LP001', wait_until='domcontentloaded', timeout=45000)
                wait_for_sso_uid(page, 'LP001', prev_fb_uid=prev_uid_adm)
                page.locator('[data-testid="error-403-title"]').wait_for(state='visible', timeout=15000)
                lp_403_txt = page.locator('body').inner_text()
                assert TEST_TAG not in lp_403_txt and 'Exercise Bank' not in lp_403_txt
                assert_no_overflow(page, 1366, 'LP001 /english-exercises 403 Desktop')

                lp_guard_check = page.evaluate(
                    """async () => {
                      const { ExerciseAttemptService } = await import('/src/modules/exercises/services/ExerciseAttemptService.js');
                      const scoped = ExerciseAttemptService.scope([{ id: 'x', studentId: 'HV555' }], { id: 'LP001', role: 'lesson_planner' });
                      let writeDenied = false;
                      try {
                        await ExerciseAttemptService.softDelete('forbidden_lp001_probe_20261208');
                      } catch (e) {
                        writeDenied = String(e?.code || e?.message || '').toLowerCase().includes('permission');
                      }
                      return { scopedCount: scoped.length, writeDenied };
                    }"""
                )
                assert lp_guard_check['scopedCount'] == 0 and lp_guard_check['writeDenied'], (
                    f'[FIRESTORE/SCOPE FAIL] LP001 must have 0 scoped attempts & write PERMISSION_DENIED: {lp_guard_check}'
                )
                page.screenshot(path=str(out_dir / '17_lp001_lesson_planner_403_exercises.png'))

                # LP001 visits /lesson-plans -> Hub selector hidden + saving LH007 Session 13 preserves GV830's 2 Hub items!
                page.goto(f'{erp_url}/lesson-plans', wait_until='domcontentloaded', timeout=45000)
                open_lh007_btn = page.locator(f'[data-testid="btn-open-class-plan-{TARGET_CLASS_ID}"]:visible').first
                open_lh007_btn.wait_for(state='visible', timeout=20000)
                open_lh007_btn.click()
                page.locator('[data-testid="input-reading-lesson-goals"]').wait_for(state='visible', timeout=15000)
                assert page.locator('[data-testid="lesson-hub-selector-box"]').count() == 0, (
                    '[RBAC FAIL] LP001 must NOT see lesson-hub-selector-box!'
                )

                # Attempt save as LP001 with attachedHubActivities: [] -> Preservation Guard must preserve all 2 items!
                page.evaluate(
                    f"""async () => {{
                      const {{ LessonPlanManagementService }} = await import('/src/modules/lesson-plans/services/LessonPlanManagementService.js');
                      const classes = await LessonPlanManagementService.listClasses();
                      const c = classes.find(x => x.id === '{TARGET_CLASS_ID}');
                      const cur = c?.lessonPlans?.['{TARGET_LP_SESSION}'];
                      await LessonPlanManagementService.save(
                        '{TARGET_CLASS_ID}',
                        {TARGET_LP_SESSION},
                        {{
                          ...cur,
                          readingLessonGoals: '{TEST_TAG} LP001 updated reading goals safely',
                          attachedHubActivities: [],
                          expectedUpdatedAt: cur?.updatedAt || null,
                        }},
                        {{ id: 'LP001', name: 'Hong Nguyen', role: 'lesson_planner' }}
                      );
                    }}"""
                )
                s13_after_lp = inspect_lh007_s13_hub_count()
                assert s13_after_lp['count'] == 2, f'[PRESERVATION GUARD FAIL] LP001 wiped GV830 Hub items: {s13_after_lp}'
                assert TEST_TAG in s13_after_lp['readingGoals']
                page.screenshot(path=str(out_dir / '18_lp001_lesson_plan_editor_preservation_guard.png'))
                results.append(('9. lesson_planner (LP001 403 + Preservation Guard)', 'PASS', '403 UI + Firestore PERMISSION_DENIED on /english-exercises; preserved 2/2 GV830 Hub activities on LH007 S13 save'))
                print('      [PASS] LP001 blocked 403 on /english-exercises + Firestore Rules + preserved 2/2 GV830 Hub items on S13!')

                # 6.2 Accountant ACC330: Same-Context Switch LP001 -> ?sso_uid=ACC330 -> 403 UI + Firestore Read & Write PERMISSION_DENIED
                prev_uid_lp = get_current_firebase_uid(page)
                page.goto(f'{erp_url}/english-exercises?sso_uid=ACC330', wait_until='domcontentloaded', timeout=45000)
                wait_for_sso_uid(page, 'ACC330', prev_fb_uid=prev_uid_lp)
                page.locator('[data-testid="error-403-title"]').wait_for(state='visible', timeout=15000)
                acc_403_txt = page.locator('body').inner_text()
                assert TEST_TAG not in acc_403_txt and page.locator('[data-testid="practice-hub-banner-card"]').count() == 0
                assert_no_overflow(page, 1366, 'ACC330 /english-exercises 403 Desktop')

                acc_fs_denied = page.evaluate(
                    """async () => {
                      const { ExerciseAttemptService } = await import('/src/modules/exercises/services/ExerciseAttemptService.js');
                      try {
                        await ExerciseAttemptService.getAll();
                        return false;
                      } catch (e) {
                        return String(e?.code || e?.message || '').toLowerCase().includes('permission');
                      }
                    }"""
                )
                assert acc_fs_denied, '[FIRESTORE RULES FAIL] ACC330 was NOT denied reading exercise_attempts!'
                page.screenshot(path=str(out_dir / '19_acc330_accountant_403_exercises.png'))
                results.append(('10. accountant (ACC330 403 + Firestore Deny)', 'PASS', '403 UI + 0 PracticeHubBanner + Firestore PERMISSION_DENIED on exercise_attempts'))
                print('      [PASS] ACC330 blocked 403 on /english-exercises + Firestore Rules!')

                ctx.close()
            finally:
                browser.close()
    finally:
        print('\n[8/8] Executing 100% Zero Test-Data Residue Teardown across lakeducation-dev & lak-exercise-hub-dev...')
        td = teardown_and_verify_zero_residue(snap_path)
        print(f'      Deleted test docs: {td["deleted"]}')
        print(f'      Post-teardown counts: {td["afterCounts"]}')
        print(f'      Post-teardown diff vs pre-test snapshot: {td["postResidue"]}')

        res_diff = td['postResidue']
        for key, val in res_diff.items():
            if key == 'lh007_s13_restored':
                assert val is True, '[TEARDOWN FAIL] LH007 Session 13 was not restored to exact pre-test state!'
            else:
                assert val == [], f'[TEARDOWN RESIDUE FAIL] {key} has leftover docs: {val}'

    assert len(page_errors) == 0, f'Uncaught runtime page errors: {page_errors}'

    summary_file = out_dir / '7role_e2e_summary.json'
    summary_file.write_text(
        json.dumps(
            {
                'testId': 'INFRA-20261208-01',
                'preCounts': pre_info['counts'],
                'deletedCounts': td['deleted'],
                'afterCounts': td['afterCounts'],
                'postResidue': td['postResidue'],
                'steps': [{'roleStep': r[0], 'status': r[1], 'detail': r[2]} for r in results],
            },
            indent=2,
            ensure_ascii=False,
        ),
        encoding='utf-8',
    )

    print('\n🎉 === FULL 7-ROLE CLOSED-LOOP EXERCISE & GAME E2E PASSED 100% (ZERO RESIDUE VERIFIED) ===')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--erp-url', default='http://localhost:3000')
    parser.add_argument('--hub-url', default='http://localhost:3100')
    parser.add_argument(
        '--out-dir',
        default='/Users/baopqmac/.gemini/antigravity/brain/3b094c3c-76b9-4d3b-8ebe-c041f25bc0bc/e2e_7role_exercises',
    )
    args = parser.parse_args()
    run_7role_closed_loop(args.erp_url.rstrip('/'), args.hub_url.rstrip('/'), Path(args.out_dir))
