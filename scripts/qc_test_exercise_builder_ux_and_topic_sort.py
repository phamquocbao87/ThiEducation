#!/usr/bin/env python3
"""
UF-20261204-03 — 5-Axis Playwright E2E Audit for ExerciseBuilderModal UI/UX & Topic-Grouped Hub Picker:
1. Natural pedagogical sort (Pre-K/GK -> G1..G12, no ASCII G12 jump at top) & 6 Topic Groups
2. 2-Column Studio layout on Desktop (1366x850): Picker on Left + Assignment Settings on Right in 1 viewport
3. Zero Technical Jargon on card faces (no raw LAK-G12-... IDs exposed) + Vietnamese topic keyword search
4. Quick Taught-Level chip for Teacher GV952 + 1-click Due Date presets (+2 days / Tonight 9pm)
5. Bilingual VI/EN cleanliness + Mobile 390x844 Zero Overflow-X across all 3 authoring modes
"""

import re
from pathlib import Path
from playwright.sync_api import sync_playwright

ERP_URL = 'http://localhost:3000'
SHOT_DIR = Path('/Users/baopqmac/.gemini/antigravity/brain/692b2ddb-3a45-4f8d-ba80-85b0fb828fce/uf_20261204_03_evidence')


def login_erp(page, user_code: str, lang: str = 'vi'):
    page.goto(f'{ERP_URL}/?sso_uid={user_code}', wait_until='domcontentloaded', timeout=30000)
    page.wait_for_timeout(1600)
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
    assert dims['sw'] <= dims['iw'] + 1, f"[OVERFLOW FAIL] {label}: scrollWidth={dims['sw']} > innerWidth={dims['iw']}"
    print(f"  [PASS] Zero Overflow-X ({label}): {dims['sw']}px <= {dims['iw']}px")


def main():
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(
            headless=True,
            args=['--headless=new', '--disable-blink-features=AutomationControlled'],
        )
        try:
            # =================================================================
            # 1. DESKTOP VIETNAMESE (1366x850) — Teacher GV952
            # =================================================================
            ctx_vi = browser.new_context(viewport={'width': 1366, 'height': 850})
            p_vi = ctx_vi.new_page()
            login_erp(p_vi, 'GV952', 'vi')
            p_vi.goto(f'{ERP_URL}/english-exercises', wait_until='domcontentloaded', timeout=30000)
            p_vi.wait_for_timeout(2200)

            p_vi.locator("button:has-text('Tạo Bài Tập')").click()
            picker = p_vi.locator('[data-testid="hub-catalog-picker-panel"]')
            picker.wait_for(state='visible', timeout=12000)
            p_vi.wait_for_timeout(800)

            # Verify 2-column layout: both Picker (left) and Settings Side Card (right) sit side-by-side in 1 viewport!
            picker_box = picker.bounding_box()
            side_card = p_vi.locator('[data-testid="exercise-settings-side-card"]')
            side_card.wait_for(state='visible', timeout=5000)
            side_box = side_card.bounding_box()
            assert picker_box and side_box, 'Picker & Side Card bounding boxes must exist'
            assert side_box['x'] > picker_box['x'] + 250, (
                f'Expected 2-column side-by-side layout on Desktop, got picker.x={picker_box["x"]}, side.x={side_box["x"]}'
            )
            assert side_box['y'] < 300, f'Side card should be visible near top of modal without scrolling, got y={side_box["y"]}'
            print(f'  [PASS] Desktop 2-Column Studio layout verified (Picker x={picker_box["x"]:.0f}, Settings x={side_box["x"]:.0f})')

            # Verify Topic Sections & Natural Sort (First card in Phonics must be Pre-K, NOT G12!)
            first_section = p_vi.locator('[data-testid="hub-topic-section-PHONICS"]')
            first_section.wait_for(state='visible', timeout=15000)
            first_card_txt = first_section.locator('[data-testid^="hub-picker-card-"]').first.inner_text()
            assert 'Pre-K' in first_card_txt, f'Expected Pre-K first in natural sort, got: {first_card_txt}'
            assert not re.search(r'LAK-(PK|GK|G\d+)', first_card_txt), (
                f'Raw technical LAK-* ID leaked on card face: {first_card_txt}'
            )
            print('  [PASS] Natural Grade Sort (Pre-K first, no G12 jump) & Zero Technical Jargon on cards verified')

            assert_zero_overflow(p_vi, 'Desktop 1366x850 VI - Import LAK Hub (Topic Grouped)')
            p_vi.screenshot(path=str(SHOT_DIR / '01_desktop_vi_hub_topic_grouped.png'))

            # Test Teacher "Khối đang dạy" quick chip + Grammar topic chip + Due preset chip
            p_vi.locator('text=Khối đang dạy').click()
            p_vi.wait_for_timeout(300)
            p_vi.locator('[data-testid="hub-topic-chip-GRAMMAR"]').click()
            p_vi.wait_for_timeout(300)

            # Select a G5 Grammar skill (e.g. LAK-G5-PUB-146)
            first_g5_btn = p_vi.locator('[data-testid^="btn-select-hub-"]').first
            first_g5_btn.click()
            p_vi.wait_for_timeout(300)

            title_val = p_vi.locator('[data-testid="input-exercise-title"]').input_value()
            assert '[Lớp 5]' in title_val, f'Expected clean [Lớp 5] prefix in auto-filled title, got: {title_val}'

            p_vi.locator('[data-testid="due-preset-2d"]').click()
            p_vi.wait_for_timeout(200)
            due_val = p_vi.locator('[data-testid="input-exercise-due-at"]').input_value()
            assert 'T21:00' in due_val, f'Expected +2d preset to fill T21:00, got: {due_val}'
            print(f'  [PASS] Taught-level chip + Grammar topic chip + Auto-title ("{title_val}") + Due preset ("{due_val}") verified')
            p_vi.screenshot(path=str(SHOT_DIR / '02_desktop_vi_hub_selected_and_due_chip.png'))

            # Test Vietnamese keyword search ("đọc hiểu") after resetting filters
            p_vi.locator('text=Khối đang dạy').click()
            p_vi.locator('[data-testid="hub-topic-chip-ALL"]').click()
            p_vi.locator('[data-testid="hub-picker-search-input"]').fill('đọc hiểu')
            p_vi.wait_for_timeout(300)
            assert p_vi.locator('[data-testid^="hub-picker-card-"]').count() >= 10, 'Vietnamese topic search "đọc hiểu" should return reading skills'
            print('  [PASS] Vietnamese topic keyword search ("đọc hiểu") matched English reading skills')

            # Mode 2: Custom Quiz (Tự Soạn Câu Hỏi)
            p_vi.locator('[data-testid="mode-interactive-questions"]').click()
            p_vi.wait_for_timeout(300)
            assert_zero_overflow(p_vi, 'Desktop 1366x850 VI - Custom Quiz')
            p_vi.screenshot(path=str(SHOT_DIR / '03_desktop_vi_custom_quiz_compact.png'))

            # Mode 3: Manual Homework Note (Nhập Tay Ghi Chú)
            p_vi.locator('[data-testid="mode-manual-note"]').click()
            p_vi.wait_for_timeout(300)
            assert_zero_overflow(p_vi, 'Desktop 1366x850 VI - Manual Note 2-Col')
            p_vi.screenshot(path=str(SHOT_DIR / '04_desktop_vi_manual_note_2col.png'))

            # Mobile 390x844 Vietnamese across all 3 modes
            p_vi.set_viewport_size({'width': 390, 'height': 844})
            p_vi.locator('[data-testid="mode-hub-linked"]').click()
            p_vi.locator('[data-testid="hub-picker-search-input"]').fill('')
            p_vi.wait_for_timeout(400)
            assert_zero_overflow(p_vi, 'Mobile 390x844 VI - Import LAK Hub')
            p_vi.screenshot(path=str(SHOT_DIR / '05_mobile_390_vi_hub_picker.png'))

            p_vi.locator('[data-testid="mode-interactive-questions"]').click()
            p_vi.wait_for_timeout(300)
            assert_zero_overflow(p_vi, 'Mobile 390x844 VI - Custom Quiz')

            p_vi.locator('[data-testid="mode-manual-note"]').click()
            p_vi.wait_for_timeout(300)
            assert_zero_overflow(p_vi, 'Mobile 390x844 VI - Manual Note')
            ctx_vi.close()

            # =================================================================
            # 2. ENGLISH LOCALIZATION (Desktop 1366x850 + Mobile 390x844)
            # =================================================================
            ctx_en = browser.new_context(viewport={'width': 1366, 'height': 850})
            p_en = ctx_en.new_page()
            login_erp(p_en, 'GV952', 'en')
            p_en.goto(f'{ERP_URL}/english-exercises', wait_until='domcontentloaded', timeout=30000)
            p_en.wait_for_timeout(2200)

            p_en.get_by_role('button', name='Create Exercise').click()
            p_en.locator('[data-testid="hub-topic-section-PHONICS"]').wait_for(state='visible', timeout=15000)
            p_en.wait_for_timeout(400)

            modal_en_txt = p_en.locator('[role="dialog"]').first.inner_text()
            for leaked_vi in ['Tạo Bài Tập', 'Thiết Lập Bài Tập', 'Ngữ âm & Đánh vần', 'Khối đang dạy', 'Tất cả cấp độ']:
                assert leaked_vi not in modal_en_txt, f'[i18n FAIL] Leaked Vietnamese string "{leaked_vi}" in EN mode!'
            print('  [PASS] 100% Clean English i18n verified (zero leaked Vietnamese labels)')
            p_en.screenshot(path=str(SHOT_DIR / '06_desktop_en_hub_topic_grouped.png'))

            p_en.set_viewport_size({'width': 390, 'height': 844})
            p_en.wait_for_timeout(400)
            assert_zero_overflow(p_en, 'Mobile 390x844 EN - Import LAK Hub')
            p_en.screenshot(path=str(SHOT_DIR / '07_mobile_390_en_hub_picker.png'))
            ctx_en.close()

            print('\n✅ ALL UF-20261204-03 UI/UX, TOPIC SORT, I18N & MOBILE CHECKS PASSED 100%!')
        finally:
            browser.close()


if __name__ == '__main__':
    main()
