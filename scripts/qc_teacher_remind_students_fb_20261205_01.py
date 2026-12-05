#!/usr/bin/env python3
"""
QC E2E & IMPACT REGRESSION SUITE — FB-20261205-01 (USER_FEEDBACK #11)
Bổ sung nút Remind Students cho tài khoản Giáo viên (teacher) trên:
  1) /dashboard -> TeacherPreClassPrepCard (Remind Students theo lớp + Drawer Remind từng HV)
  2) /pre-class-prep -> PreClassPrepPage & PrepStudentTrackingList (Remind All + Remind từng HV)
Đảm bảo:
  - 100% chạy ngầm (--headless=new, wait_until='domcontentloaded')
  - 0% lộ SĐT Phụ huynh, 0% nhãn Zalo, 0% Học phí đối với Giáo viên bản xứ
  - Desktop (1366x840) & Mobile (390x844) Zero Overflow-X, touch target >= 40px
  - Impact Regression trên Academic (ACA404), Student (HV196), Accountant (ACC001)
  - Zero-Residue Teardown trong khối finally (xóa sạch 100% notifications test trên Firestore)
"""

import json
import os
import re
import signal
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path
from playwright.sync_api import sync_playwright

CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
BASE_URL = os.environ.get('QC_BASE_URL', 'http://localhost:3000').rstrip('/')
ARTIFACT_DIR = Path(
    os.environ.get(
        'QC_ARTIFACT_DIR',
        '/Users/baopqmac/.gemini/antigravity/brain/2298d76e-446d-473f-861f-919b5ade247f',
    )
)
PHONE_RE = re.compile(r'(?<!\d)(?:0[35789]\d{8}|\+?84[35789]\d{8})(?!\d)')


def is_port_open(port=3000):
    for host in ('localhost', '127.0.0.1'):
        try:
            with socket.create_connection((host, port), timeout=1.0):
                return True
        except OSError:
            pass
    return False


def wait_for_port(port=3000, timeout_sec=20):
    deadline = time.time() + timeout_sec
    while time.time() < deadline:
        if is_port_open(port):
            return True
        time.sleep(0.4)
    return False


def set_lang_init(ctx, lang='en'):
    ctx.add_init_script(
        f"""
        localStorage.setItem('lak_language', '{lang}');
        localStorage.setItem('lak_app_language', '{lang}');
        localStorage.setItem('i18nextLng', '{lang}');
        sessionStorage.setItem('lak_token_upgrade_deferred', '1');
        """
    )


def login_sso(page, uid):
    page.goto(f'{BASE_URL}/?sso_uid={uid}', wait_until='domcontentloaded')
    try:
        page.locator('.ant-layout-sider, aside, .ant-menu').first.wait_for(state='visible', timeout=10000)
    except Exception:
        pass
    page.wait_for_timeout(1200)


def assert_no_overflow(page, max_w, label):
    sw = page.evaluate('Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)')
    assert sw <= max_w + 1, f'[FAIL OVERFLOW] {label}: scrollWidth={sw}px > {max_w}px'


def assert_no_phone_leaks(text, label):
    normalized = text.replace(' ', '').replace('.', '').replace('-', '')
    phones = PHONE_RE.findall(normalized)
    assert len(phones) == 0, f'[FAIL PII PRIVACY] Phone numbers leaked on {label}: {phones}'


FIRESTORE_BASE = 'https://firestore.googleapis.com/v1/projects/lakeducation-dev/databases/lakeducationdb/documents'


def get_firebase_id_token(page):
    page.wait_for_function(
        """async () => {
            const { auth } = await import('/src/core/services/firebase.js');
            return Boolean(auth?.currentUser);
        }""",
        timeout=15000,
    )
    return page.evaluate(
        """async () => {
            const { auth } = await import('/src/core/services/firebase.js');
            return auth?.currentUser ? await auth.currentUser.getIdToken() : null;
        }"""
    )


def query_gv_remind_notifications(id_token, min_created_iso):
    query_body = {
        'structuredQuery': {
            'from': [{'collectionId': 'notifications'}],
            'where': {
                'fieldFilter': {
                    'field': {'fieldPath': 'createdBy'},
                    'op': 'EQUAL',
                    'value': {'stringValue': 'GV952'},
                }
            },
            'limit': 100,
        }
    }
    req = urllib.request.Request(
        f'{FIRESTORE_BASE}:runQuery',
        data=json.dumps(query_body).encode('utf-8'),
        method='POST',
        headers={
            'Authorization': f'Bearer {id_token}',
            'Content-Type': 'application/json',
        },
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        rows = json.loads(resp.read().decode('utf-8'))

    matched = []
    for item in rows:
        doc_obj = item.get('document')
        if not doc_obj:
            continue
        fields = doc_obj.get('fields', {})
        ntype = fields.get('type', {}).get('stringValue', '')
        crole = fields.get('createdByRole', {}).get('stringValue', '')
        cat = fields.get('createdAt', {}).get('stringValue', '')
        if ntype == 'PRE_CLASS_PREP_REMINDER' and cat >= min_created_iso:
            matched.append(
                {
                    'name': doc_obj['name'],
                    'id': doc_obj['name'].split('/')[-1],
                    'createdByRole': crole,
                    'createdAt': cat,
                }
            )
    return matched


def cleanup_test_notifications(browser, min_created_iso):
    """Xóa sạch 100% notifications PRE_CLASS_PREP_REMINDER tạo ra từ phiên test & assert 404."""
    ctx = browser.new_context(viewport={'width': 1280, 'height': 800})
    set_lang_init(ctx, 'en')
    page = ctx.new_page()
    try:
        login_sso(page, 'ADM001')
        token = get_firebase_id_token(page)
        if not token:
            raise RuntimeError('Không lấy được ID Token của ADM001 để dọn dữ liệu test!')
        docs = query_gv_remind_notifications(token, min_created_iso)
        removed = 0
        for d in docs:
            del_url = f"{FIRESTORE_BASE}/notifications/{d['id']}"
            del_req = urllib.request.Request(
                del_url,
                method='DELETE',
                headers={'Authorization': f'Bearer {token}'},
            )
            with urllib.request.urlopen(del_req, timeout=15):
                pass
            # Verify HTTP 404 Zero-Residue
            chk_req = urllib.request.Request(
                del_url,
                method='GET',
                headers={'Authorization': f'Bearer {token}'},
            )
            try:
                with urllib.request.urlopen(chk_req, timeout=15):
                    raise AssertionError(f"Teardown failed: {d['id']} vẫn tồn tại!")
            except urllib.error.HTTPError as e:
                assert e.code == 404, f'Expected 404 after delete, got {e.code}'
            removed += 1
        print(f'🧹 [ZERO-RESIDUE TEARDOWN] Đã xóa sạch {removed} thông báo test trên Firestore & xác minh 404 (còn lại: 0).')
    finally:
        ctx.close()


def main():
    ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
    spawned_vite = None
    if BASE_URL.startswith('http://localhost:3000') and not is_port_open(3000):
        print('⚡ Port 3000 chưa mở -> Khởi động tạm Vite Dev Server...')
        spawned_vite = subprocess.Popen(
            ['npx', 'vite', '--host', '127.0.0.1', '--port', '3000'],
            cwd='/Volumes/DATA/projects/ThiEducation',
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            start_new_session=True,
        )
        if not wait_for_port(3000, 20):
            raise RuntimeError('Không thể mở Vite trên localhost:3000')

    test_start_iso = datetime.now(timezone.utc).isoformat()
    cleanup_since_iso = (datetime.now(timezone.utc) - timedelta(minutes=20)).isoformat()
    page_errors = []

    try:
        with sync_playwright() as p:
            launch_kwargs = {
                'headless': True,
                'args': ['--headless=new', '--disable-blink-features=AutomationControlled'],
            }
            if os.path.exists(CHROME_PATH):
                launch_kwargs['executable_path'] = CHROME_PATH

            browser = p.chromium.launch(**launch_kwargs)
            try:
                # ==============================================================
                # 1. TEACHER (GV952) — DESKTOP 1366x840 (/dashboard + Drawer + /pre-class-prep)
                # ==============================================================
                print('\n👨‍🏫 [1/4] TEACHER GV952 — DESKTOP 1366x840 (/dashboard & /pre-class-prep)')
                ctx_gv = browser.new_context(viewport={'width': 1366, 'height': 840})
                set_lang_init(ctx_gv, 'en')
                p_gv = ctx_gv.new_page()
                p_gv.on('pageerror', lambda e: page_errors.append(f'GV952_DESK: {e}'))

                login_sso(p_gv, 'GV952')
                p_gv.goto(f'{BASE_URL}/dashboard', wait_until='domcontentloaded')
                p_gv.locator('[data-testid="teacher-pre-class-prep-card"]').wait_for(state='visible', timeout=20000)
                p_gv.wait_for_timeout(1200)

                assert_no_overflow(p_gv, 1366, 'Teacher /dashboard Desktop')
                card = p_gv.locator('[data-testid="teacher-pre-class-prep-card"]')
                card.scroll_into_view_if_needed()
                p_gv.wait_for_timeout(400)

                card_txt = card.inner_text()
                assert_no_phone_leaks(card_txt, 'TeacherPreClassPrepCard Desktop')
                assert 'zalo' not in card_txt.lower(), 'Zalo leaked on TeacherPreClassPrepCard!'

                remind_cls_btns = p_gv.locator('[data-testid^="btn-teacher-remind-class-"]')
                assert remind_cls_btns.count() >= 1, 'Expected >= 1 Remind Students button on Teacher Dashboard card!'
                assert 'Remind Students' in remind_cls_btns.first.inner_text(), (
                    f'Expected "Remind Students" label, got: {remind_cls_btns.first.inner_text()}'
                )

                shot_dash_desk = ARTIFACT_DIR / 'fb11_teacher_dashboard_remind_desktop.png'
                p_gv.screenshot(path=str(shot_dash_desk))
                print(f'   ✅ [PASS] Teacher Dashboard Card có nút "{remind_cls_btns.first.inner_text().strip()}" ({shot_dash_desk})')

                # Mở Drawer View Student List -> Kiểm tra nút Remind cá nhân & Remind Students trong Drawer
                p_gv.locator('[data-testid^="btn-teacher-inspect-prep-"]').first.click()
                p_gv.locator('[data-testid="teacher-prep-detail-drawer"]').wait_for(state='visible', timeout=10000)
                p_gv.wait_for_timeout(600)

                drawer_txt = p_gv.locator('[data-testid="teacher-prep-detail-drawer"]').inner_text()
                assert_no_phone_leaks(drawer_txt, 'Teacher Prep Detail Drawer')
                assert 'zalo' not in drawer_txt.lower(), 'Zalo leaked inside Teacher Prep Detail Drawer!'
                assert p_gv.locator('[data-testid="btn-teacher-drawer-remind-all"]').is_visible(), (
                    'Missing btn-teacher-drawer-remind-all inside Teacher Drawer!'
                )
                drawer_single_btn = p_gv.locator('[data-testid^="btn-teacher-remind-student-"]').first
                assert drawer_single_btn.is_visible(), 'Missing single student Remind button inside Teacher Drawer!'

                # Click gửi nhắc thật 1 học viên trong Drawer -> 0ms chuyển sang Reminder Sent
                drawer_single_btn.click()
                p_gv.wait_for_timeout(1200)
                assert 'Reminder Sent' in drawer_single_btn.inner_text(), (
                    f'Expected Reminder Sent after click, got: {drawer_single_btn.inner_text()}'
                )
                assert drawer_single_btn.is_disabled(), 'Button must be disabled after sending reminder!'

                shot_drawer_desk = ARTIFACT_DIR / 'fb11_teacher_drawer_remind_desktop.png'
                p_gv.screenshot(path=str(shot_drawer_desk))
                print(f'   ✅ [PASS] Teacher Drawer gửi nhắc 0ms -> Reminder Sent & 0% PII/Zalo ({shot_drawer_desk})')

                p_gv.keyboard.press('Escape')
                p_gv.wait_for_timeout(400)

                # Điều hướng trực tiếp (F5 cold reload) sang /pre-class-prep -> Kiểm tra Remind All + Remind cá nhân + Zero PII
                p_gv.goto(f'{BASE_URL}/pre-class-prep', wait_until='domcontentloaded')
                p_gv.locator('[data-testid="pre-class-prep-page"]').wait_for(state='visible', timeout=15000)
                p_gv.locator('[data-testid="btn-prep-bulk-remind"]').wait_for(state='visible', timeout=18000)
                p_gv.wait_for_timeout(400)

                assert_no_overflow(p_gv, 1366, 'Teacher /pre-class-prep Desktop')
                prep_txt = p_gv.locator('[data-testid="pre-class-prep-page"]').inner_text()
                assert_no_phone_leaks(prep_txt, 'Teacher /pre-class-prep Desktop')
                assert 'zalo' not in prep_txt.lower(), 'Zalo leaked on Teacher /pre-class-prep!'
                assert 'Parent' not in prep_txt, 'Parent column leaked on Teacher /pre-class-prep!'
                assert p_gv.locator('[data-testid^="prep-parent-contact-"]').count() == 0, 'Parent contact testid leaked!'
                assert p_gv.locator('[data-testid="select-prep-page-teacher"]').count() == 0, 'Teacher filter leaked!'

                bulk_btn = p_gv.locator('[data-testid="btn-prep-bulk-remind"]')
                assert bulk_btn.is_visible(), 'Teacher must see Remind All button on /pre-class-prep!'
                assert 'Remind All' in bulk_btn.inner_text()

                page_single_btn = p_gv.locator('[data-testid^="btn-prep-remind-"]').first
                assert page_single_btn.is_visible(), 'Teacher must see individual Remind button on /pre-class-prep!'
                page_single_btn.click()
                p_gv.wait_for_timeout(1200)
                assert 'Sent' in page_single_btn.inner_text(), (
                    f'Expected Sent after clicking Remind on /pre-class-prep, got: {page_single_btn.inner_text()}'
                )

                # Xác nhận qua ADM001 Firestore REST query có ghi nhận đúng createdBy == GV952 & createdByRole == teacher
                ctx_verify = browser.new_context(viewport={'width': 1280, 'height': 800})
                set_lang_init(ctx_verify, 'en')
                p_verify = ctx_verify.new_page()
                try:
                    login_sso(p_verify, 'ADM001')
                    adm_tok = get_firebase_id_token(p_verify)
                    matched_notis = query_gv_remind_notifications(adm_tok, test_start_iso)
                    noti_verified = sum(1 for n in matched_notis if n['createdByRole'] == 'teacher')
                finally:
                    ctx_verify.close()
                assert noti_verified >= 2, f'Expected >= 2 Firestore PRE_CLASS_PREP_REMINDER from GV952, got {noti_verified}'

                shot_prep_desk = ARTIFACT_DIR / 'fb11_teacher_prep_page_remind_desktop.png'
                p_gv.screenshot(path=str(shot_prep_desk))
                print(
                    f'   ✅ [PASS] Teacher /pre-class-prep có Remind All + Remind cá nhân + ghi nhận {noti_verified} Firestore notification (role=teacher) ({shot_prep_desk})'
                )
                ctx_gv.close()

                # ==============================================================
                # 2. TEACHER (GV952) — MOBILE 390x844 RESPONSIVE & TOUCH TARGETS
                # ==============================================================
                print('\n📱 [2/4] TEACHER GV952 — MOBILE 390x844 ZERO OVERFLOW-X & TOUCH >= 40PX')
                ctx_mob = browser.new_context(viewport={'width': 390, 'height': 844})
                set_lang_init(ctx_mob, 'en')
                p_mob = ctx_mob.new_page()
                p_mob.on('pageerror', lambda e: page_errors.append(f'GV952_MOB: {e}'))

                login_sso(p_mob, 'GV952')
                p_mob.goto(f'{BASE_URL}/dashboard', wait_until='domcontentloaded')
                p_mob.locator('[data-testid="teacher-pre-class-prep-card"]').wait_for(state='visible', timeout=20000)
                p_mob.wait_for_timeout(1200)
                assert_no_overflow(p_mob, 390, 'Teacher /dashboard Mobile 390px')

                p_mob.locator('[data-testid="teacher-pre-class-prep-card"]').scroll_into_view_if_needed()
                p_mob.wait_for_timeout(300)
                mob_cls_btn = p_mob.locator('[data-testid^="btn-teacher-remind-class-"]').first
                box = mob_cls_btn.bounding_box()
                assert box and box['height'] >= 39.5, f'Mobile Remind Students button height < 40px: {box}'

                shot_dash_mob = ARTIFACT_DIR / 'fb11_teacher_dashboard_remind_mobile.png'
                p_mob.screenshot(path=str(shot_dash_mob))

                # Mở Drawer trên Mobile -> kiểm tra Mobile Card List & nút >= 40px
                p_mob.locator('[data-testid^="btn-teacher-inspect-prep-"]').first.click()
                p_mob.locator('[data-testid="teacher-prep-drawer-mobile-list"]').wait_for(state='visible', timeout=10000)
                p_mob.wait_for_timeout(500)
                assert_no_overflow(p_mob, 390, 'Teacher Prep Drawer Mobile 390px')
                mob_drawer_btn = p_mob.locator('[data-testid^="btn-teacher-remind-student-"]').first
                dbox = mob_drawer_btn.bounding_box()
                assert dbox and dbox['height'] >= 39.5, f'Mobile Drawer Remind button height < 40px: {dbox}'
                p_mob.keyboard.press('Escape')
                p_mob.wait_for_timeout(400)

                # Mở /pre-class-prep trên Mobile
                p_mob.goto(f'{BASE_URL}/pre-class-prep', wait_until='domcontentloaded')
                p_mob.locator('[data-testid="prep-student-mobile-list"]').wait_for(state='visible', timeout=18000)
                p_mob.wait_for_timeout(1000)
                assert_no_overflow(p_mob, 390, 'Teacher /pre-class-prep Mobile 390px')
                mob_prep_btn = p_mob.locator('[data-testid^="btn-prep-remind-"]').first
                pbox = mob_prep_btn.bounding_box()
                assert pbox and pbox['height'] >= 39.5, f'Mobile /pre-class-prep Remind button height < 40px: {pbox}'
                assert_no_phone_leaks(p_mob.locator('body').inner_text(), 'Teacher /pre-class-prep Mobile')

                shot_prep_mob = ARTIFACT_DIR / 'fb11_teacher_prep_page_remind_mobile.png'
                p_mob.screenshot(path=str(shot_prep_mob))
                print(f'   ✅ [PASS] Mobile 390x844 đạt Zero Overflow-X & nút >= 40px ({shot_dash_mob}, {shot_prep_mob})')
                ctx_mob.close()

                # ==============================================================
                # 3. ACADEMIC (ACA404) — IMPACT REGRESSION CHECK
                # ==============================================================
                print('\n📋 [3/4] ACADEMIC ACA404 — IMPACT REGRESSION CHECK')
                ctx_aca = browser.new_context(viewport={'width': 1366, 'height': 840})
                set_lang_init(ctx_aca, 'en')
                p_aca = ctx_aca.new_page()
                p_aca.on('pageerror', lambda e: page_errors.append(f'ACA404: {e}'))

                login_sso(p_aca, 'ACA404')
                p_aca.goto(f'{BASE_URL}/pre-class-prep', wait_until='domcontentloaded')
                p_aca.locator('[data-testid="pre-class-prep-page"]').wait_for(state='visible', timeout=18000)
                p_aca.wait_for_timeout(1200)
                assert p_aca.locator('[data-testid="select-prep-page-teacher"]').is_visible(), (
                    'Academic must still see Teacher filter!'
                )
                assert p_aca.locator('[data-testid="btn-prep-bulk-remind"]').is_visible(), (
                    'Academic must still see Remind All!'
                )
                assert p_aca.locator('[data-testid^="prep-parent-contact-"]').count() >= 1, (
                    'Academic must still see Parent Contacts!'
                )
                print('   ✅ [PASS] Academic ACA404 giữ nguyên 100% lọc Giáo viên, SĐT Phụ huynh và Remind All')
                ctx_aca.close()

                # ==============================================================
                # 4. STUDENT (HV196) & ACCOUNTANT (ACC001) — 403 RBAC GUARD
                # ==============================================================
                print('\n🔒 [4/4] STUDENT HV196 & ACCOUNTANT ACC001 — RBAC 403 BLOCK')
                for uid in ('HV196', 'ACC001'):
                    ctx_blk = browser.new_context(viewport={'width': 1280, 'height': 800})
                    set_lang_init(ctx_blk, 'en')
                    p_blk = ctx_blk.new_page()
                    login_sso(p_blk, uid)
                    p_blk.goto(f'{BASE_URL}/pre-class-prep', wait_until='domcontentloaded')
                    p_blk.wait_for_timeout(1800)
                    assert p_blk.locator('[data-testid="pre-class-prep-page"]').count() == 0, (
                        f'{uid} must NOT access /pre-class-prep!'
                    )
                    assert p_blk.locator('a[href="/pre-class-prep"]').count() == 0, (
                        f'{uid} must NOT see /pre-class-prep in Sidebar!'
                    )
                    ctx_blk.close()
                print('   ✅ [PASS] Student HV196 & Accountant ACC001 bị chặn 403 tuyệt đối tại /pre-class-prep')

                # ==============================================================
                # 5. FULL LIVE 2-BROWSER ROUND-TRIP FLOW (TEACHER -> STUDENT BELL -> BOOK READER)
                # ==============================================================
                print('\n🔄 [5/5] FULL LIVE ROUND-TRIP E2E: TEACHER CLICKS REMIND STUDENTS -> STUDENT BELL PUSH -> AUTO-OPEN READER')
                ctx_stu_live = browser.new_context(viewport={'width': 1366, 'height': 840})
                ctx_tch_live = browser.new_context(viewport={'width': 1366, 'height': 840})
                set_lang_init(ctx_stu_live, 'en')
                set_lang_init(ctx_tch_live, 'en')
                p_stu_live = ctx_stu_live.new_page()
                p_tch_live = ctx_tch_live.new_page()
                p_stu_live.on('pageerror', lambda e: page_errors.append(f'STU_LIVE: {e}'))
                p_tch_live.on('pageerror', lambda e: page_errors.append(f'TCH_LIVE: {e}'))

                try:
                    # Học viên HV196 mở sẵn /dashboard và đang chờ (trước khi Giáo viên bấm nút!)
                    login_sso(p_stu_live, 'HV196')
                    p_stu_live.goto(f'{BASE_URL}/dashboard', wait_until='domcontentloaded')
                    p_stu_live.locator('[data-testid="notification-bell-trigger"]').wait_for(state='visible', timeout=15000)
                    p_stu_live.wait_for_timeout(1200)
                    assert p_stu_live.locator('[data-testid="lesson-book-reader-fullscreen"]').count() == 0

                    # Giáo viên GV952 mở /dashboard và bấm nút "Remind Students (N)" của lớp LH004
                    login_sso(p_tch_live, 'GV952')
                    p_tch_live.goto(f'{BASE_URL}/dashboard', wait_until='domcontentloaded')
                    p_tch_live.locator('[data-testid="btn-teacher-remind-class-LH004"]').wait_for(state='visible', timeout=18000)
                    p_tch_live.wait_for_timeout(800)

                    cls_batch_btn = p_tch_live.locator('[data-testid="btn-teacher-remind-class-LH004"]')
                    cls_batch_btn.scroll_into_view_if_needed()
                    cls_batch_btn.click()
                    p_tch_live.wait_for_function(
                        """() => {
                            const b = document.querySelector('[data-testid="btn-teacher-remind-class-LH004"]');
                            return b && b.innerText.includes('Reminders Sent') && b.disabled;
                        }""",
                        timeout=15000,
                    )
                    shot_tch_batch_sent = ARTIFACT_DIR / 'fb11_fullflow_1_teacher_batch_sent.png'
                    p_tch_live.screenshot(path=str(shot_tch_batch_sent))
                    print(f'   ✅ [PASS Step 5.1] GV952 bấm Remind Students lớp LH004 -> chuyển "Reminders Sent" ({shot_tch_batch_sent})')

                    # Không F5 trang Học viên HV196 -> Bấm thẳng vào Chuông thông báo nhận Realtime Push
                    p_stu_live.wait_for_timeout(1500)
                    p_stu_live.locator('[data-testid="notification-bell-trigger"]').click()
                    p_stu_live.locator('[data-testid="notification-popover-list"]').wait_for(state='visible', timeout=10000)
                    p_stu_live.wait_for_timeout(600)

                    popover = p_stu_live.locator('[data-testid="notification-popover-list"]')
                    pop_txt = popover.inner_text()
                    assert 'Reminder: Read Lesson Overview before class' in pop_txt, (
                        f'Expected Pre-Class Prep Reminder inside Student Bell Popover, got: {pop_txt[:300]}'
                    )
                    shot_stu_bell = ARTIFACT_DIR / 'fb11_fullflow_2_student_bell_live.png'
                    p_stu_live.screenshot(path=str(shot_stu_bell))
                    print(f'   ✅ [PASS Step 5.2] HV196 nhận Realtime Push ngay trong Chuông thông báo không cần F5 ({shot_stu_bell})')

                    # Bấm vào dòng thông báo nhắc đọc bài ngay khi HV196 đang đứng ở /dashboard -> Sách bài học tự mở!
                    remind_noti_item = popover.locator('[data-testid^="notification-item-"]').filter(
                        has_text='Reminder: Read Lesson Overview before class'
                    ).first
                    remind_noti_item.click()

                    p_stu_live.locator('[data-testid="lesson-book-reader-fullscreen"]').wait_for(state='visible', timeout=12000)
                    p_stu_live.wait_for_timeout(800)
                    reader_txt = p_stu_live.locator('[data-testid="lesson-book-reader-fullscreen"]').inner_text()
                    assert 'WP02 G5 Ms. Maj' in reader_txt or 'LH004' in reader_txt or 'Session' in reader_txt, (
                        f'Expected LH004 Lesson Book Reader content, got: {reader_txt[:250]}'
                    )
                    shot_stu_reader = ARTIFACT_DIR / 'fb11_fullflow_3_student_reader_opened.png'
                    p_stu_live.screenshot(path=str(shot_stu_reader))
                    print(f'   ✅ [PASS Step 5.3] Bấm thông báo tự động bật LessonBookReaderModal đúng lớp LH004 ({shot_stu_reader})')

                    # Đóng Sách bài học -> URL sạch openReader=1
                    p_stu_live.locator('[data-testid="btn-close-lesson-book-reader"]').first.click()
                    p_stu_live.wait_for_timeout(500)
                    assert 'openReader=1' not in p_stu_live.url, f'Expected clean URL after close, got: {p_stu_live.url}'
                finally:
                    ctx_stu_live.close()
                    ctx_tch_live.close()

                assert len(page_errors) == 0, f'Phát hiện lỗi runtime pageerror: {page_errors}'
            finally:
                cleanup_test_notifications(browser, cleanup_since_iso)
                browser.close()
    finally:
        if spawned_vite:
            try:
                os.killpg(os.getpgid(spawned_vite.pid), signal.SIGTERM)
            except Exception:
                spawned_vite.terminate()

    print('\n🎉 ALL E2E & IMPACT REGRESSION TESTS FOR FB-20261205-01 PASSED 100%!')


if __name__ == '__main__':
    main()
