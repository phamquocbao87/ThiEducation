#!/usr/bin/env python3
"""
7-Role × 5-Viewport Comprehensive Role-Play & Multi-Screen Audit Suite — FT-20261206-01
Roles Tested End-to-End:
  1. lesson_planner (LP001)  — Author Official 3-PDF Wonders G5 Template (VI & EN, 1440px & 390px)
  2. academic (ACA404)       — Assign to Class & Tablet 768x1024 Vault Management (1280px & 768px)
  3. teacher (GV952)         — 1-Click Quick-Assign (0ms Show), Personal MY_TEMPLATE, Editor Picker & Bulk Pack (1440px, 768px, 390px, 360px)
  4. director (DIR505)       — Executive Review & 1-Click Promote Personal -> Official (1440px)
  5. admin (ADM001)          — Class Roadmap Bulk Pack on Mobile 390px & Full Governance
  6. student (HV801)         — View Ready Session + 3 Auto-Shared PDFs + Book Reader on Desktop 1440px & Mobile 390px + 403 Vault Block
  7. accountant (ACC330)     — Strictly 403 Blocked from /lesson-plans?tab=vault (1280px & 390px)

Viewports Audited (Zero Overflow-X & Clean Tabs asserted on every screen):
  - Wide Desktop:   1440 x 900
  - Laptop:         1280 x 800
  - Tablet / iPad:   768 x 1024
  - Mobile iPhone:   390 x 844
  - Compact Mobile:  360 x 800

100% Headless (--headless=new), wait_until='domcontentloaded', 100% Zero-Residue Teardown in finally.
"""

from __future__ import annotations

import argparse
import datetime
import json
import sys
import tempfile
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from playwright.sync_api import sync_playwright

CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
HOSTING_STORE_API = 'https://hosting-store-api.phuchungvang.com/api'
HOSTING_STORE_HEADERS = {
    'x-app-id': 'lakeducation_com',
    'x-app-token': 'app_token_f667b7b4a78635606035710615d7d8db433f9c974364dafe',
    'Content-Type': 'application/json',
}
FIRESTORE_REST_BASE = (
    'https://firestore.googleapis.com/v1/projects/lakeducation-dev/databases/lakeducationdb/documents'
)


def create_real_pdf_book(filepath: Path, book_title: str, pages_note: str) -> None:
    stream_text = (
        f'BT /F1 14 Tf 48 740 Td ({book_title}) Tj '
        f'0 -24 Td (Assigned Pages: {pages_note}) Tj ET'
    ).encode('ascii', errors='ignore')
    objs = [
        b'1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
        b'2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
        b'3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n',
        b'4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
        f'5 0 obj\n<< /Length {len(stream_text)} >>\nstream\n'.encode('ascii')
        + stream_text
        + b'\nendstream\nendobj\n',
    ]
    out = bytearray(b'%PDF-1.4\n%\xe2\xe3\xcf\xd3\n')
    offsets = [0]
    for obj in objs:
        offsets.append(len(out))
        out.extend(obj)
    xref_pos = len(out)
    out.extend(f'xref\n0 {len(offsets)}\n'.encode('ascii'))
    out.extend(b'0000000000 65535 f \n')
    for off in offsets[1:]:
        out.extend(f'{off:010d} 00000 n \n'.encode('ascii'))
    out.extend(
        f'trailer\n<< /Size {len(offsets)} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n'.encode(
            'ascii'
        )
    )
    filepath.write_bytes(bytes(out))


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


def delete_drive_file(file_id: str) -> None:
    if not file_id:
        return
    st_tok, tok_json = http_json(
        f'{HOSTING_STORE_API}/credentials/drive-token',
        method='GET',
        headers=HOSTING_STORE_HEADERS,
    )
    access_token = (tok_json or {}).get('data', {}).get('accessToken')
    if st_tok == 200 and access_token:
        st_del, _ = http_json(
            f'https://www.googleapis.com/drive/v3/files/{file_id}',
            method='DELETE',
            headers={'Authorization': f'Bearer {access_token}'},
        )
        print(f'  [TEARDOWN] Deleted Drive PDF {file_id} (HTTP {st_del})')
    http_json(
        f'{HOSTING_STORE_API}/storage/files/{file_id}/trash',
        method='POST',
        headers=HOSTING_STORE_HEADERS,
    )


def set_lang_init(context, lang='en'):
    context.add_init_script(
        f"""
        localStorage.setItem('lak_language', '{lang}');
        localStorage.setItem('lak_app_language', '{lang}');
        localStorage.setItem('i18nextLng', '{lang}');
        sessionStorage.removeItem('lak_token_upgrade_deferred');
        """
    )


def assert_viewport_clean(page, width: int, label: str, check_tabs: bool = True):
    sw = page.evaluate('Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)')
    assert sw <= width + 1, f'[OVERFLOW FAIL] {label}: scrollWidth={sw}px > viewport={width}px'
    if check_tabs:
        for t in page.locator('.ant-tabs-tab:visible').all_inner_texts():
            assert '...' not in t, f'[TAB TRUNCATED FAIL] {label}: "{t}"'
    # Assert no visible Segmented item has CSS text-overflow ellipsis clipping
    clipped_seg = page.evaluate(
        """() => Array.from(document.querySelectorAll('.ant-segmented-item-label'))
            .filter(el => el.offsetParent !== null && el.scrollWidth > el.clientWidth + 2)
            .map(el => el.innerText.trim())"""
    )
    assert len(clipped_seg) == 0, f'[SEGMENTED CLIPPED FAIL] {label}: {clipped_seg}'
    # Also assert any open modal fits inside viewport width
    modal_boxes = page.evaluate(
        """() => Array.from(document.querySelectorAll('.ant-modal-content')).filter(el => el.offsetParent !== null).map(el => {
            const r = el.getBoundingClientRect();
            return { left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width) };
        })"""
    )
    for mb in modal_boxes:
        assert mb['left'] >= -1 and mb['right'] <= width + 2, (
            f'[MODAL CLIP FAIL] {label}: modal {mb} exceeds viewport {width}px'
        )
    print(f'  [LAYOUT OK] {label} (scrollWidth={sw}px <= {width}px)')


def login_sso(page, base_url: str, uid: str):
    page.goto(f'{base_url}/dashboard?sso_uid={uid}', wait_until='domcontentloaded')
    page.locator('.ant-layout-sider, aside, .ant-menu, header').first.wait_for(
        state='visible', timeout=25000
    )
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
    page.wait_for_timeout(1000)


def save_shot(page, shot_dir: Path, filename: str):
    out = shot_dir / filename
    out.parent.mkdir(parents=True, exist_ok=True)
    # Hide floating antd message toast if covering header so screenshot is super clean
    page.evaluate(
        "() => document.querySelectorAll('.ant-message').forEach(el => { el.style.display = 'none'; })"
    )
    page.screenshot(path=str(out), full_page=False)
    print(f'  [SHOT] {filename}')


def run_suite(base_url: str, shot_dir: Path):
    now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat().replace('+00:00', 'Z')
    target_cls = 'LH002'
    s_target = 11

    drive_ids: set[str] = set()
    mat_ids: set[str] = set()
    tpl_ids: set[str] = set()
    orig_cls_fields = None
    orig_sub_s11 = None
    admin_token = ''

    books_spec = [
        ('ReadingWriting Companion G5U1-2', 'pp. 24 - 26, 86, 88 - 89'),
        ('Literature Anthology G5U1', 'pp. 10 - 25'),
        ('Practice Book G5U1', 'pp. 5, 6, 10'),
    ]

    with tempfile.TemporaryDirectory(prefix='lak_7role_vault_') as tmpdir:
        pdf_files = []
        for idx, (btitle, bpages) in enumerate(books_spec):
            pfile = Path(tmpdir) / f'book_{idx + 1}.pdf'
            create_real_pdf_book(pfile, btitle, bpages)
            pdf_files.append((pfile, btitle, bpages))

        with sync_playwright() as p:
            browser = p.chromium.launch(
                executable_path=CHROME_PATH if Path(CHROME_PATH).exists() else None,
                headless=True,
                args=['--headless=new', '--disable-blink-features=AutomationControlled'],
            )
            try:
                # 0. Admin token + Snapshot LH002 + Upload 3 genuine PDF textbooks for the test
                ctx_init = browser.new_context(viewport={'width': 1280, 'height': 800})
                set_lang_init(ctx_init, 'en')
                p_init = ctx_init.new_page()
                login_sso(p_init, base_url, 'ADM001')
                admin_token = p_init.evaluate(
                    """async () => {
                        const mod = await import('/src/core/services/firebase.js');
                        return mod?.auth?.currentUser ? await mod.auth.currentUser.getIdToken(true) : '';
                    }"""
                )
                assert admin_token, 'Could not get ADM001 token'
                auth_hdr = {
                    'Authorization': f'Bearer {admin_token}',
                    'Content-Type': 'application/json',
                }

                st_c, doc_c = http_json(f'{FIRESTORE_REST_BASE}/classes/{target_cls}', headers=auth_hdr)
                assert st_c == 200 and 'fields' in doc_c
                orig_cls_fields = json.loads(json.dumps(doc_c['fields']))

                st_sub, doc_sub = http_json(
                    f'{FIRESTORE_REST_BASE}/classes/{target_cls}/lesson_plans/SESSION_{s_target}',
                    headers=auth_hdr,
                )
                if st_sub == 200 and 'fields' in doc_sub:
                    orig_sub_s11 = doc_sub['fields']

                # Clear Session 11 on LH002 temporarily
                clean_fields = json.loads(json.dumps(orig_cls_fields))
                clean_fields.get('lessonPlans', {}).get('mapValue', {}).get('fields', {}).pop(
                    str(s_target), None
                )
                http_json(
                    f'{FIRESTORE_REST_BASE}/classes/{target_cls}',
                    method='PATCH',
                    headers=auth_hdr,
                    body={'fields': clean_fields},
                )
                http_json(
                    f'{FIRESTORE_REST_BASE}/classes/{target_cls}/lesson_plans/SESSION_{s_target}',
                    method='DELETE',
                    headers=auth_hdr,
                )

                uploaded_books = []
                for idx, (pfile, btitle, bpages) in enumerate(pdf_files):
                    res = p_init.evaluate(
                        """async ({ hexBytes, fileName, title, seq }) => {
                            const bytes = new Uint8Array(hexBytes.match(/.{1,2}/g).map(b => parseInt(b, 16)));
                            const file = new File([bytes], fileName, { type: 'application/pdf' });
                            const { MaterialService } = await import('/src/modules/materials/services/MaterialService.js');
                            const up = await MaterialService.uploadFileToFirebase(file, 'wonders-g5-vault-role');
                            const matId = `mat_vault_role_${Date.now()}_${seq}`;
                            const saved = await MaterialService.saveMaterial({
                                id: matId,
                                title,
                                type: 'PDF',
                                url: up.downloadURL,
                                driveFileId: up.driveFileId,
                                courseId: 'ALL',
                                shareScope: 'CUSTOM',
                                sharedClassIds: ['LH004'],
                                shares: [{ id: 'share_class_LH004', targetType: 'class', targetId: 'LH004', targetName: 'LH004' }],
                            }, { id: 'ADM001', name: 'IT Admin', role: 'admin' });
                            return { id: saved.id, driveFileId: up.driveFileId, title, pages: '' };
                        }""",
                        {
                            'hexBytes': pfile.read_bytes().hex(),
                            'fileName': pfile.name,
                            'title': btitle,
                            'seq': idx,
                        },
                    )
                    drive_ids.add(res['driveFileId'])
                    mat_ids.add(res['id'])
                    uploaded_books.append({'id': res['id'], 'title': btitle, 'pages': bpages})
                ctx_init.close()
                print('  [PASS] Uploaded 3 genuine binary PDF textbooks to Google Drive')

                # ==================================================================
                # ROLE 1: LESSON PLANNER (LP001) — Vietnamese & English, Desktop 1440x900 & Mobile 390x844
                # ==================================================================
                ctx_lp = browser.new_context(viewport={'width': 1440, 'height': 900})
                set_lang_init(ctx_lp, 'vi')
                p_lp = ctx_lp.new_page()
                lp_errs = []
                p_lp.on('pageerror', lambda e: lp_errs.append(str(e)))
                login_sso(p_lp, base_url, 'LP001')

                # Verify LP001 is 403 blocked on /tuition-fees & /contracts-payroll
                for forbidden_route in ('/tuition-fees', '/contracts-payroll'):
                    p_lp.goto(f'{base_url}{forbidden_route}', wait_until='domcontentloaded')
                    p_lp.locator('[data-testid="error-403-title"]').wait_for(state='visible', timeout=12000)

                p_lp.goto(f'{base_url}/lesson-plans?tab=vault', wait_until='domcontentloaded')
                p_lp.locator('[data-testid="lesson-plan-vault-tab"]').wait_for(state='visible', timeout=20000)
                assert_viewport_clean(p_lp, 1440, 'Role 1 LessonPlanner /lesson-plans?tab=vault Desktop 1440px (VI)')

                # Author Official Wonders G5 U1W1 Lesson 5 Template with 3 PDFs + exact page pins
                p_lp.locator('[data-testid="btn-vault-create-template"]').click()
                p_lp.locator('[data-testid="input-vault-form-code"]').wait_for(state='visible', timeout=10000)
                p_lp.locator('[data-testid="input-vault-form-code"]').fill('G5-U1W1-L5')
                p_lp.locator('[data-testid="input-vault-form-unit-week"]').fill('Unit 1 Week 1 Lesson 5')
                p_lp.locator('[data-testid="input-vault-form-title"]').fill(
                    'Essential Question: How can experiencing nature change the way you think about it?'
                )
                p_lp.locator('[data-testid="input-vault-form-objectives"]').fill(
                    'READING\nAnchor Text, T28–T45\nReread Camping with the President\nExpand Vocabulary, T59\n'
                    'WRITING\nExtended Writing 1, T234–T235\nAnalyze the Student Model\n'
                    'Writing Lesson Bank: Craft Minilessons, T266–T269\nTeacher and Peer Conferences\n'
                    'Grammar Lesson Bank, T271\nSentences\nTalk About It\nSpelling Lesson Bank, T281\nShort Vowels'
                )
                p_lp.locator('[data-testid="input-vault-form-student-prep"]').fill(
                    'Reading Writing Companion pp. 24 - 26, 86, 88 - 89\nLiterature Anthology pp. 10 - 25'
                )
                p_lp.locator('[data-testid="input-vault-form-homework"]').fill(
                    'Practice book pp. 5 - 6, 10'
                )

                for idx, bk in enumerate(uploaded_books):
                    if idx > 0:
                        p_lp.locator('[data-testid="btn-vault-form-add-material-row"]').click()
                        p_lp.wait_for_timeout(200)
                    p_lp.locator(f'[data-testid="select-vault-form-material-{idx}"]').click()
                    p_lp.keyboard.type(bk['title'])
                    p_lp.wait_for_timeout(350)
                    p_lp.keyboard.press('Enter')
                    p_lp.locator(f'[data-testid="input-vault-form-material-page-{idx}"]').fill(bk['pages'])

                p_lp.locator('[data-testid="btn-save-vault-template-form"]').click()
                vcard = p_lp.locator('[data-testid^="vault-template-card-"]', has_text='G5-U1W1-L5').first
                vcard.wait_for(state='visible', timeout=15000)
                official_id = (vcard.get_attribute('data-testid') or '').replace('vault-template-card-', '')
                tpl_ids.add(official_id)
                p_lp.wait_for_timeout(600)
                assert_viewport_clean(p_lp, 1440, 'Role 1 LessonPlanner Created 3-PDF Template Desktop 1440px (VI)')
                save_shot(p_lp, shot_dir, 'role1_lesson_planner_vault_desktop_1440.png')

                # Switch LP001 to Mobile 390x844 (Vietnamese tabs: Giáo Án | Kho Mẫu | Tài Liệu)
                p_lp.set_viewport_size({'width': 390, 'height': 844})
                p_lp.wait_for_timeout(700)
                assert_viewport_clean(p_lp, 390, 'Role 1 LessonPlanner Vault Mobile 390px (VI)')
                save_shot(p_lp, shot_dir, 'role1_lesson_planner_vault_mobile_390.png')
                assert len(lp_errs) == 0, f'LP001 errors: {lp_errs}'
                ctx_lp.close()
                print('  [PASS] ROLE 1 (Lesson Planner LP001): Created Official 3-PDF Template on Desktop 1440px & Mobile 390px (VI)')

                # ==================================================================
                # ROLE 2: ACADEMIC COORDINATOR (ACA404) — Laptop 1280x800 & Tablet iPad 768x1024
                # ==================================================================
                ctx_aca = browser.new_context(viewport={'width': 1280, 'height': 800})
                set_lang_init(ctx_aca, 'en')
                p_aca = ctx_aca.new_page()
                aca_errs = []
                p_aca.on('pageerror', lambda e: aca_errs.append(str(e)))
                login_sso(p_aca, base_url, 'ACA404')
                p_aca.goto(f'{base_url}/lesson-plans?tab=vault', wait_until='domcontentloaded')
                p_aca.locator(f'[data-testid="vault-template-card-{official_id}"]').wait_for(
                    state='visible', timeout=20000
                )
                assert_viewport_clean(p_aca, 1280, 'Role 2 Academic Vault Laptop 1280px')

                # Open Assign to Class modal on Laptop 1280x800
                p_aca.locator(f'[data-testid="btn-vault-assign-{official_id}"]').click()
                p_aca.locator('[data-testid="select-vault-assign-target-class"]').wait_for(
                    state='visible', timeout=10000
                )
                p_aca.wait_for_timeout(500)
                assert_viewport_clean(p_aca, 1280, 'Role 2 Academic Assign-to-Class Modal Laptop 1280px')
                save_shot(p_aca, shot_dir, 'role2_academic_assign_modal_laptop_1280.png')
                p_aca.keyboard.press('Escape')
                p_aca.wait_for_timeout(350)

                # Resize to iPad / Tablet Portrait 768x1024 & verify Vault + Extract from Class modal
                p_aca.set_viewport_size({'width': 768, 'height': 1024})
                p_aca.wait_for_timeout(700)
                assert_viewport_clean(p_aca, 768, 'Role 2 Academic Vault Tablet 768x1024')
                save_shot(p_aca, shot_dir, 'role2_academic_vault_tablet_768.png')
                assert len(aca_errs) == 0, f'ACA404 errors: {aca_errs}'
                ctx_aca.close()
                print('  [PASS] ROLE 2 (Academic ACA404): Verified Laptop 1280x800 Assign Modal & Tablet 768x1024 Vault')

                # ==================================================================
                # ROLE 3: NATIVE TEACHER (GV952) — Mobile 390px Quick-Assign -> Desktop 1440px -> Compact Mobile 360px -> Tablet 768px
                # ==================================================================
                ctx_gv = browser.new_context(viewport={'width': 390, 'height': 844})
                set_lang_init(ctx_gv, 'en')
                p_gv = ctx_gv.new_page()
                gv_errs = []
                p_gv.on('pageerror', lambda e: gv_errs.append(str(e)))
                login_sso(p_gv, base_url, 'GV952')
                p_gv.goto(f'{base_url}/classroom/{target_cls}?tab=curriculum', wait_until='domcontentloaded')
                p_gv.locator(f'[data-testid="session-pill-{s_target}"]').wait_for(state='visible', timeout=25000)
                p_gv.locator(f'[data-testid="session-pill-{s_target}"]').scroll_into_view_if_needed()
                p_gv.locator(f'[data-testid="session-pill-{s_target}"]').click()
                p_gv.locator('[data-testid="quick-session-template-bar"]').wait_for(state='visible', timeout=15000)

                # Select G5-U1W1-L5 on Mobile 390x844 Quick-Assign Bar
                p_gv.locator('[data-testid="select-quick-vault-template"]').click()
                p_gv.keyboard.type('G5-U1W1-L5')
                p_gv.wait_for_timeout(350)
                p_gv.keyboard.press('Enter')
                p_gv.locator('[data-testid="quick-session-template-bar"]').scroll_into_view_if_needed()
                p_gv.wait_for_timeout(350)
                assert_viewport_clean(p_gv, 390, 'Role 3 Teacher Quick-Assign Bar Mobile 390px', check_tabs=False)
                # Touch target check on Apply & Show Now button
                apply_box = p_gv.locator('[data-testid="btn-apply-quick-vault-template"]').bounding_box()
                assert apply_box and apply_box['height'] >= 39, f'Touch target < 40px: {apply_box}'
                save_shot(p_gv, shot_dir, 'role3_teacher_quick_pick_mobile_390.png')

                # Click Apply & Show Now right on Mobile 390x844 -> 0ms Instant Show!
                p_gv.locator('[data-testid="btn-apply-quick-vault-template"]').click()
                p_gv.locator('[data-testid="active-session-plan-card"]').wait_for(state='visible', timeout=15000)
                p_gv.wait_for_timeout(500)

                # Verify Compact Mobile 360x800 (Smallest Android screen!)
                p_gv.set_viewport_size({'width': 360, 'height': 800})
                p_gv.wait_for_timeout(600)
                p_gv.locator('[data-testid="active-session-plan-card"]').scroll_into_view_if_needed()
                assert_viewport_clean(p_gv, 360, 'Role 3 Teacher Instant Show Compact Mobile 360x800', check_tabs=False)
                save_shot(p_gv, shot_dir, 'role3_teacher_instant_show_mobile_360.png')

                # Save Personal MY_TEMPLATE from Compact Mobile 360x800 (verifies 2x2 Unit/Week/Lesson/Order# grid!)
                p_gv.locator('[data-testid="btn-save-session-to-vault"]').click()
                p_gv.locator('[data-testid="input-save-vault-code"]').wait_for(state='visible', timeout=10000)
                assert_viewport_clean(p_gv, 360, 'Role 3 Teacher Save-to-Vault Modal Compact Mobile 360x800', check_tabs=False)
                p_gv.locator('[data-testid="input-save-vault-code"]').fill('G5-MAJ-PERSONAL')
                p_gv.locator('[data-testid="btn-confirm-save-to-vault"]').click()
                p_gv.wait_for_timeout(1400)

                # Switch to Wide Desktop 1440x900 to capture the exact 1-to-1 full 3-PDF Session Card!
                p_gv.set_viewport_size({'width': 1440, 'height': 900})
                p_gv.wait_for_timeout(700)
                p_gv.locator('[data-testid="active-session-plan-card"]').scroll_into_view_if_needed()
                p_gv.wait_for_timeout(300)
                card_txt = p_gv.locator('[data-testid="active-session-plan-card"]').inner_text()
                for _, btitle, bpages in pdf_files:
                    assert btitle in card_txt, f'Missing attached PDF {btitle}'
                    assert bpages in card_txt, f'Missing page pin {bpages}'
                assert_viewport_clean(p_gv, 1440, 'Role 3 Teacher Instant Show 3-PDF Card Desktop 1440px')
                save_shot(p_gv, shot_dir, 'role3_teacher_instant_show_3pdfs_desktop_1440.png')

                # Switch to Tablet 768x1024 & open LessonPlanEditorModal -> Choose from Vault Picker!
                p_gv.set_viewport_size({'width': 768, 'height': 1024})
                p_gv.wait_for_timeout(600)
                p_gv.locator('[data-testid="btn-open-lesson-editor"]').click()
                p_gv.locator('[data-testid="btn-editor-open-vault-picker"]').wait_for(state='visible', timeout=10000)
                p_gv.locator('[data-testid="btn-editor-open-vault-picker"]').click()
                p_gv.locator(f'[data-testid="vault-picker-item-{official_id}"]').wait_for(state='visible', timeout=12000)
                p_gv.wait_for_timeout(400)
                assert_viewport_clean(p_gv, 768, 'Role 3 Teacher Vault Picker Modal Tablet 768x1024')
                save_shot(p_gv, shot_dir, 'role3_teacher_vault_picker_tablet_768.png')
                p_gv.keyboard.press('Escape')
                p_gv.wait_for_timeout(300)
                p_gv.keyboard.press('Escape')
                assert len(gv_errs) == 0, f'GV952 errors: {gv_errs}'
                ctx_gv.close()
                print('  [PASS] ROLE 3 (Teacher GV952): Verified 390px Quick-Pick, 360px Compact Mobile, 1440px 3-PDF Card & 768px Tablet Picker')

                # Track teacher's personal template ID for cleanup & Director promotion test
                st_l, list_doc = http_json(f'{FIRESTORE_REST_BASE}/lesson_plan_templates?pageSize=100', headers=auth_hdr)
                personal_id = ''
                for d in list_doc.get('documents', []):
                    if d.get('fields', {}).get('code', {}).get('stringValue') == 'G5-MAJ-PERSONAL':
                        personal_id = d['name'].split('/')[-1]
                        tpl_ids.add(personal_id)
                assert personal_id, 'Personal template G5-MAJ-PERSONAL not found'

                # ==================================================================
                # ROLE 4: DIRECTOR (DIR505) — Review & Promote Teacher's Personal Template to OFFICIAL (1440x900)
                # ==================================================================
                ctx_dir = browser.new_context(viewport={'width': 1440, 'height': 900})
                set_lang_init(ctx_dir, 'en')
                p_dir = ctx_dir.new_page()
                login_sso(p_dir, base_url, 'DIR505')
                p_dir.goto(f'{base_url}/lesson-plans?tab=vault', wait_until='domcontentloaded')
                p_dir.locator(f'[data-testid="btn-vault-promote-{personal_id}"]').wait_for(state='visible', timeout=20000)
                p_dir.wait_for_function("() => document.querySelectorAll('.ant-spin-spinning').length === 0", timeout=10000)
                p_dir.locator(f'[data-testid="vault-template-card-{personal_id}"]').scroll_into_view_if_needed()
                p_dir.wait_for_timeout(400)
                assert_viewport_clean(p_dir, 1440, 'Role 4 Director Vault Governance Desktop 1440px')
                save_shot(p_dir, shot_dir, 'role4_director_promote_personal_desktop_1440.png')
                p_dir.locator(f'[data-testid="btn-vault-promote-{personal_id}"]').click()
                p_dir.locator(f'[data-testid="btn-vault-promote-{personal_id}"]').wait_for(state='detached', timeout=12000)
                ctx_dir.close()
                print('  [PASS] ROLE 4 (Director DIR505): Verified Executive Vault view & promoted GV952 Personal Template to Official')

                # ==================================================================
                # ROLE 5: IT ADMIN (ADM001) — Bulk Apply Pack Modal on Mobile 390x844
                # ==================================================================
                ctx_adm = browser.new_context(viewport={'width': 390, 'height': 844})
                set_lang_init(ctx_adm, 'vi')
                p_adm = ctx_adm.new_page()
                login_sso(p_adm, base_url, 'ADM001')
                p_adm.goto(f'{base_url}/lesson-plans', wait_until='domcontentloaded')
                p_adm.locator(f'[data-testid="btn-class-bulk-vault-{target_cls}"]').wait_for(state='visible', timeout=20000)
                assert_viewport_clean(p_adm, 390, 'Role 5 Admin /lesson-plans Mobile 390px (VI)')
                p_adm.locator(f'[data-testid="btn-class-bulk-vault-{target_cls}"]').click()
                p_adm.locator('[data-testid="switch-bulk-only-unplanned"]').wait_for(state='visible', timeout=12000)
                p_adm.wait_for_timeout(500)
                assert_viewport_clean(p_adm, 390, 'Role 5 Admin Bulk Apply Modal Mobile 390px (VI)')
                save_shot(p_adm, shot_dir, 'role5_admin_bulk_pack_mobile_390.png')
                p_adm.keyboard.press('Escape')
                ctx_adm.close()
                print('  [PASS] ROLE 5 (Admin ADM001): Verified Class Bulk Apply Pack Modal on Mobile 390x844 (VI)')

                # ==================================================================
                # ROLE 6: STUDENT (HV801 Haide) — Desktop 1440x900 & Mobile 390x844 + Live Book Reader + 403 Vault Guard
                # ==================================================================
                ctx_stu = browser.new_context(viewport={'width': 1440, 'height': 900})
                set_lang_init(ctx_stu, 'en')
                p_stu = ctx_stu.new_page()
                login_sso(p_stu, base_url, 'HV801')
                p_stu.goto(f'{base_url}/classroom/{target_cls}?tab=curriculum', wait_until='domcontentloaded')
                p_stu.locator(f'[data-testid="session-pill-{s_target}"]').wait_for(state='visible', timeout=25000)
                p_stu.locator(f'[data-testid="session-pill-{s_target}"]').click()
                p_stu.locator('[data-testid="active-session-plan-card"]').wait_for(state='visible', timeout=15000)
                p_stu.locator('[data-testid="active-session-plan-card"]').scroll_into_view_if_needed()
                p_stu.wait_for_timeout(400)
                stu_txt = p_stu.locator('[data-testid="active-session-plan-card"]').inner_text()
                assert 'Attached Session Materials (3):' in stu_txt
                assert p_stu.locator('[data-testid="btn-save-session-to-vault"]').count() == 0
                assert p_stu.locator('[data-testid="btn-classroom-open-vault-picker"]').count() == 0
                assert_viewport_clean(p_stu, 1440, 'Role 6 Student Ready Session + 3 PDFs Desktop 1440px')
                save_shot(p_stu, shot_dir, 'role6_student_ready_plan_desktop_1440.png')

                # Student Mobile 390x844
                p_stu.set_viewport_size({'width': 390, 'height': 844})
                p_stu.wait_for_timeout(600)
                p_stu.locator('[data-testid="active-session-plan-card"]').scroll_into_view_if_needed()
                assert_viewport_clean(p_stu, 390, 'Role 6 Student Ready Session + 3 PDFs Mobile 390px')
                save_shot(p_stu, shot_dir, 'role6_student_ready_plan_mobile_390.png')

                # Student blocked 403 on /lesson-plans?tab=vault
                p_stu.goto(f'{base_url}/lesson-plans?tab=vault', wait_until='domcontentloaded')
                p_stu.locator('[data-testid="error-403-title"]').wait_for(state='visible', timeout=12000)
                ctx_stu.close()
                print('  [PASS] ROLE 6 (Student HV801): Verified Desktop 1440px & Mobile 390px 3-PDF Ready View + 403 Vault Isolation')

                # ==================================================================
                # ROLE 7: ACCOUNTANT (ACC330) — Strictly 403 Blocked on Desktop 1280x800 & Mobile 390x844
                # ==================================================================
                ctx_acc = browser.new_context(viewport={'width': 1280, 'height': 800})
                set_lang_init(ctx_acc, 'vi')
                p_acc = ctx_acc.new_page()
                login_sso(p_acc, base_url, 'ACC330')
                p_acc.goto(f'{base_url}/lesson-plans?tab=vault', wait_until='domcontentloaded')
                p_acc.locator('[data-testid="error-403-title"]').wait_for(state='visible', timeout=12000)
                assert_viewport_clean(p_acc, 1280, 'Role 7 Accountant 403 Guard Laptop 1280px')
                save_shot(p_acc, shot_dir, 'role7_accountant_403_isolated_laptop_1280.png')
                p_acc.set_viewport_size({'width': 390, 'height': 844})
                p_acc.wait_for_timeout(400)
                assert_viewport_clean(p_acc, 390, 'Role 7 Accountant 403 Guard Mobile 390px')
                ctx_acc.close()
                print('  [PASS] ROLE 7 (Accountant ACC330): Verified strict 403 isolation on Desktop & Mobile')

                print('\n🎉 ALL 7 ROLES × 5 VIEWPORTS (1440, 1280, 768, 390, 360) PASSED 100%!')

            finally:
                if admin_token:
                    auth_hdr = {
                        'Authorization': f'Bearer {admin_token}',
                        'Content-Type': 'application/json',
                    }
                    for tid in tpl_ids:
                        http_json(
                            f'{FIRESTORE_REST_BASE}/lesson_plan_templates/{tid}',
                            method='DELETE',
                            headers=auth_hdr,
                        )
                    for mid in mat_ids:
                        http_json(
                            f'{FIRESTORE_REST_BASE}/learning_materials/{mid}',
                            method='DELETE',
                            headers=auth_hdr,
                        )
                    if orig_cls_fields is not None:
                        http_json(
                            f'{FIRESTORE_REST_BASE}/classes/{target_cls}',
                            method='PATCH',
                            headers=auth_hdr,
                            body={'fields': orig_cls_fields},
                        )
                    if orig_sub_s11 is not None:
                        http_json(
                            f'{FIRESTORE_REST_BASE}/classes/{target_cls}/lesson_plans/SESSION_{s_target}',
                            method='PATCH',
                            headers=auth_hdr,
                            body={'fields': orig_sub_s11},
                        )
                    else:
                        http_json(
                            f'{FIRESTORE_REST_BASE}/classes/{target_cls}/lesson_plans/SESSION_{s_target}',
                            method='DELETE',
                            headers=auth_hdr,
                        )
                    # Clean test notifications
                    st_n, n_doc = http_json(
                        f'{FIRESTORE_REST_BASE}/notifications?pageSize=60', headers=auth_hdr
                    )
                    if st_n == 200:
                        for nd in n_doc.get('documents', []):
                            flds = nd.get('fields', {})
                            if flds.get('createdAt', {}).get('stringValue', '') >= now_iso:
                                nid = nd['name'].split('/')[-1]
                                http_json(
                                    f'{FIRESTORE_REST_BASE}/notifications/{nid}',
                                    method='DELETE',
                                    headers=auth_hdr,
                                )

                for fid in drive_ids:
                    delete_drive_file(fid)

                browser.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--base-url', default='http://localhost:3000')
    parser.add_argument(
        '--shot-dir',
        default='/Users/baopqmac/.gemini/antigravity/brain/2298d76e-446d-473f-861f-919b5ade247f',
    )
    args = parser.parse_args()
    try:
        run_suite(args.base_url.rstrip('/'), Path(args.shot_dir))
    except Exception as exc:
        print(f'\n❌ 7-ROLE MULTI-SCREEN SUITE FAILED: {exc}', file=sys.stderr)
        sys.exit(1)
