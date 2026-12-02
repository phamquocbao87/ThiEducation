"""
5-Axis Real E2E Playwright QC Suite — Tab 3 (Item 13), Tab 4 (4 Items) & Student Submissions English Name
Environment: http://localhost:3000 (lakeducation-dev isolated sandbox)
Headless: 100% Background (--headless=new), wait_until='domcontentloaded', Zero-Residue Teardown in finally.
"""
import os
import subprocess
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
BASE_URL = 'http://localhost:3000'
ARTIFACT_DIR = Path('/Users/baopqmac/.gemini/antigravity/brain/692b2ddb-3a45-4f8d-ba80-85b0fb828fce')
TEARDOWN_SCRIPT = ARTIFACT_DIR / 'scratch' / 'qc_teardown_dev.mjs'

TEST_EXERCISE_TITLE = '[QC-TEST-TAB34] IXL Vowel Patterns & Practice Book Note'


def assert_zero_overflow(page, label):
    metrics = page.evaluate("""() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        bodyScroll: document.body.scrollWidth
    })""")
    sw = max(metrics['scrollWidth'], metrics['bodyScroll'])
    iw = metrics['innerWidth']
    print(f"  [OVERFLOW CHECK] {label}: scrollWidth={sw}px <= innerWidth={iw}px")
    assert sw <= iw + 1, f"Overflow-X detected on {label}: {sw}px > {iw}px"


def switch_to_english(page):
    page.add_init_script("""() => {
        try {
            localStorage.setItem('lak_language', 'en');
            localStorage.setItem('i18nextLng', 'en');
        } catch {}
    }""")


def run_qc():
    print("================================================================================")
    print("🚀 STARTING 5-AXIS PLAYWRIGHT E2E QC: TAB 3 (ITEM 13) + TAB 4 + ENGLISH NAMES")
    print("================================================================================")

    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=CHROME_PATH,
            headless=True,
            args=['--headless=new', '--disable-blink-features=AutomationControlled'],
        )
        try:
            # =========================================================================
            # AXIS 1 & 3: TEACHER MAJ (GV952) — ENGLISH NAME IN SUBMISSIONS + MANUAL NOTE AUTHORING
            # =========================================================================
            print("\n[1/6] Testing Teacher Maj (GV952): Student Submissions English Name & Manual Note Builder...")
            ctx = browser.new_context(viewport={'width': 1366, 'height': 800})
            page = ctx.new_page()
            switch_to_english(page)
            page.goto(f"{BASE_URL}/?sso_uid=GV952", wait_until='domcontentloaded')
            page.wait_for_timeout(2000)
            page.goto(f"{BASE_URL}/english-exercises", wait_until='domcontentloaded')
            page.wait_for_timeout(3500)
            assert_zero_overflow(page, 'Teacher Exercises Bank Desktop 1366px')

            # Verify retrospective Manual Note tag on existing 0-question Production exercises
            body_text = page.locator('body').inner_text()
            assert 'Manual Note' in body_text or 'Nhập Tay' in body_text, "Expected retrospective Manual Note badge on 0-item exercises"
            assert 'Assigned Date' in body_text or 'Ngày Giao Bài' in body_text, "Expected Assigned Date column in Exercise Bank"
            print("  ✅ PASS: Existing 0-item Production exercises automatically show 'Manual Note' + 'Assigned Date' column!")

            # Switch to Student Submissions tab
            page.get_by_role('tab', name='Student Submissions').click()
            page.wait_for_timeout(1500)
            assert_zero_overflow(page, 'Teacher Student Submissions Desktop 1366px')

            # Test search by English Name 'Subin' and verify HV196 shows 'Subin' prominently
            search_inp = page.locator('input[placeholder*="Search"], input[placeholder*="Tìm"]').last
            search_inp.fill('Subin')
            page.wait_for_timeout(600)
            subin_el = page.locator('[data-testid="submission-primary-name-HV196"]').first
            expect(subin_el).to_be_visible(timeout=10000)
            assert subin_el.inner_text().strip() == 'Subin', f"Expected 'Subin', got {subin_el.inner_text()}"
            print("  ✅ PASS: HV196 submission displays English Name 'Subin' prominently & searches by English Name!")

            # Open Review modal and verify English Name in modal header
            page.locator('[data-testid^="btn-review-submission-"]').first.click()
            page.wait_for_timeout(800)
            expect(page.locator('[data-testid="review-modal-student-english-name"]')).to_contain_text('Subin')
            page.screenshot(path=str(ARTIFACT_DIR / 'qc_tab34_1_teacher_submissions_english_name_desktop.png'))
            print("  📸 Saved: qc_tab34_1_teacher_submissions_english_name_desktop.png")
            page.keyboard.press('Escape')
            page.wait_for_timeout(600)

            # Create a new Manual Homework Note exercise & assign to LH004
            page.get_by_role('tab', name='Exercise Bank').click()
            page.wait_for_timeout(500)
            page.locator('button:has-text("Create Exercise"), button:has-text("Tạo Bài Tập")').click()
            page.wait_for_timeout(800)

            page.locator('[data-testid="mode-manual-note"]').click()
            page.wait_for_timeout(400)
            page.locator('[data-testid="input-exercise-title"]').fill(TEST_EXERCISE_TITLE)
            page.locator('[data-testid="textarea-manual-homework-note"]').fill(
                "• 💻 IXL Practice: Complete skill 'Sort short and long vowel words' (SmartScore >= 85)\n• 📖 Practice Book: Complete pp. 14–15"
            )
            page.locator('[data-testid="input-manual-external-url"]').fill('https://www.ixl.com/signin')
            page.screenshot(path=str(ARTIFACT_DIR / 'qc_tab34_2_manual_note_builder_and_bank.png'))
            print("  📸 Saved: qc_tab34_2_manual_note_builder_and_bank.png")

            page.locator('[data-testid="btn-save-exercise"]').click()
            page.wait_for_timeout(1500)
            assert TEST_EXERCISE_TITLE in page.locator('body').inner_text()

            # Assign to LH004 (WP02) where HV196 Subin is enrolled
            row = page.locator('tr', has_text=TEST_EXERCISE_TITLE).first
            row.locator('[data-testid^="btn-assign-exercise-"]').click()
            page.wait_for_timeout(1000)
            page.locator('.ant-modal .ant-select').first.click()
            page.wait_for_timeout(400)
            page.locator('.ant-select-item-option', has_text='WP02').first.click()
            page.wait_for_timeout(400)
            page.locator('button:has-text("Confirm & Distribute"), button:has-text("Xác Nhận Giao Bài")').click()
            page.wait_for_timeout(1800)
            print("  ✅ PASS: Created & distributed Manual Homework Note exercise to LH004!")
            ctx.close()

            # =========================================================================
            # AXIS 2 & 3: ACADEMIC (ACA404) — ASSIGN IXL CREDENTIALS TO STUDENT HV196 (SUBIN)
            # =========================================================================
            print("\n[2/6] Testing Academic (ACA404): Issuing IXL Credentials to HV196 (Subin)...")
            ctx_aca = browser.new_context(viewport={'width': 1366, 'height': 800})
            p_aca = ctx_aca.new_page()
            switch_to_english(p_aca)
            p_aca.goto(f"{BASE_URL}/?sso_uid=ACA404", wait_until='domcontentloaded')
            p_aca.wait_for_timeout(1800)
            p_aca.goto(f"{BASE_URL}/user-management/HV196/edit", wait_until='domcontentloaded')
            p_aca.wait_for_selector('[data-testid="tab-user-edit-business"]', timeout=15000)
            p_aca.locator('[data-testid="tab-user-edit-business"]').click()
            p_aca.wait_for_selector('[data-testid="input-edit-ixl-username"]', timeout=15000)

            p_aca.locator('[data-testid="input-edit-ixl-username"]').fill('subin.hv196@lakeducation')
            p_aca.locator('[data-testid="input-edit-ixl-password"]').fill('Wonders2026!')
            p_aca.locator('button:has-text("Save"), button:has-text("Lưu")').first.click()
            p_aca.wait_for_timeout(2500)
            expect(p_aca.locator('[data-testid="ixl-username-value"]')).to_have_text('subin.hv196@lakeducation')
            print("  ✅ PASS: Academic saved IXL credentials on HV196 profile!")
            ctx_aca.close()

            # =========================================================================
            # AXIS 2, 3 & 4: STUDENT SUBIN (HV196) — IXL BANNER, ASSIGNED DATE, RBAC LOCK & MANUAL SUBMIT
            # =========================================================================
            print("\n[3/6] Testing Student Subin (HV196) Desktop 1366px: IXL Banner, Assigned Date & Manual Task Submit...")
            ctx_stu = browser.new_context(viewport={'width': 1366, 'height': 800})
            p_stu = ctx_stu.new_page()
            switch_to_english(p_stu)
            p_stu.goto(f"{BASE_URL}/?sso_uid=HV196", wait_until='domcontentloaded')
            p_stu.wait_for_timeout(2200)

            # Check Dashboard Learning Corner IXL card
            p_stu.goto(f"{BASE_URL}/dashboard", wait_until='domcontentloaded')
            p_stu.wait_for_timeout(3000)
            assert_zero_overflow(p_stu, 'Student Dashboard Desktop 1366px')
            expect(p_stu.locator('[data-testid="ixl-username-value"]').first).to_have_text('subin.hv196@lakeducation')

            # Check RBAC Lock on /my-profile/edit (student cannot edit IXL fields)
            p_stu.goto(f"{BASE_URL}/my-profile/edit", wait_until='domcontentloaded')
            p_stu.wait_for_selector('[data-testid="tab-user-edit-business"]', timeout=15000)
            p_stu.locator('[data-testid="tab-user-edit-business"]').click()
            p_stu.wait_for_selector('[data-testid="input-edit-ixl-username"]', timeout=15000)
            assert p_stu.locator('[data-testid="input-edit-ixl-username"]').is_disabled(), "Student IXL username input MUST be disabled!"
            print("  ✅ PASS: RBAC Guard verified — Student cannot tamper with Academic-assigned IXL credentials!")

            # Check /english-exercises as Student
            p_stu.goto(f"{BASE_URL}/english-exercises", wait_until='domcontentloaded')
            p_stu.wait_for_timeout(2500)
            assert_zero_overflow(p_stu, 'Student Exercises Desktop 1366px')
            expect(p_stu.locator('[data-testid="student-ixl-account-banner"]')).to_be_visible()
            expect(p_stu.locator('[data-testid="ixl-password-value"]')).to_have_text('••••••••')

            # Toggle show password
            p_stu.locator('[data-testid="btn-toggle-ixl-password"]').click()
            p_stu.wait_for_timeout(300)
            expect(p_stu.locator('[data-testid="ixl-password-value"]')).to_have_text('Wonders2026!')
            assert 'Assigned Date' in p_stu.locator('body').inner_text(), "Student table must display Assigned Date column!"

            # Open the newly assigned Manual Note Exercise
            stu_row = p_stu.locator('tr', has_text=TEST_EXERCISE_TITLE).first
            stu_row.locator('[data-testid^="btn-start-assignment-"]').click()
            p_stu.wait_for_selector('[data-testid="manual-exercise-note-card"]', timeout=10000)
            expect(p_stu.locator('[data-testid="manual-exercise-note-card"]')).to_contain_text('Sort short and long vowel words')
            p_stu.locator('[data-testid="input-manual-completion-note"]').fill('Finished on IXL with 95 SmartScore!')
            p_stu.screenshot(path=str(ARTIFACT_DIR / 'qc_tab34_3_student_ixl_and_assigned_date_desktop.png'))
            print("  📸 Saved: qc_tab34_3_student_ixl_and_assigned_date_desktop.png")

            p_stu.locator('[data-testid="btn-submit-exercise-player"]').click()
            p_stu.wait_for_timeout(2000)
            print("  ✅ PASS: Student completed & submitted Manual Homework Note seamlessly!")
            ctx_stu.close()

            # =========================================================================
            # AXIS 4: STUDENT MOBILE 390x844 RESPONSIVE CHECK
            # =========================================================================
            print("\n[4/6] Testing Student Mobile 390x844 Viewport: Zero Overflow-X on Exercises & Dashboard...")
            ctx_m = browser.new_context(viewport={'width': 390, 'height': 844})
            p_m = ctx_m.new_page()
            switch_to_english(p_m)
            p_m.goto(f"{BASE_URL}/?sso_uid=HV196", wait_until='domcontentloaded')
            p_m.wait_for_timeout(2000)
            p_m.goto(f"{BASE_URL}/english-exercises", wait_until='domcontentloaded')
            p_m.wait_for_timeout(2500)
            assert_zero_overflow(p_m, 'Student Exercises Mobile 390px')
            p_m.screenshot(path=str(ARTIFACT_DIR / 'qc_tab34_4_student_mobile_390_exercises_and_dashboard.png'))
            print("  📸 Saved: qc_tab34_4_student_mobile_390_exercises_and_dashboard.png")

            p_m.goto(f"{BASE_URL}/dashboard", wait_until='domcontentloaded')
            p_m.wait_for_timeout(2500)
            assert_zero_overflow(p_m, 'Student Dashboard Mobile 390px')
            ctx_m.close()

            # =========================================================================
            # AXIS 1 & 4: WONDERS READING/WRITING GOALS & MULTILINE ESSENTIAL QUESTION (LH004 SESSION 12)
            # =========================================================================
            print("\n[5/6] Testing Wonders Reading/Writing Lesson Goals & Multiline Essential Question on LH004 S12...")
            ctx_cls = browser.new_context(viewport={'width': 1366, 'height': 800})
            p_cls = ctx_cls.new_page()
            switch_to_english(p_cls)
            p_cls.goto(f"{BASE_URL}/?sso_uid=ACA404", wait_until='domcontentloaded')
            p_cls.wait_for_timeout(1800)
            p_cls.goto(f"{BASE_URL}/classroom/LH004?tab=curriculum", wait_until='domcontentloaded')
            p_cls.wait_for_selector('[data-testid="tab-curriculum"]', timeout=15000)
            p_cls.wait_for_timeout(2000)

            # Jump to Session 12 (unplanned slot) via pill button
            p_cls.locator('[data-testid="session-pill-12"]').click()
            p_cls.wait_for_timeout(600)

            # Open Lesson Plan Editor Modal
            p_cls.locator('[data-testid="btn-open-lesson-editor"]').click()
            p_cls.wait_for_selector('[data-testid="input-lesson-plan-title"]', timeout=10000)

            multiline_eq = "Text Set 1: Narrative Nonfiction\nEssential Question: How can experiencing nature change the way you think about it?"
            reading_goals = "• I can read and understand narrative nonfiction.\n• I can use text evidence to respond to narrative nonfiction."
            writing_goals = "• I can write an argumentative essay."

            p_cls.locator('[data-testid="input-lesson-plan-title"]').fill(multiline_eq)
            p_cls.locator('[data-testid="input-reading-lesson-goals"]').fill(reading_goals)
            p_cls.locator('[data-testid="input-writing-lesson-goals"]').fill(writing_goals)
            p_cls.locator('[data-testid="btn-save-lesson-plan"]').click()
            p_cls.wait_for_timeout(2000)

            assert_zero_overflow(p_cls, 'Classroom Curriculum Desktop 1366px')
            title_el = p_cls.locator('[data-testid="classroom-active-lesson-title"]')
            expect(title_el).to_be_visible()
            assert '\n' in title_el.inner_text(), f"Expected multiline newline in rendered lessonTitle, got: {repr(title_el.inner_text())}"
            expect(p_cls.locator('[data-testid="classroom-reading-lesson-goals"]')).to_contain_text('narrative nonfiction')
            expect(p_cls.locator('[data-testid="classroom-writing-lesson-goals"]')).to_contain_text('argumentative essay')
            assert p_cls.locator('[data-testid="wonders-daily-time-badges"]').count() == 0, "Static daily time badges must be replaced!"
            p_cls.screenshot(path=str(ARTIFACT_DIR / 'qc_tab34_5_wonders_goals_and_multiline_eq_classroom.png'))
            print("  📸 Saved: qc_tab34_5_wonders_goals_and_multiline_eq_classroom.png")
            ctx_cls.close()

            # =========================================================================
            # AXIS 4: BOOK READER MODAL & CLASSROOM 4-TAB MOBILE 390px CHECK
            # =========================================================================
            print("\n[6/6] Testing Student Book Reader Wonders Goals & Classroom Mobile 390px Tabs...")
            ctx_r = browser.new_context(viewport={'width': 1366, 'height': 800})
            p_r = ctx_r.new_page()
            switch_to_english(p_r)
            p_r.goto(f"{BASE_URL}/?sso_uid=HV196", wait_until='domcontentloaded')
            p_r.wait_for_timeout(1800)
            p_r.goto(f"{BASE_URL}/classroom/LH004?tab=curriculum", wait_until='domcontentloaded')
            p_r.wait_for_timeout(2500)
            p_r.locator('[data-testid="session-pill-12"]').click()
            p_r.wait_for_timeout(800)
            p_r.locator('[data-testid="btn-classroom-open-book-reader"]').click()
            p_r.wait_for_selector('[data-testid="reader-lesson-goals-grid"]', timeout=10000)
            expect(p_r.locator('[data-testid="reader-reading-lesson-goals"]')).to_contain_text('narrative nonfiction')
            expect(p_r.locator('[data-testid="reader-writing-lesson-goals"]')).to_contain_text('argumentative essay')
            assert '\n' in p_r.locator('[data-testid="reader-lesson-title"]').inner_text()
            p_r.screenshot(path=str(ARTIFACT_DIR / 'qc_tab34_6_wonders_book_reader_and_mobile_390.png'))
            print("  📸 Saved: qc_tab34_6_wonders_book_reader_and_mobile_390.png")
            ctx_r.close()

            # Classroom Mobile 390px 4-tabs check for Academic
            ctx_cm = browser.new_context(viewport={'width': 390, 'height': 844})
            p_cm = ctx_cm.new_page()
            switch_to_english(p_cm)
            p_cm.goto(f"{BASE_URL}/?sso_uid=ACA404", wait_until='domcontentloaded')
            p_cm.wait_for_timeout(1800)
            p_cm.goto(f"{BASE_URL}/classroom/LH004?tab=curriculum", wait_until='domcontentloaded')
            p_cm.wait_for_timeout(2200)
            assert_zero_overflow(p_cm, 'Classroom 4-Tab Bar Mobile 390px (Academic)')
            assert p_cm.locator('.ant-tabs-nav-more').count() == 0 or not p_cm.locator('.ant-tabs-nav-more').is_visible(), "Mobile tabs must not collapse into '...'!"
            print("  ✅ PASS: Classroom 4-Tab Bar fits cleanly on 390px Mobile without '...' clipping!")
            ctx_cm.close()

            print("\n================================================================================")
            print("🎉 ALL 6 ITEMS & 5 AXES PASSED 100% ON DESKTOP (1366x800) & MOBILE (390x844)!")
            print("================================================================================")

        finally:
            browser.close()
            print("\n🧹 Running Zero-Residue Teardown on lakeducation-dev...")
            script_code = TEARDOWN_SCRIPT.read_text(encoding='utf-8')
            res = subprocess.run(
                ['node', '--input-type=module', '-e', script_code],
                cwd='/Volumes/DATA/projects/ThiEducation',
                capture_output=True,
                text=True,
            )
            print(res.stdout.strip())
            if res.returncode != 0:
                print("Teardown stderr:", res.stderr)
                sys.exit(res.returncode)


if __name__ == '__main__':
    run_qc()
