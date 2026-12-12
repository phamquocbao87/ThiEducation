#!/usr/bin/env python3
"""
Post-deploy smoke verification for v1.2.236 (read-only, zero writes).

  --env dev  : deployed DEV (https://dev.lakeducation.edu.vn) — same-context ?sso_uid switches across 7 roles
               on /english-exercises (teacher, student, other-class teacher/student, academic, director,
               admin, lesson_planner 403, accountant 403), version footer, Desktop 1366 & Mobile 390 overflow.
  --env prod : deployed PROD + BACKUP + Hub PROD — NO logins, NO writes. Verifies release version footer on
               /login, zero page errors, Desktop & Mobile Zero Overflow-X, Hub PROD shell loads.
"""
import argparse
import re
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
EXPECTED_VERSION = 'Version 1.2.236'
EXPECTED_BUILD = '2026120802v'


def no_overflow(page, w, label):
    sw = page.evaluate('() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)')
    assert sw <= w + 1, f'[OVERFLOW] {label}: {sw} > {w}'


def check_version(page, label):
    page.wait_for_function(
        f"() => document.body.innerText.includes('{EXPECTED_BUILD}')", timeout=25000
    )
    txt = page.locator('body').inner_text()
    assert EXPECTED_VERSION in txt and EXPECTED_BUILD in txt, f'[VERSION] {label} missing {EXPECTED_VERSION} • build {EXPECTED_BUILD}'


def run_dev(browser, base, out):
    errors = []
    ctx = browser.new_context(viewport={'width': 1366, 'height': 860})
    ctx.add_init_script("localStorage.setItem('lak_language','en');localStorage.setItem('lak_app_language','en');sessionStorage.setItem('lak_token_upgrade_deferred','1');")
    page = ctx.new_page()
    page.on('pageerror', lambda e: errors.append(str(e)))

    def go(uid, path='/english-exercises', extra=''):
        page.goto(f'{base}{path}?sso_uid={uid}{extra}', wait_until='domcontentloaded', timeout=60000)
        page.wait_for_function(
            f"""() => {{ try {{ const u = JSON.parse(localStorage.getItem('lak_erp_auth_user')||'{{}}'); return (u.id||u.code)==='{uid}'; }} catch(_) {{ return false; }} }}""",
            timeout=30000,
        )

    # 1. Teacher GV830 (assigned LH007) -> submissions tab, privacy guard
    go('GV830', extra='&tab=submissions')
    page.wait_for_function("() => document.querySelectorAll('tr.ant-table-row').length > 0", timeout=30000)
    check_version(page, 'DEV GV830')
    t = page.locator('body').inner_text()
    assert 'zalo' not in t.lower(), '[PRIVACY] Zalo visible to GV830'
    assert 'WP05' in t, 'GV830 should see WP05 submissions'
    no_overflow(page, 1366, 'DEV GV830 submissions')
    page.screenshot(path=str(out / 'dev_01_gv830_submissions.png'))
    print('  [PASS] DEV teacher GV830: submissions loaded, version footer, privacy guard')

    # 2. Student HV555 (LH007) same context -> sees assignments, no error toasts; Mobile 390
    go('HV555')
    page.wait_for_function("() => document.querySelectorAll('tr.ant-table-row').length > 0", timeout=30000)
    assert page.locator('.ant-message-error').count() == 0, 'Error toast after GV830->HV555 switch'
    page.set_viewport_size({'width': 390, 'height': 844})
    page.wait_for_timeout(800)
    no_overflow(page, 390, 'DEV HV555 /english-exercises Mobile')
    page.screenshot(path=str(out / 'dev_02_hv555_mobile_exercises.png'))
    page.set_viewport_size({'width': 1366, 'height': 860})
    print('  [PASS] DEV student HV555: assignments loaded (Desktop + Mobile 390)')

    # 3. Other-class teacher GV952 & other-class student HV196 -> no LH007/WP05 leakage
    go('GV952', extra='&tab=submissions')
    page.wait_for_function("() => document.querySelectorAll('tr.ant-table-row').length > 0", timeout=30000)
    assert 'WP05' not in page.locator('body').inner_text(), '[ISOLATION] GV952 sees WP05 data'
    go('HV196')
    page.wait_for_timeout(2500)
    assert 'WP05' not in page.locator('body').inner_text(), '[ISOLATION] HV196 sees WP05 data'
    print('  [PASS] DEV cross-class isolation GV952 & HV196: 0 WP05 leakage')

    # 4. School-wide roles -> submissions page 1 non-empty; check newest-first via Assigned Date column ordering is not enforced (by submit time), just load
    for uid in ('ACA404', 'DIR505', 'ADM001'):
        go(uid, extra='&tab=submissions')
        page.wait_for_function("() => document.querySelectorAll('tr.ant-table-row').length > 0", timeout=30000)
        no_overflow(page, 1366, f'DEV {uid} submissions')
    page.screenshot(path=str(out / 'dev_03_adm001_submissions.png'))
    print('  [PASS] DEV academic/director/admin: school-wide submissions loaded')

    # 5. Forbidden roles -> 403
    for uid in ('LP001', 'ACC330'):
        go(uid)
        page.locator('[data-testid="error-403-title"]').wait_for(state='visible', timeout=25000)
    page.screenshot(path=str(out / 'dev_04_acc330_403.png'))
    print('  [PASS] DEV lesson_planner LP001 & accountant ACC330: 403 on /english-exercises')

    ctx.close()
    assert not errors, f'Page errors on DEV: {errors[:3]}'


def run_prod(browser, out):
    errors = []
    for label, url in (
        ('PROD ERP', 'https://erp.lakeducation.edu.vn/login'),
        ('BACKUP ERP', 'https://bk.lakeducation.edu.vn/login'),
    ):
        for vw, vh in ((1366, 860), (390, 844)):
            ctx = browser.new_context(viewport={'width': vw, 'height': vh})
            page = ctx.new_page()
            page.on('pageerror', lambda e: errors.append(f'{label}: {e}'))
            page.goto(url, wait_until='domcontentloaded', timeout=60000)
            check_version(page, f'{label} {vw}px')
            no_overflow(page, vw, f'{label} {vw}px')
            page.screenshot(path=str(out / f'prod_{label.split()[0].lower()}_{vw}.png'))
            ctx.close()
        print(f'  [PASS] {label}: {EXPECTED_VERSION} • build {EXPECTED_BUILD}, Desktop & Mobile 390 Zero Overflow-X')

    ctx = browser.new_context(viewport={'width': 1366, 'height': 860})
    page = ctx.new_page()
    page.on('pageerror', lambda e: errors.append(f'HUB: {e}'))
    page.goto('https://lak-exercise-hub.web.app/', wait_until='domcontentloaded', timeout=60000)
    page.wait_for_timeout(4000)
    body = page.locator('body').inner_text()
    assert 'LAK' in body, 'Hub PROD shell did not render'
    page.screenshot(path=str(out / 'prod_hub_shell.png'))
    ctx.close()
    print('  [PASS] Hub PROD (lak-exercise-hub.web.app) shell rendered')
    assert not errors, f'Page errors on PROD: {errors[:3]}'


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--env', choices=['dev', 'prod'], required=True)
    ap.add_argument('--base-url', default='https://dev.lakeducation.edu.vn')
    ap.add_argument('--out-dir', default='/Users/baopqmac/.gemini/antigravity/brain/3b094c3c-76b9-4d3b-8ebe-c041f25bc0bc/postdeploy_v1236')
    a = ap.parse_args()
    out = Path(a.out_dir)
    out.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME_PATH, headless=True, args=['--headless=new'])
        try:
            run_dev(b, a.base_url.rstrip('/'), out) if a.env == 'dev' else run_prod(b, out)
        finally:
            b.close()
    print(f'=== POST-DEPLOY {a.env.upper()} SMOKE PASSED ===')
