#!/usr/bin/env python3
"""
FT-20261204-03 — 5-Axis Closed-Loop Playwright E2E Verification:
1. Teacher GV952 opens LessonPlanEditorModal on /classroom/LH004 -> Auto-filters Wonders Lớp 5 -> Multi-selects 1 Game (IN_CLASS) + 1 Skill (HOMEWORK)
2. Saves READY twice -> Idempotent Homework Sync creates exactly 1 exercise & 1 assignment (0 duplicates)
3. Live Classroom Projection: Teacher clicks "Mở Chiếu Dạy Lớp" -> PracticeHubEmbedDrawer opens 5-Scene Game Splash inside Classroom
4. RBAC & Preservation Guard: Lesson Planner LP001 does NOT see Hub selector; saving goals preserves GV952's attachedHubActivities 100%; Director DIR505 DOES see Hub selector
5. Student HV196 opens /classroom/LH004?tab=curriculum -> sees attached Hub activities & launches "Làm Bài Về Nhà" directly into 1Q-per-screen Stepper
6. Strict Zero-Residue Teardown restores exact snapshot of LH004 Session 12 & removes synced ex_lp_/asg_lp_ docs
"""

import json
import subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright

ERP_URL = 'http://localhost:3000'
TARGET_CLASS_ID = 'LH004'
TARGET_SESSION = 13
SHOT_DIR = Path('/Users/baopqmac/.gemini/antigravity/brain/692b2ddb-3a45-4f8d-ba80-85b0fb828fce/ft_20261204_03_evidence')
SNAP_FILE = SHOT_DIR / '_lh004_s12_snapshot.json'


def snapshot_lh004_session12():
    js = f"""
    const {{ createRequire }} = require('module');
    const req = createRequire('/Volumes/DATA/projects/hosting-store/functions/package.json');
    const {{ getLakeDevDb }} = req('./lib/config/firebase.js');
    const fs = require('fs');
    const db = getLakeDevDb();
    (async () => {{
      const clsSnap = await db.collection('classes').doc('{TARGET_CLASS_ID}').get();
      const subSnap = await db.collection('classes').doc('{TARGET_CLASS_ID}').collection('lesson_plans').doc('SESSION_{TARGET_SESSION}').get();
      const clsData = clsSnap.data() || {{}};
      const prevMapPlan = (clsData.lessonPlans || {{}})['{TARGET_SESSION}'] ?? null;
      const out = {{
        hadMapPlan: prevMapPlan !== null && prevMapPlan !== undefined,
        mapPlan: prevMapPlan,
        hadSubDoc: subSnap.exists,
        subDoc: subSnap.exists ? subSnap.data() : null,
      }};
      fs.writeFileSync('{SNAP_FILE}', JSON.stringify(out, null, 2));
      process.exit(0);
    }})();
    """
    subprocess.check_call(['node', '-e', js])


def restore_and_teardown():
    js = f"""
    const {{ createRequire }} = require('module');
    const req = createRequire('/Volumes/DATA/projects/hosting-store/functions/package.json');
    const {{ getLakeDevDb }} = req('./lib/config/firebase.js');
    const admin = req('firebase-admin');
    const fs = require('fs');
    const db = getLakeDevDb();
    (async () => {{
      if (fs.existsSync('{SNAP_FILE}')) {{
        const snap = JSON.parse(fs.readFileSync('{SNAP_FILE}', 'utf8'));
        const clsRef = db.collection('classes').doc('{TARGET_CLASS_ID}');
        const subRef = clsRef.collection('lesson_plans').doc('SESSION_{TARGET_SESSION}');
        if (snap.hadMapPlan) {{
          await clsRef.update({{ ['lessonPlans.{TARGET_SESSION}']: snap.mapPlan }});
        }} else {{
          await clsRef.update({{ ['lessonPlans.{TARGET_SESSION}']: admin.firestore.FieldValue.delete() }});
        }}
        if (snap.hadSubDoc && snap.subDoc) {{
          await subRef.set(snap.subDoc);
        }} else {{
          await subRef.delete();
        }}
      }}
      let exDel = 0, asgDel = 0;
      const prefixEx = 'ex_lp_{TARGET_CLASS_ID}_S{TARGET_SESSION}_';
      const prefixAsg = 'asg_lp_{TARGET_CLASS_ID}_S{TARGET_SESSION}_';
      const exSnap = await db.collection('exercises').get();
      for (const d of exSnap.docs) {{
        if (d.id.startsWith(prefixEx)) {{ await d.ref.delete(); exDel++; }}
      }}
      const asgSnap = await db.collection('exercise_assignments').get();
      for (const d of asgSnap.docs) {{
        if (d.id.startsWith(prefixAsg)) {{ await d.ref.delete(); asgDel++; }}
      }}
      console.log(JSON.stringify({{ restored: true, exDel, asgDel }}));
      process.exit(0);
    }})();
    """
    out = subprocess.check_output(['node', '-e', js], text=True).strip()
    print(f'  [Teardown FT-20261204-03] {out}')
    if SNAP_FILE.exists():
        SNAP_FILE.unlink()


def inspect_synced_firestore_state():
    js = f"""
    const {{ createRequire }} = require('module');
    const req = createRequire('/Volumes/DATA/projects/hosting-store/functions/package.json');
    const {{ getLakeDevDb }} = req('./lib/config/firebase.js');
    const db = getLakeDevDb();
    (async () => {{
      const clsSnap = await db.collection('classes').doc('{TARGET_CLASS_ID}').get();
      const plan = (clsSnap.data()?.lessonPlans || {{}})['{TARGET_SESSION}'] || {{}};
      const exSnap = await db.collection('exercises').get();
      const asgSnap = await db.collection('exercise_assignments').get();
      const exMatches = exSnap.docs.filter(d => d.id.startsWith('ex_lp_{TARGET_CLASS_ID}_S{TARGET_SESSION}_') && !d.data().isDeleted).map(d => d.id);
      const asgMatches = asgSnap.docs.filter(d => d.id.startsWith('asg_lp_{TARGET_CLASS_ID}_S{TARGET_SESSION}_') && !d.data().isDeleted).map(d => d.id);
      console.log(JSON.stringify({{
        attachedCount: (plan.attachedHubActivities || []).length,
        attachedIds: (plan.attachedHubActivities || []).map(x => x.lakSkillId + ':' + x.usageMode),
        exMatches,
        asgMatches,
      }}));
      process.exit(0);
    }})();
    """
    return json.loads(subprocess.check_output(['node', '-e', js], text=True).strip())


def init_ctx_storage(ctx, lang: str = 'vi'):
    ctx.add_init_script(
        f"""() => {{
          localStorage.setItem('lak_language', '{lang}');
          localStorage.setItem('lak_app_language', '{lang}');
          localStorage.setItem('i18nextLng', '{lang}');
          sessionStorage.setItem('lak_token_upgrade_deferred', '1');
        }}"""
    )


def login_erp(page, user_code: str):
    page.goto(f'{ERP_URL}/?sso_uid={user_code}', wait_until='domcontentloaded', timeout=30000)
    page.wait_for_function(
        """async () => {
            const { auth } = await import('/src/core/services/firebase.js');
            return Boolean(auth?.currentUser);
        }""",
        timeout=15000,
    )
    page.wait_for_timeout(1200)


def assert_zero_overflow(page, label: str):
    dims = page.evaluate('({ sw: document.documentElement.scrollWidth, iw: window.innerWidth })')
    assert dims['sw'] <= dims['iw'] + 1, f"[OVERFLOW FAIL] {label}: {dims['sw']} > {dims['iw']}"
    print(f"  [PASS] Zero Overflow-X ({label}): {dims['sw']}px <= {dims['iw']}px")


def main():
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    snapshot_lh004_session12()
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(
                headless=True,
                args=['--headless=new', '--disable-blink-features=AutomationControlled'],
            )
            try:
                # =============================================================
                # 1. TEACHER GV952: Author Lesson Plan S12 with 1 Game (IN_CLASS) + 1 Skill (HOMEWORK)
                # =============================================================
                ctx_gv = browser.new_context(viewport={'width': 1366, 'height': 850})
                init_ctx_storage(ctx_gv, 'vi')
                p_gv = ctx_gv.new_page()
                login_erp(p_gv, 'GV952')
                p_gv.goto(f'{ERP_URL}/classroom/{TARGET_CLASS_ID}?tab=curriculum&qcTest=1', wait_until='domcontentloaded', timeout=30000)
                p_gv.wait_for_timeout(2400)

                # Click "Soạn Thêm Buổi Mới" -> opens Session 13 directly!
                p_gv.locator('[data-testid="btn-add-session-plan"]').click()
                p_gv.locator('[data-testid="lesson-hub-selector-box"]').wait_for(state='visible', timeout=12000)
                p_gv.wait_for_timeout(400)

                p_gv.locator('[data-testid="input-lesson-plan-title"]').fill(
                    'FT-20261204-03 Text Set: Wonders Interactive Session 12'
                )

                # Open LAK Hub Picker -> verify Auto Class Level ("Wonders Lớp 5")!
                p_gv.locator('[data-testid="btn-open-lesson-hub-picker"]').click()
                picker = p_gv.locator('[data-testid="hub-catalog-picker-panel"]')
                picker.wait_for(state='visible', timeout=12000)
                p_gv.wait_for_timeout(600)

                lvl_txt = picker.locator('[data-testid="hub-picker-level-select"]').inner_text()
                assert 'Wonders Lớp 5' in lvl_txt or 'Wonders Grade 5' in lvl_txt, (
                    f'Expected auto class level Wonders Grade 5 / Lớp 5 for LH004, got: {lvl_txt}'
                )
                print(f'  [PASS] Auto Class Level Filter detected "{lvl_txt}" for LH004')

                # Pick 1 Game + 1 Grammar Skill
                picker.locator('[data-testid="hub-topic-chip-GAMES"]').click()
                p_gv.wait_for_timeout(250)
                first_game_btn = picker.locator('[data-testid^="btn-select-hub-"]').first
                game_id = first_game_btn.get_attribute('data-testid').replace('btn-select-hub-', '')
                first_game_btn.click()

                picker.locator('[data-testid="hub-topic-chip-GRAMMAR"]').click()
                p_gv.wait_for_timeout(250)
                picker.locator('[data-testid="btn-select-hub-LAK-G5-PUB-146"]').click()
                p_gv.wait_for_timeout(250)

                p_gv.screenshot(path=str(SHOT_DIR / '01_desktop_vi_lesson_hub_picker_modal.png'))
                p_gv.locator('[data-testid="btn-done-lesson-hub-picker"]').click()
                p_gv.wait_for_timeout(350)

                # Switch Grammar skill to HOMEWORK & verify auto-homework line inserted
                p_gv.locator('[data-testid="opt-homework-LAK-G5-PUB-146"]').click()
                p_gv.wait_for_timeout(250)

                assert_zero_overflow(p_gv, 'Desktop 1366x850 VI - LessonPlanEditorModal with 2 Hub Items')
                p_gv.screenshot(path=str(SHOT_DIR / '02_desktop_vi_lesson_editor_attached_hub.png'))

                # Mobile 390x844 check on LessonPlanEditorModal with attached Hub items
                p_gv.set_viewport_size({'width': 390, 'height': 844})
                p_gv.wait_for_timeout(350)
                p_gv.locator('[data-testid="lesson-hub-selector-box"]').scroll_into_view_if_needed()
                p_gv.wait_for_timeout(200)
                assert_zero_overflow(p_gv, 'Mobile 390x844 VI - LessonPlanEditorModal with Hub Items')
                p_gv.screenshot(path=str(SHOT_DIR / '03_mobile_390_vi_lesson_editor_attached_hub.png'))

                p_gv.set_viewport_size({'width': 1366, 'height': 850})
                p_gv.wait_for_timeout(300)

                # Save Lesson Plan (#1)
                p_gv.locator('[data-testid="btn-save-lesson-plan"]').click()
                p_gv.wait_for_timeout(2000)

                # Jump ClassroomCurriculumPanel to Session 13 via showSearch input, then Re-open & Save (#2) to prove Idempotent Sync!
                p_gv.locator('[data-testid="select-quick-jump-session"] input').fill(str(TARGET_SESSION))
                p_gv.wait_for_timeout(250)
                p_gv.keyboard.press('Enter')
                p_gv.wait_for_timeout(500)

                p_gv.locator('[data-testid="btn-open-lesson-editor"]').click()
                p_gv.locator('[data-testid="lesson-hub-selector-box"]').wait_for(state='visible', timeout=12000)
                p_gv.wait_for_timeout(300)
                p_gv.locator('[data-testid="btn-save-lesson-plan"]').click()
                p_gv.wait_for_timeout(2000)

                state1 = inspect_synced_firestore_state()
                assert state1['exMatches'] == [f'ex_lp_{TARGET_CLASS_ID}_S{TARGET_SESSION}_LAK-G5-PUB-146'], (
                    f'Expected exactly 1 deterministic exercise (IN_CLASS game must NOT create homework), got: {state1}'
                )
                assert state1['asgMatches'] == [f'asg_lp_{TARGET_CLASS_ID}_S{TARGET_SESSION}_LAK-G5-PUB-146'], (
                    f'Expected exactly 1 deterministic assignment after 2 saves, got: {state1}'
                )
                print(f'  [PASS] Idempotent Homework Sync verified across 2 saves: {state1}')

                hub_box = p_gv.locator('[data-testid="lesson-plan-attached-hub-activities"]')
                hub_box.wait_for(state='visible', timeout=10000)
                hub_box.scroll_into_view_if_needed()
                p_gv.wait_for_timeout(250)
                p_gv.screenshot(path=str(SHOT_DIR / '04_desktop_vi_classroom_curriculum_card_hub_items.png'))

                p_gv.locator(f'[data-testid="btn-project-lesson-hub-{game_id}"]').click()
                iframe_loc = p_gv.locator('iframe[data-testid="lesson-hub-embed-iframe"]')
                iframe_loc.wait_for(state='visible', timeout=12000)
                frame = p_gv.frame_locator('iframe[data-testid="lesson-hub-embed-iframe"]')
                frame.locator('[data-testid="game-scene-splash"]').wait_for(state='visible', timeout=15000)
                p_gv.wait_for_timeout(400)
                print(f'  [PASS] Live Classroom Projection opened 5-Scene Game Splash ({game_id}) inside Classroom Drawer!')
                p_gv.screenshot(path=str(SHOT_DIR / '05_desktop_vi_live_classroom_game_projection.png'))
                ctx_gv.close()

                # =============================================================
                # 2. LESSON PLANNER LP001: Hidden UI + Preservation Guard!
                #    DIRECTOR DIR505: Authorized UI visible!
                # =============================================================
                ctx_lp = browser.new_context(viewport={'width': 1366, 'height': 850})
                init_ctx_storage(ctx_lp, 'vi')
                p_lp = ctx_lp.new_page()
                login_erp(p_lp, 'LP001')
                p_lp.goto(f'{ERP_URL}/lesson-plans', wait_until='domcontentloaded', timeout=30000)
                p_lp.wait_for_timeout(2400)

                # Open editor on /lesson-plans as LP001
                p_lp.locator(
                    "button:has-text('Soạn'), button:has-text('Chỉnh sửa'), button:has-text('Edit'), button:has-text('Prepare'), [data-testid='btn-open-lesson-editor']"
                ).first.click()
                p_lp.locator('[data-testid="input-reading-lesson-goals"]').wait_for(state='visible', timeout=12000)
                assert p_lp.locator('[data-testid="lesson-hub-selector-box"]').count() == 0, (
                    'RBAC FAIL: lesson_planner LP001 must NOT see LAK Hub Import selector!'
                )

                # Switch LP001 to LH004 Session 12 if editing LH004, or verify via LessonPlanManagementService directly
                has_lh004 = p_lp.evaluate(
                    f"""async () => {{
                      const {{ LessonPlanManagementService }} = await import('/src/modules/lesson-plans/services/LessonPlanManagementService.js');
                      const classes = await LessonPlanManagementService.listClasses();
                      const c = classes.find(x => x.id === '{TARGET_CLASS_ID}');
                      const cur = c?.lessonPlans?.['{TARGET_SESSION}'];
                      await LessonPlanManagementService.save(
                        '{TARGET_CLASS_ID}',
                        {TARGET_SESSION},
                        {{
                          ...cur,
                          readingLessonGoals: '• Updated by LP001 without touching Hub items',
                          attachedHubActivities: [], // Attempted wipe blocked by Preservation Guard!
                          expectedUpdatedAt: cur?.updatedAt || null,
                        }},
                        {{ id: 'LP001', name: 'Lesson Planner', role: 'lesson_planner' }}
                      );
                      return true;
                    }}"""
                )
                assert has_lh004
                state_after_lp = inspect_synced_firestore_state()
                assert state_after_lp['attachedCount'] == 2, (
                    f'Preservation Guard FAIL: LP001 save wiped teacher Hub activities: {state_after_lp}'
                )
                print('  [PASS] RBAC 4-Role Guard (LP001 hidden) & Preservation Guard (2 Hub activities preserved after LP001 save) verified!')
                ctx_lp.close()

                # Verify Director DIR505 DOES see lesson-hub-selector-box on /lesson-plans
                ctx_dir = browser.new_context(viewport={'width': 1366, 'height': 850})
                init_ctx_storage(ctx_dir, 'en')
                p_dir = ctx_dir.new_page()
                login_erp(p_dir, 'DIR505')
                p_dir.goto(f'{ERP_URL}/classroom/{TARGET_CLASS_ID}?tab=curriculum', wait_until='domcontentloaded', timeout=30000)
                p_dir.wait_for_timeout(2200)
                p_dir.locator('[data-testid="btn-open-lesson-editor"]').click()
                p_dir.locator('[data-testid="lesson-hub-selector-box"]').wait_for(state='visible', timeout=12000)
                print('  [PASS] Director DIR505 sees LAK Hub Lesson Plan Import selector in English mode')
                ctx_dir.close()

                # =============================================================
                # 3. STUDENT HV196: Views Session 12 READY & Launches Homework
                # =============================================================
                ctx_stu = browser.new_context(viewport={'width': 1366, 'height': 850})
                init_ctx_storage(ctx_stu, 'en')
                p_stu = ctx_stu.new_page()
                login_erp(p_stu, 'HV196')
                p_stu.goto(f'{ERP_URL}/classroom/{TARGET_CLASS_ID}?tab=curriculum&qcTest=1', wait_until='domcontentloaded', timeout=30000)
                p_stu.wait_for_timeout(2400)

                p_stu.locator('[data-testid="select-quick-jump-session"] input').fill(str(TARGET_SESSION))
                p_stu.wait_for_timeout(250)
                p_stu.keyboard.press('Enter')
                p_stu.wait_for_timeout(600)

                stu_hub_box = p_stu.locator('[data-testid="lesson-plan-attached-hub-activities"]')
                stu_hub_box.wait_for(state='visible', timeout=10000)
                stu_hub_box.scroll_into_view_if_needed()
                p_stu.wait_for_timeout(250)
                p_stu.screenshot(path=str(SHOT_DIR / '06_student_hv196_classroom_lesson_hub_card.png'))

                p_stu.locator('[data-testid="btn-student-launch-lesson-hub-LAK-G5-PUB-146"]').click()
                stu_frame = p_stu.frame_locator('iframe[data-testid="lesson-hub-embed-iframe"]')
                stu_frame.locator('[data-testid="btn-submit-single-item"]').wait_for(state='visible', timeout=15000)
                print('  [PASS] Student HV196 launched Lesson Plan Homework directly into 1-Question-per-Screen Stepper!')
                ctx_stu.close()

                print('\n✅ ALL FT-20261204-03 LESSON PLAN LAK HUB IMPORT & LIVE PROJECTION TESTS PASSED 100%!')
            finally:
                browser.close()
    finally:
        restore_and_teardown()


if __name__ == '__main__':
    main()
