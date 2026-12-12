#!/usr/bin/env python3
"""
LAK EDUCATION — Full-System Multi-Role & Multi-User Real-Operations E2E Suite
=============================================================================
Simulates an entire real school operating cycle on `lakeducation-dev` (:3000) +
`lak-exercise-hub-dev` (:3100) + Google Drive Zero-Egress across 21 Accounts covering
ALL 7 Roles (>= 2 Users per Role):
  - admin (2):          ADM001, [TEST] ADM_QC2
  - director (2):       DIR505, DIR001
  - academic (3):       ACA404, ACA545, ACA371
  - teacher (3):        [TEST] GV_NEW1, GV830, GV952
  - lesson_planner (2): LP001, [TEST] LP_QC2
  - accountant (2):     ACC330, ACC001
  - student (7):        [TEST] HV_SIB1, [TEST] HV_SIB2, [TEST] HV_LOPA3,
                        [TEST] HV_LOPB1, [TEST] HV_LOPB2, HV555, HV311

Usage:
  python3 scripts/qc_full_system_multi_role_real_ops_e2e.py --phase 1-5
  python3 scripts/qc_full_system_multi_role_real_ops_e2e.py --phase all
"""

import argparse
import json
import sys
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parent))

from qc_full_system_helpers import (
    BASE_URL,
    CHROME_PATH,
    DEFAULT_ARTIFACT_DIR,
    HUB_URL,
    assert_zero_overflow_and_clean_ui,
    capture_full_dev_baseline,
    teardown_full_dev_residue,
)
from qc_full_system_phases_1_to_5 import execute_phases_1_to_5
from qc_full_system_phases_6_to_10 import execute_phases_6_to_10


def verify_landing_page(browser, report_log: list):
    print("\n================ PHASE 0: LANDING PAGE & INFRASTRUCTURE PRE-FLIGHT ================")
    project_root = Path(__file__).resolve().parent.parent
    for cfg_name in ['vite.landing.config.js', 'vite.erp.config.js']:
        cfg_txt = (project_root / cfg_name).read_text(encoding='utf-8')
        assert 'EducationalOrganization' in cfg_txt and 'window.location.replace' in cfg_txt, (
            f"{cfg_name} missing EducationalOrganization Schema.org or 0ms canonical redirect!"
        )

    ctx = browser.new_context(viewport={'width': 1366, 'height': 860})
    page = ctx.new_page()
    try:
        page.goto(f"{BASE_URL}/", wait_until='domcontentloaded')
        page.wait_for_timeout(1200)
        assert_zero_overflow_and_clean_ui(page, 'Phase0-Landing-Desktop-1366')
        body_txt = page.locator('body').inner_text()
        assert 'LAK' in body_txt.upper(), "Landing page failed to render LAK EDUCATION brand content!"
        page.set_viewport_size({'width': 390, 'height': 844})
        page.wait_for_timeout(300)
        assert_zero_overflow_and_clean_ui(page, 'Phase0-Landing-Mobile-390')
        print("  [PASS] Landing Page (/): Schema.org EducationalOrganization + 0ms Canonical Redirect + Desktop 1366px & Mobile 390px Zero Overflow")
        report_log.append(('Phase 0', 'Pre-Flight Landing Page (/), Schema.org & Snapshot Baseline DEV', 'PASS'))
    finally:
        ctx.close()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--phase', choices=['1-5', 'all'], default='all')
    parser.add_argument('--artifact-dir', default=str(DEFAULT_ARTIFACT_DIR))
    args = parser.parse_args()

    artifact_dir = Path(args.artifact_dir)
    artifact_dir.mkdir(parents=True, exist_ok=True)
    snap_path = artifact_dir / '_fullflow_pre_dev_snapshot.json'

    print("================================================================================")
    print(f"LAK EDUCATION FULL-SYSTEM MULTI-ROLE REAL-OPS E2E ({args.phase.upper()}) — 21 ACCOUNTS / 7 ROLES")
    print(f"ERP: {BASE_URL} | HUB: {HUB_URL}")
    print("================================================================================")

    baseline = capture_full_dev_baseline(snap_path)
    print(f"  [Baseline Snapshot] users={baseline['userCount']}, classes={baseline['classCount']}, anchors={baseline['anchors']}")

    state = {
        'tag': '[TEST:FULLFLOW:20261211]',
        'actors': {
            'ADM001': 'ADM001',
            'DIR505': 'DIR505',
            'ACA404': 'ACA404',
            'ACA545': 'ACA545',
            'ACA371': 'ACA371',
            'GV830': 'GV830',
            'GV952': 'GV952',
            'LP001': 'LP001',
            'ACC330': 'ACC330',
            'HV555': 'HV555',
            'HV311': 'HV311',
        },
        'classes': {},
        'contracts': {},
        'materials': {},
        'drive_ids': [],
    }
    report_log = []
    start_ts = time.time()

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(
                executable_path=CHROME_PATH,
                headless=True,
                args=['--headless=new', '--disable-blink-features=AutomationControlled'],
            )
            try:
                verify_landing_page(browser, report_log)
                execute_phases_1_to_5(browser, state, artifact_dir, report_log)
                if args.phase == 'all':
                    execute_phases_6_to_10(browser, state, artifact_dir, report_log)
            finally:
                browser.close()
    finally:
        print("\n================ FINALLY: 100% ZERO TEST-DATA RESIDUE TEARDOWN ================")
        td = teardown_full_dev_residue(snap_path, state['drive_ids'])
        snap_path.unlink(missing_ok=True)
        print(f"  [Teardown Summary] deleted={json.dumps(td.get('deletedCounts', {}))}, deletedAuth={td.get('deletedAuth', 0)}, trashedDrive={len(td.get('driveIdsToTrash', []))}")
        leftovers = td.get('leftovers', {})
        assert not leftovers.get('users') and not leftovers.get('classes') and not leftovers.get('contracts'), (
            f"TEARDOWN RESIDUE DETECTED: {leftovers}"
        )
        assert td.get('anchorsAfter') == td.get('anchorsBefore'), (
            f"BASELINE ANCHOR REGRESSION: before={td.get('anchorsBefore')} vs after={td.get('anchorsAfter')}"
        )
        print("  [PASS] 0 Test-Data Residue & 100% Baseline Anchor Integrity (GV952, PAY-GV952-202612, LH007 untouched)!")

    elapsed = round(time.time() - start_ts, 1)
    summary_json = {
        'elapsedSeconds': elapsed,
        'phaseMode': args.phase,
        'actorsParticipated': len(state['actors']),
        'actorMap': state['actors'],
        'phases': [{'phase': ph, 'title': ti, 'status': st} for ph, ti, st in report_log],
    }
    (artifact_dir / 'fullflow_last_run_summary.json').write_text(
        json.dumps(summary_json, ensure_ascii=False, indent=2),
        encoding='utf-8',
    )
    print("\n================================================================================")
    print(f"ALL {len(report_log)} PHASES PASSED 100% IN {elapsed}s ACROSS {len(state['actors'])} REAL DEV ACCOUNTS!")
    for ph, ti, st in report_log:
        print(f"  ✅ {ph}: {ti} -> {st}")
    print("================================================================================")


if __name__ == '__main__':
    main()
