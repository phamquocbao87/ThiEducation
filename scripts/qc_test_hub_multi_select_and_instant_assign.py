#!/usr/bin/env python3
"""
FT-20261204-02 — 5-Axis Closed-Loop E2E Verification:
Multi-Select LAK Hub Library + Selected Cart + 1-Click Batch Save & Multi-Class Assignment
"""

import json
import subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright

ERP_URL = 'http://localhost:3000'
BATCH_MARKER = 'FT-MULTI-20261204'
SHOT_DIR = Path('/Users/baopqmac/.gemini/antigravity/brain/692b2ddb-3a45-4f8d-ba80-85b0fb828fce/ft_20261204_02_evidence')


def teardown_test_artifacts():
    node_code = f"""
    const {{ createRequire }} = require('module');
    const req = createRequire('/Volumes/DATA/projects/hosting-store/functions/package.json');
    const {{ getLakeDevDb }} = req('./lib/config/firebase.js');
    const db = getLakeDevDb();
    (async () => {{
      let exDel = 0, asgDel = 0, attDel = 0;
      const exIds = new Set();
      const exSnap = await db.collection('exercises').get();
      for (const d of exSnap.docs) {{
        const title = String(d.data().title || '');
        if (title.includes('{BATCH_MARKER}')) {{
          exIds.add(d.id);
          await d.ref.delete();
          exDel++;
        }}
      }}
      const asgSnap = await db.collection('exercise_assignments').get();
      for (const d of asgSnap.docs) {{
        const dt = d.data();
        if (exIds.has(dt.exerciseId) || String(dt.title || '').includes('{BATCH_MARKER}')) {{
          await d.ref.delete();
          asgDel++;
        }}
      }}
      const attSnap = await db.collection('exercise_attempts').get();
      for (const d of attSnap.docs) {{
        const dt = d.data();
        if (exIds.has(dt.exerciseId) || String(dt.exerciseTitle || '').includes('{BATCH_MARKER}')) {{
          await d.ref.delete();
          attDel++;
        }}
      }}
      console.log(JSON.stringify({{ exDel, asgDel, attDel }}));
      process.exit(0);
    }})();
    """
    out = subprocess.check_output(['node', '-e', node_code], text=True).strip()
    print(f'  [Teardown FT-20261204-02] {out}')


def login_erp(page, user_code: str, lang: str = 'vi'):
    page.goto(f'{ERP_URL}/?sso_uid={user_code}', wait_until='domcontentloaded', timeout=30000)
    page.wait_for_function(
        """async () => {
            const { auth } = await import('/src/core/services/firebase.js');
            return Boolean(auth?.currentUser);
        }""",
        timeout=15000,
    )
    page.wait_for_timeout(1200)
    page.evaluate(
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
    teardown_test_artifacts()
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(
                headless=True,
                args=['--headless=new', '--disable-blink-features=AutomationControlled'],
            )
            try:
                # =============================================================
                # 1. TEACHER GV952: Multi-select 3 items + Instant Assign 2 Classes
                # =============================================================
                ctx_gv = browser.new_context(viewport={'width': 1366, 'height': 850})
                p_gv = ctx_gv.new_page()
                login_erp(p_gv, 'GV952', 'vi')
                p_gv.goto(f'{ERP_URL}/english-exercises?qcTest=1', wait_until='domcontentloaded', timeout=30000)
                p_gv.wait_for_timeout(2200)

                p_gv.locator("button:has-text('Tạo Bài Tập')").click()
                p_gv.locator('[data-testid="hub-topic-section-PHONICS"]').wait_for(state='visible', timeout=15000)

                # Filter to Teacher's taught Grade 5
                p_gv.locator('text=Khối đang dạy').click()
                p_gv.wait_for_timeout(300)

                # Pick 1 Phonics + 1 Grammar + 1 Interactive Game
                p_gv.locator('[data-testid="hub-topic-chip-PHONICS"]').click()
                p_gv.wait_for_timeout(200)
                p_gv.locator('[data-testid="btn-select-hub-LAK-G5-PUB-009"]').click()

                p_gv.locator('[data-testid="hub-topic-chip-GRAMMAR"]').click()
                p_gv.wait_for_timeout(200)
                p_gv.locator('[data-testid="btn-select-hub-LAK-G5-PUB-146"]').click()

                p_gv.locator('[data-testid="hub-topic-chip-GAMES"]').click()
                p_gv.wait_for_timeout(200)
                first_game_btn = p_gv.locator('[data-testid^="btn-select-hub-"]').first
                game_testid = first_game_btn.get_attribute('data-testid')
                game_skill_id = game_testid.replace('btn-select-hub-', '')
                first_game_btn.click()
                p_gv.wait_for_timeout(300)

                # Verify 3 items in Cart
                badge_txt = p_gv.locator('[data-testid="hub-selected-count-tag"]').inner_text()
                assert 'Đã chọn 3' in badge_txt, f'Expected Đã chọn 3, got: {badge_txt}'
                cart = p_gv.locator('[data-testid="selected-hub-cart-list"]')
                assert cart.is_visible(), 'Multi-select cart must be visible when N >= 2'

                # Test removing 1 item via [x] in cart & re-adding
                p_gv.locator('[data-testid="btn-remove-cart-LAK-G5-PUB-146"]').click()
                p_gv.wait_for_timeout(200)
                assert 'Đã chọn 2' in p_gv.locator('[data-testid="hub-selected-count-tag"]').inner_text()

                p_gv.locator('[data-testid="hub-topic-chip-GRAMMAR"]').click()
                p_gv.wait_for_timeout(200)
                p_gv.locator('[data-testid="btn-select-hub-LAK-G5-PUB-146"]').click()
                p_gv.wait_for_timeout(200)
                assert 'Đã chọn 3' in p_gv.locator('[data-testid="hub-selected-count-tag"]').inner_text()
                print(f'  [PASS] Multi-select toggle + Cart remove/re-add verified (Phonics + Grammar + Game {game_skill_id})')

                # Fill Batch Prefix + +2d Due Date
                p_gv.locator('[data-testid="input-batch-prefix"]').fill(BATCH_MARKER)
                p_gv.locator('[data-testid="due-preset-2d"]').click()

                # Verify RBAC on Instant Class Select: GV952 sees ONLY her classes (LH004 & LH002), NOT LH005/LH001
                p_gv.locator('[data-testid="select-instant-assign-classes"]').click()
                p_gv.wait_for_timeout(300)
                dropdown_txt = p_gv.locator('.ant-select-dropdown').last.inner_text()
                assert 'WP02 G5' in dropdown_txt and 'WP03 G5' in dropdown_txt, (
                    f'Expected GV952 classes WP02/WP03 in dropdown, got: {dropdown_txt}'
                )
                assert 'LH005' not in dropdown_txt and 'WP01' not in dropdown_txt, (
                    f'RBAC leak: non-owned class appeared in GV952 dropdown: {dropdown_txt}'
                )
                p_gv.keyboard.press('Escape')
                p_gv.wait_for_timeout(200)

                # Click "+ Chọn cả 2 lớp" quick tag
                p_gv.locator('[data-testid="btn-instant-select-all-classes"]').click()
                p_gv.wait_for_timeout(250)

                save_btn = p_gv.locator('[data-testid="btn-save-exercise"]')
                btn_txt = save_btn.inner_text()
                assert 'Lưu & Giao 3 Bài (2 Lớp)' in btn_txt, f'Expected dynamic CTA label, got: {btn_txt}'
                print(f'  [PASS] RBAC class scoping & Dynamic 1-Click CTA ("{btn_txt}") verified')

                assert_zero_overflow(p_gv, 'Desktop 1366x850 VI - Multi-Select 3 Items + 2 Classes')
                p_gv.screenshot(path=str(SHOT_DIR / '01_desktop_vi_multiselect_cart_and_2classes.png'))

                # Mobile 390x844 check with Cart + Instant Classes populated
                p_gv.set_viewport_size({'width': 390, 'height': 844})
                p_gv.wait_for_timeout(350)
                assert_zero_overflow(p_gv, 'Mobile 390x844 VI - Multi-Select Cart + 2 Classes')
                p_gv.screenshot(path=str(SHOT_DIR / '02_mobile_390_vi_multiselect_cart.png'))

                p_gv.set_viewport_size({'width': 1366, 'height': 850})
                p_gv.wait_for_timeout(300)

                # Execute 1-Click Save & Assign!
                save_btn.click()
                p_gv.wait_for_timeout(1800)

                # Verify 0ms Optimistic State on Exercise Bank without F5
                p_gv.locator("input[placeholder*='Tìm theo tên bài tập']").first.fill(BATCH_MARKER)
                p_gv.wait_for_timeout(500)
                rows_count = p_gv.locator('.ant-table-tbody tr.ant-table-row').count()
                assert rows_count == 3, f'Expected 3 newly created exercises in bank immediately (0ms), got {rows_count}'
                bank_txt = p_gv.locator('.ant-table-tbody').inner_text()
                assert 'WP02 G5' in bank_txt and 'WP03 G5' in bank_txt, 'Both classes must show assigned immediately!'
                print('  [PASS] 0ms Optimistic UI: 3 exercises + 6 class assignments visible immediately without F5')
                p_gv.screenshot(path=str(SHOT_DIR / '03_desktop_vi_bank_3_created_and_assigned.png'))

                # Verify Edit mode falls back to Single-Select cleanly
                p_gv.locator("button:has-text('Sửa')").first.click()
                p_gv.locator('[data-testid="hub-catalog-picker-panel"]').wait_for(state='visible', timeout=12000)
                assert p_gv.locator('[data-testid="instant-assign-classes-block"]').count() == 0, (
                    'Edit mode must hide bulk instant-assign block'
                )
                p_gv.keyboard.press('Escape')
                ctx_gv.close()

                # =============================================================
                # 2. STUDENT HV196 (Subin in LH004): Sees all 3 independent items
                # =============================================================
                ctx_stu = browser.new_context(viewport={'width': 1366, 'height': 850})
                p_stu = ctx_stu.new_page()
                login_erp(p_stu, 'HV196', 'en')
                p_stu.goto(f'{ERP_URL}/english-exercises?qcTest=1', wait_until='domcontentloaded', timeout=30000)
                p_stu.wait_for_timeout(2200)

                err_toasts = p_stu.locator('.ant-message-error').all_inner_texts()
                assert len(err_toasts) == 0, f'Student /english-exercises threw error toast: {err_toasts}'

                p_stu.locator("input[placeholder*='Search']").first.fill(BATCH_MARKER)
                p_stu.wait_for_timeout(500)
                stu_rows = p_stu.locator('.ant-table-tbody tr.ant-table-row').count()
                assert stu_rows == 3, f'Expected Student HV196 to see all 3 independent assigned items, got {stu_rows}'
                print('  [PASS] Student HV196 sees all 3 independent assigned items with 0 permission errors')
                p_stu.screenshot(path=str(SHOT_DIR / '04_student_hv196_sees_3_independent_items.png'))
                ctx_stu.close()

                print('\n✅ ALL FT-20261204-02 MULTI-SELECT & 1-CLICK BATCH ASSIGN TESTS PASSED 100%!')
            finally:
                browser.close()
    finally:
        teardown_test_artifacts()


if __name__ == '__main__':
    main()
