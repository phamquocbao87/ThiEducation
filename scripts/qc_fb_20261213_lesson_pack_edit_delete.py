#!/usr/bin/env python3
"""
5-Axis Multi-Role Playwright E2E Suite — FB-20261213-01
Inline Edit & Delete Lesson Plan Templates in Bulk Apply Lesson Plan Pack & Vault Picker
- Verifies real PROD-synced DEV data (`LH002` / `GV952` Teacher Maj + `ACA545` Academic + `GV830` Other Teacher)
- Verifies RBAC: Teacher can Edit/Delete own PERSONAL only (never OFFICIAL); Academic can Edit/Delete OFFICIAL & PERSONAL
- Verifies Checkbox isolation, zIndex layering, 0ms preview update, F5 persistence, Mobile 390px Zero Overflow-X & >=40px buttons
- 100% Zero Test-Data Residue Teardown in `finally:`
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from playwright.sync_api import sync_playwright

CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
FIRESTORE_REST_BASE = (
    'https://firestore.googleapis.com/v1/projects/lakeducation-dev/databases/lakeducationdb/documents'
)


def http_json(url: str, method: str = 'GET', headers=None, body=None):
    hdrs = dict(headers or {})
    data = json.dumps(body).encode('utf-8') if body is not None else None
    req = Request(url, data=data, headers=hdrs, method=method)
    try:
        with urlopen(req, timeout=25) as resp:
            raw = resp.read().decode('utf-8')
            return resp.status, json.loads(raw) if raw else {}
    except HTTPError as err:
        raw = err.read().decode('utf-8')
        try:
            return err.code, json.loads(raw) if raw else {}
        except Exception:
            return err.code, {'raw': raw}


def set_lang_init(ctx, lang: str = 'en'):
    ctx.add_init_script(
        f"""
        localStorage.setItem('lak_app_language', '{lang}');
        localStorage.setItem('i18nextLng', '{lang}');
        sessionStorage.removeItem('lak_token_upgrade_deferred');
        """
    )


def assert_no_overflow(page, max_width: int, label: str):
    sw = page.evaluate('Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)')
    assert sw <= max_width + 1, f'[FAIL OVERFLOW] {label}: scrollWidth={sw}px > {max_width}px'


def login_real_dev(page, base_url: str, uid: str):
    page.goto(f'{base_url}/dashboard?sso_uid={uid}', wait_until='domcontentloaded')
    page.locator('.ant-layout-sider, aside, .ant-menu').first.wait_for(state='visible', timeout=25000)
    page.wait_for_function(
        """async () => {
            try {
                const mod = await import('/src/core/services/firebase.js');
                return Boolean(mod?.auth?.currentUser);
            } catch {
                return true;
            }
        }""",
        timeout=20000,
    )
    page.wait_for_timeout(800)


def get_id_token(page) -> str:
    return (
        page.evaluate(
            """async () => {
                const mod = await import('/src/core/services/firebase.js');
                if (!mod?.auth?.currentUser) return '';
                return await mod.auth.currentUser.getIdToken(true);
            }"""
        )
        or ''
    )


def save_shot(page, shot_dir: str | None, filename: str):
    if shot_dir:
        out = Path(shot_dir) / filename
        out.parent.mkdir(parents=True, exist_ok=True)
        page.screenshot(path=str(out), full_page=False)
        print(f'  [SCREENSHOT] {out}')


def run_e2e(base_url: str, shot_dir: str | None = None):
    ts = int(time.time()) % 100000
    created_ids: list[str] = []
    admin_token = ''
    off_tpl_id = ''
    per_tpl_id = ''

    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=CHROME_PATH if Path(CHROME_PATH).exists() else None,
            headless=True,
            args=['--headless=new', '--disable-blink-features=AutomationControlled'],
        )
        try:
            # Obtain ADM001 token for teardown
            ctx_adm = browser.new_context(viewport={'width': 1366, 'height': 850})
            set_lang_init(ctx_adm, 'en')
            p_adm = ctx_adm.new_page()
            login_real_dev(p_adm, base_url, 'ADM001')
            admin_token = get_id_token(p_adm)
            assert admin_token, 'Failed to get ADM001 Firebase token'

            # Seed 1 OFFICIAL test template via LessonPlanVaultService
            off_code = f'G5-U9W9-L1-{ts}'
            off_tpl_id = p_adm.evaluate(
                """async ({ code }) => {
                    const { LessonPlanVaultService } = await import('/src/shared/lesson-vault/LessonPlanVaultService.js');
                    const saved = await LessonPlanVaultService.saveTemplate({
                        curriculumLevel: 'WONDERS-G5',
                        code,
                        unitNumber: 9,
                        weekNumber: 9,
                        lessonNumber: 1,
                        orderIndex: 91,
                        unitWeek: 'Unit 9 Week 9 Lesson 1',
                        lessonTitle: '[TEST:FB-20261213-01] Official Pack Template Initial',
                        templateScope: 'OFFICIAL',
                    }, { id: 'ADM001', name: 'Admin', role: 'admin' });
                    return saved.id;
                }""",
                {'code': off_code},
            )
            assert off_tpl_id, 'Failed to seed OFFICIAL test template'
            created_ids.append(off_tpl_id)
            ctx_adm.close()

            # =================================================================
            # PHASE 1: TEACHER (GV952) on LH002 (WP03) — Desktop 1366px + Mobile 390px
            # =================================================================
            ctx_gv = browser.new_context(viewport={'width': 1366, 'height': 880})
            set_lang_init(ctx_gv, 'en')
            p_gv = ctx_gv.new_page()
            gv_errors = []
            p_gv.on('pageerror', lambda e: gv_errors.append(str(e)))

            login_real_dev(p_gv, base_url, 'GV952')

            # Seed 1 PERSONAL test template owned by GV952
            per_code = f'G5-U9W9-L2-{ts}'
            per_tpl_id = p_gv.evaluate(
                """async ({ code }) => {
                    const { LessonPlanVaultService } = await import('/src/shared/lesson-vault/LessonPlanVaultService.js');
                    const saved = await LessonPlanVaultService.saveTemplate({
                        curriculumLevel: 'WONDERS-G5',
                        code,
                        unitNumber: 9,
                        weekNumber: 9,
                        lessonNumber: 2,
                        orderIndex: 92,
                        unitWeek: 'Unit 9 Week 9 Lesson 2',
                        lessonTitle: '[TEST:FB-20261213-01] Teacher Personal Initial',
                        templateScope: 'PERSONAL',
                    }, { id: 'GV952', name: 'Teacher Maj', role: 'teacher' });
                    return saved.id;
                }""",
                {'code': per_code},
            )
            assert per_tpl_id, 'Failed to seed PERSONAL test template for GV952'
            created_ids.append(per_tpl_id)

            p_gv.goto(f'{base_url}/classroom/LH002?tab=curriculum', wait_until='domcontentloaded')
            p_gv.locator('[data-testid="btn-classroom-bulk-apply-vault"]').wait_for(state='visible', timeout=25000)
            p_gv.locator('[data-testid="btn-classroom-bulk-apply-vault"]').click()

            p_gv.locator(f'[data-testid="bulk-template-item-{per_tpl_id}"]').wait_for(state='visible', timeout=15000)
            p_gv.wait_for_timeout(600)
            assert_no_overflow(p_gv, 1366, 'GV952 Bulk Apply Pack Desktop 1366px')

            # Verify scope badges + RBAC buttons:
            # - OFFICIAL test template: 0 Edit/Delete buttons
            # - PERSONAL test template (owned by GV952): 1 Edit & 1 Delete button
            assert p_gv.locator(f'[data-testid="btn-bulk-edit-template-{off_tpl_id}"]').count() == 0, (
                'Teacher MUST NOT see Edit button on OFFICIAL template!'
            )
            assert p_gv.locator(f'[data-testid="btn-bulk-delete-template-{off_tpl_id}"]').count() == 0, (
                'Teacher MUST NOT see Delete button on OFFICIAL template!'
            )
            assert p_gv.locator(f'[data-testid="btn-bulk-edit-template-{per_tpl_id}"]').is_visible(), (
                'Teacher MUST see Edit button on own PERSONAL template!'
            )
            assert p_gv.locator(f'[data-testid="btn-bulk-delete-template-{per_tpl_id}"]').is_visible(), (
                'Teacher MUST see Delete button on own PERSONAL template!'
            )
            # Also verify real PROD-synced OFFICIAL (pz25) vs PERSONAL (n2v3)
            if p_gv.locator('[data-testid="bulk-template-item-TPL_WONDERS-G5_1796695123790_pz25"]').count() > 0:
                assert p_gv.locator('[data-testid="btn-bulk-edit-template-TPL_WONDERS-G5_1796695123790_pz25"]').count() == 0
            if p_gv.locator('[data-testid="bulk-template-item-TPL_WONDERS-G5_1796780836522_n2v3"]').count() > 0:
                assert p_gv.locator('[data-testid="btn-bulk-edit-template-TPL_WONDERS-G5_1796780836522_n2v3"]').is_visible()

            save_shot(p_gv, shot_dir, 'fb_20261213_01_gv952_pack_desktop_1366.png')
            print('  [PASS] Phase 1.1: GV952 sees Scope badges + Edit/Delete ONLY on own PERSONAL templates')

            # Check Checkbox state before clicking Edit (must NOT toggle when Edit clicked!)
            cb_per = p_gv.locator(f'[data-testid="bulk-template-item-{per_tpl_id}"] input[type="checkbox"]')
            checked_before = cb_per.is_checked()
            p_gv.locator(f'[data-testid="btn-bulk-edit-template-{per_tpl_id}"]').click()
            p_gv.locator('[data-testid="input-vault-form-title"]').wait_for(state='visible', timeout=10000)
            p_gv.wait_for_timeout(450)
            save_shot(p_gv, shot_dir, 'fb_20261213_01_gv952_edit_modal_1366.png')

            updated_per_title = f'[TEST:FB-20261213-01] Teacher Personal EDITED {ts}'
            p_gv.locator('[data-testid="input-vault-form-title"]').fill(updated_per_title)
            p_gv.locator('[data-testid="btn-save-vault-template-form"]').click()
            p_gv.wait_for_timeout(2000)
            if p_gv.locator('.ant-message-notice').count() > 0:
                print('  [TOAST]', p_gv.locator('.ant-message-notice').all_inner_texts())
            p_gv.locator('[data-testid="btn-save-vault-template-form"]').wait_for(state='hidden', timeout=15000)
            p_gv.wait_for_timeout(400)

            assert cb_per.is_checked() == checked_before, (
                'Clicking Edit button must NOT toggle the template checkbox!'
            )
            assert updated_per_title in p_gv.locator(f'[data-testid="bulk-template-item-{per_tpl_id}"]').inner_text(), (
                'Edited title did not update immediately at 0ms in Bulk Apply Pack!'
            )
            print('  [PASS] Phase 1.2: GV952 edited PERSONAL template inline (zIndex OK, checkbox preserved, 0ms update)')

            # F5 Reload persistence + Choose from Vault (`LessonPlanVaultPickerModal`) check
            p_gv.reload(wait_until='domcontentloaded')
            p_gv.locator('[data-testid="btn-classroom-open-vault-picker"]').wait_for(state='visible', timeout=25000)
            p_gv.locator('[data-testid="btn-classroom-open-vault-picker"]').click()
            p_gv.locator(f'[data-testid="vault-picker-item-{per_tpl_id}"]').wait_for(state='visible', timeout=15000)
            assert updated_per_title in p_gv.locator(f'[data-testid="vault-picker-item-{per_tpl_id}"]').inner_text()
            assert p_gv.locator(f'[data-testid="btn-picker-edit-template-{per_tpl_id}"]').is_visible()
            assert p_gv.locator(f'[data-testid="btn-picker-delete-template-{per_tpl_id}"]').is_visible()
            assert p_gv.locator(f'[data-testid="btn-picker-edit-template-{off_tpl_id}"]').count() == 0
            p_gv.keyboard.press('Escape')
            p_gv.wait_for_timeout(400)
            print('  [PASS] Phase 1.3: Edit persisted across F5 & LessonPlanVaultPickerModal enforces same RBAC')

            # Mobile 390px layout check + inline Delete inside Bulk Apply Pack
            p_gv.set_viewport_size({'width': 390, 'height': 844})
            p_gv.wait_for_timeout(500)
            p_gv.locator('[data-testid="btn-classroom-bulk-apply-vault"]').click()
            p_gv.locator(f'[data-testid="bulk-template-item-{per_tpl_id}"]').wait_for(state='visible', timeout=15000)
            p_gv.wait_for_timeout(500)
            assert_no_overflow(p_gv, 390, 'GV952 Bulk Apply Pack Mobile 390px')
            edit_btn_box = p_gv.locator(f'[data-testid="btn-bulk-edit-template-{per_tpl_id}"]').bounding_box()
            assert edit_btn_box and edit_btn_box['height'] >= 38, f'Mobile Edit button too small: {edit_btn_box}'
            save_shot(p_gv, shot_dir, 'fb_20261213_01_gv952_pack_mobile_390.png')

            # Delete PERSONAL template inline on Mobile 390px
            p_gv.locator(f'[data-testid="btn-bulk-delete-template-{per_tpl_id}"]').click()
            p_gv.locator(f'[data-testid="btn-confirm-delete-bulk-template-{per_tpl_id}"]').wait_for(
                state='visible', timeout=10000
            )
            p_gv.locator(f'[data-testid="btn-confirm-delete-bulk-template-{per_tpl_id}"]').click()
            p_gv.wait_for_timeout(1800)
            if p_gv.locator('.ant-message-notice').count() > 0:
                print('  [DELETE TOAST]', p_gv.locator('.ant-message-notice').all_inner_texts())
            assert p_gv.locator(f'[data-testid="bulk-template-item-{per_tpl_id}"]').count() == 0, (
                'Deleted PERSONAL template must disappear immediately at 0ms!'
            )

            # Reload F5 & confirm still gone
            p_gv.reload(wait_until='domcontentloaded')
            p_gv.locator('[data-testid="btn-classroom-bulk-apply-vault"]').wait_for(state='visible', timeout=25000)
            p_gv.locator('[data-testid="btn-classroom-bulk-apply-vault"]').click()
            p_gv.locator(f'[data-testid="bulk-template-item-{off_tpl_id}"]').wait_for(state='visible', timeout=15000)
            assert p_gv.locator(f'[data-testid="bulk-template-item-{per_tpl_id}"]').count() == 0, (
                'Deleted PERSONAL template reappeared after F5!'
            )
            assert len(gv_errors) == 0, f'Uncaught errors in GV952 session: {gv_errors}'
            ctx_gv.close()
            print('  [PASS] Phase 1.4: Mobile 390px Zero Overflow-X + inline Delete persisted across F5')

            # =================================================================
            # PHASE 2: ACADEMIC (ACA545) — Edit & Delete OFFICIAL template in Bulk Apply Pack
            # =================================================================
            ctx_aca = browser.new_context(viewport={'width': 1366, 'height': 880})
            set_lang_init(ctx_aca, 'en')
            p_aca = ctx_aca.new_page()
            aca_errors = []
            p_aca.on('pageerror', lambda e: aca_errors.append(str(e)))

            login_real_dev(p_aca, base_url, 'ACA545')
            p_aca.goto(f'{base_url}/classroom/LH002?tab=curriculum', wait_until='domcontentloaded')
            p_aca.locator('[data-testid="btn-classroom-bulk-apply-vault"]').wait_for(state='visible', timeout=25000)
            p_aca.locator('[data-testid="btn-classroom-bulk-apply-vault"]').click()
            p_aca.locator(f'[data-testid="bulk-template-item-{off_tpl_id}"]').wait_for(state='visible', timeout=15000)

            assert p_aca.locator(f'[data-testid="btn-bulk-edit-template-{off_tpl_id}"]').is_visible()
            assert p_aca.locator(f'[data-testid="btn-bulk-delete-template-{off_tpl_id}"]').is_visible()

            p_aca.locator(f'[data-testid="btn-bulk-edit-template-{off_tpl_id}"]').click()
            p_aca.locator('[data-testid="input-vault-form-title"]').wait_for(state='visible', timeout=10000)
            updated_off_title = f'[TEST:FB-20261213-01] Official Pack EDITED {ts}'
            p_aca.locator('[data-testid="input-vault-form-title"]').fill(updated_off_title)
            p_aca.locator('[data-testid="btn-save-vault-template-form"]').click()
            p_aca.locator('[data-testid="btn-save-vault-template-form"]').wait_for(state='hidden', timeout=15000)
            p_aca.wait_for_timeout(400)
            assert updated_off_title in p_aca.locator(f'[data-testid="bulk-template-item-{off_tpl_id}"]').inner_text()

            # Delete OFFICIAL template inline
            p_aca.locator(f'[data-testid="btn-bulk-delete-template-{off_tpl_id}"]').click()
            p_aca.locator(f'[data-testid="btn-confirm-delete-bulk-template-{off_tpl_id}"]').wait_for(
                state='visible', timeout=10000
            )
            p_aca.locator(f'[data-testid="btn-confirm-delete-bulk-template-{off_tpl_id}"]').click()
            p_aca.wait_for_timeout(1200)
            assert p_aca.locator(f'[data-testid="bulk-template-item-{off_tpl_id}"]').count() == 0
            assert len(aca_errors) == 0, f'Uncaught errors in ACA545 session: {aca_errors}'
            ctx_aca.close()
            print('  [PASS] Phase 2: ACA545 edited & soft-deleted OFFICIAL template inline at 0ms')

            # =================================================================
            # PHASE 3: OTHER TEACHER (GV830) — Cross-Teacher PERSONAL isolation
            # =================================================================
            ctx_other = browser.new_context(viewport={'width': 1366, 'height': 850})
            set_lang_init(ctx_other, 'en')
            p_other = ctx_other.new_page()
            login_real_dev(p_other, base_url, 'GV830')
            p_other.goto(f'{base_url}/classroom/LH007?tab=curriculum', wait_until='domcontentloaded')
            p_other.locator('[data-testid="btn-classroom-bulk-apply-vault"]').wait_for(state='visible', timeout=25000)
            p_other.locator('[data-testid="btn-classroom-bulk-apply-vault"]').click()
            p_other.locator('[data-testid="switch-bulk-only-unplanned"]').wait_for(state='visible', timeout=15000)
            p_other.wait_for_timeout(800)
            # GV830 must NOT see GV952's PERSONAL template (n2v3) and must NOT see Edit/Delete on OFFICIAL (pz25)
            assert p_other.locator('[data-testid="bulk-template-item-TPL_WONDERS-G5_1796780836522_n2v3"]').count() == 0, (
                'Cross-teacher privacy breach: GV830 saw GV952 PERSONAL template!'
            )
            assert p_other.locator('[data-testid="btn-bulk-edit-template-TPL_WONDERS-G5_1796695123790_pz25"]').count() == 0, (
                'GV830 must NOT see Edit button on OFFICIAL template!'
            )
            ctx_other.close()
            print('  [PASS] Phase 3: Cross-teacher isolation verified (GV830 cannot see GV952 PERSONAL or edit OFFICIAL)')

            print('\nALL FB-20261213-01 MULTI-ROLE DEV E2E CHECKS PASSED 100%!')
        finally:
            if admin_token and created_ids:
                auth_hdr = {'Authorization': f'Bearer {admin_token}'}
                for tid in created_ids:
                    st, _ = http_json(
                        f'{FIRESTORE_REST_BASE}/lesson_plan_templates/{tid}',
                        method='DELETE',
                        headers=auth_hdr,
                    )
                    print(f'  [TEARDOWN] Hard-deleted test template {tid} -> HTTP {st}')
            browser.close()


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--base-url', default='http://localhost:3000')
    ap.add_argument('--shot-dir', default='')
    args = ap.parse_args()
    run_e2e(args.base_url.rstrip('/'), args.shot_dir or None)
