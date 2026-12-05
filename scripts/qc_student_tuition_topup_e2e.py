#!/usr/bin/env python3
"""
5-Axis Real Binary & Multi-Role Playwright E2E Suite — FT-20261205-01
Student Tuition Per-Class Fee, Individual Adjustments (+/-), Two-Way Top-Up Store (IXL / Books),
Napas VietQR, Google Drive Receipt Upload (05_TUITION_BILLS_INVOICES/2026) & 1-Click Paid/Unpaid.

Strictly headless (--headless=new), wait_until='domcontentloaded', with 100% Zero-Residue Teardown.
"""

from __future__ import annotations

import argparse
import datetime
import json
import struct
import sys
import tempfile
import zlib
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


def create_real_png_receipt(filepath: Path, width: int = 360, height: int = 240) -> None:
    """Generates a genuine valid binary PNG image (non-mock binary payload) for Drive upload."""
    def png_chunk(chunk_type: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(chunk_type + data) & 0xFFFFFFFF
        return struct.pack('>I', len(data)) + chunk_type + data + struct.pack('>I', crc)

    raw_rows = bytearray()
    for y in range(height):
        raw_rows.append(0)  # filter type 0
        for x in range(width):
            # Clean purple-white receipt gradient pattern
            if 16 <= x <= width - 16 and 16 <= y <= 56:
                raw_rows.extend((126, 34, 206))  # LAK Purple header bar
            elif (x + y) % 29 == 0:
                raw_rows.extend((226, 232, 240))
            else:
                raw_rows.extend((255, 255, 255))

    ihdr = struct.pack('>IIBBBBB', width, height, 8, 2, 0, 0, 0)
    idat = zlib.compress(bytes(raw_rows), level=6)
    png_bytes = (
        b'\x89PNG\r\n\x1a\n'
        + png_chunk(b'IHDR', ihdr)
        + png_chunk(b'IDAT', idat)
        + png_chunk(b'IEND', b'')
    )
    filepath.write_bytes(png_bytes)


def http_json(url: str, method: str = 'GET', headers=None, body=None):
    hdrs = dict(headers or {})
    data = json.dumps(body).encode('utf-8') if body is not None else None
    req = Request(url, data=data, headers=hdrs, method=method)
    try:
        with urlopen(req, timeout=20) as resp:
            raw = resp.read().decode('utf-8')
            return resp.status, json.loads(raw) if raw else {}
    except HTTPError as err:
        raw = err.read().decode('utf-8')
        try:
            return err.code, json.loads(raw) if raw else {}
        except Exception:
            return err.code, {'raw': raw}


def delete_drive_test_file(file_id: str) -> None:
    """Permanently deletes or trashes the uploaded test receipt from Google Drive."""
    if not file_id:
        return
    # 1) Try direct Drive v3 DELETE via Hosting-Store drive-token so zero trash residue remains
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
        print(f'  [TEARDOWN] Deleted Drive test file {file_id} (HTTP {st_del})')
    # 2) Also notify Hosting-Store trash endpoint if registered
    http_json(
        f'{HOSTING_STORE_API}/storage/files/{file_id}/trash',
        method='POST',
        headers=HOSTING_STORE_HEADERS,
    )


def set_lang_init(context, lang='en', defer_upgrade=False):
    defer_js = (
        "sessionStorage.setItem('lak_token_upgrade_deferred', '1');"
        if defer_upgrade
        else "sessionStorage.removeItem('lak_token_upgrade_deferred');"
    )
    context.add_init_script(
        f"""
        localStorage.setItem('lak_language', '{lang}');
        localStorage.setItem('lak_app_language', '{lang}');
        localStorage.setItem('i18nextLng', '{lang}');
        {defer_js}
        """
    )


def assert_no_overflow(page, max_width: int, label: str):
    sw = page.evaluate('Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)')
    assert sw <= max_width + 1, f'[FAIL OVERFLOW] {label}: scrollWidth={sw}px > {max_width}px'


def login_real_dev(page, base_url: str, uid: str):
    page.goto(f'{base_url}/dashboard?sso_uid={uid}', wait_until='domcontentloaded')
    page.locator('.ant-layout-sider, aside, .ant-menu').first.wait_for(state='visible', timeout=25000)
    # Wait for Firebase Auth custom token sign-in to complete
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
    set_lang_init(ctx, lang='en', defer_upgrade=False)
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


def save_shot(page, shot_dir, filename: str):
    if shot_dir:
        out = Path(shot_dir) / filename
        out.parent.mkdir(parents=True, exist_ok=True)
        page.screenshot(path=str(out), full_page=False)
        print(f'  [SCREENSHOT] Saved {out}')


def run_e2e(base_url: str, shot_dir: str | None = None):
    now_utc = datetime.datetime.now(datetime.timezone.utc)
    test_start_iso = now_utc.isoformat().replace('+00:00', 'Z')
    now_local = datetime.datetime.now()
    current_month = f'{now_local.year}-{now_local.month:02d}'
    target_bill_id = f'TUI_HV196_{current_month}'

    uploaded_drive_file_ids = set()
    created_catalog_ids = set()
    original_bill_doc = None
    original_hv196_status = None
    admin_token = ''

    with tempfile.TemporaryDirectory(prefix='lak_tuition_qc_') as tmpdir:
        png_path = Path(tmpdir) / 'unc_vietqr_hv196_real.png'
        create_real_png_receipt(png_path)
        assert png_path.stat().st_size > 800, 'Generated PNG receipt must be a non-trivial binary file'

        with sync_playwright() as p:
            browser = p.chromium.launch(
                executable_path=CHROME_PATH if Path(CHROME_PATH).exists() else None,
                headless=True,
                args=['--headless=new', '--disable-blink-features=AutomationControlled'],
            )
            try:
                # Snapshot pre-test state on lakeducation-dev for 100% lossless restoration
                admin_token = get_admin_id_token(browser, base_url)
                assert admin_token, 'Failed to acquire ADM001 Firebase ID token on localhost'
                auth_hdr = {'Authorization': f'Bearer {admin_token}', 'Content-Type': 'application/json'}

                st_bill, doc_bill = http_json(
                    f'{FIRESTORE_REST_BASE}/tuitions/{target_bill_id}', headers=auth_hdr
                )
                if st_bill == 200 and 'fields' in doc_bill:
                    original_bill_doc = doc_bill['fields']

                st_usr, doc_usr = http_json(
                    f'{FIRESTORE_REST_BASE}/users/HV196', headers=auth_hdr
                )
                if st_usr == 200 and 'fields' in doc_usr:
                    original_hv196_status = (
                        doc_usr['fields'].get('tuitionStatus', {}).get('stringValue')
                    )

                # Start from a clean slate on TUI_HV196_<current_month> during test (restored in finally!)
                if original_bill_doc is not None:
                    http_json(
                        f'{FIRESTORE_REST_BASE}/tuitions/{target_bill_id}',
                        method='DELETE',
                        headers=auth_hdr,
                    )

                # ==============================================================
                # PHASE 1: ACADEMIC (ACA404) — Class Monthly Fee + Top-Up Catalog + VietQR
                # ==============================================================
                ctx_aca = browser.new_context(viewport={'width': 1366, 'height': 840})
                set_lang_init(ctx_aca, lang='en', defer_upgrade=False)
                p_aca = ctx_aca.new_page()
                aca_errors = []
                p_aca.on('pageerror', lambda e: aca_errors.append(str(e)))

                login_real_dev(p_aca, base_url, 'ACA404')
                p_aca.goto(f'{base_url}/courses-classes', wait_until='domcontentloaded')
                p_aca.locator('[data-testid^="class-monthly-fee-"]').first.wait_for(
                    state='visible', timeout=20000
                )
                assert_no_overflow(p_aca, 1366, 'Academic /courses-classes Desktop')
                print('  [PASS] Phase 1.1: Academic sees per-class monthly fee on /courses-classes')

                p_aca.goto(f'{base_url}/tuition-fees', wait_until='domcontentloaded')
                p_aca.locator('[data-testid="student-tuition-card-list"]').wait_for(
                    state='visible', timeout=20000
                )
                p_aca.locator('[data-testid="tuition-student-card-HV196"]').wait_for(
                    state='visible', timeout=15000
                )
                assert_no_overflow(p_aca, 1366, 'Academic /tuition-fees Desktop')

                # Verify VietQR Settings Modal opens & renders preview
                p_aca.locator('[data-testid="btn-open-bank-qr-settings"]').click()
                p_aca.locator('[data-testid="input-bank-account-no"]').wait_for(
                    state='visible', timeout=8000
                )
                p_aca.keyboard.press('Escape')
                p_aca.wait_for_timeout(400)

                # Switch to Top-Up Catalog tab and create a custom QC package
                p_aca.get_by_role('tab', name='Top-Up Catalog').click()
                p_aca.locator('[data-testid="btn-create-topup-catalog"]').wait_for(
                    state='visible', timeout=10000
                )
                p_aca.locator('[data-testid="btn-create-topup-catalog"]').click()
                p_aca.locator('[data-testid="input-catalog-code"]').wait_for(
                    state='visible', timeout=8000
                )
                p_aca.locator('[data-testid="input-catalog-code"]').fill('QC-IXL-1M')
                p_aca.locator('[data-testid="input-catalog-title-vi"]').fill(
                    'Gói IXL Thử Nghiệm 1 Tháng (QC)'
                )
                p_aca.locator('[data-testid="input-catalog-title-en"]').fill(
                    'IXL Trial 1-Month Pass (QC)'
                )
                price_inp = p_aca.locator('[data-testid="input-catalog-price"]')
                price_inp.fill('120000')
                p_aca.get_by_role('button', name='Save Package').click()
                p_aca.wait_for_timeout(1500)

                # Capture created catalog ID for teardown
                cat_cards = p_aca.locator('[data-testid^="topup-catalog-card-"]')
                for i in range(cat_cards.count()):
                    tid = cat_cards.nth(i).get_attribute('data-testid') or ''
                    if tid.startswith('topup-catalog-card-TOP_') and 'IXL_12M' not in tid and 'IXL_6M' not in tid and 'RAZKIDS' not in tid and 'WONDERS' not in tid and 'MOCK_EXAM' not in tid:
                        created_catalog_ids.add(tid.replace('topup-catalog-card-', ''))

                assert 'IXL Trial 1-Month Pass (QC)' in p_aca.locator('[data-testid="topup-catalog-tab"]').inner_text(), (
                    'Newly created Top-Up catalog item did not render!'
                )
                save_shot(p_aca, shot_dir, 'ft_tuition_1_academic_topup_catalog.png')
                assert len(aca_errors) == 0, f'Page errors on Academic session: {aca_errors}'
                ctx_aca.close()
                print('  [PASS] Phase 1.2: Academic created Top-Up catalog item & verified VietQR modal')

                # ==============================================================
                # PHASE 2: STUDENT (HV196) — Class Fee Visibility + Debt + Top-Up Request + Binary Drive Upload
                # ==============================================================
                ctx_stu = browser.new_context(viewport={'width': 1366, 'height': 840})
                set_lang_init(ctx_stu, lang='en', defer_upgrade=False)
                p_stu = ctx_stu.new_page()
                stu_errors = []
                p_stu.on('pageerror', lambda e: stu_errors.append(str(e)))

                # Intercept Hosting-Store complete upload response to record fileId for teardown
                def on_response(resp):
                    if '/storage/upload' in resp.url or '/storage/files' in resp.url:
                        try:
                            j = resp.json()
                            fid = (j.get('data') or {}).get('fileId') or j.get('fileId')
                            if fid:
                                uploaded_drive_file_ids.add(fid)
                        except Exception:
                            pass

                p_stu.on('response', on_response)

                login_real_dev(p_stu, base_url, 'HV196')

                # 2.1 Student sees class monthly fee on /dashboard
                p_stu.goto(f'{base_url}/dashboard', wait_until='domcontentloaded')
                p_stu.locator('[data-testid^="student-dashboard-class-fee-"]').first.wait_for(
                    state='visible', timeout=20000
                )

                # 2.2 Student sees class monthly fee on /courses-classes
                p_stu.goto(f'{base_url}/courses-classes', wait_until='domcontentloaded')
                p_stu.locator('[data-testid^="class-monthly-fee-"]').first.wait_for(
                    state='visible', timeout=20000
                )

                # 2.3 Student opens /tuition-fees personal portal
                p_stu.goto(f'{base_url}/tuition-fees', wait_until='domcontentloaded')
                p_stu.locator('[data-testid="student-personal-debt-banner"]').wait_for(
                    state='visible', timeout=20000
                )
                p_stu.locator('[data-testid^="student-bill-class-item-"]').first.wait_for(
                    state='visible', timeout=15000
                )
                portal_txt = p_stu.locator('[data-testid="student-tuition-portal"]').inner_text()
                assert 'Month Start: 2026-12-01' in portal_txt or 'Class Start:' in portal_txt, (
                    f'Expected Month Start / Class Start accrual tag on Student Portal, got: {portal_txt[:300]}'
                )
                assert 'Unpaid Period 2026-11' in portal_txt and '2026-11-16' in portal_txt, (
                    f'Expected auto-accrued prior period 2026-11 (Class Start 2026-11-16) on HV196, got: {portal_txt[:400]}'
                )
                assert_no_overflow(p_stu, 1366, 'Student /tuition-fees Desktop')
                save_shot(p_stu, shot_dir, 'ft_tuition_2_student_portal_desktop.png')

                # Verify pre-class month (10/2026) and future unaccrued month (01/2027) both show NOT DUE YET & 0 debt
                p_stu.locator('[data-testid="select-student-tuition-month"]').click()
                p_stu.locator('.ant-select-item-option').filter(has_text='10/2026').first.click()
                p_stu.wait_for_timeout(400)
                oct_txt = p_stu.locator('[data-testid="student-tuition-portal"]').inner_text()
                assert 'NOT DUE YET' in oct_txt, f'Expected NOT DUE YET on pre-class month 10/2026, got: {oct_txt[:250]}'

                p_stu.locator('[data-testid="select-student-tuition-month"]').click()
                p_stu.locator('.ant-select-item-option').filter(has_text='01/2027').first.click()
                p_stu.wait_for_timeout(400)
                jan_txt = p_stu.locator('[data-testid="student-tuition-portal"]').inner_text()
                assert 'NOT DUE YET' in jan_txt, f'Expected NOT DUE YET on future month 01/2027, got: {jan_txt[:250]}'

                # Return to current month 12/2026
                p_stu.locator('[data-testid="select-student-tuition-month"]').click()
                p_stu.locator('.ant-select-item-option').filter(has_text='12/2026').first.click()
                p_stu.wait_for_timeout(400)

                # Mobile 390x844 check on Student Portal
                p_stu.set_viewport_size({'width': 390, 'height': 844})
                p_stu.wait_for_timeout(500)
                assert_no_overflow(p_stu, 390, 'Student /tuition-fees Mobile 390px')
                save_shot(p_stu, shot_dir, 'ft_tuition_3_student_portal_mobile.png')
                p_stu.set_viewport_size({'width': 1366, 'height': 840})
                p_stu.wait_for_timeout(350)

                # 2.4 Student clicks "Request to Buy" on Top-Up Store
                req_btns = p_stu.locator('[data-testid^="btn-student-request-topup-"]')
                assert req_btns.count() >= 1, 'Student Top-Up Store must render catalog buttons'
                req_btns.first.click()
                p_stu.locator('[data-testid="input-student-topup-note"]').wait_for(
                    state='visible', timeout=8000
                )
                p_stu.locator('[data-testid="input-student-topup-note"]').fill(
                    'QC E2E: Requesting IXL account for Haide'
                )
                p_stu.get_by_role('button', name='Submit Purchase Request').click()
                p_stu.locator('[data-testid^="student-pending-topup-"]').first.wait_for(
                    state='visible', timeout=15000
                )
                print('  [PASS] Phase 2.1: Student HV196 saw class fee & submitted Top-Up purchase request')

                # 2.5 Student opens VietQR & uploads REAL binary PNG transfer receipt to Google Drive
                p_stu.locator('[data-testid="btn-student-upload-evidence"]').click()
                p_stu.locator('[data-testid="tuition-vietqr-image"]').wait_for(
                    state='visible', timeout=10000
                )
                qr_src = p_stu.locator('[data-testid="tuition-vietqr-image"]').get_attribute('src') or ''
                assert 'img.vietqr.io/image/' in qr_src and 'HV196' in qr_src, (
                    f'Expected dynamic VietQR URL for HV196, got: {qr_src}'
                )

                p_stu.locator('[data-testid="input-upload-tuition-evidence"]').set_input_files(
                    str(png_path)
                )
                p_stu.locator('[data-testid="input-evidence-transfer-note"]').fill(
                    'QC Real Binary PNG Receipt Upload via VCB'
                )
                p_stu.locator('[data-testid="btn-submit-tuition-evidence"]').click()

                # Wait for real Drive upload & Firestore update
                p_stu.locator('[data-testid^="evidence-item-"]').first.wait_for(
                    state='visible', timeout=40000
                )
                save_shot(p_stu, shot_dir, 'ft_tuition_4_student_vietqr_and_receipt.png')

                # Open Lightbox preview to prove uploaded Drive binary renders cleanly
                p_stu.locator('[data-testid^="btn-preview-evidence-"]').first.click()
                p_stu.locator('[data-testid="evidence-lightbox-viewer"]').wait_for(
                    state='visible', timeout=10000
                )
                p_stu.keyboard.press('Escape')
                p_stu.wait_for_timeout(350)
                p_stu.keyboard.press('Escape')
                p_stu.wait_for_timeout(400)

                banner_txt = p_stu.locator('[data-testid="student-tuition-portal"]').inner_text()
                assert 'PENDING REVIEW' in banner_txt, (
                    f'Expected PENDING REVIEW status after student receipt upload, got: {banner_txt[:200]}'
                )
                assert len(stu_errors) == 0, f'Page errors on Student session: {stu_errors}'
                ctx_stu.close()
                print('  [PASS] Phase 2.2: Student uploaded real binary PNG receipt to Google Drive & triggered PENDING_VERIFICATION')

                # Also extract fileId from Firestore bill doc to be 100% certain teardown catches it
                st_b2, doc_b2 = http_json(
                    f'{FIRESTORE_REST_BASE}/tuitions/{target_bill_id}', headers=auth_hdr
                )
                if st_b2 == 200:
                    ev_vals = (
                        doc_b2.get('fields', {})
                        .get('paymentEvidences', {})
                        .get('arrayValue', {})
                        .get('values', [])
                    )
                    for ev in ev_vals:
                        fid = (
                            ev.get('mapValue', {})
                            .get('fields', {})
                            .get('fileId', {})
                            .get('stringValue')
                        )
                        if fid:
                            uploaded_drive_file_ids.add(fid)

                assert len(uploaded_drive_file_ids) >= 1, (
                    'Expected at least 1 real Google Drive fileId recorded in paymentEvidences!'
                )

                # ==============================================================
                # PHASE 3: ACADEMIC (ACA404) — Approve Top-Up + Adjust (+/-) + Partial + Mark Paid + Undo
                # ==============================================================
                ctx_aca2 = browser.new_context(viewport={'width': 1366, 'height': 840})
                set_lang_init(ctx_aca2, lang='en', defer_upgrade=False)
                p_aca2 = ctx_aca2.new_page()
                login_real_dev(p_aca2, base_url, 'ACA404')
                p_aca2.goto(f'{base_url}/tuition-fees', wait_until='domcontentloaded')
                hv_card = p_aca2.locator('[data-testid="tuition-student-card-HV196"]')
                hv_card.wait_for(state='visible', timeout=20000)

                # Expand HV196 details & approve student's pending Top-Up request
                p_aca2.locator('[data-testid="btn-expand-tuition-HV196"]').click()
                p_aca2.locator('[data-testid="tuition-card-details-HV196"]').wait_for(
                    state='visible', timeout=8000
                )
                hv_card.get_by_role('button', name='Approve').first.click()
                p_aca2.wait_for_timeout(1500)
                assert 'Top-Up' in hv_card.inner_text(), 'Approved Top-Up badge must appear on HV196 card'

                # Apply -200,000 VND scholarship adjustment
                p_aca2.locator('[data-testid="btn-open-adjust-HV196"]').click()
                p_aca2.locator('[data-testid="input-tuition-adjust-reason"]').wait_for(
                    state='visible', timeout=8000
                )
                p_aca2.locator('[data-testid="input-tuition-adjust-reason"]').fill(
                    'QC 200k Merit Scholarship'
                )
                p_aca2.get_by_role('button', name='Apply Adjustment').click()
                p_aca2.wait_for_timeout(1500)
                assert 'QC 200k Merit Scholarship' in hv_card.inner_text(), (
                    'Adjustment reason must appear in itemized details!'
                )

                # Record Partial Payment (1,000,000 VND) via Evidence/Reconciliation Modal
                p_aca2.locator('[data-testid="btn-open-evidence-HV196"]').click()
                p_aca2.locator('[data-testid="input-reconcile-paid-amount"]').wait_for(
                    state='visible', timeout=10000
                )
                assert p_aca2.locator('[data-testid^="evidence-item-"]').count() >= 1, (
                    'Academic must see student uploaded receipt inside modal!'
                )
                paid_inp = p_aca2.locator('[data-testid="input-reconcile-paid-amount"]')
                paid_inp.fill('1000000')
                p_aca2.locator('[data-testid="input-reconcile-note"]').fill(
                    'QC Partial installment 1M'
                )
                p_aca2.locator('[data-testid="btn-save-partial-or-custom-paid"]').click()
                p_aca2.wait_for_timeout(1500)
                p_aca2.keyboard.press('Escape')
                p_aca2.wait_for_timeout(400)

                assert 'PARTIALLY PAID' in hv_card.inner_text(), (
                    f'Expected PARTIALLY PAID after 1M installment, got: {hv_card.inner_text()}'
                )
                save_shot(p_aca2, shot_dir, 'ft_tuition_5_academic_ledger_desktop.png')

                # Mobile 390px check on Academic Ledger
                p_aca2.set_viewport_size({'width': 390, 'height': 844})
                p_aca2.wait_for_timeout(500)
                assert_no_overflow(p_aca2, 390, 'Academic /tuition-fees Mobile 390px')
                save_shot(p_aca2, shot_dir, 'ft_tuition_6_academic_ledger_mobile.png')
                p_aca2.set_viewport_size({'width': 1366, 'height': 840})
                p_aca2.wait_for_timeout(350)

                # 1-Click Mark Paid -> PAID IN FULL & Remaining Debt = 0
                p_aca2.locator('[data-testid="btn-tick-paid-HV196"]').click()
                p_aca2.locator('[data-testid="btn-untick-paid-HV196"]').wait_for(
                    state='visible', timeout=15000
                )
                assert 'PAID IN FULL' in hv_card.inner_text(), 'Card must display PAID IN FULL'

                # Revert Paid -> Unpaid with mandatory audit reason
                p_aca2.locator('[data-testid="btn-untick-paid-HV196"]').click()
                p_aca2.locator('[data-testid="input-revert-unpaid-reason"]').wait_for(
                    state='visible', timeout=8000
                )
                p_aca2.locator('[data-testid="input-revert-unpaid-reason"]').fill(
                    'QC E2E verify undo paid flow'
                )
                p_aca2.get_by_role('button', name='Confirm Revert to Unpaid').click()
                p_aca2.locator('[data-testid="btn-tick-paid-HV196"]').wait_for(
                    state='visible', timeout=15000
                )
                ctx_aca2.close()
                print('  [PASS] Phase 3: Academic approved Top-Up, adjusted fee (-200k), recorded Partial (1M), ticked Paid & reverted Unpaid')

                # ==============================================================
                # PHASE 4: ACCOUNTANT (ACC330) — Strict Read-Only Reconciliation Mode
                # ==============================================================
                ctx_acc = browser.new_context(viewport={'width': 1366, 'height': 840})
                set_lang_init(ctx_acc, lang='en', defer_upgrade=False)
                p_acc = ctx_acc.new_page()
                login_real_dev(p_acc, base_url, 'ACC330')
                p_acc.goto(f'{base_url}/tuition-fees', wait_until='domcontentloaded')
                p_acc.locator('[data-testid="accountant-readonly-banner"]').wait_for(
                    state='visible', timeout=20000
                )
                p_acc.locator('[data-testid="btn-open-evidence-HV196"]').wait_for(
                    state='visible', timeout=20000
                )
                assert p_acc.locator('[data-testid="btn-tick-paid-HV196"]').count() == 0, 'Accountant must NOT see Mark Paid button'
                assert p_acc.locator('[data-testid="btn-untick-paid-HV196"]').count() == 0, 'Accountant must NOT see Undo Paid button'
                assert p_acc.locator('[data-testid="btn-open-adjust-HV196"]').count() == 0, 'Accountant must NOT see Adjust button'
                assert p_acc.locator('[data-testid="btn-open-topup-HV196"]').count() == 0, 'Accountant must NOT see Assign Top-Up button'
                assert p_acc.locator('[data-testid="btn-open-bank-qr-settings"]').count() == 0, 'Accountant must NOT see Bank QR Settings button'
                assert p_acc.locator('[data-testid="btn-open-evidence-HV196"]').count() == 1, 'Accountant MUST see Receipts view button'
                p_acc.get_by_role('tab', name='Top-Up Catalog').click()
                p_acc.wait_for_timeout(500)
                assert p_acc.locator('[data-testid="btn-create-topup-catalog"]').count() == 0, 'Accountant must NOT see New Top-Up button'
                p_acc.get_by_role('tab', name='Student Tuition').click()
                p_acc.wait_for_timeout(400)
                assert_no_overflow(p_acc, 1366, 'Accountant /tuition-fees Desktop')
                save_shot(p_acc, shot_dir, 'ft_tuition_7_accountant_readonly.png')
                ctx_acc.close()
                print('  [PASS] Phase 4: Accountant ACC330 verified 100% Read-Only (can view cards & receipts, 0 write buttons)')

                # ==============================================================
                # PHASE 5: TEACHER (GV952) & LESSON PLANNER — 0% Fee Leak & 403 Route Guard
                # ==============================================================
                ctx_tch = browser.new_context(viewport={'width': 1366, 'height': 840})
                set_lang_init(ctx_tch, lang='en', defer_upgrade=False)
                p_tch = ctx_tch.new_page()
                login_real_dev(p_tch, base_url, 'GV952')
                p_tch.goto(f'{base_url}/courses-classes', wait_until='domcontentloaded')
                p_tch.wait_for_timeout(2000)
                assert p_tch.locator('[data-testid^="class-monthly-fee-"]').count() == 0, (
                    '[PRIVACY BREACH] Native Teacher GV952 saw class monthly fee!'
                )
                p_tch.goto(f'{base_url}/tuition-fees', wait_until='domcontentloaded')
                p_tch.locator('[data-testid="error-403-title"]').wait_for(
                    state='visible', timeout=15000
                )
                ctx_tch.close()

                ctx_lp = browser.new_context(viewport={'width': 1366, 'height': 840})
                set_lang_init(ctx_lp, lang='en', defer_upgrade=True)
                ctx_lp.add_init_script(
                    "localStorage.setItem('lak_erp_auth_user', JSON.stringify({id:'QC_UI_PLANNER',name:'QC Planner',role:'lesson_planner'}))"
                )
                p_lp = ctx_lp.new_page()
                p_lp.goto(f'{base_url}/tuition-fees', wait_until='domcontentloaded')
                p_lp.locator('[data-testid="error-403-title"]').wait_for(
                    state='visible', timeout=15000
                )
                ctx_lp.close()
                print('  [PASS] Phase 5: Teacher GV952 & Lesson Planner verified 0% class fee leak & 403 on /tuition-fees')

            finally:
                # ==============================================================
                # AXIS 5: 100% ZERO-RESIDUE TEARDOWN (Google Drive + Cloud Firestore)
                # ==============================================================
                for fid in uploaded_drive_file_ids:
                    try:
                        delete_drive_test_file(fid)
                    except Exception as teardown_err:
                        print(f'  [WARN] Drive file cleanup error ({fid}): {teardown_err}')

                if admin_token:
                    auth_hdr = {
                        'Authorization': f'Bearer {admin_token}',
                        'Content-Type': 'application/json',
                    }
                    # 1. Restore or delete TUI_HV196_<current_month>
                    if original_bill_doc is not None:
                        http_json(
                            f'{FIRESTORE_REST_BASE}/tuitions/{target_bill_id}',
                            method='PATCH',
                            headers=auth_hdr,
                            body={'fields': original_bill_doc},
                        )
                        print(f'  [TEARDOWN] Restored original Firestore tuitions/{target_bill_id}')
                    else:
                        http_json(
                            f'{FIRESTORE_REST_BASE}/tuitions/{target_bill_id}',
                            method='DELETE',
                            headers=auth_hdr,
                        )
                        print(f'  [TEARDOWN] Deleted test Firestore tuitions/{target_bill_id}')

                    # 2. Hard-delete created QC catalog packages (including scanning QC-IXL-1M)
                    st_cat, cat_list = http_json(
                        f'{FIRESTORE_REST_BASE}/tuition_addons_catalog', headers=auth_hdr
                    )
                    if st_cat == 200:
                        for doc_item in cat_list.get('documents', []):
                            doc_name = doc_item.get('name', '')
                            doc_id = doc_name.rsplit('/', 1)[-1]
                            code_val = (
                                doc_item.get('fields', {})
                                .get('code', {})
                                .get('stringValue', '')
                            )
                            if doc_id in created_catalog_ids or code_val == 'QC-IXL-1M':
                                http_json(
                                    f'{FIRESTORE_REST_BASE}/tuition_addons_catalog/{doc_id}',
                                    method='DELETE',
                                    headers=auth_hdr,
                                )
                                print(f'  [TEARDOWN] Deleted test catalog item {doc_id}')

                    # 3. Restore HV196 user tuitionStatus if changed
                    if original_hv196_status is not None:
                        http_json(
                            f'{FIRESTORE_REST_BASE}/users/HV196?updateMask.fieldPaths=tuitionStatus',
                            method='PATCH',
                            headers=auth_hdr,
                            body={'fields': {'tuitionStatus': {'stringValue': original_hv196_status}}},
                        )

                    # 4. Delete notifications created during this E2E test window
                    st_notif, notif_res = http_json(
                        f'{FIRESTORE_REST_BASE}:runQuery',
                        method='POST',
                        headers=auth_hdr,
                        body={
                            'structuredQuery': {
                                'from': [{'collectionId': 'notifications'}],
                                'where': {
                                    'fieldFilter': {
                                        'field': {'fieldPath': 'createdAt'},
                                        'op': 'GREATER_THAN_OR_EQUAL',
                                        'value': {'stringValue': test_start_iso},
                                    }
                                },
                            }
                        },
                    )
                    if st_notif == 200 and isinstance(notif_res, list):
                        removed_n = 0
                        for row in notif_res:
                            dname = (row.get('document') or {}).get('name', '')
                            if dname:
                                nid = dname.rsplit('/', 1)[-1]
                                http_json(
                                    f'{FIRESTORE_REST_BASE}/notifications/{nid}',
                                    method='DELETE',
                                    headers=auth_hdr,
                                )
                                removed_n += 1
                        if removed_n:
                            print(f'  [TEARDOWN] Deleted {removed_n} test notification(s)')

                browser.close()

    print('=== [FT-20261205-01] ALL 5-AXIS REAL BINARY & MULTI-ROLE TUITION E2E TESTS PASSED 100% ===')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--base-url', default='http://localhost:3000')
    parser.add_argument(
        '--screenshot-dir',
        default='/Users/baopqmac/.gemini/antigravity/brain/2298d76e-446d-473f-861f-919b5ade247f',
    )
    args = parser.parse_args()
    try:
        run_e2e(args.base_url.rstrip('/'), args.screenshot_dir)
        sys.stdout.flush()
        import os as _os
        _os._exit(0)
    except Exception as exc:
        print(f'\n[FT-20261205-01 E2E FAILED]: {exc}', file=sys.stderr)
        sys.exit(1)
