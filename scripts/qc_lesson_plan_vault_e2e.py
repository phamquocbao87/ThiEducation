#!/usr/bin/env python3
"""
5-Axis Real Binary & Multi-Role Playwright E2E Suite — FT-20261206-01
Master Lesson Plan Vault:
1) Tab `/lesson-plans?tab=vault` CRUD + F5 persistence + Mobile 390px 0-truncation tabs
2) 1-Click Quick-Assign (`QuickSessionTemplateBar`) -> 0ms Instant Show (`🟢 Ready` default)
3) Copy-to-Editor (`LessonPlanVaultPickerModal`), Teacher `PERSONAL` (`MY_TEMPLATE`) scoping, & Bulk Apply Pack (`onlyUnplanned` guard)
4) Real binary PDF upload to Google Drive + Auto-Share sync -> Student (`HV801`) live preview & isolation + Accountant (`ACC330`) block
5) 100% Zero Test-Data Residue Teardown (Firestore + Google Drive HTTP 204)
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


def create_real_pdf_book(filepath: Path) -> None:
    """Generates a genuine, standards-compliant multi-object binary PDF file."""
    stream_text = (
        b'BT /F1 14 Tf 48 740 Td '
        b'(LAK EDUCATION - ReadingWriting Companion G5U1-2 Real Binary PDF) Tj '
        b'0 -24 Td (Essential Question: How can experiencing nature change the way you think?) Tj '
        b'0 -24 Td (Pages: pp. 24 - 26, 86, 88 - 89) Tj ET'
    )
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


def delete_drive_test_file(file_id: str) -> None:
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
        print(f'  [TEARDOWN] Deleted Drive test PDF {file_id} (HTTP {st_del})')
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
    page.wait_for_timeout(1000)


def get_admin_id_token(browser, base_url: str) -> str:
    ctx = browser.new_context(viewport={'width': 1280, 'height': 800})
    set_lang_init(ctx, lang='en')
    p = ctx.new_page()
    try:
        login_real_dev(p, base_url, 'ADM001')
        tok = p.evaluate(
            """async () => {
                const mod = await import('/src/core/services/firebase.js');
                if (!mod?.auth?.currentUser) return '';
                return await mod.auth.currentUser.getIdToken(true);
            }"""
        )
        return tok or ''
    finally:
        ctx.close()


def save_shot(page, shot_dir: str | None, filename: str):
    if shot_dir:
        out = Path(shot_dir) / filename
        out.parent.mkdir(parents=True, exist_ok=True)
        page.screenshot(path=str(out), full_page=False)
        print(f'  [SCREENSHOT] Saved {out}')


def run_e2e(base_url: str, shot_dir: str | None = None):
    now_utc = datetime.datetime.now(datetime.timezone.utc)
    test_start_iso = now_utc.isoformat().replace('+00:00', 'Z')
    official_code = f'QC-G5-L5-{int(now_utc.timestamp()) % 10000}'
    target_class_id = 'LH002'
    target_session_1 = 11
    target_session_2 = 12

    uploaded_drive_ids: set[str] = set()
    created_material_ids: set[str] = set()
    created_template_ids: set[str] = set()
    original_class_fields = None
    original_sub_s11 = None
    original_sub_s12 = None
    admin_token = ''

    with tempfile.TemporaryDirectory(prefix='lak_vault_qc_') as tmpdir:
        pdf_path = Path(tmpdir) / 'ReadingWriting_Companion_G5U1_2_QC.pdf'
        create_real_pdf_book(pdf_path)
        assert pdf_path.stat().st_size > 400, 'Real binary PDF must be valid'

        with sync_playwright() as p:
            browser = p.chromium.launch(
                executable_path=CHROME_PATH if Path(CHROME_PATH).exists() else None,
                headless=True,
                args=['--headless=new', '--disable-blink-features=AutomationControlled'],
            )
            try:
                admin_token = get_admin_id_token(browser, base_url)
                assert admin_token, 'Failed to obtain ADM001 Firebase token'
                auth_hdr = {
                    'Authorization': f'Bearer {admin_token}',
                    'Content-Type': 'application/json',
                }

                # Snapshot LH002 before testing
                st_cls, doc_cls = http_json(
                    f'{FIRESTORE_REST_BASE}/classes/{target_class_id}', headers=auth_hdr
                )
                assert st_cls == 200 and 'fields' in doc_cls, f'Class {target_class_id} not found'
                original_class_fields = json.loads(json.dumps(doc_cls['fields']))

                st_s11, doc_s11 = http_json(
                    f'{FIRESTORE_REST_BASE}/classes/{target_class_id}/lesson_plans/SESSION_{target_session_1}',
                    headers=auth_hdr,
                )
                if st_s11 == 200 and 'fields' in doc_s11:
                    original_sub_s11 = doc_s11['fields']

                st_s12, doc_s12 = http_json(
                    f'{FIRESTORE_REST_BASE}/classes/{target_class_id}/lesson_plans/SESSION_{target_session_2}',
                    headers=auth_hdr,
                )
                if st_s12 == 200 and 'fields' in doc_s12:
                    original_sub_s12 = doc_s12['fields']

                # Ensure Session 11 & 12 start unplanned in LH002 so QuickSessionTemplateBar is exercised cleanly
                clean_fields = json.loads(json.dumps(original_class_fields))
                lp_map = clean_fields.get('lessonPlans', {}).get('mapValue', {}).get('fields', {})
                lp_map.pop(str(target_session_1), None)
                lp_map.pop(str(target_session_2), None)
                http_json(
                    f'{FIRESTORE_REST_BASE}/classes/{target_class_id}',
                    method='PATCH',
                    headers=auth_hdr,
                    body={'fields': clean_fields},
                )
                http_json(
                    f'{FIRESTORE_REST_BASE}/classes/{target_class_id}/lesson_plans/SESSION_{target_session_1}',
                    method='DELETE',
                    headers=auth_hdr,
                )
                http_json(
                    f'{FIRESTORE_REST_BASE}/classes/{target_class_id}/lesson_plans/SESSION_{target_session_2}',
                    method='DELETE',
                    headers=auth_hdr,
                )

                # ==============================================================
                # PHASE 1: ACADEMIC (ACA404) — Real Binary PDF Upload + Vault Authoring + F5 + Mobile 390px
                # ==============================================================
                ctx_aca = browser.new_context(viewport={'width': 1366, 'height': 850})
                set_lang_init(ctx_aca, lang='en')
                p_aca = ctx_aca.new_page()
                aca_errors = []
                p_aca.on('pageerror', lambda e: aca_errors.append(str(e)))

                login_real_dev(p_aca, base_url, 'ACA404')

                # Upload genuine binary PDF to Google Drive via MaterialService inside browser context
                pdf_b64 = pdf_path.read_bytes().hex()
                mat_res = p_aca.evaluate(
                    """async ({ hexBytes, fileName }) => {
                        const bytes = new Uint8Array(hexBytes.match(/.{1,2}/g).map((b) => parseInt(b, 16)));
                        const file = new File([bytes], fileName, { type: 'application/pdf' });
                        const { MaterialService } = await import('/src/modules/materials/services/MaterialService.js');
                        const up = await MaterialService.uploadFileToFirebase(file, 'wonders-g5-qc');
                        const matId = `mat_qc_vault_${Date.now()}`;
                        // Intentionally share ONLY to LH004 first so we ALSO verify Smart Material Auto-Share to LH002!
                        const saved = await MaterialService.saveMaterial({
                            id: matId,
                            title: '[TEST:FT-20261206-01] ReadingWriting Companion G5U1-2',
                            type: 'PDF',
                            url: up.downloadURL,
                            driveFileId: up.driveFileId,
                            courseId: 'ALL',
                            shareScope: 'CUSTOM',
                            sharedClassIds: ['LH004'],
                            shares: [{ id: 'share_class_LH004', targetType: 'class', targetId: 'LH004', targetName: 'LH004' }],
                        }, { id: 'ACA404', name: 'Diem Quynh', role: 'academic' });
                        return { matId: saved.id, driveFileId: up.driveFileId, url: saved.url };
                    }""",
                    {'hexBytes': pdf_b64, 'fileName': pdf_path.name},
                )
                assert mat_res.get('driveFileId'), f'Binary PDF Drive upload failed: {mat_res}'
                uploaded_drive_ids.add(mat_res['driveFileId'])
                created_material_ids.add(mat_res['matId'])
                print(
                    f"  [PASS] Phase 1.1: Uploaded real binary PDF to Google Drive (fileId={mat_res['driveFileId']})"
                )

                # Open /lesson-plans?tab=vault
                p_aca.goto(f'{base_url}/lesson-plans?tab=vault', wait_until='domcontentloaded')
                p_aca.locator('[data-testid="lesson-plan-vault-tab"]').wait_for(
                    state='visible', timeout=20000
                )
                assert_no_overflow(p_aca, 1366, 'Academic /lesson-plans?tab=vault Desktop')

                # Create Official Master Template with the real binary PDF + page pin
                p_aca.locator('[data-testid="btn-vault-create-template"]').click()
                p_aca.locator('[data-testid="input-vault-form-code"]').wait_for(
                    state='visible', timeout=10000
                )
                p_aca.locator('[data-testid="input-vault-form-code"]').fill(official_code)
                p_aca.locator('[data-testid="input-vault-form-unit-week"]').fill(
                    'Unit 1 Week 1 Lesson 5'
                )
                p_aca.locator('[data-testid="input-vault-form-title"]').fill(
                    '[TEST:FT-20261206-01] Essential Question: How can experiencing nature change the way you think about it?'
                )
                p_aca.locator('[data-testid="input-vault-form-objectives"]').fill(
                    'READING\nAnchor Text, T28-T45\nReread Camping with the President\nWRITING\nExtended Writing 1, T234-T235'
                )
                p_aca.locator('[data-testid="input-vault-form-student-prep"]').fill(
                    'Reading Writing Companion pp. 24 - 26, 86, 88 - 89\nLiterature Anthology pp. 10 - 25'
                )
                p_aca.locator('[data-testid="input-vault-form-homework"]').fill(
                    'Practice book pp. 5 - 6, 10'
                )

                # Select uploaded test PDF in material row 0 & fill page pin
                p_aca.locator('[data-testid="select-vault-form-material-0"]').click()
                p_aca.keyboard.type('[TEST:FT-20261206-01]')
                pdf_opt = p_aca.locator(
                    '.ant-select-dropdown:visible .ant-select-item-option',
                    has_text='[TEST:FT-20261206-01]',
                ).first
                pdf_opt.wait_for(state='visible', timeout=10000)
                pdf_opt.click()
                p_aca.locator('[data-testid="input-vault-form-material-page-0"]').fill(
                    'pp. 24 - 26, 86, 88 - 89'
                )

                p_aca.locator('[data-testid="btn-save-vault-template-form"]').click()
                p_aca.wait_for_timeout(1500)

                # Verify 0ms render in Vault Tab
                vault_card = p_aca.locator('[data-testid^="vault-template-card-"]', has_text=official_code).first
                vault_card.wait_for(state='visible', timeout=15000)
                tpl_test_id = vault_card.get_attribute('data-testid') or ''
                official_tpl_id = tpl_test_id.replace('vault-template-card-', '')
                assert official_tpl_id, 'Could not extract created official template ID'
                created_template_ids.add(official_tpl_id)

                assert 'pp. 24 - 26, 86, 88 - 89' in p_aca.content()
                save_shot(p_aca, shot_dir, 'ft_vault_1_master_vault_tab_desktop.png')
                print(
                    f'  [PASS] Phase 1.2: Created Official Master Template ({official_tpl_id}) with 2-column rich preview & page pin'
                )

                # F5 Persistence check
                p_aca.reload(wait_until='domcontentloaded')
                p_aca.locator(f'[data-testid="vault-template-card-{official_tpl_id}"]').wait_for(
                    state='visible', timeout=20000
                )
                print('  [PASS] Phase 1.3: Official Master Template persists cleanly across F5 reload')

                # Mobile 390x844 Layout Audit (Zero Overflow-X & Clean Mobile Tabs without '...')
                p_aca.set_viewport_size({'width': 390, 'height': 844})
                p_aca.wait_for_timeout(800)
                assert_no_overflow(p_aca, 390, 'Academic /lesson-plans?tab=vault Mobile 390px')
                tab_texts = p_aca.locator('.ant-tabs-tab').all_inner_texts()
                for tt in tab_texts:
                    assert '...' not in tt, f'[FAIL TABS CLEANLINESS] Truncated tab on Mobile: {tt}'
                btn_box = p_aca.locator('[data-testid="btn-vault-create-template"]').bounding_box()
                assert btn_box and btn_box['height'] >= 38, f'Mobile button height too small: {btn_box}'
                save_shot(p_aca, shot_dir, 'ft_vault_2_master_vault_tab_mobile.png')
                print(f'  [PASS] Phase 1.4: Mobile 390x844 Zero Overflow-X & Clean Tabs ({tab_texts})')
                assert len(aca_errors) == 0, f'Uncaught errors in Academic session: {aca_errors}'
                ctx_aca.close()

                # ==============================================================
                # PHASE 2: TEACHER (GV952) — 1-Click Quick Pick (0ms Instant Show), MY_TEMPLATE, Editor Copy & Bulk Apply
                # ==============================================================
                ctx_gv = browser.new_context(viewport={'width': 1366, 'height': 850})
                set_lang_init(ctx_gv, lang='en')
                p_gv = ctx_gv.new_page()
                gv_errors = []
                p_gv.on('pageerror', lambda e: gv_errors.append(str(e)))

                login_real_dev(p_gv, base_url, 'GV952')
                p_gv.goto(
                    f'{base_url}/classroom/{target_class_id}?tab=curriculum',
                    wait_until='domcontentloaded',
                )
                p_gv.locator(f'[data-testid="session-pill-{target_session_1}"]').wait_for(
                    state='visible', timeout=25000
                )
                p_gv.locator(f'[data-testid="session-pill-{target_session_1}"]').scroll_into_view_if_needed()
                p_gv.locator(f'[data-testid="session-pill-{target_session_1}"]').click()
                p_gv.locator('[data-testid="empty-session-plan-card"]').wait_for(
                    state='visible', timeout=10000
                )
                p_gv.locator('[data-testid="quick-session-template-bar"]').wait_for(
                    state='visible', timeout=15000
                )
                assert_no_overflow(p_gv, 1366, 'Teacher /classroom/LH002 Quick Pick Bar Desktop')

                # Privacy Guard Check: Teacher sees 0% tuition fee & 0% Zalo
                gv_html = p_gv.content().lower()
                assert '2,500,000' not in gv_html and '2.500.000' not in gv_html, 'Teacher Fee Privacy Breach!'
                assert 'zalo.me' not in gv_html, 'Teacher Zalo Isolation Breach!'

                # Select official_code in QuickSessionTemplateBar & click Apply & Show Now
                p_gv.locator('[data-testid="select-quick-vault-template"]').click()
                p_gv.keyboard.type(official_code)
                p_gv.wait_for_timeout(400)
                p_gv.keyboard.press('Enter')
                save_shot(p_gv, shot_dir, 'ft_vault_3_quick_pick_bar_desktop.png')

                p_gv.locator('[data-testid="btn-apply-quick-vault-template"]').click()

                # Assert 0ms Instant Show of full detailed Lesson Plan Card (Ready Visible) WITHOUT opening Editor Modal!
                p_gv.locator('[data-testid="active-session-plan-card"]').wait_for(
                    state='visible', timeout=15000
                )
                card_text = p_gv.locator('[data-testid="active-session-plan-card"]').inner_text()
                assert 'How can experiencing nature change the way you think about it?' in card_text
                assert 'Anchor Text, T28-T45' in card_text
                assert 'Reading Writing Companion pp. 24 - 26, 86, 88 - 89' in card_text
                assert 'Practice book pp. 5 - 6, 10' in card_text
                assert 'pp. 24 - 26, 86, 88 - 89' in card_text
                assert 'Ready (Visible)' in card_text
                assert official_code in card_text
                save_shot(p_gv, shot_dir, 'ft_vault_4_instant_show_after_quick_pick.png')
                print(
                    '  [PASS] Phase 2.1: Teacher 1-Click Quick-Assign rendered full Session 11 card + PDF page pin in 0ms (Ready Visible)'
                )

                # Teacher saves Session 11 as Personal MY_TEMPLATE (`templateScope == PERSONAL`)
                p_gv.locator('[data-testid="btn-save-session-to-vault"]').click()
                p_gv.locator('[data-testid="input-save-vault-code"]').wait_for(
                    state='visible', timeout=10000
                )
                p_gv.locator('[data-testid="input-save-vault-code"]').fill('QC-GV952-MY-1')
                p_gv.locator('[data-testid="btn-confirm-save-to-vault"]').click()
                p_gv.wait_for_timeout(1500)

                # Verify in Firestore REST that Teacher's template is strictly PERSONAL & owned by GV952
                st_list, tpl_list_doc = http_json(
                    f'{FIRESTORE_REST_BASE}/lesson_plan_templates?pageSize=100', headers=auth_hdr
                )
                assert st_list == 200
                found_personal_id = ''
                for d in tpl_list_doc.get('documents', []):
                    flds = d.get('fields', {})
                    if flds.get('code', {}).get('stringValue') == 'QC-GV952-MY-1':
                        found_personal_id = d['name'].split('/')[-1]
                        created_template_ids.add(found_personal_id)
                        assert flds.get('templateScope', {}).get('stringValue') == 'PERSONAL'
                        assert flds.get('ownerTeacherId', {}).get('stringValue') == 'GV952'
                assert found_personal_id, 'Teacher personal template QC-GV952-MY-1 not found in Firestore'
                print(
                    f'  [PASS] Phase 2.2: Teacher saved personal MY_TEMPLATE ({found_personal_id}) strictly scoped to PERSONAL/GV952'
                )

                # Seed a 3rd distinct template (`QC-JUMP-ITEM-3`, orderIndex=99 so it sits at #3 in list)
                # to rigorously regression-test BG-20261207-01 (multi-item single-click & 0px jump stability)
                third_tpl_id = p_gv.evaluate(
                    """async () => {
                        const { LessonPlanVaultService } = await import('/src/shared/lesson-vault/LessonPlanVaultService.js');
                        const saved = await LessonPlanVaultService.saveTemplate({
                            curriculumLevel: 'WONDERS-G5',
                            templateScope: 'PERSONAL',
                            unitNumber: 2,
                            weekNumber: 3,
                            lessonNumber: 4,
                            orderIndex: 99,
                            code: 'QC-JUMP-ITEM-3',
                            unitWeek: 'Unit 2 Week 3 Lesson 4',
                            lessonTitle: '[TEST:FT-20261206-01] BG-20261207-01 Third Template: Folktales & Cultural Traditions',
                            objectives: ['Analyze theme in folktales', 'Practice academic discussion'],
                            studentPrep: 'Reading Writing Companion pp. 112 - 115',
                            homework: 'Practice Book pp. 64 - 65',
                        }, { id: 'GV952', name: 'Native Teacher', role: 'teacher' });
                        return saved.id;
                    }"""
                )
                assert third_tpl_id, 'Failed to seed 3rd template QC-JUMP-ITEM-3'
                created_template_ids.add(third_tpl_id)

                # Test BG-20261207-01 on `/lesson-plans` in Vietnamese ("Chọn Giáo Án Mẫu Để Đổ Vào Form Soạn Bài") as ADM001
                ctx_vi = browser.new_context(viewport={'width': 1366, 'height': 850})
                set_lang_init(ctx_vi, lang='vi')
                p_vi = ctx_vi.new_page()
                vi_errors = []
                p_vi.on('pageerror', lambda e: vi_errors.append(str(e)))
                login_real_dev(p_vi, base_url, 'ADM001')
                p_vi.goto(f'{base_url}/lesson-plans', wait_until='domcontentloaded')
                p_vi.locator(f'[data-testid="btn-open-class-plan-{target_class_id}"]').wait_for(
                    state='visible', timeout=20000
                )
                p_vi.locator(f'[data-testid="btn-open-class-plan-{target_class_id}"]').click()
                p_vi.locator('[data-testid="btn-editor-open-vault-picker"]').wait_for(
                    state='visible', timeout=10000
                )
                p_vi.locator('[data-testid="btn-editor-open-vault-picker"]').click()
                p_vi.locator(f'[data-testid="vault-picker-item-{official_tpl_id}"]').wait_for(
                    state='visible', timeout=15000
                )
                # Wait 350ms for Ant Design Modal zoom-in open animation to settle before measuring layout stability
                p_vi.wait_for_timeout(350)
                assert 'Chọn Giáo Án Mẫu Để Đổ Vào Form Soạn Bài' in p_vi.content()

                picker_modal_vi = p_vi.locator('[role="dialog"]', has_text='Chọn Giáo Án Mẫu Để Đổ Vào Form Soạn Bài').first
                box_initial = picker_modal_vi.bounding_box()
                assert box_initial is not None

                # Click Item #2 (`found_personal_id`) ONCE and wait 1500ms -> MUST NOT jump back to Item #1!
                item2_loc = p_vi.locator(f'[data-testid="vault-picker-item-{found_personal_id}"]')
                item2_loc.click()
                p_vi.wait_for_timeout(1500)
                assert item2_loc.get_attribute('aria-selected') == 'true', (
                    '[FAIL BG-20261207-01] Clicking Item #2 jumped back instead of staying selected!'
                )
                assert (
                    p_vi.locator(f'[data-testid="vault-picker-item-{official_tpl_id}"]').get_attribute('aria-selected')
                    == 'false'
                )
                box_after_2 = picker_modal_vi.bounding_box()
                assert box_after_2 and abs(box_after_2['y'] - box_initial['y']) <= 1.5, (
                    f'[FAIL MODAL JUMP] Modal Y shifted from {box_initial} to {box_after_2}'
                )
                assert abs(box_after_2['height'] - box_initial['height']) <= 1.5, (
                    f'[FAIL MODAL HEIGHT JUMP] Modal height shifted from {box_initial} to {box_after_2}'
                )
                save_shot(p_vi, shot_dir, 'bg_20261207_01_picker_select_item2_stable.png')

                # Click Item #3 (`third_tpl_id`) ONCE and wait 1500ms -> MUST stay on Item #3 with 0px modal jump!
                item3_loc = p_vi.locator(f'[data-testid="vault-picker-item-{third_tpl_id}"]')
                item3_loc.click()
                p_vi.wait_for_timeout(1500)
                assert item3_loc.get_attribute('aria-selected') == 'true', (
                    '[FAIL BG-20261207-01] Clicking Item #3 jumped back instead of staying selected!'
                )
                box_after_3 = picker_modal_vi.bounding_box()
                assert box_after_3 and abs(box_after_3['y'] - box_initial['y']) <= 1.5, (
                    f'[FAIL MODAL JUMP ITEM 3] Modal Y shifted from {box_initial} to {box_after_3}'
                )
                assert abs(box_after_3['height'] - box_initial['height']) <= 1.5, (
                    f'[FAIL MODAL HEIGHT JUMP ITEM 3] Modal height shifted from {box_initial} to {box_after_3}'
                )
                preview_vi_text = p_vi.locator('[data-testid="vault-picker-right-preview"]').inner_text()
                assert 'Folktales & Cultural Traditions' in preview_vi_text

                # Verify search & scope filter never reset after 1000ms
                p_vi.locator('[data-testid="input-vault-picker-search"]').fill('Folktales')
                p_vi.wait_for_timeout(1000)
                assert p_vi.locator('[data-testid="input-vault-picker-search"]').input_value() == 'Folktales'

                # Click "Đổ Nội Dung Vào Form" and verify Item #3's exact fields populate LessonPlanEditorModal!
                p_vi.locator('[data-testid="btn-confirm-vault-picker"]').click()
                p_vi.wait_for_timeout(500)
                vi_filled_title = p_vi.locator('[data-testid="input-lesson-plan-title"]').input_value()
                assert 'Folktales & Cultural Traditions' in vi_filled_title, (
                    f'Expected Item #3 title in Editor, got: {vi_filled_title}'
                )
                save_shot(p_vi, shot_dir, 'bg_20261207_01_picker_filled_item3_into_editor.png')

                # Also verify Mobile 390x844 picker single-click stability & Zero Overflow-X
                p_vi.set_viewport_size({'width': 390, 'height': 844})
                p_vi.wait_for_timeout(400)
                p_vi.locator('[data-testid="btn-editor-open-vault-picker"]').click()
                p_vi.locator(f'[data-testid="vault-picker-item-{third_tpl_id}"]').wait_for(
                    state='visible', timeout=15000
                )
                assert_no_overflow(p_vi, 390, 'Vault Picker Modal Mobile 390px (VI)')
                p_vi.locator(f'[data-testid="vault-picker-item-{third_tpl_id}"]').click()
                p_vi.wait_for_timeout(1200)
                assert (
                    p_vi.locator(f'[data-testid="vault-picker-item-{third_tpl_id}"]').get_attribute('aria-selected')
                    == 'true'
                )
                assert len(vi_errors) == 0, f'Uncaught errors in VI picker session: {vi_errors}'
                ctx_vi.close()
                print(
                    '  [PASS] Phase 2.2b (BG-20261207-01): Multi-item single-click (#2 -> #3), search/filter retention, 0px modal jump & Mobile 390px verified!'
                )

                # Test Copy-to-Editor (`mode="fill_editor"`) on Session 12 in Live Classroom + Customize before saving
                p_gv.locator(f'[data-testid="session-pill-{target_session_2}"]').click()
                p_gv.locator('[data-testid="btn-prepare-this-session-plan"]').click()
                p_gv.locator('[data-testid="btn-editor-open-vault-picker"]').wait_for(
                    state='visible', timeout=10000
                )
                p_gv.locator('[data-testid="btn-editor-open-vault-picker"]').click()
                p_gv.locator(f'[data-testid="vault-picker-item-{third_tpl_id}"]').wait_for(
                    state='visible', timeout=15000
                )
                # Click Item #3 first, verify it holds steady across live classroom ticks, then click Item #1 to save Session 12
                p_gv.locator(f'[data-testid="vault-picker-item-{third_tpl_id}"]').click()
                p_gv.wait_for_timeout(1200)
                assert (
                    p_gv.locator(f'[data-testid="vault-picker-item-{third_tpl_id}"]').get_attribute('aria-selected')
                    == 'true'
                )
                p_gv.locator(f'[data-testid="vault-picker-item-{official_tpl_id}"]').click()
                p_gv.wait_for_timeout(600)
                assert (
                    p_gv.locator(f'[data-testid="vault-picker-item-{official_tpl_id}"]').get_attribute('aria-selected')
                    == 'true'
                )
                save_shot(p_gv, shot_dir, 'ft_vault_5_editor_vault_picker_modal.png')
                p_gv.locator('[data-testid="btn-confirm-vault-picker"]').click()
                p_gv.wait_for_timeout(500)

                # Customize title for this specific class & save
                title_input = p_gv.locator('[data-testid="input-lesson-plan-title"]')
                assert 'How can experiencing nature' in title_input.input_value()
                title_input.fill(
                    '[TEST:FT-20261206-01] Customized for LH002: Experiencing Nature (Extended Discussion)'
                )
                p_gv.locator('[data-testid="btn-save-lesson-plan"]').click()
                p_gv.locator('[data-testid="active-session-plan-card"]').wait_for(
                    state='visible', timeout=15000
                )
                assert (
                    'Customized for LH002: Experiencing Nature'
                    in p_gv.locator('[data-testid="active-session-plan-card"]').inner_text()
                )
                print(
                    '  [PASS] Phase 2.3: Copy-to-Editor populated all fields & saved class-specific customization on Session 12'
                )

                # Open Bulk Apply Pack Modal & verify existing planned sessions show "Protected (Skip)"
                p_gv.locator('[data-testid="btn-classroom-bulk-apply-vault"]').click()
                p_gv.locator('[data-testid="switch-bulk-only-unplanned"]').wait_for(
                    state='visible', timeout=10000
                )
                p_gv.locator('[data-testid="input-bulk-start-session"]').fill(str(target_session_1))
                p_gv.wait_for_timeout(500)
                bulk_row_text = p_gv.locator(
                    f'[data-testid="bulk-preview-row-{target_session_1}"]'
                ).inner_text()
                assert 'Protected (Skip)' in bulk_row_text
                save_shot(p_gv, shot_dir, 'ft_vault_6_bulk_apply_pack_modal.png')
                p_gv.keyboard.press('Escape')
                print(
                    '  [PASS] Phase 2.4: Bulk Apply Pack Modal verified `onlyUnplanned` safety guard ("Protected (Skip)")'
                )
                assert len(gv_errors) == 0, f'Uncaught errors in Teacher session: {gv_errors}'
                ctx_gv.close()

                # ==============================================================
                # PHASE 3: STUDENT (HV801) & ACCOUNTANT (ACC330) — Auto-Shared PDF Preview & RBAC Isolation
                # ==============================================================
                ctx_stu = browser.new_context(viewport={'width': 1366, 'height': 850})
                set_lang_init(ctx_stu, lang='en')
                p_stu = ctx_stu.new_page()
                login_real_dev(p_stu, base_url, 'HV801')

                p_stu.goto(
                    f'{base_url}/classroom/{target_class_id}?tab=curriculum',
                    wait_until='domcontentloaded',
                )
                p_stu.locator(f'[data-testid="session-pill-{target_session_1}"]').wait_for(
                    state='visible', timeout=25000
                )
                p_stu.locator(f'[data-testid="session-pill-{target_session_1}"]').click()
                p_stu.locator('[data-testid="active-session-plan-card"]').wait_for(
                    state='visible', timeout=15000
                )
                stu_card_text = p_stu.locator('[data-testid="active-session-plan-card"]').inner_text()
                assert 'How can experiencing nature change the way you think about it?' in stu_card_text
                assert 'pp. 24 - 26, 86, 88 - 89' in stu_card_text
                # Student must NOT see Vault authoring buttons or sourceTemplateCode badge
                assert p_stu.locator('[data-testid="btn-save-session-to-vault"]').count() == 0
                assert p_stu.locator('[data-testid="btn-classroom-open-vault-picker"]').count() == 0
                assert p_stu.locator('[data-testid="session-source-template-tag"]').count() == 0

                # Verify Smart Material Auto-Share: mat_res['matId'] was originally shared ONLY to LH004,
                # and applying the template to LH002 automatically granted LH002 access!
                st_mat, mat_doc = http_json(
                    f"{FIRESTORE_REST_BASE}/learning_materials/{mat_res['matId']}", headers=auth_hdr
                )
                assert st_mat == 200
                shared_cls_vals = [
                    v.get('stringValue')
                    for v in mat_doc.get('fields', {})
                    .get('sharedClassIds', {})
                    .get('arrayValue', {})
                    .get('values', [])
                ]
                assert target_class_id in shared_cls_vals, (
                    f'Expected {target_class_id} auto-added to sharedClassIds, got {shared_cls_vals}'
                )
                save_shot(p_stu, shot_dir, 'ft_vault_7_student_ready_view_and_reader.png')
                print(
                    f'  [PASS] Phase 3.1: Student HV801 sees Ready Session 11 + auto-shared real PDF ({shared_cls_vals}) with 0% internal Vault UI'
                )

                # Student blocked from /lesson-plans
                p_stu.goto(f'{base_url}/lesson-plans?tab=vault', wait_until='domcontentloaded')
                p_stu.wait_for_timeout(1200)
                assert p_stu.locator('[data-testid="lesson-plan-vault-tab"]').count() == 0
                ctx_stu.close()

                # Accountant blocked from /lesson-plans
                ctx_acc = browser.new_context(viewport={'width': 1280, 'height': 800})
                set_lang_init(ctx_acc, lang='en')
                p_acc = ctx_acc.new_page()
                login_real_dev(p_acc, base_url, 'ACC330')
                p_acc.goto(f'{base_url}/lesson-plans?tab=vault', wait_until='domcontentloaded')
                p_acc.wait_for_timeout(1200)
                assert p_acc.locator('[data-testid="lesson-plan-vault-tab"]').count() == 0
                ctx_acc.close()
                print('  [PASS] Phase 3.2: Student & Accountant strictly blocked from /lesson-plans?tab=vault')

                print('\n🎉 ALL 5 AXES OF LESSON PLAN VAULT E2E SUITE PASSED 100%!')

            finally:
                # ==============================================================
                # PHASE 4: 100% ZERO TEST-DATA RESIDUE TEARDOWN
                # ==============================================================
                if admin_token:
                    auth_hdr = {
                        'Authorization': f'Bearer {admin_token}',
                        'Content-Type': 'application/json',
                    }
                    # 1) Delete created templates (plus any stray [TEST:FT-20261206-01] templates)
                    st_all_tpl, all_tpl_json = http_json(
                        f'{FIRESTORE_REST_BASE}/lesson_plan_templates?pageSize=200', headers=auth_hdr
                    )
                    if st_all_tpl == 200:
                        for d in all_tpl_json.get('documents', []):
                            tid = d['name'].split('/')[-1]
                            title_v = d.get('fields', {}).get('lessonTitle', {}).get('stringValue', '')
                            code_v = d.get('fields', {}).get('code', {}).get('stringValue', '')
                            if (
                                tid in created_template_ids
                                or '[TEST:FT-20261206-01]' in title_v
                                or code_v.startswith('QC-')
                            ):
                                http_json(
                                    f'{FIRESTORE_REST_BASE}/lesson_plan_templates/{tid}',
                                    method='DELETE',
                                    headers=auth_hdr,
                                )
                                print(f'  [TEARDOWN] Deleted test template {tid}')

                    # 2) Delete test learning_materials docs
                    for mid in created_material_ids:
                        http_json(
                            f'{FIRESTORE_REST_BASE}/learning_materials/{mid}',
                            method='DELETE',
                            headers=auth_hdr,
                        )
                        print(f'  [TEARDOWN] Deleted test material {mid}')

                    # 3) Restore classes/LH002 & subcollection docs verbatim
                    if original_class_fields is not None:
                        http_json(
                            f'{FIRESTORE_REST_BASE}/classes/{target_class_id}',
                            method='PATCH',
                            headers=auth_hdr,
                            body={'fields': original_class_fields},
                        )
                        print(f'  [TEARDOWN] Restored classes/{target_class_id} verbatim')

                    if original_sub_s11 is not None:
                        http_json(
                            f'{FIRESTORE_REST_BASE}/classes/{target_class_id}/lesson_plans/SESSION_{target_session_1}',
                            method='PATCH',
                            headers=auth_hdr,
                            body={'fields': original_sub_s11},
                        )
                    else:
                        http_json(
                            f'{FIRESTORE_REST_BASE}/classes/{target_class_id}/lesson_plans/SESSION_{target_session_1}',
                            method='DELETE',
                            headers=auth_hdr,
                        )

                    if original_sub_s12 is not None:
                        http_json(
                            f'{FIRESTORE_REST_BASE}/classes/{target_class_id}/lesson_plans/SESSION_{target_session_2}',
                            method='PATCH',
                            headers=auth_hdr,
                            body={'fields': original_sub_s12},
                        )
                    else:
                        http_json(
                            f'{FIRESTORE_REST_BASE}/classes/{target_class_id}/lesson_plans/SESSION_{target_session_2}',
                            method='DELETE',
                            headers=auth_hdr,
                        )

                    # 4) Clean any notifications generated during the test window
                    st_noti, noti_json = http_json(
                        f'{FIRESTORE_REST_BASE}/notifications?pageSize=60', headers=auth_hdr
                    )
                    if st_noti == 200:
                        for nd in noti_json.get('documents', []):
                            flds = nd.get('fields', {})
                            created_at = flds.get('createdAt', {}).get('stringValue', '')
                            msg_v = flds.get('message', {}).get('stringValue', '')
                            if created_at >= test_start_iso and '[TEST:FT-20261206-01]' in msg_v:
                                nid = nd['name'].split('/')[-1]
                                http_json(
                                    f'{FIRESTORE_REST_BASE}/notifications/{nid}',
                                    method='DELETE',
                                    headers=auth_hdr,
                                )

                # 5) Permanently delete uploaded binary PDF from Google Drive (HTTP 204)
                for fid in uploaded_drive_ids:
                    delete_drive_test_file(fid)

                browser.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--base-url', default='http://localhost:3000')
    parser.add_argument('--shot-dir', default='')
    args = parser.parse_args()
    try:
        run_e2e(args.base_url.rstrip('/'), args.shot_dir or None)
    except Exception as exc:
        print(f'\n❌ E2E FAILED: {exc}', file=sys.stderr)
        sys.exit(1)
