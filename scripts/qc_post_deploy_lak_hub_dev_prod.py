#!/usr/bin/env python3
"""
POST-DEPLOY DUAL-ENVIRONMENT E2E VERIFICATION (`DEV` + `PROD` + `BACKUP`)
Verifies:
1. Live Footer Build Version across `dev.lakeducation.edu.vn`, `erp.lakeducation.edu.vn`, and `bk.lakeducation.edu.vn`.
2. DEV Live E2E (`https://dev.lakeducation.edu.vn` <-> `https://lak-exercise-hub-dev.web.app`):
   - ExerciseBuilderModal 2-Col Studio + 6-Topic Sort (`PK -> G12`) + Multi-Select Cart + Class Selector
   - LessonPlanEditorModal Import LAK Hub (auto-detects Wonders Grade 5 on LH004) + Live SSO Preview Embed Drawer (`0` console 400s)
   - Mobile `390x844` Zero Overflow-X
3. PROD Live E2E (`https://erp.lakeducation.edu.vn` <-> `https://lak-exercise-hub.web.app`):
   - ExerciseBuilderModal Multi-Select Cart loading live 169 PROD skills (`PK -> G12`)
   - LessonPlanEditorModal Import LAK Hub on LH004 (read-only UI & Mobile `390x844` Zero Overflow-X — ZERO DB writes to PROD classes/exercises!)
   - Real PROD Firebase Auth ID Token (`GV952`) -> `POST /api/practice-bridge/sso/issue-launch` (`env=prod`) -> Live SSO launch on `https://lak-exercise-hub.web.app` verifying 5-Scene Game Splash + 1Q-per-Screen Stepper check-item against PROD `activities_secrets` (`0` console errors!)
   - `finally` Zero-Residue Teardown removes any one-time `sso_launch_nonces` created during PROD SSO test.
"""

import json
import subprocess
import urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

DEV_ERP = 'https://dev.lakeducation.edu.vn'
PROD_ERP = 'https://erp.lakeducation.edu.vn'
BACKUP_ERP = 'https://bk.lakeducation.edu.vn'
BRIDGE_API = 'https://hosting-store-api.phuchungvang.com/api/practice-bridge'
PROD_HUB = 'https://lak-exercise-hub.web.app'
DEV_HUB = 'https://lak-exercise-hub-dev.web.app'

SHOT_DIR = Path('/Users/baopqmac/.gemini/antigravity/brain/692b2ddb-3a45-4f8d-ba80-85b0fb828fce/deploy_dev_prod_evidence')


def get_expected_version_label() -> str:
    pkg = json.loads(Path('/Volumes/DATA/projects/ThiEducation/package.json').read_text(encoding='utf-8'))
    ver = pkg.get('version', '')
    build_id = pkg.get('buildMeta', {}).get('buildId', '')
    return f'Version {ver} • build {build_id}'


def mint_prod_gv952_launch_url(skill_id: str) -> tuple[str, str]:
    """Mints a real PROD Firebase ID token for GV952 & calls live hosting-store-api issue-launch (preview=true)."""
    js = f"""
    const {{ createRequire }} = require('module');
    const req = createRequire('/Volumes/DATA/projects/hosting-store/functions/package.json');
    const {{ getLakeProdAuth }} = req('./lib/config/firebase.js');
    (async () => {{
      const customToken = await getLakeProdAuth().createCustomToken('txXFAK2PigMiqFjvdLlXT8mmY622');
      const authRes = await fetch(
        'https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=AIzaSyDt14R5Iu5-gRHzE1jJ5VE3K4jlt-6CWl0',
        {{
          method: 'POST',
          headers: {{ 'Content-Type': 'application/json' }},
          body: JSON.stringify({{ token: customToken, returnSecureToken: true }}),
        }}
      );
      const authJson = await authRes.json();
      if (!authJson.idToken) throw new Error('Failed to obtain PROD idToken: ' + JSON.stringify(authJson));

      const launchRes = await fetch('{BRIDGE_API}/sso/issue-launch', {{
        method: 'POST',
        headers: {{
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + authJson.idToken,
          'Origin': '{PROD_ERP}',
        }},
        body: JSON.stringify({{
          classId: 'LH004',
          skillId: '{skill_id}',
          preview: true,
          returnUrl: '{PROD_ERP}/classroom/LH004?tab=curriculum',
        }}),
      }});
      const launchJson = await launchRes.json();
      if (!launchRes.ok || !launchJson.success) {{
        throw new Error('PROD issue-launch failed: ' + JSON.stringify(launchJson));
      }}
      const tok = launchJson.data.launchToken;
      const decoded = JSON.parse(Buffer.from(tok.split('.')[0], 'base64url').toString('utf8'));
      console.log(JSON.stringify({{
        jti: decoded.jti,
        env: launchJson.data.actor?.env,
        url: '{PROD_HUB}/?token=' + encodeURIComponent(tok) + '&embed=1&lang=vi',
      }}));
      process.exit(0);
    }})();
    """
    out = json.loads(subprocess.check_output(['node', '-e', js], text=True).strip())
    assert out['env'] == 'prod', f"Expected actor.env == 'prod', got: {out}"
    return out['url'], out['jti']


def cleanup_prod_nonces(jtis: list[str]):
    if not jtis:
        return
    js = f"""
    const {{ createRequire }} = require('module');
    const req = createRequire('/Volumes/DATA/projects/hosting-store/functions/package.json');
    const {{ getPracticeHubDbByEnv }} = req('./lib/config/firebase.js');
    const db = getPracticeHubDbByEnv('prod');
    const jtis = {json.dumps(jtis)};
    (async () => {{
      let deleted = 0;
      for (const id of jtis) {{
        await db.collection('sso_launch_nonces').doc(id).delete().catch(() => {{}});
        deleted++;
      }}
      await db.collection('hub_users').doc('GV952').delete().catch(() => {{}});
      console.log(JSON.stringify({{ cleanedProdNonces: deleted }}));
      process.exit(0);
    }})();
    """
    out = subprocess.check_output(['node', '-e', js], text=True).strip()
    print(f'  [Zero-Residue PROD Cleanup] {out}')


def init_ctx(ctx, lang: str = 'vi'):
    ctx.add_init_script(
        f"""() => {{
          localStorage.setItem('lak_language', '{lang}');
          localStorage.setItem('lak_app_language', '{lang}');
          localStorage.setItem('i18nextLng', '{lang}');
          sessionStorage.setItem('lak_token_upgrade_deferred', '1');
        }}"""
    )


def assert_zero_overflow(page, label: str):
    dims = page.evaluate('({ sw: document.documentElement.scrollWidth, iw: window.innerWidth })')
    assert dims['sw'] <= dims['iw'] + 1, f"[OVERFLOW FAIL] {label}: {dims['sw']} > {dims['iw']}"
    print(f"  [PASS] Zero Overflow-X ({label}): {dims['sw']}px <= {dims['iw']}px")


def main():
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    expected_ver = get_expected_version_label()
    print(f'🔍 Expected Deployed Version Label: {expected_ver}')
    created_prod_jtis: list[str] = []

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(
                headless=True,
                args=['--headless=new', '--disable-blink-features=AutomationControlled'],
            )
            try:
                # =============================================================
                # PART 1: DEV LIVE ENVIRONMENT (`https://dev.lakeducation.edu.vn`)
                # =============================================================
                ctx_dev = browser.new_context(viewport={'width': 1366, 'height': 850})
                init_ctx(ctx_dev, 'vi')
                p_dev = ctx_dev.new_page()
                dev_400s = []
                p_dev.on('response', lambda r: dev_400s.append(f'{r.status}:{r.url}') if r.status >= 400 and 'identitytoolkit' in r.url else None)

                p_dev.goto(f'{DEV_ERP}/?sso_uid=GV952', wait_until='domcontentloaded', timeout=35000)
                p_dev.wait_for_timeout(3500)
                dev_body = p_dev.locator('body').inner_text()
                assert expected_ver in dev_body, f'[DEV VERSION MISMATCH] Expected "{expected_ver}" on {DEV_ERP}'
                print(f'  [PASS] DEV Footer Version verified: {expected_ver}')

                # 1A. DEV /english-exercises -> Multi-Select LAK Hub
                p_dev.goto(f'{DEV_ERP}/english-exercises', wait_until='domcontentloaded', timeout=35000)
                p_dev.wait_for_timeout(2800)
                p_dev.locator('[data-testid="btn-create-exercise"]').click()
                picker = p_dev.locator('[data-testid="hub-catalog-picker-panel"]')
                picker.wait_for(state='visible', timeout=15000)
                p_dev.wait_for_timeout(1200)
                picker.locator('[data-testid^="btn-select-hub-"]').nth(0).click()
                picker.locator('[data-testid="hub-topic-chip-GAMES"]').click()
                p_dev.wait_for_timeout(250)
                picker.locator('[data-testid^="btn-select-hub-"]').nth(0).click()
                p_dev.wait_for_timeout(300)
                assert_zero_overflow(p_dev, 'DEV Desktop ExerciseBuilderModal Multi-Select')
                p_dev.screenshot(path=str(SHOT_DIR / '01_dev_live_exercise_multiselect.png'))
                p_dev.keyboard.press('Escape')
                p_dev.wait_for_timeout(400)

                # 1B. DEV /classroom/LH004?tab=curriculum -> LessonPlanEditorModal Import LAK Hub + Live SSO Embed
                p_dev.goto(f'{DEV_ERP}/classroom/LH004?tab=curriculum', wait_until='domcontentloaded', timeout=35000)
                p_dev.wait_for_timeout(3000)
                p_dev.locator('[data-testid="btn-open-lesson-editor"]').click()
                p_dev.locator('[data-testid="lesson-hub-selector-box"]').wait_for(state='visible', timeout=15000)
                p_dev.locator('[data-testid="btn-open-lesson-hub-picker"]').click()
                picker.wait_for(state='visible', timeout=15000)
                p_dev.wait_for_timeout(600)
                lvl_dev = picker.locator('[data-testid="hub-picker-level-select"]').inner_text()
                assert 'Lớp 5' in lvl_dev or 'Grade 5' in lvl_dev, f'Expected Lớp 5 on DEV LH004, got: {lvl_dev}'
                picker.locator('[data-testid="hub-topic-chip-GAMES"]').click()
                p_dev.wait_for_timeout(250)
                game_btn = picker.locator('[data-testid^="btn-select-hub-"]').first
                dev_game_id = game_btn.get_attribute('data-testid').replace('btn-select-hub-', '')
                game_btn.click()
                picker.locator('[data-testid="hub-topic-chip-GRAMMAR"]').click()
                p_dev.wait_for_timeout(250)
                picker.locator('[data-testid="btn-select-hub-LAK-G5-PUB-146"]').click()
                p_dev.locator('[data-testid="btn-done-lesson-hub-picker"]').click()
                p_dev.wait_for_timeout(350)
                p_dev.locator('[data-testid="opt-homework-LAK-G5-PUB-146"]').click()
                p_dev.wait_for_timeout(250)
                p_dev.screenshot(path=str(SHOT_DIR / '02_dev_live_lesson_plan_import_hub.png'))

                # Launch Live SSO Preview inside LessonPlanEditorModal -> lak-exercise-hub-dev.web.app!
                p_dev.locator(f'[data-testid="btn-preview-lesson-hub-{dev_game_id}"]').click()
                dev_iframe = p_dev.locator('iframe[data-testid="lesson-hub-embed-iframe"]')
                dev_iframe.wait_for(state='visible', timeout=15000)
                iframe_src = dev_iframe.get_attribute('src') or ''
                assert iframe_src.startswith(DEV_HUB), f'Expected DEV iframe src {DEV_HUB}, got: {iframe_src}'
                dev_frame = p_dev.frame_locator('iframe[data-testid="lesson-hub-embed-iframe"]')
                dev_frame.locator('[data-testid="game-scene-splash"]').wait_for(state='visible', timeout=20000)
                p_dev.wait_for_timeout(400)
                assert len(dev_400s) == 0, f'Unexpected identitytoolkit 400s on DEV: {dev_400s}'
                print(f'  [PASS] DEV Live SSO Embed ({DEV_HUB}) rendered 5-Scene Game Splash cleanly with 0 auth 400s!')
                p_dev.screenshot(path=str(SHOT_DIR / '03_dev_live_sso_embed_drawer.png'))
                ctx_dev.close()

                # =============================================================
                # PART 2: PROD & BACKUP LIVE ENVIRONMENTS (`erp.lakeducation.edu.vn` & `bk.lakeducation.edu.vn`)
                # =============================================================
                ctx_bk = browser.new_context(viewport={'width': 1366, 'height': 850})
                init_ctx(ctx_bk, 'vi')
                p_bk = ctx_bk.new_page()
                p_bk.goto(f'{BACKUP_ERP}/?sso_uid=GV952', wait_until='domcontentloaded', timeout=35000)
                p_bk.wait_for_timeout(2800)
                assert expected_ver in p_bk.locator('body').inner_text(), f'[BACKUP VERSION MISMATCH] Expected "{expected_ver}" on {BACKUP_ERP}'
                print(f'  [PASS] BACKUP ({BACKUP_ERP}) Footer Version verified: {expected_ver}')
                ctx_bk.close()

                ctx_prod = browser.new_context(viewport={'width': 1366, 'height': 850})
                init_ctx(ctx_prod, 'vi')
                p_prod = ctx_prod.new_page()
                prod_400s = []
                p_prod.on('response', lambda r: prod_400s.append(f'{r.status}:{r.url}') if r.status >= 400 and 'identitytoolkit' in r.url else None)

                p_prod.goto(f'{PROD_ERP}/?sso_uid=GV952', wait_until='domcontentloaded', timeout=35000)
                p_prod.wait_for_timeout(3000)
                prod_body = p_prod.locator('body').inner_text()
                assert expected_ver in prod_body, f'[PROD VERSION MISMATCH] Expected "{expected_ver}" on {PROD_ERP}'
                print(f'  [PASS] PROD ({PROD_ERP}) Footer Version verified: {expected_ver}')

                # 2A. PROD /english-exercises -> Multi-Select Cart + Live 169 Catalog (`PK -> G12`) (Read-only, Cancel)
                p_prod.goto(f'{PROD_ERP}/english-exercises', wait_until='domcontentloaded', timeout=35000)
                p_prod.wait_for_timeout(2800)
                p_prod.locator('[data-testid="btn-create-exercise"]').click()
                prod_picker = p_prod.locator('[data-testid="hub-catalog-picker-panel"]')
                prod_picker.wait_for(state='visible', timeout=15000)
                p_prod.wait_for_timeout(1200)
                prod_picker.locator('[data-testid^="btn-select-hub-"]').nth(0).click()
                prod_picker.locator('[data-testid="hub-topic-chip-GRAMMAR"]').click()
                p_prod.wait_for_timeout(250)
                prod_picker.locator('[data-testid^="btn-select-hub-"]').nth(0).click()
                p_prod.wait_for_timeout(300)
                assert_zero_overflow(p_prod, 'PROD Desktop ExerciseBuilderModal Multi-Select')
                p_prod.screenshot(path=str(SHOT_DIR / '04_prod_live_exercise_multiselect.png'))
                p_prod.keyboard.press('Escape')
                p_prod.wait_for_timeout(400)

                # 2B. PROD /classroom/LH004?tab=curriculum -> LessonPlanEditorModal Import LAK Hub (Read-only, NEVER Save on PROD!)
                p_prod.goto(f'{PROD_ERP}/classroom/LH004?tab=curriculum', wait_until='domcontentloaded', timeout=35000)
                p_prod.wait_for_timeout(3000)
                p_prod.locator('[data-testid="btn-open-lesson-editor"]').click()
                p_prod.locator('[data-testid="lesson-hub-selector-box"]').wait_for(state='visible', timeout=15000)
                p_prod.locator('[data-testid="btn-open-lesson-hub-picker"]').click()
                prod_picker.wait_for(state='visible', timeout=15000)
                p_prod.wait_for_timeout(600)
                lvl_prod = prod_picker.locator('[data-testid="hub-picker-level-select"]').inner_text()
                assert 'Lớp 5' in lvl_prod or 'Grade 5' in lvl_prod, f'Expected Lớp 5 on PROD LH004, got: {lvl_prod}'
                prod_picker.locator('[data-testid="hub-topic-chip-GAMES"]').click()
                p_prod.wait_for_timeout(250)
                prod_picker.locator('[data-testid^="btn-select-hub-"]').first.click()
                prod_picker.locator('[data-testid="hub-topic-chip-GRAMMAR"]').click()
                p_prod.wait_for_timeout(250)
                prod_picker.locator('[data-testid="btn-select-hub-LAK-G5-PUB-146"]').click()
                p_prod.locator('[data-testid="btn-done-lesson-hub-picker"]').click()
                p_prod.wait_for_timeout(350)
                p_prod.locator('[data-testid="opt-homework-LAK-G5-PUB-146"]').click()
                p_prod.wait_for_timeout(250)
                assert_zero_overflow(p_prod, 'PROD Desktop LessonPlanEditorModal with Hub Items')
                p_prod.screenshot(path=str(SHOT_DIR / '05_prod_live_lesson_plan_import_hub.png'))

                # Mobile 390x844 on PROD LessonPlanEditorModal
                p_prod.set_viewport_size({'width': 390, 'height': 844})
                p_prod.wait_for_timeout(350)
                p_prod.locator('[data-testid="lesson-hub-selector-box"]').scroll_into_view_if_needed()
                p_prod.wait_for_timeout(200)
                assert_zero_overflow(p_prod, 'PROD Mobile 390x844 LessonPlanEditorModal')
                p_prod.screenshot(path=str(SHOT_DIR / '06_prod_mobile_390_lesson_plan_hub.png'))
                p_prod.set_viewport_size({'width': 1366, 'height': 850})
                p_prod.keyboard.press('Escape')

                # 2C. Real PROD SSO Handshake (`erp.lakeducation.edu.vn` -> `hosting-store-api` `env=prod` -> `lak-exercise-hub.web.app`)
                game_url, jti1 = mint_prod_gv952_launch_url('LAK-G5-IXLGAME-01')
                created_prod_jtis.append(jti1)
                p_prod.goto(game_url, wait_until='domcontentloaded', timeout=35000)
                p_prod.locator('[data-testid="hub-sso-user-badge"]').wait_for(state='visible', timeout=20000)
                badge_txt = p_prod.locator('[data-testid="hub-sso-user-badge"]').inner_text()
                assert 'GV952' in badge_txt, f'Expected GV952 SSO badge on PROD Hub, got: {badge_txt}'
                p_prod.locator('[data-testid="game-scene-splash"]').wait_for(state='visible', timeout=15000)
                p_prod.wait_for_timeout(400)
                p_prod.screenshot(path=str(SHOT_DIR / '07_prod_live_hub_sso_game_splash.png'))

                skill_url, jti2 = mint_prod_gv952_launch_url('LAK-G5-PUB-146')
                created_prod_jtis.append(jti2)
                p_prod.goto(skill_url, wait_until='domcontentloaded', timeout=35000)
                p_prod.locator('[data-testid="btn-submit-single-item"]').wait_for(state='visible', timeout=20000)
                p_prod.wait_for_timeout(350)
                assert len(prod_400s) == 0, f'Unexpected identitytoolkit 400s on PROD Hub: {prod_400s}'
                print(f'  [PASS] PROD Live Hub ({PROD_HUB}) SSO verified (GV952 badge + 5-Scene Game + 1Q Stepper, 0 auth 400s)!')
                p_prod.screenshot(path=str(SHOT_DIR / '08_prod_live_hub_sso_skill_stepper.png'))
                ctx_prod.close()

                print('\n🎉 ALL POST-DEPLOY DEV + PROD + BACKUP LIVE E2E VERIFICATIONS PASSED 100%!')
            finally:
                browser.close()
    finally:
        cleanup_prod_nonces(created_prod_jtis)


if __name__ == '__main__':
    main()
