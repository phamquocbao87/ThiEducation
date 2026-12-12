#!/usr/bin/env python3
"""
Shared Helpers for Full-System Multi-Role & Multi-User Real-Operations E2E Audit
on lakeducation-dev (:3000) + lak-exercise-hub-dev (:3100) + Google Drive Zero-Egress.
"""

import base64
import json
import os
import re
import struct
import subprocess
import tempfile
import time
import urllib.error
import urllib.request
import zlib
from pathlib import Path

CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
PROJECT_ROOT = Path('/Volumes/DATA/projects/ThiEducation')
HUB_ROOT = Path('/Volumes/DATA/projects/LakExerciseHub')
FUNCTIONS_PKG = '/Volumes/DATA/projects/hosting-store/functions/package.json'
TEMPLATE_DOCX_PATH = PROJECT_ROOT / 'public/templates/Hop_Dong_Dich_Vu_Giang_Day_Song_Ngu_LAK_Education.template.docx'
DEFAULT_ARTIFACT_DIR = Path('/Users/baopqmac/.gemini/antigravity/brain/565e6c7a-bc26-4b94-800b-52d5cec53b75')

DEV_PROJECT_ID = 'lakeducation-dev'
DEV_DB_ID = 'lakeducationdb'
BASE_URL = os.environ.get('LAK_E2E_BASE_URL', 'http://127.0.0.1:3000').rstrip('/')
HUB_URL = os.environ.get('LAK_HUB_BASE_URL', 'http://127.0.0.1:3100').rstrip('/')

PHONE_RE = re.compile(r'(?<!\d)(?:0[35789]\d{8}|\+?84[35789]\d{8})(?!\d)')
RAW_MARKDOWN_RE = re.compile(r'(\*\*[^*\n]+\*\*|`[^`\n]+`)')
RAW_I18N_KEY_RE = re.compile(r'\b(?:menus|courses|tuition|contracts|classroom|dashboard|users)\.[a-zA-Z0-9_.]+\b')


def run_node_admin(js_body: str, payload: dict = None) -> dict:
    """Execute a Node script against lakeducation-dev & lak-exercise-hub-dev via hosting-store firebase-admin."""
    wrapper = f"""
    const {{ createRequire }} = require('module');
    const req = createRequire({json.dumps(FUNCTIONS_PKG)});
    const admin = req('firebase-admin');
    const {{ getLakeDevDb, getPracticeHubDbByEnv, getLakeDevApp }} = req('./lib/config/firebase.js');
    const lakeDb = getLakeDevDb();
    const hubDb = getPracticeHubDbByEnv('dev');
    const lakeApp = typeof getLakeDevApp === 'function' ? getLakeDevApp() : admin.apps.find(a => a?.options?.projectId === 'lakeducation-dev') || admin.app();
    const lakeAuth = lakeApp.auth();
    const payload = {json.dumps(payload or {})};
    (async () => {{
      {js_body}
    }})().then((res) => {{
      console.log(JSON.stringify({{ ok: true, data: res ?? null }}));
      process.exit(0);
    }}).catch((err) => {{
      console.error('NODE_ADMIN_ERR:', err?.stack || err?.message || String(err));
      process.exit(1);
    }});
    """
    out = subprocess.check_output(['node', '-e', wrapper], cwd=str(PROJECT_ROOT), text=True).strip()
    lines = [ln.strip() for ln in out.splitlines() if ln.strip()]
    parsed = json.loads(lines[-1])
    return parsed.get('data')


def trash_drive_file_if_any(file_id: str):
    if not file_id:
        return
    url = f'https://hosting-store-api.phuchungvang.com/api/storage/files/{file_id}'
    req = urllib.request.Request(
        url,
        method='DELETE',
        headers={
            'x-app-id': 'lakeducation_com',
            'x-app-token': 'app_token_f667b7b4a78635606035710615d7d8db433f9c974364dafe',
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=15):
            pass
    except Exception:
        pass


def build_valid_png_bytes(width=96, height=96, rgb=(37, 99, 235)) -> bytes:
    """Generate a real valid non-trivial binary PNG image (for avatars & payment receipts)."""
    def chunk(tag: bytes, data: bytes) -> bytes:
        return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xFFFFFFFF)

    raw_rows = []
    r, g, b = rgb
    for y in range(height):
        row = bytearray([0])
        for x in range(width):
            stripe = ((x + y) // 8) % 2 == 0
            row.extend((r, g, b, 255) if stripe else (255, 255, 255, 255))
        raw_rows.append(bytes(row))
    ihdr = struct.pack('>IIBBBBB', width, height, 8, 6, 0, 0, 0)
    idat = zlib.compress(b''.join(raw_rows), 9)
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', ihdr) + chunk(b'IDAT', idat) + chunk(b'IEND', b'')


def build_valid_pdf_bytes(title_text='LAK EDUCATION OFFICIAL LESSON MATERIAL') -> bytes:
    """Generate a real multi-object PDF 1.4 binary payload."""
    safe = title_text.replace('(', '').replace(')', '')
    content = f"BT /F1 16 Tf 50 740 Td ({safe}) Tj 0 -28 Td (Bilingual Real Binary Test Payload - Grade 5 ELA) Tj ET".encode('latin-1', 'ignore')
    objs = [
        b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
        b"2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
        b"3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n",
        b"4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
        f"5 0 obj\n<< /Length {len(content)} >>\nstream\n".encode('ascii') + content + b"\nendstream\nendobj\n",
    ]
    out = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    offsets = [0]
    for o in objs:
        offsets.append(len(out))
        out.extend(o)
    xref_pos = len(out)
    out.extend(f"xref\n0 {len(offsets)}\n0000000000 65535 f \n".encode('ascii'))
    for off in offsets[1:]:
        out.extend(f"{off:010d} 00000 n \n".encode('ascii'))
    out.extend(f"trailer\n<< /Size {len(offsets)} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode('ascii'))
    return bytes(out)


def capture_full_dev_baseline(snap_path: Path) -> dict:
    """Snapshot pre-test IDs across all mutated collections on lakeducation-dev & lak-exercise-hub-dev."""
    js = r"""
    const collections = [
      'users', 'staff_directory', 'security_profiles',
      'contracts', 'contract_templates', 'payrolls', 'staff_payrolls',
      'courses', 'curriculum_levels', 'classes',
      'materials', 'learning_materials', 'lesson_planner_materials', 'lesson_plan_templates',
      'lesson_questions', 'lesson_reading_logs', 'student_material_progress', 'student_lesson_reading_progress',
      'exercises', 'exercise_assignments', 'exercise_attempts', 'student_practice_summaries', 'homework_assignments',
      'class_absence_requests', 'session_evaluations', 'attendances', 'student_notes', 'student_teacher_notes',
      'tuitions', 'topup_catalog', 'tuition_addons_catalog', 'notifications', 'user_audit_logs', 'zoom_audit_logs'
    ];
    const lakeIds = {};
    for (const col of collections) {
      const snap = await lakeDb.collection(col).select().get().catch(() => ({ docs: [] }));
      lakeIds[col] = snap.docs.map(d => d.id);
    }
    const hubCols = ['practice_attempts', 'skill_mastery', 'sso_launch_nonces'];
    const hubIds = {};
    for (const col of hubCols) {
      const snap = await hubDb.collection(col).select().get().catch(() => ({ docs: [] }));
      hubIds[col] = snap.docs.map(d => d.id);
    }
    const [gv830, gv952, payGv952, lh007, lpCounter] = await Promise.all([
      lakeDb.collection('users').doc('GV830').get(),
      lakeDb.collection('users').doc('GV952').get(),
      lakeDb.collection('payrolls').doc('PAY-GV952-202612').get(),
      lakeDb.collection('classes').doc('LH007').get(),
      lakeDb.collection('system_counters').doc('lesson_planner').get(),
    ]);
    const snapshot = {
      startedAtMs: Date.now(),
      startedAtIso: new Date().toISOString(),
      lakeIds,
      hubIds,
      gv830Backup: gv830.exists ? gv830.data() : null,
      lpCounterBackup: lpCounter.exists ? lpCounter.data() : null,
      anchors: {
        gv830HourlyRate: gv830.exists ? gv830.data()?.hourlyRate : null,
        gv952HourlyRate: gv952.exists ? gv952.data()?.hourlyRate : null,
        payGv952Total: payGv952.exists ? (payGv952.data()?.totalSalary ?? payGv952.data()?.netPay ?? payGv952.data()?.finalAmount) : null,
        lh007StudentCount: lh007.exists ? (lh007.data()?.studentIds || []).length : 0,
      }
    };
    require('fs').writeFileSync(payload.snapPath, JSON.stringify(snapshot, null, 2));
    return {
      startedAtIso: snapshot.startedAtIso,
      userCount: lakeIds.users.length,
      classCount: lakeIds.classes.length,
      anchors: snapshot.anchors,
    };
    """
    return run_node_admin(js, {'snapPath': str(snap_path)})


def teardown_full_dev_residue(snap_path: Path, extra_drive_ids: list = None) -> dict:
    """Restore anchor docs, delete 100% of newly created test docs & Auth users, and trash Drive files."""
    if not snap_path.exists():
        return {'skipped': True}

    js = r"""
    const fs = require('fs');
    const snap = JSON.parse(fs.readFileSync(payload.snapPath, 'utf8'));
    const driveIds = new Set(payload.extraDriveIds || []);
    const deletedCounts = {};
    const newAuthUids = new Set();

    // 1. Restore GV830 user profile & lesson_planner counter if modified
    if (snap.gv830Backup) {
      await lakeDb.collection('users').doc('GV830').set(snap.gv830Backup);
    }
    if (snap.lpCounterBackup) {
      await lakeDb.collection('system_counters').doc('lesson_planner').set(snap.lpCounterBackup);
    }

    // 2. Sweep newly created docs in every tracked lakeducation-dev collection
    for (const [col, preList] of Object.entries(snap.lakeIds || {})) {
      const preSet = new Set(preList);
      const cur = await lakeDb.collection(col).get().catch(() => ({ docs: [] }));
      let count = 0;
      for (const d of cur.docs) {
        if (!preSet.has(d.id)) {
          const data = d.data() || {};
          for (const k of ['driveFileId', 'templateDriveFileId', 'fileId', 'avatarDriveFileId']) {
            if (data[k] && typeof data[k] === 'string' && data[k].length > 10) driveIds.add(data[k]);
          }
          if (data.directorSignedDocxMeta?.driveFileId) driveIds.add(data.directorSignedDocxMeta.driveFileId);
          if (data.finalDocxMeta?.driveFileId) driveIds.add(data.finalDocxMeta.driveFileId);
          if (Array.isArray(data.paymentEvidences)) {
            for (const ev of data.paymentEvidences) {
              if (ev?.driveFileId) driveIds.add(ev.driveFileId);
              if (ev?.fileId) driveIds.add(ev.fileId);
            }
          }
          if (col === 'users' && data.uid) newAuthUids.add(String(data.uid));
          if (col === 'security_profiles') newAuthUids.add(String(d.id));
          if (col === 'classes') {
            const sub = await d.ref.collection('lesson_plans').get().catch(() => ({ docs: [] }));
            for (const sd of sub.docs) await sd.ref.delete().catch(() => {});
          }
          await d.ref.delete().catch(() => {});
          count++;
        }
      }
      if (count > 0) deletedCounts[col] = count;
    }

    // 3. Sweep newly created docs on lak-exercise-hub-dev
    for (const [col, preList] of Object.entries(snap.hubIds || {})) {
      const preSet = new Set(preList);
      const cur = await hubDb.collection(col).get().catch(() => ({ docs: [] }));
      let count = 0;
      for (const d of cur.docs) {
        if (!preSet.has(d.id)) {
          await d.ref.delete().catch(() => {});
          count++;
        }
      }
      if (count > 0) deletedCounts[`hub:${col}`] = count;
    }

    // 4. Delete newly provisioned Firebase Auth accounts (protecting any pre-existing security_profiles UIDs)
    const preSecUids = new Set(snap.lakeIds?.security_profiles || []);
    let deletedAuth = 0;
    for (const uid of newAuthUids) {
      if (uid && !preSecUids.has(uid)) {
        await lakeAuth.deleteUser(uid).catch(() => {});
        deletedAuth++;
      }
    }

    // 5. Verify post-teardown diff & anchor integrity
    const [gv830After, gv952After, payGv952After, lh007After, contractsAfter, classesAfter, usersAfter] = await Promise.all([
      lakeDb.collection('users').doc('GV830').get(),
      lakeDb.collection('users').doc('GV952').get(),
      lakeDb.collection('payrolls').doc('PAY-GV952-202612').get(),
      lakeDb.collection('classes').doc('LH007').get(),
      lakeDb.collection('contracts').select().get(),
      lakeDb.collection('classes').select().get(),
      lakeDb.collection('users').select().get(),
    ]);

    const preUsers = new Set(snap.lakeIds.users);
    const preClasses = new Set(snap.lakeIds.classes);
    const preContracts = new Set(snap.lakeIds.contracts);
    const leftoverUsers = usersAfter.docs.map(d => d.id).filter(id => !preUsers.has(id));
    const leftoverClasses = classesAfter.docs.map(d => d.id).filter(id => !preClasses.has(id));
    const leftoverContracts = contractsAfter.docs.map(d => d.id).filter(id => !preContracts.has(id));

    return {
      deletedCounts,
      deletedAuth,
      driveIdsToTrash: Array.from(driveIds),
      leftovers: {
        users: leftoverUsers,
        classes: leftoverClasses,
        contracts: leftoverContracts,
      },
      anchorsAfter: {
        gv830HourlyRate: gv830After.exists ? gv830After.data()?.hourlyRate : null,
        gv952HourlyRate: gv952After.exists ? gv952After.data()?.hourlyRate : null,
        payGv952Total: payGv952After.exists ? (payGv952After.data()?.totalSalary ?? payGv952After.data()?.netPay ?? payGv952After.data()?.finalAmount) : null,
        lh007StudentCount: lh007After.exists ? (lh007After.data()?.studentIds || []).length : 0,
      },
      anchorsBefore: snap.anchors,
    };
    """
    res = run_node_admin(js, {'snapPath': str(snap_path), 'extraDriveIds': list(extra_drive_ids or [])})
    for fid in res.get('driveIdsToTrash', []):
        trash_drive_file_if_any(fid)
    return res


def new_actor_context(browser, sso_uid: str, lang='vi', width=1366, height=860, route='/dashboard'):
    """Open an isolated BrowserContext logged in via real DEV SSO customToken (?sso_uid=...) and wait for JWT ready."""
    ctx = browser.new_context(viewport={'width': width, 'height': height}, accept_downloads=True)
    ctx.add_init_script(
        f"""
        localStorage.setItem('lak_app_language', {json.dumps(lang)});
        localStorage.setItem('lak_language', {json.dumps(lang)});
        """
    )
    page = ctx.new_page()
    sep = '&' if '?' in route else '?'
    page.goto(f"{BASE_URL}{route}{sep}sso_uid={sso_uid}", wait_until='domcontentloaded')
    page.wait_for_function(
        """() => !window.location.search.includes('sso_uid=')""",
        timeout=25000,
    )
    page.wait_for_function(
        """async () => {
            try {
                const mod = await import('/src/core/services/firebase.js');
                return Boolean(mod?.auth?.currentUser);
            } catch {
                return false;
            }
        }""",
        timeout=25000,
    )
    page.wait_for_timeout(800)
    return ctx, page


def switch_sso_same_context(page, next_uid: str, route='/dashboard'):
    """Switch active JWT account inside the SAME BrowserContext to test BG-20261208-01 Auth Handoff Guard."""
    prev_fb_uid = page.evaluate(
        """async () => {
            try {
                const mod = await import('/src/core/services/firebase.js');
                return mod?.auth?.currentUser?.uid || '';
            } catch {
                return '';
            }
        }"""
    ) or ''
    sep = '&' if '?' in route else '?'
    page.goto(f"{BASE_URL}{route}{sep}sso_uid={next_uid}", wait_until='domcontentloaded')
    page.wait_for_function(
        """({ expectedId, prevUid }) => {
            if (window.location.search.includes('sso_uid=')) return false;
            const saved = localStorage.getItem('lak_authenticated_user_id') || '';
            return saved.toUpperCase() === String(expectedId).toUpperCase();
        }""",
        arg={'expectedId': next_uid, 'prevUid': prev_fb_uid},
        timeout=25000,
    )
    page.wait_for_function(
        """async ({ prevUid }) => {
            try {
                const mod = await import('/src/core/services/firebase.js');
                if (!mod?.auth?.currentUser?.uid) return false;
                if (prevUid && mod.auth.currentUser.uid === prevUid) return false;
                return true;
            } catch {
                return false;
            }
        }""",
        arg={'prevUid': prev_fb_uid},
        timeout=25000,
    )
    page.wait_for_timeout(1000)


def firestore_rest_as_page_user(page, method: str, doc_rel_path: str, fields_obj: dict = None) -> int:
    """Execute a real Cloud Firestore REST API call using the currently logged-in browser user's Firebase ID Token."""
    return page.evaluate(
        """async ({ method, docRelPath, fieldsObj, projectId, dbId }) => {
            const mod = await import('/src/core/services/firebase.js');
            if (!mod?.auth?.currentUser) return 401;
            const token = await mod.auth.currentUser.getIdToken(true);
            const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${dbId}/documents/${docRelPath}`;
            const opts = {
                method,
                headers: {
                    Authorization: `Bearer ${token}`,
                    'Content-Type': 'application/json',
                },
            };
            if (fieldsObj) {
                opts.body = JSON.stringify({ fields: fieldsObj });
            }
            const res = await fetch(url, opts);
            return res.status;
        }""",
        {
            'method': method,
            'docRelPath': doc_rel_path,
            'fieldsObj': fields_obj,
            'projectId': DEV_PROJECT_ID,
            'dbId': DEV_DB_ID,
        },
    )


def assert_zero_overflow_and_clean_ui(page, label: str, check_teacher_privacy=False):
    """Audit Zero Overflow-X, Drawer below DEV banner, 0 raw i18n keys, and optional Teacher Strict Privacy."""
    metrics = page.evaluate(
        """() => {
            const docEl = document.documentElement;
            const overflow = docEl.scrollWidth > window.innerWidth + 1;
            const drawer = document.querySelector('.ant-drawer-open .ant-drawer-content-wrapper');
            const banner = document.querySelector('.lak-local-development-banner');
            let drawerTopOk = true;
            let drawerTop = null;
            if (drawer && banner) {
                drawerTop = drawer.getBoundingClientRect().top;
                drawerTopOk = drawerTop >= 24;
            }
            const text = document.body ? document.body.innerText : '';
            const hasZaloLink = Boolean(document.querySelector('a[href*="zalo.me"], [data-testid*="zalo"]'));
            return {
                scrollWidth: docEl.scrollWidth,
                innerWidth: window.innerWidth,
                overflow,
                drawerTopOk,
                drawerTop,
                text,
                hasZaloLink,
            };
        }"""
    )
    assert not metrics['overflow'], (
        f"[LAYOUT FAIL] {label}: scrollWidth={metrics['scrollWidth']} > innerWidth={metrics['innerWidth']}"
    )
    assert metrics['drawerTopOk'], (
        f"[DRAWER BANNER OVERLAP] {label}: drawer top={metrics['drawerTop']}px covered DEV banner!"
    )
    bad_keys = RAW_I18N_KEY_RE.findall(metrics['text'] or '')
    assert not bad_keys, f"[RAW I18N KEY LEAK] {label}: leaked raw keys {bad_keys[:5]}"

    if check_teacher_privacy:
        txt = metrics['text'] or ''
        assert not metrics['hasZaloLink'] and 'zalo' not in txt.lower(), (
            f"[TEACHER PRIVACY FAIL] {label}: Zalo link/text leaked to Native Teacher!"
        )
        assert 'FAM_0' not in txt, f"[TEACHER PRIVACY FAIL] {label}: FAM_<phone> leaked to Native Teacher!"
        corporate_legal_allowlist = {'0319234683', '0961557696'}
        phones = [p for p in PHONE_RE.findall(txt) if p not in corporate_legal_allowlist]
        assert not phones, f"[TEACHER PRIVACY FAIL] {label}: Student/Parent phone numbers {phones[:3]} leaked to Native Teacher!"
        assert '🔒' not in txt, f"[TEACHER PRIVACY FAIL] {label}: Clumsy lock label leaked on Teacher UI!"
