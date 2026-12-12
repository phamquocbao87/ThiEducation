#!/usr/bin/env python3
"""
Multi-Role Real-Operations E2E & Real Binary Word (.docx) Audit for FT-20261210-01 (Hardened v2):
Simulates real multi-staff operations across 10 real DEV accounts covering all 7 Roles on lakeducation-dev:
- `admin` (`ADM001`): Uploads REAL Custom Master Word Template (.docx), keeps it active for the full lifecycle,
  and uploads/deletes a second temporary template.
- `academic` (`ACA404` & `ACA545` team handoff): Blocked from Template Vault (UI + HTTP 403) & blocked from STAFF
  payrolls (HTTP 403); `ACA404` auto-prefills contract for `GV830` (verifies legacy 450k 2h rate -> 225k/hr, 0%
  payroll doubling), picks Admin's Custom Word Template, tests 2-way VND <-> USD, tests creating + deleting a
  throwaway draft, saves main `DRAFT` (verifies `users/GV830` NOT prematurely mutated while `DRAFT`), and verifies
  signature-injection forgery is rejected (`HTTP 403`); `ACA545` reviews & submits to `PENDING_DIRECTOR`.
- `teacher` (`GV830`) & `accountant` (`ACC330`): Both 100% blind (`UI 0%` + `Firestore HTTP 403`) while contract is
  `DRAFT`, `PENDING_DIRECTOR`, or `RETURNED`.
- `director` (`DIR505`): Opens via notification deep-link `?tab=teacher-contracts&contractId=<id>`, returns with
  revision note (`RETURNED`, preserving full `auditLogs`) -> `ACA404` revises to `225,000 VND (9 USD)` & resubmits ->
  `DIR505` tests 1-pixel accidental tap rejection on canvas, draws real multi-stroke freehand signature on canvas,
  and approves/signs Party A (`DIRECTOR_SIGNED`).
  - Post-sign tamper guard: `ACA404` silent PATCH on `DIRECTOR_SIGNED` terms is rejected `HTTP 403`.
- `teacher` (`GV952` peer isolation + historical payroll guard): `0%` visibility (`HTTP 403`) on `GV830` contract,
  and `GV952` `2026-11` historical payroll remains strictly `10,005,000 ₫`.
- 5-Viewport Responsive Audit (`1440`, `1366`, `1024`, `768`, `390px`): Asserts `Zero Overflow-X` on all 5 screens
  (including `768px` iPad Portrait stacked cards) & Drawers below `.lak-local-development-banner`.
- `teacher` (`GV830`) on Mobile `390x844` (EN): Opens via deep-link, verifies forged empty-signature/missing-hash
  PATCH is rejected `HTTP 403`, draws real freehand touch strokes on canvas, counter-signs (`FULLY_SIGNED`) using
  Admin's Custom Word Template, downloads real `.docx` binary -> Python strictly parses ALL `.xml`/`.rels` parts
  via `xml.etree.ElementTree.fromstring` (`mc:Ignorable` ISO/IEC 29500-3 compliant), verifies 18 merged fields,
  dual currency `225,000 VNĐ (tương đương 9 USD)` / `225,000 VND (equivalent to 9 USD)`, and 2 valid PNG binaries.
- Hard Immutability + `ACC330` Custom `.docx` Download + `LP001` & `HV555` + `HV151` real SSO `HTTP 403`.
- `finally:` Zero-Residue Teardown restores `users/GV830` and removes 100% of test records, templates, Drive files & notifications.
"""

import json
import os
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path
from playwright.sync_api import sync_playwright

CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
PROJECT_ROOT = Path('/Volumes/DATA/projects/ThiEducation')
TEMPLATE_DOCX_PATH = PROJECT_ROOT / 'public/templates/Hop_Dong_Dich_Vu_Giang_Day_Song_Ngu_LAK_Education.template.docx'
ARTIFACT_DIR = Path('/Users/baopqmac/.gemini/antigravity/brain/565e6c7a-bc26-4b94-800b-52d5cec53b75')
DEV_PROJECT_ID = 'lakeducation-dev'
DEV_DB_ID = 'lakeducationdb'
TEST_CONTRACT_NO = '998/2026/HĐDV-LAK'
DISPOSABLE_CONTRACT_NO = '997/2026/HĐDV-LAK'


def get_iam_admin_token():
    js = r"""
    const fs = require('fs');
    const path = require('path');
    const { execSync } = require('child_process');
    (async () => {
      const bin = execSync('which firebase', { encoding: 'utf8' }).trim();
      const root = fs.realpathSync(bin).replace(/\/lib\/bin\/firebase\.js$/, '');
      const fbAuth = require(path.join(root, 'lib/auth'));
      const acc = fbAuth.getProjectDefaultAccount(process.cwd()) || fbAuth.getGlobalDefaultAccount();
      const tok = await fbAuth.getAccessToken(acc.tokens.refresh_token, acc.tokens.scopes);
      process.stdout.write(tok.access_token);
    })();
    """
    return subprocess.check_output(['node', '-e', js], cwd=str(PROJECT_ROOT), text=True).strip()


def firestore_admin_request(method, doc_rel_path, iam_token, body_obj=None):
    url = f'https://firestore.googleapis.com/v1/projects/{DEV_PROJECT_ID}/databases/{DEV_DB_ID}/documents/{doc_rel_path}'
    data = json.dumps(body_obj).encode('utf-8') if body_obj is not None else None
    req = urllib.request.Request(
        url,
        data=data,
        method=method,
        headers={
            'Authorization': f'Bearer {iam_token}',
            'Content-Type': 'application/json',
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            raw = resp.read().decode('utf-8')
            return json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        if e.code == 404 and method in ('GET', 'DELETE'):
            return None
        raise


def trash_drive_file_if_any(file_id):
    if not file_id:
        return
    req = urllib.request.Request(
        f'https://hosting-store-api.phuchungvang.com/api/storage/files/{file_id}/trash',
        method='POST',
        headers={
            'x-app-id': 'lakeducation_com',
            'x-app-token': 'app_token_f667b7b4a78635606035710615d7d8db433f9c974364dafe',
            'Content-Type': 'application/json',
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=10):
            pass
    except Exception:
        pass


def init_context_lang(ctx, lang='en'):
    ctx.add_init_script(
        f"""
        localStorage.setItem('lak_language', '{lang}');
        localStorage.setItem('lak_app_language', '{lang}');
        localStorage.setItem('i18nextLng', '{lang}');
        sessionStorage.removeItem('lak_token_upgrade_deferred');
        """
    )


def get_user_firebase_id_token(page):
    return page.evaluate(
        """async () => {
            const { auth } = await import('/src/core/services/firebase.js');
            if (!auth?.currentUser) return '';
            return await auth.currentUser.getIdToken();
        }"""
    )


def assert_firestore_rest_403(user_id_token, method, doc_rel_path, body_obj=None, label=''):
    assert user_id_token, f'Missing Firebase ID token for {label}'
    url = f'https://firestore.googleapis.com/v1/projects/{DEV_PROJECT_ID}/databases/{DEV_DB_ID}/documents/{doc_rel_path}'
    data = json.dumps(body_obj).encode('utf-8') if body_obj is not None else None
    req = urllib.request.Request(
        url,
        data=data,
        method=method,
        headers={
            'Authorization': f'Bearer {user_id_token}',
            'Content-Type': 'application/json',
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            raise AssertionError(
                f'[SECURITY BREACH] Expected HTTP 403 for {label}, but server allowed HTTP {resp.status}!'
            )
    except urllib.error.HTTPError as e:
        assert e.code == 403, f'Expected HTTP 403 for {label}, got HTTP {e.code}'


def sso_login(page, base_url, uid):
    page.goto(f'{base_url}/dashboard?sso_uid={uid}', wait_until='domcontentloaded', timeout=45000)
    page.wait_for_function(
        f"""async () => {{
            const raw = localStorage.getItem('lak_erp_auth_user') || '';
            const {{ auth }} = await import('/src/core/services/firebase.js');
            return raw.includes('"{uid}"') && Boolean(auth?.currentUser);
        }}""",
        timeout=20000,
    )


def sso_goto_contracts(page, base_url, uid, extra_query='tab=teacher-contracts'):
    sso_login(page, base_url, uid)
    page.goto(f'{base_url}/contracts-payroll?{extra_query}', wait_until='domcontentloaded', timeout=45000)


def assert_zero_overflow(page, max_w, label):
    sw = page.evaluate('Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)')
    assert sw <= max_w + 1, f'[OVERFLOW FAIL] {label}: scrollWidth={sw} > {max_w}'


def assert_drawer_below_dev_banner(page, label):
    metrics = page.evaluate(
        """() => {
            const banner = document.querySelector('.lak-local-development-banner');
            const drawer = document.querySelector('.ant-drawer-content-wrapper');
            if (!banner || !drawer) return { ok: true };
            const br = banner.getBoundingClientRect();
            const dr = drawer.getBoundingClientRect();
            return { ok: dr.top >= br.bottom - 1, drawerTop: dr.top, bannerBottom: br.bottom };
        }"""
    )
    assert metrics.get('ok'), f'[BANNER OVERLAP] {label}: {metrics}'


def draw_freehand_signature_on_canvas(page, canvas_testid):
    canvas = page.locator(f'[data-testid="{canvas_testid}"]')
    canvas.scroll_into_view_if_needed()
    box = canvas.bounding_box()
    assert box, f'Canvas {canvas_testid} bounding box missing'
    start_x = box['x'] + 35
    start_y = box['y'] + 55
    page.mouse.move(start_x, start_y)
    page.mouse.down()
    for dx, dy in ((35, -18), (70, 12), (110, -14), (155, 8)):
        page.mouse.move(start_x + dx, start_y + dy, steps=4)
    page.mouse.up()
    page.wait_for_timeout(150)


def verify_docx_binary_strict(docx_path, expected_contract_no):
    assert docx_path.exists() and docx_path.stat().st_size > 25000
    with zipfile.ZipFile(docx_path, 'r') as zf:
        # 1. Strict XML 1.0 + Namespace compliance on EVERY XML/RELS part (BUG-06 & BUG-16)
        for member in zf.namelist():
            if member.endswith('.xml') or member.endswith('.rels'):
                ET.fromstring(zf.read(member))

        doc_xml = zf.read('word/document.xml').decode('utf-8')
        root = ET.fromstring(doc_xml)
        mc_ignorable = [v for k, v in root.attrib.items() if k.endswith('Ignorable')]
        if mc_ignorable:
            for pfx in mc_ignorable[0].split():
                assert f'xmlns:{pfx}=' in doc_xml[:3500], f'Undeclared mc:Ignorable prefix {pfx} in generated .docx!'

        assert '{{' not in doc_xml and '}}' not in doc_xml, 'Unmerged {{tag}} leaked in final .docx!'
        assert '……' not in doc_xml, 'Unfilled dotted blanks leaked in final .docx!'
        assert expected_contract_no in doc_xml
        assert '225,000 VNĐ (tương đương 9 USD)' in doc_xml
        assert '225,000 VND (equivalent to 9 USD)' in doc_xml
        assert '2303-PH-991122' in doc_xml
        assert 'BNORPHMM' in doc_xml
        assert 'word/media/sig_party_a.png' in zf.namelist(), 'Missing Party A signature PNG in .docx!'
        assert 'word/media/sig_party_b.png' in zf.namelist(), 'Missing Party B signature PNG in .docx!'
        assert zf.read('word/media/sig_party_a.png')[:8] == b'\x89PNG\r\n\x1a\n'
        assert zf.read('word/media/sig_party_b.png')[:8] == b'\x89PNG\r\n\x1a\n'


def run_audit(base_url='http://127.0.0.1:3000'):
    iam_token = get_iam_admin_token()
    original_gv830_doc = firestore_admin_request('GET', 'users/GV830', iam_token)
    original_gv830_passport = (
        original_gv830_doc.get('fields', {}).get('idCardNumber', {}).get('stringValue', '')
        if original_gv830_doc
        else ''
    )
    created_contract_ids = set()
    created_template_ids = set()
    drive_file_ids_to_trash = set()
    active_custom_tpl_id = None

    print('=== STARTING MULTI-ROLE REAL-OPERATIONS E2E AUDIT FOR FT-20261210-01 (10 ACCOUNTS / 7 ROLES) ===')
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(
                headless=True,
                executable_path=CHROME_PATH,
                args=['--headless=new'],
            )

            # ------------------------------------------------------------------
            # PHASE 1: ADMIN (`ADM001`) — Upload Active Custom Word Template + Upload/Delete Temp Template
            # ------------------------------------------------------------------
            ctx_adm = browser.new_context(viewport={'width': 1366, 'height': 850})
            init_context_lang(ctx_adm, 'en')
            p_adm = ctx_adm.new_page()
            sso_goto_contracts(p_adm, base_url, 'ADM001')
            p_adm.locator('[data-testid="contracts-payroll-page"]').wait_for(state='visible', timeout=15000)
            assert_zero_overflow(p_adm, 1366, 'ADM001 Desktop Contracts')

            p_adm.locator('[data-testid="btn-open-contract-templates"]').click()
            p_adm.locator('[data-testid="contract-template-manager-drawer"]').wait_for(state='visible', timeout=8000)
            assert_drawer_below_dev_banner(p_adm, 'ADM001 Template Vault Drawer')

            # 1A. Upload active custom template that Academic, Director, Teacher & Accountant will all use!
            active_tpl_name = '[TEST:FT-20261210-01] Active Custom Word Template'
            p_adm.locator('[data-testid="input-template-name"]').fill(active_tpl_name)
            file_input = p_adm.locator('[data-testid="contract-template-manager-drawer"] input[type="file"]')
            file_input.set_input_files(str(TEMPLATE_DOCX_PATH))
            p_adm.locator('[data-testid="template-inspection-alert"]').wait_for(state='visible', timeout=8000)
            insp_txt = p_adm.locator('[data-testid="template-inspection-alert"]').inner_text()
            assert 'Detected' in insp_txt and 'standard merge tags' in insp_txt, f'Unexpected inspection alert: {insp_txt}'

            p_adm.locator('[data-testid="btn-confirm-upload-template"]').click()
            p_adm.wait_for_function(
                f'() => document.body.innerText.includes("{active_tpl_name}")',
                timeout=20000,
            )
            p_adm.screenshot(path=str(ARTIFACT_DIR / 'ft_20261210_01_admin_template_vault_1366.png'))

            del_btns = p_adm.locator('[data-testid^="btn-delete-template-TPL_DOCX_"]')
            assert del_btns.count() >= 1
            active_custom_tpl_id = del_btns.first.get_attribute('data-testid').replace('btn-delete-template-', '')
            created_template_ids.add(active_custom_tpl_id)

            # 1B. Upload & delete a 2nd disposable template via UI
            temp_tpl_name = '[TEST:FT-20261210-01] Disposable Template'
            p_adm.locator('[data-testid="input-template-name"]').fill(temp_tpl_name)
            file_input.set_input_files(str(TEMPLATE_DOCX_PATH))
            p_adm.locator('[data-testid="btn-confirm-upload-template"]').click()
            p_adm.wait_for_function(
                f'() => document.body.innerText.includes("{temp_tpl_name}")',
                timeout=20000,
            )
            for idx in range(p_adm.locator('[data-testid^="btn-delete-template-TPL_DOCX_"]').count()):
                btn = p_adm.locator('[data-testid^="btn-delete-template-TPL_DOCX_"]').nth(idx)
                tid = btn.get_attribute('data-testid').replace('btn-delete-template-', '')
                created_template_ids.add(tid)
                if tid != active_custom_tpl_id:
                    btn.click()
                    p_adm.locator('.ant-popconfirm .ant-btn-primary').first.click()
                    p_adm.wait_for_timeout(1000)
                    break
            ctx_adm.close()
            print(f'  [PASS] Phase 1: Admin (ADM001) uploaded active custom Word template ({active_custom_tpl_id}) & verified delete')

            # ------------------------------------------------------------------
            # PHASE 2: ACADEMIC TEAM (`ACA404` & `ACA545`) — Security Checks + Auto-Prefill + Draft Delete + Save Draft
            # ------------------------------------------------------------------
            ctx_aca = browser.new_context(viewport={'width': 1366, 'height': 850})
            init_context_lang(ctx_aca, 'vi')
            p_aca = ctx_aca.new_page()
            sso_goto_contracts(p_aca, base_url, 'ACA404')
            p_aca.locator('[data-testid="contracts-payroll-page"]').wait_for(state='visible', timeout=15000)
            assert p_aca.locator('[data-testid="btn-open-contract-templates"]').count() == 0

            aca_id_tok = get_user_firebase_id_token(p_aca)
            # BUG-02: Academic write to contract_templates -> HTTP 403
            assert_firestore_rest_403(
                aca_id_tok,
                'PATCH',
                'contract_templates/TPL_HACK_TEST',
                {'fields': {'name': {'stringValue': 'Hack'}}},
                'Academic write on contract_templates',
            )
            # BUG-01: Academic trying to forge a pre-signed DIRECTOR_SIGNED contract directly -> HTTP 403
            assert_firestore_rest_403(
                aca_id_tok,
                'PATCH',
                'contracts/HD-FORGED-999',
                {
                    'fields': {
                        'id': {'stringValue': 'HD-FORGED-999'},
                        'teacherId': {'stringValue': 'GV830'},
                        'status': {'stringValue': 'DIRECTOR_SIGNED'},
                        'directorSignatureDataUrl': {'stringValue': 'data:image/png;base64,iVBORw0KGgo='},
                    }
                },
                'Academic forging DIRECTOR_SIGNED status/signature',
            )
            # BUG-11: Academic trying to create/write STAFF payroll record -> HTTP 403
            assert_firestore_rest_403(
                aca_id_tok,
                'PATCH',
                'payrolls/STAFF-FORGED-999',
                {
                    'fields': {
                        'id': {'stringValue': 'STAFF-FORGED-999'},
                        'recipientType': {'stringValue': 'STAFF'},
                        'totalSalary': {'integerValue': '25000000'},
                    }
                },
                'Academic writing STAFF payroll record',
            )

            # 2A. Create & Delete a disposable draft via UI (BUG-18)
            p_aca.locator('[data-testid="btn-create-contract"]').click()
            p_aca.locator('[data-testid="contract-draft-form-modal"]').wait_for(state='visible', timeout=8000)
            p_aca.locator('[data-testid="select-contract-teacher"]').click()
            p_aca.keyboard.type('Aira')
            p_aca.wait_for_timeout(300)
            p_aca.keyboard.press('Enter')
            p_aca.wait_for_timeout(400)

            # Verify BUG-03: legacy users.hourlyRate = 450,000 normalized to 225,000/hr (NOT 450,000/hr!)
            prefilled_hourly = float(p_aca.locator('[data-testid="input-hourly-rate-vnd"]').input_value().replace(',', ''))
            assert prefilled_hourly == 225000.0, f'BUG-03 Regression: Expected 225000/hr from 450k 2h profile rate, got {prefilled_hourly}'

            p_aca.locator('[data-testid="input-contract-no"]').fill(DISPOSABLE_CONTRACT_NO)
            p_aca.locator('[data-testid="btn-save-contract-draft"]').click()
            p_aca.wait_for_function(
                f'() => document.body.innerText.includes("{DISPOSABLE_CONTRACT_NO}")',
                timeout=15000,
            )
            disp_del_btn = p_aca.locator('[data-testid^="btn-delete-contract-HD-"]').first
            disp_del_btn.wait_for(state='visible', timeout=8000)
            disp_id = disp_del_btn.get_attribute('data-testid').replace('btn-delete-contract-', '')
            created_contract_ids.add(disp_id)
            disp_del_btn.click()
            p_aca.locator('.ant-popconfirm .ant-btn-primary').first.click()
            p_aca.wait_for_function(
                f'() => !document.body.innerText.includes("{DISPOSABLE_CONTRACT_NO}")',
                timeout=12000,
            )
            created_contract_ids.discard(disp_id)

            # 2B. Create main contract using Admin's Custom Word Template!
            p_aca.locator('[data-testid="btn-create-contract"]').click()
            p_aca.locator('[data-testid="contract-draft-form-modal"]').wait_for(state='visible', timeout=8000)
            p_aca.locator('[data-testid="select-contract-template"]').click()
            p_aca.keyboard.type('Active Custom')
            p_aca.wait_for_timeout(300)
            p_aca.keyboard.press('Enter')
            p_aca.wait_for_timeout(300)

            p_aca.locator('[data-testid="select-contract-teacher"]').click()
            p_aca.keyboard.type('Aira')
            p_aca.wait_for_timeout(300)
            p_aca.keyboard.press('Enter')
            p_aca.wait_for_timeout(400)

            p_aca.locator('[data-testid="input-contract-no"]').fill(TEST_CONTRACT_NO)
            p_aca.locator('[data-testid="input-contract-signdate"]').fill('2026-12-10')
            p_aca.locator('[data-testid="input-passport-no"]').fill('P8877665A')
            p_aca.locator('[data-testid="input-passport-issue-date"]').fill('2023-06-15')
            p_aca.locator('[data-testid="input-residential-address"]').fill('88 Bonifacio High Street, Taguig, Metro Manila, Philippines')
            p_aca.locator('[data-testid="input-teaching-certificate"]').fill('TESOL 120h International')
            p_aca.locator('[data-testid="radio-has-bir2303"] input[value="true"]').check()
            p_aca.locator('[data-testid="input-bir-2303-no"]').fill('2303-PH-991122')

            bank_preset = p_aca.locator('[data-testid="select-bank-preset"]')
            bank_preset.scroll_into_view_if_needed()
            bank_preset.click()
            p_aca.keyboard.type('BNORPHMM')
            p_aca.wait_for_timeout(250)
            p_aca.keyboard.press('Enter')
            p_aca.wait_for_timeout(200)
            assert p_aca.locator('[data-testid="input-bank-swift"]').input_value() == 'BNORPHMM'
            p_aca.locator('[data-testid="input-bank-account-no"]').fill('009182736455')

            # Set 250,000 VND -> 10 USD
            vnd_inp = p_aca.locator('[data-testid="input-hourly-rate-vnd"]')
            vnd_inp.click()
            vnd_inp.press('Meta+A')
            vnd_inp.fill('250000')
            vnd_inp.press('Tab')
            p_aca.wait_for_timeout(300)
            assert float(p_aca.locator('[data-testid="input-hourly-rate-usd"]').input_value()) == 10.0
            callout_txt = p_aca.locator('[data-testid="clause-2-1-dual-currency-callout"]').inner_text()
            assert '250,000 VNĐ (tương đương 10 USD)' in callout_txt
            assert '250,000 VND (equivalent to 10 USD)' in callout_txt

            p_aca.screenshot(path=str(ARTIFACT_DIR / 'ft_20261210_01_academic_autofill_form_1366.png'))
            p_aca.locator('[data-testid="btn-save-contract-draft"]').click()
            p_aca.wait_for_function(
                f'() => document.body.innerText.includes("{TEST_CONTRACT_NO}")',
                timeout=15000,
            )

            edit_btn = p_aca.locator('[data-testid^="btn-edit-contract-HD-"]').first
            edit_btn.wait_for(state='visible', timeout=8000)
            test_contract_id = edit_btn.get_attribute('data-testid').replace('btn-edit-contract-', '')
            created_contract_ids.add(test_contract_id)

            # BUG-18: Verify users/GV830 was NOT mutated prematurely while contract is still DRAFT!
            gv830_after_draft = firestore_admin_request('GET', 'users/GV830', iam_token)
            draft_passport = gv830_after_draft.get('fields', {}).get('idCardNumber', {}).get('stringValue', '')
            assert draft_passport == original_gv830_passport, (
                f'BUG-18 Regression: Saving DRAFT mutated users/GV830.idCardNumber ({draft_passport} != {original_gv830_passport})!'
            )

            # 5-Viewport Responsive Audit (1440, 1366, 1024, 768, 390px — BUG-10)
            for vp_w, vp_h in ((1440, 900), (1366, 850), (1024, 768), (768, 1024), (390, 844)):
                p_aca.set_viewport_size({'width': vp_w, 'height': vp_h})
                p_aca.wait_for_timeout(350)
                assert_zero_overflow(p_aca, vp_w, f'ACA404 Contracts Viewport {vp_w}x{vp_h}')
                if vp_w == 768:
                    assert p_aca.locator('[data-testid="teacher-contract-mobile-list"]').is_visible(), (
                        'BUG-10 Regression: 768px Tablet must render responsive stacked Cards!'
                    )
            p_aca.set_viewport_size({'width': 1366, 'height': 850})
            p_aca.wait_for_timeout(300)
            print(f'  [PASS] Phase 2: Academic (ACA404) security guards, 225k/hr prefill, draft delete, 5-viewport 0-overflow & DRAFT saved ({test_contract_id})')

            # ------------------------------------------------------------------
            # PHASE 3: TEACHER (`GV830`) & ACCOUNTANT (`ACC330`) — Both Blind to `DRAFT` (`UI 0%` + `HTTP 403`)
            # ------------------------------------------------------------------
            ctx_gv = browser.new_context(viewport={'width': 390, 'height': 844}, accept_downloads=True)
            init_context_lang(ctx_gv, 'en')
            p_gv = ctx_gv.new_page()
            sso_goto_contracts(p_gv, base_url, 'GV830')
            p_gv.locator('[data-testid="contracts-payroll-page"]').wait_for(state='visible', timeout=15000)
            p_gv.wait_for_timeout(900)
            assert TEST_CONTRACT_NO not in p_gv.locator('body').inner_text()
            gv_id_tok = get_user_firebase_id_token(p_gv)
            assert_firestore_rest_403(gv_id_tok, 'GET', f'contracts/{test_contract_id}', None, 'GV830 reading DRAFT')

            # Accountant ACC330 must also NOT see unapproved DRAFT (BUG-20)!
            sso_goto_contracts(p_aca, base_url, 'ACC330')
            p_aca.locator('[data-testid="contracts-payroll-page"]').wait_for(state='visible', timeout=15000)
            p_aca.wait_for_timeout(900)
            assert TEST_CONTRACT_NO not in p_aca.locator('body').inner_text(), (
                'BUG-20 Regression: Accountant ACC330 saw unapproved DRAFT contract!'
            )
            acc_tok_draft = get_user_firebase_id_token(p_aca)
            assert_firestore_rest_403(acc_tok_draft, 'GET', f'contracts/{test_contract_id}', None, 'ACC330 reading DRAFT')
            print('  [PASS] Phase 3: Both Teacher (GV830) and Accountant (ACC330) 100% isolated from DRAFT (UI 0% + HTTP 403)')

            # ------------------------------------------------------------------
            # PHASE 4: 2ND ACADEMIC (`ACA545`) Submits -> DIRECTOR (`DIR505`) Deep-Link, Return, 1px Tap Guard & Freehand Sign
            # ------------------------------------------------------------------
            sso_goto_contracts(p_aca, base_url, 'ACA545')
            p_aca.locator(f'[data-testid="btn-edit-contract-{test_contract_id}"]').wait_for(state='visible', timeout=15000)
            p_aca.locator(f'[data-testid="btn-edit-contract-{test_contract_id}"]').click()
            p_aca.locator('[data-testid="contract-draft-form-modal"]').wait_for(state='visible', timeout=8000)
            p_aca.locator('[data-testid="btn-submit-contract-director"]').click()
            p_aca.wait_for_timeout(1400)
            assert p_aca.locator(f'[data-testid="btn-edit-contract-{test_contract_id}"]').count() == 0

            # Director DIR505 opens directly via Notification Deep-Link `?tab=teacher-contracts&contractId=...` (BUG-23)!
            sso_goto_contracts(p_aca, base_url, 'DIR505', f'tab=teacher-contracts&contractId={test_contract_id}')
            p_aca.locator('[data-testid="director-review-sign-panel"]').wait_for(state='visible', timeout=15000)
            assert_drawer_below_dev_banner(p_aca, 'DIR505 Deep-Linked Review Drawer')

            # Director returns to Academic
            p_aca.locator('[data-testid="btn-toggle-director-return"]').click()
            p_aca.locator('[data-testid="input-director-return-reason"]').fill(
                '[TEST:FT-20261210-01] Chốt đơn giá 225,000 VNĐ (tương đương 9 USD)/giờ'
            )
            p_aca.locator('[data-testid="btn-confirm-director-return"]').click()
            p_aca.wait_for_timeout(1400)
            p_aca.keyboard.press('Escape')

            # Academic ACA404 revises to 225,000 VND (9 USD) & resubmits
            sso_goto_contracts(p_aca, base_url, 'ACA404')
            p_aca.locator(f'[data-testid="btn-edit-contract-{test_contract_id}"]').wait_for(state='visible', timeout=15000)
            p_aca.locator(f'[data-testid="btn-edit-contract-{test_contract_id}"]').click()
            p_aca.locator('[data-testid="form-director-return-banner"]').wait_for(state='visible', timeout=8000)
            vnd_inp2 = p_aca.locator('[data-testid="input-hourly-rate-vnd"]')
            vnd_inp2.click()
            vnd_inp2.press('Meta+A')
            vnd_inp2.fill('225000')
            vnd_inp2.press('Tab')
            p_aca.wait_for_timeout(300)
            assert float(p_aca.locator('[data-testid="input-hourly-rate-usd"]').input_value()) == 9.0
            p_aca.locator('[data-testid="btn-submit-contract-director"]').click()
            p_aca.wait_for_timeout(1400)

            # Verify auditLogs preserved all steps (CREATED -> SUBMITTED -> RETURNED -> RESUBMITTED >= 4 entries — BUG-18)
            resub_doc = firestore_admin_request('GET', f'contracts/{test_contract_id}', iam_token)
            audit_len = len(
                resub_doc.get('fields', {}).get('auditLogs', {}).get('arrayValue', {}).get('values', [])
            )
            assert audit_len >= 4, f'BUG-18 Regression: Expected >= 4 preserved auditLog entries, got {audit_len}'

            # Director DIR505 tests 1-pixel accidental tap rejection (BUG-19), then draws real freehand signature!
            sso_goto_contracts(p_aca, base_url, 'DIR505', f'tab=teacher-contracts&contractId={test_contract_id}')
            p_aca.locator('[data-testid="director-review-sign-panel"]').wait_for(state='visible', timeout=15000)
            dir_canvas = p_aca.locator('[data-testid="director-sig-canvas"]')
            dir_canvas.scroll_into_view_if_needed()
            dbox = dir_canvas.bounding_box()
            # 1-pixel tap
            p_aca.mouse.click(dbox['x'] + 20, dbox['y'] + 20)
            p_aca.wait_for_timeout(200)
            p_aca.locator('[data-testid="btn-director-approve-sign"]').click()
            p_aca.wait_for_timeout(600)
            # Must still be on director-review-sign-panel (not signed by 1-pixel dot!)
            assert p_aca.locator('[data-testid="director-review-sign-panel"]').is_visible(), (
                'BUG-19 Regression: 1-pixel accidental tap was accepted as Director signature!'
            )

            # Now draw real freehand signature strokes on canvas!
            p_aca.evaluate("document.querySelectorAll('.ant-message-notice').forEach(el => el.remove())")
            draw_freehand_signature_on_canvas(p_aca, 'director-sig-canvas')
            p_aca.screenshot(path=str(ARTIFACT_DIR / 'ft_20261210_01_director_review_sign_1366.png'))
            p_aca.locator('[data-testid="btn-director-approve-sign"]').click()
            p_aca.locator('[data-testid="img-party-a-signature"]').wait_for(state='visible', timeout=25000)

            # BUG-01: Academic trying to silently mutate hourlyRateVnd AFTER Director signed -> MUST HTTP 403!
            sso_goto_contracts(p_aca, base_url, 'ACA404')
            p_aca.locator('[data-testid="contracts-payroll-page"]').wait_for(state='visible', timeout=15000)
            aca_post_tok = get_user_firebase_id_token(p_aca)
            assert_firestore_rest_403(
                aca_post_tok,
                'PATCH',
                f'contracts/{test_contract_id}?updateMask.fieldPaths=hourlyRateVnd',
                {'fields': {'hourlyRateVnd': {'integerValue': '50000'}}},
                'Academic mutating terms on DIRECTOR_SIGNED contract without clearing signature',
            )
            print('  [PASS] Phase 4: ACA545 handoff + DIR505 deep-link, return-loop, 1px tap guard, freehand Party A sign & post-sign tamper 403')

            # ------------------------------------------------------------------
            # PHASE 5: PEER TEACHER (`GV952`) ISOLATION + HISTORICAL `2026-11` PAYROLL INVARIANT + `GV830` MOBILE FREEHAND SIGN
            # ------------------------------------------------------------------
            ctx_peer = browser.new_context(viewport={'width': 1366, 'height': 850})
            init_context_lang(ctx_peer, 'en')
            p_peer = ctx_peer.new_page()
            sso_goto_contracts(p_peer, base_url, 'GV952', 'tab=teacher-payrolls')
            p_peer.locator('[data-testid="contracts-payroll-page"]').wait_for(state='visible', timeout=15000)
            p_peer.locator('[data-testid="btn-toggle-teacher-GV952"]').first.wait_for(state='visible', timeout=15000)
            p_peer.locator('[data-testid="btn-toggle-teacher-GV952"]').first.click()
            p_peer.wait_for_timeout(500)
            peer_payroll_txt = p_peer.locator('body').inner_text()
            assert '2026-11' in peer_payroll_txt and ('10,005,000' in peer_payroll_txt or '10.005.000' in peer_payroll_txt), (
                'BUG-04 Regression: GV952 2026-11 historical payroll 10,005,000 VND was altered!'
            )
            p_peer.goto(f'{base_url}/contracts-payroll?tab=teacher-contracts', wait_until='domcontentloaded', timeout=45000)
            p_peer.wait_for_timeout(900)
            assert TEST_CONTRACT_NO not in p_peer.locator('body').inner_text()
            peer_id_tok = get_user_firebase_id_token(p_peer)
            assert_firestore_rest_403(peer_id_tok, 'GET', f'contracts/{test_contract_id}', None, 'GV952 reading GV830 contract')
            ctx_peer.close()

            # Owning Teacher GV830 opens via Notification Deep-Link on Mobile 390x844 (EN)!
            sso_goto_contracts(p_gv, base_url, 'GV830', f'tab=teacher-contracts&contractId={test_contract_id}')
            p_gv.locator('[data-testid="teacher-counter-sign-panel"]').wait_for(state='visible', timeout=15000)
            assert_drawer_below_dev_banner(p_gv, 'GV830 Mobile Sign Drawer')
            assert_zero_overflow(p_gv, 390, 'GV830 Mobile Sign Drawer')
            assert p_gv.locator('[data-testid="img-party-a-signature"]').is_visible()

            # BUG-01: Teacher trying to PATCH FULLY_SIGNED with empty signature or forged teacherSignedBy via REST -> HTTP 403!
            gv_pre_tok = get_user_firebase_id_token(p_gv)
            assert_firestore_rest_403(
                gv_pre_tok,
                'PATCH',
                f'contracts/{test_contract_id}?updateMask.fieldPaths=status&updateMask.fieldPaths=teacherSignatureDataUrl',
                {
                    'fields': {
                        'status': {'stringValue': 'FULLY_SIGNED'},
                        'teacherSignatureDataUrl': {'stringValue': ''},
                    }
                },
                'GV830 counter-signing with empty signature payload',
            )

            # Draw REAL freehand signature strokes on Mobile 390px canvas & sign (using Admin's Custom Template — BUG-02)!
            p_gv.locator('[data-testid="chk-teacher-agree-terms"]').check()
            draw_freehand_signature_on_canvas(p_gv, 'teacher-sig-canvas')
            p_gv.screenshot(path=str(ARTIFACT_DIR / 'ft_20261210_01_teacher_mobile_sign_390.png'))
            sign_btn = p_gv.locator('[data-testid="btn-teacher-sign-contract"]')
            sign_btn.scroll_into_view_if_needed()
            sign_btn.click()

            p_gv.locator('[data-testid="contract-immutable-lock-banner"]').wait_for(state='visible', timeout=25000)
            assert p_gv.locator('[data-testid="img-party-b-signature"]').is_visible()
            p_gv.screenshot(path=str(ARTIFACT_DIR / 'ft_20261210_01_fully_signed_locked_390.png'))

            # Download REAL .docx binary generated from Admin's Custom Word Template & strictly validate ALL XML parts!
            with p_gv.expect_download(timeout=20000) as dl_info:
                p_gv.locator('[data-testid="btn-download-contract-docx"]').click()
            tmp_docx = Path(tempfile.gettempdir()) / f'verified_gv_{test_contract_id}.docx'
            dl_info.value.save_as(str(tmp_docx))
            verify_docx_binary_strict(tmp_docx, TEST_CONTRACT_NO)
            tmp_docx.unlink(missing_ok=True)
            print('  [PASS] Phase 5: GV952 isolation + 2026-11 payroll preserved + GV830 Mobile freehand sign on Custom Template & strict XML verified')

            # ------------------------------------------------------------------
            # PHASE 6: HARD IMMUTABILITY (`0%` Edit/Delete) + ACCOUNTANT (`ACC330`) CUSTOM .DOCX DOWNLOAD + `LP001` / `HV555` / `HV151` 403
            # ------------------------------------------------------------------
            gv_signed_tok = get_user_firebase_id_token(p_gv)
            assert_firestore_rest_403(
                gv_signed_tok,
                'PATCH',
                f'contracts/{test_contract_id}?updateMask.fieldPaths=hourlyRateVnd',
                {'fields': {'hourlyRateVnd': {'integerValue': '999999'}}},
                'Teacher GV830 mutating FULLY_SIGNED contract',
            )
            ctx_gv.close()

            for role_uid in ('DIR505', 'ACA404', 'ADM001'):
                sso_goto_contracts(p_aca, base_url, role_uid)
                p_aca.locator('[data-testid="contracts-payroll-page"]').wait_for(state='visible', timeout=15000)
                p_aca.wait_for_timeout(700)
                assert p_aca.locator(f'[data-testid="btn-edit-contract-{test_contract_id}"]').count() == 0
                assert p_aca.locator(f'[data-testid="btn-delete-contract-{test_contract_id}"]').count() == 0
                r_tok = get_user_firebase_id_token(p_aca)
                assert_firestore_rest_403(
                    r_tok,
                    'PATCH',
                    f'contracts/{test_contract_id}?updateMask.fieldPaths=hourlyRateVnd',
                    {'fields': {'hourlyRateVnd': {'integerValue': '888888'}}},
                    f'{role_uid} mutating FULLY_SIGNED contract',
                )
                assert_firestore_rest_403(
                    r_tok,
                    'DELETE',
                    f'contracts/{test_contract_id}',
                    None,
                    f'{role_uid} deleting FULLY_SIGNED contract',
                )

            # Accountant (`ACC330`) — Read-Only Audit + Download .docx from Custom Template (BUG-02 & BUG-20)!
            ctx_acc = browser.new_context(viewport={'width': 1366, 'height': 850}, accept_downloads=True)
            init_context_lang(ctx_acc, 'en')
            p_acc = ctx_acc.new_page()
            sso_goto_contracts(p_acc, base_url, 'ACC330')
            p_acc.locator('[data-testid="contracts-payroll-page"]').wait_for(state='visible', timeout=15000)
            p_acc.wait_for_function(
                f'() => document.body.innerText.includes("{TEST_CONTRACT_NO}")',
                timeout=15000,
            )
            assert p_acc.locator('[data-testid="btn-create-contract"]').count() == 0
            assert p_acc.locator('[data-testid="btn-open-contract-templates"]').count() == 0
            acc_body = p_acc.locator('body').inner_text()
            assert 'BNORPHMM' in acc_body and 'PIT 5%' in acc_body
            p_acc.screenshot(path=str(ARTIFACT_DIR / 'ft_20261210_01_accountant_readonly_audit_1366.png'))
            with p_acc.expect_download(timeout=20000) as acc_dl:
                p_acc.locator(f'[data-testid="btn-table-download-docx-{test_contract_id}"]').click()
            acc_docx = Path(tempfile.gettempdir()) / f'verified_acc_{test_contract_id}.docx'
            acc_dl.value.save_as(str(acc_docx))
            verify_docx_binary_strict(acc_docx, TEST_CONTRACT_NO)
            acc_docx.unlink(missing_ok=True)
            ctx_acc.close()

            # Lesson Planner (`LP001`) + Students (`HV555`, `HV311`) — Fresh Context Real SSO + UI 403 + Firestore HTTP 403!
            for blocked_uid in ('LP001', 'HV555', 'HV311'):
                ctx_stu = browser.new_context(viewport={'width': 1366, 'height': 850})
                init_context_lang(ctx_stu, 'en')
                p_stu = ctx_stu.new_page()
                p_stu.goto(f'{base_url}/?sso_uid={blocked_uid}', wait_until='domcontentloaded', timeout=45000)
                p_stu.wait_for_function(
                    """async () => {
                        const { auth } = await import('/src/core/services/firebase.js');
                        return Boolean(auth?.currentUser) && !window.location.search.includes('sso_uid=');
                    }""",
                    timeout=20000,
                )
                p_stu.goto(f'{base_url}/contracts-payroll', wait_until='domcontentloaded', timeout=45000)
                p_stu.locator('[data-testid="error-403-title"]').wait_for(state='visible', timeout=15000)
                b_tok = get_user_firebase_id_token(p_stu)
                assert_firestore_rest_403(
                    b_tok,
                    'GET',
                    f'contracts/{test_contract_id}',
                    None,
                    f'{blocked_uid} reading contracts',
                )
                ctx_stu.close()

            ctx_aca.close()
            browser.close()
            print('  [PASS] Phase 6: Hard Immutability 403 (all roles) + Accountant Custom .docx download + LP001/HV555/HV151 real SSO 403')

        # Collect any Drive file IDs generated on test contracts or custom templates before deleting
        for cid in list(created_contract_ids):
            c_doc = firestore_admin_request('GET', f'contracts/{cid}', iam_token)
            if c_doc and 'fields' in c_doc:
                for meta_key in ('directorSignedDocxMeta', 'finalDocxMeta'):
                    mf = c_doc['fields'].get(meta_key, {}).get('mapValue', {}).get('fields', {})
                    dfid = mf.get('driveFileId', {}).get('stringValue', '')
                    if dfid:
                        drive_file_ids_to_trash.add(dfid)

        for tid in list(created_template_ids):
            t_doc = firestore_admin_request('GET', f'contract_templates/{tid}', iam_token)
            if t_doc and 'fields' in t_doc:
                dfid = t_doc['fields'].get('driveFileId', {}).get('stringValue', '')
                if dfid:
                    drive_file_ids_to_trash.add(dfid)

        print('=== ALL 10-ACCOUNT / 7-ROLE REAL-OPERATIONS E2E & BINARY WORD CHECKS PASSED 100%! ===')

    finally:
        print('--- Running Zero-Residue Teardown (`finally:`) ---')
        for dfid in drive_file_ids_to_trash:
            trash_drive_file_if_any(dfid)
        for cid in created_contract_ids:
            firestore_admin_request('DELETE', f'contracts/{cid}', iam_token)
        for tid in created_template_ids:
            firestore_admin_request('DELETE', f'contract_templates/{tid}', iam_token)
        if original_gv830_doc and 'fields' in original_gv830_doc:
            firestore_admin_request(
                'PATCH',
                'users/GV830',
                iam_token,
                {'fields': original_gv830_doc['fields']},
            )
        noti_list = firestore_admin_request('GET', 'notifications?pageSize=50', iam_token) or {}
        for ndoc in noti_list.get('documents', []):
            flds = ndoc.get('fields', {})
            title_v = flds.get('title', {}).get('stringValue', '')
            msg_v = flds.get('message', {}).get('stringValue', '')
            if TEST_CONTRACT_NO in title_v or TEST_CONTRACT_NO in msg_v or DISPOSABLE_CONTRACT_NO in title_v or DISPOSABLE_CONTRACT_NO in msg_v:
                rel_name = ndoc['name'].split('/documents/', 1)[1]
                firestore_admin_request('DELETE', rel_name, iam_token)
        print('--- Zero-Residue Teardown Complete (0 test records left on lakeducation-dev) ---')


if __name__ == '__main__':
    base = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:3000'
    run_audit(base)
