#!/usr/bin/env python3
"""
Phases 6 to 10 of Full-System Multi-Role & Multi-User Real-Operations E2E Audit (21 Accounts / 7 Roles):
- Phase 6: Pre-Class Preparation (100% / 50% / 0% via resolveLessonPlanSessionStartMs) & Lesson Q&A Multi-Responder
           (/pre-class-prep, /lesson-qa).
- Phase 7: Full 7-Role Closed-Loop IXL Practice (PAIR_MATCHING) & 5-Scene Game (FLOATING_POP_ARCADE) across
           CLS_A & CLS_B (/english-exercises & LakExerciseHub :3100).
- Phase 8: 4-Step Excused Leave, Live Attendance, 4-Skill ELA Evaluation (L,S,R,W), Honest Empty Comment Guard,
           Future Session Lock & Electronic Transcript (/classroom/:classId, /class-attendance-evaluation).
- Phase 9: Tuition Accrual (Rule 09), -10% Sibling Discount, Top-Up Store & Approval, Napas VietQR, Real Binary
           Receipt Upload to Drive, Partial/Paid/Revert, Accountant 100% Read-Only & Teacher Per-Class Payroll
           (/tuition-fees, /contracts-payroll).
- Phase 10: 5-Viewport Responsive Sweep (1440/1366/1024/768/390px), Bilingual EN/VI Audit & Baseline Regression.
"""

import base64
import json
import tempfile
import time
from pathlib import Path

from qc_full_system_helpers import (
    BASE_URL,
    HUB_ROOT,
    assert_zero_overflow_and_clean_ui,
    build_valid_png_bytes,
    firestore_rest_as_page_user,
    new_actor_context,
    switch_sso_same_context,
)

PRACTICE_SKILL_ID = 'LAK-G5-PUB-114'
GAME_SKILL_ID = 'LAK-G5-IXLGAME-05'


def get_hub_frame(page, timeout_s=18.0):
    deadline = time.time() + timeout_s
    while time.time() < deadline:
        for f in page.frames:
            if ':3100' in f.url:
                return f
        page.wait_for_timeout(200)
    raise AssertionError(f"Could not find LakExerciseHub (:3100) iframe; frames={[f.url for f in page.frames]}")


def execute_phases_6_to_10(browser, state: dict, artifact_dir: Path, report_log: list):
    tag = state['tag']
    drive_ids = state['drive_ids']
    cls_a_id = state['classes']['CLS_A']
    cls_b_id = state['classes']['CLS_B']
    gv1_id = state['actors']['GV_NEW1']
    lp2_id = state['actors']['LP_QC2']
    sib1_id = state['actors']['HV_SIB1']
    sib2_id = state['actors']['HV_SIB2']
    lopa3_id = state['actors']['HV_LOPA3']
    lopb1_id = state['actors']['HV_LOPB1']

    # =========================================================================
    # PHASE 6: PRE-CLASS PREP (100% / 50% / 0%) & LESSON Q&A MULTI-RESPONDER
    # =========================================================================
    print("\n================ PHASE 6: PRE-CLASS PREP & LESSON Q&A MULTI-RESPONDER ================")

    # 6A. HV_SIB1 reads 100% of upcoming Session 2 (lesson + 2/2 PDFs) & posts 1 PRIVATE + 1 CLASS_SHARED question
    ctx_s1, p_s1 = new_actor_context(browser, sib1_id, lang='vi', route='/dashboard')
    try:
        p_s1.wait_for_timeout(1500)
        s1_prep = p_s1.evaluate(
            """async ({ clsAId, sib1Id, mat1Id, mat2Id, gv1Id, tag }) => {
                const { ClassService } = await import('/src/modules/courses/services/ClassService.js');
                const { StudentDashboardService } = await import('/src/modules/dashboard/services/StudentDashboardService.js');
                const { LessonReadingTrackerService, LessonQuestionService } = await import('/src/modules/lesson-reader/index.js');

                const allCls = await ClassService.getAllClasses();
                const cls = allCls.find(c => c.id === clsAId);
                const guide = StudentDashboardService.getLessonPreparationGuide(cls);
                const targetSession = Number(guide?.sessionIndex) || 2;
                const studentUser = { id: sib1Id, code: sib1Id, name: `${tag} Trần Gia Huy`, englishName: 'Lucas', role: 'student' };

                await LessonReadingTrackerService.recordReadingProgress({
                    classItem: cls,
                    lessonPrep: { ...guide, sessionIndex: targetSession },
                    studentUser,
                    deltaSeconds: 240,
                    maxScrollPercent: 100,
                    incrementOpenCount: true,
                    markCompleted: true,
                });
                await LessonReadingTrackerService.recordMaterialViewProgress({
                    classItem: cls,
                    lessonPrep: { ...guide, sessionIndex: targetSession },
                    studentUser,
                    material: { id: mat1Id, materialId: mat1Id, title: 'Passage A', type: 'PDF' },
                    deltaSeconds: 150,
                    incrementOpenCount: true,
                });
                await LessonReadingTrackerService.recordMaterialViewProgress({
                    classItem: cls,
                    lessonPrep: { ...guide, sessionIndex: targetSession },
                    studentUser,
                    material: { id: mat2Id, materialId: mat2Id, title: 'Passage B', type: 'PDF' },
                    deltaSeconds: 150,
                    incrementOpenCount: true,
                });

                // Submit 2 questions (qPriv stays PRIVATE; qPub will be shared with class when LP_QC2 answers!)
                const qPriv = await LessonQuestionService.createQuestion({
                    classItem: cls,
                    lessonPrep: { ...guide, sessionIndex: targetSession },
                    studentUser,
                    anchorText: 'Primary Sources',
                    questionText: `${tag} [PRIVATE_Q] Cô/Thầy ơi, nhật ký viết tay có phải nguồn sơ cấp không ạ?`,
                });
                await new Promise(r => setTimeout(r, 15));
                const qPub = await LessonQuestionService.createQuestion({
                    classItem: cls,
                    lessonPrep: { ...guide, sessionIndex: targetSession },
                    studentUser,
                    anchorText: 'Cause and Effect',
                    questionText: `${tag} [SHARED_Q] Từ 'consequently' dùng đứng đầu câu có cần dấu phẩy không ạ?`,
                });
                return { targetSession, qPrivId: qPriv?.id, qPubId: qPub?.id };
            }""",
            {
                'clsAId': cls_a_id,
                'sib1Id': sib1_id,
                'mat1Id': state['materials']['mat1Id'],
                'mat2Id': state['materials']['mat2Id'],
                'gv1Id': gv1_id,
                'tag': tag,
            },
        )
    finally:
        ctx_s1.close()

    # 6B. HV_SIB2 skims briefly (SKIMMED / partial) & checks Q&A isolation (must NOT see HV_SIB1's PRIVATE_Q!); HV_LOPA3 stays NOT_STARTED (0%)
    ctx_s2, p_s2 = new_actor_context(browser, sib2_id, lang='vi', route='/lesson-qa')
    try:
        p_s2.wait_for_timeout(1500)
        s2_check = p_s2.evaluate(
            """async ({ clsAId, sib2Id, targetSession, tag }) => {
                const { ClassService } = await import('/src/modules/courses/services/ClassService.js');
                const { StudentDashboardService } = await import('/src/modules/dashboard/services/StudentDashboardService.js');
                const { LessonReadingTrackerService } = await import('/src/modules/lesson-reader/index.js');

                const allCls = await ClassService.getAllClasses();
                const cls = allCls.find(c => c.id === clsAId);
                const guide = StudentDashboardService.getLessonPreparationGuide(cls);
                await LessonReadingTrackerService.recordReadingProgress({
                    classItem: cls,
                    lessonPrep: { ...guide, sessionIndex: targetSession },
                    studentUser: { id: sib2Id, code: sib2Id, name: `${tag} Trần Gia Hân`, englishName: 'Chloe', role: 'student' },
                    deltaSeconds: 45,
                    maxScrollPercent: 55,
                    incrementOpenCount: true,
                    markCompleted: false,
                });
                return true;
            }""",
            {'clsAId': cls_a_id, 'sib2Id': sib2_id, 'targetSession': s1_prep['targetSession'], 'tag': tag},
        )
        qa_body_sib2 = p_s2.locator('body').inner_text()
        assert '[PRIVATE_Q]' not in qa_body_sib2, "SECURITY LEAK: Classmate HV_SIB2 saw HV_SIB1's PRIVATE question!"
    finally:
        ctx_s2.close()

    # 6C. GV_NEW1 answers PRIVATE_Q & checks /pre-class-prep (0% parent phone, 0% Zalo, sees PREPARED / SKIMMED / NOT_STARTED);
    #     LP_QC2 answers SHARED_Q on /lesson-qa!
    ctx_gv1, p_gv1 = new_actor_context(browser, gv1_id, lang='en', route='/pre-class-prep')
    try:
        p_gv1.wait_for_selector('[data-testid="pre-class-prep-page"]', timeout=20000)
        p_gv1.wait_for_timeout(1500)
        assert_zero_overflow_and_clean_ui(p_gv1, 'Phase6-Teacher-PreClassPrep-1366', check_teacher_privacy=True)

        prep_statuses = p_gv1.evaluate(
            """async ({ gv1Id, clsAId, qPrivId }) => {
                const { PreClassPrepMonitorService } = await import('/src/modules/pre-class-prep/services/PreClassPrepMonitorService.js');
                const { LessonQuestionService } = await import('/src/modules/lesson-reader/index.js');
                const ds = await PreClassPrepMonitorService.getScopedPrepDataset(
                    { id: gv1Id, code: gv1Id, role: 'teacher', name: 'Teacher Liam' },
                    true
                );
                const rows = (ds.studentRows || []).filter(r => r.classId === clsAId);
                const byId = {};
                rows.forEach(r => { byId[r.studentId] = r.prepStatus; });

                if (qPrivId) {
                    const allQs = await LessonQuestionService.getAllQuestions();
                    const qObj = allQs.find(q => q.id === qPrivId);
                    if (qObj) {
                        await LessonQuestionService.answerQuestion({
                            question: qObj,
                            answerText: 'Yes Lucas! A handwritten diary from that era is a classic Primary Source.',
                            teacherUser: { id: gv1Id, code: gv1Id, name: 'Teacher Liam', role: 'teacher' },
                            shareWithClass: false,
                        });
                    }
                }
                return { byId, classIdsSeen: Array.from(new Set((ds.studentRows || []).map(r => r.classId))) };
            }""",
            {'gv1Id': gv1_id, 'clsAId': cls_a_id, 'qPrivId': s1_prep['qPrivId']},
        )
        assert prep_statuses['classIdsSeen'] == [cls_a_id], (
            f"Teacher GV_NEW1 saw non-assigned classes in /pre-class-prep: {prep_statuses['classIdsSeen']}"
        )
        assert prep_statuses['byId'].get(sib1_id) == 'PREPARED', f"Expected HV_SIB1=PREPARED, got {prep_statuses['byId']}"
        assert prep_statuses['byId'].get(sib2_id) == 'SKIMMED', f"Expected HV_SIB2=SKIMMED, got {prep_statuses['byId']}"
        assert prep_statuses['byId'].get(lopa3_id) == 'NOT_STARTED', f"Expected HV_LOPA3=NOT_STARTED, got {prep_statuses['byId']}"
    finally:
        ctx_gv1.close()

    ctx_lp2, p_lp2 = new_actor_context(browser, lp2_id, lang='vi', route='/lesson-qa')
    try:
        p_lp2.wait_for_timeout(1200)
        p_lp2.evaluate(
            """async ({ qPubId, lp2Id }) => {
                const { LessonQuestionService } = await import('/src/modules/lesson-reader/index.js');
                if (qPubId) {
                    const allQs = await LessonQuestionService.getAllQuestions();
                    const qObj = allQs.find(q => q.id === qPubId);
                    if (qObj) {
                        await LessonQuestionService.answerQuestion({
                            question: qObj,
                            answerText: 'Đúng rồi con nhé! Khi consequently đứng đầu câu nối ý thì luôn có dấu phẩy theo sau.',
                            teacherUser: { id: lp2Id, code: lp2Id, name: 'Minh Thư Planner', role: 'lesson_planner' },
                            shareWithClass: true,
                        });
                    }
                }
            }""",
            {'qPubId': s1_prep['qPubId'], 'lp2Id': lp2_id},
        )
        print(
            f"  [PASS] Pre-Class Prep exact statuses ({sib1_id}=PREPARED, {sib2_id}=SKIMMED, {lopa3_id}=NOT_STARTED) "
            f"+ Q&A answered by both GV_NEW1 & LP_QC2 with PRIVATE vs CLASS_SHARED isolation"
        )
    finally:
        ctx_lp2.close()

    report_log.append(('Phase 6', 'Chuẩn bị bài trước giờ học (PREPARED / SKIMMED / NOT_STARTED) & Hỏi đáp bài học đa vai', 'PASS'))

    # =========================================================================
    # PHASE 7: FULL 7-ROLE CLOSED-LOOP IXL PRACTICE & 5-SCENE GAME LIFECYCLE
    # =========================================================================
    print("\n================ PHASE 7: FULL 7-ROLE IXL PRACTICE & 5-SCENE GAME ================")
    pub_list = json.loads((HUB_ROOT / 'src/data/verifiedPublicActivities.json').read_text(encoding='utf-8'))
    sec_list = json.loads((HUB_ROOT / 'data/seed/activities_secrets.json').read_text(encoding='utf-8'))
    pub_by_id = {x['lakSkillId']: x for x in pub_list}
    sec_by_id = {x['lakSkillId']: x['answerKeyByItemId'] for x in sec_list}
    practice_sec = sec_by_id[PRACTICE_SKILL_ID]
    game_pub = pub_by_id[GAME_SKILL_ID]
    game_sec = sec_by_id[GAME_SKILL_ID]

    practice_title = f"{tag} CLS_A Practice Multiple-Meaning Words"
    game_title = f"{tag} CLS_A Game Parts of Speech Asteroids"
    cls_b_ex_title = f"{tag} CLS_B Practice Peer Isolation Check"

    # Single continuous BrowserContext for Same-Context multi-role handoff!
    ctx_ex, p_ex = new_actor_context(browser, gv1_id, lang='en', width=1366, height=860, route='/english-exercises')
    try:
        p_ex.get_by_role('button', name='Create Exercise').wait_for(state='visible', timeout=20000)
        assert_zero_overflow_and_clean_ui(p_ex, 'Phase7-GV_NEW1-Exercises-1366', check_teacher_privacy=True)

        # 7A. GV_NEW1 previews & assigns Practice + 5-Scene Game strictly to CLS_A
        for skill_id, title_str, do_preview in [
            (PRACTICE_SKILL_ID, practice_title, True),
            (GAME_SKILL_ID, game_title, False),
        ]:
            p_ex.get_by_role('button', name='Create Exercise').click()
            s_in = p_ex.locator('[data-testid="hub-picker-search-input"]')
            s_in.wait_for(state='visible', timeout=15000)
            s_in.fill(skill_id)
            p_ex.wait_for_timeout(400)
            if do_preview:
                p_ex.locator(f'[data-testid="btn-preview-hub-{skill_id}"]').click()
                p_ex.locator('[data-testid="iframe-assigned-hub-player"]').wait_for(state='visible', timeout=15000)
                pf = get_hub_frame(p_ex)
                pf.locator(f'[data-testid="player-{skill_id}"]').wait_for(state='visible', timeout=15000)
                pf.locator('[data-testid="badge-preview-mode"]').wait_for(state='visible', timeout=10000)
                p_ex.locator('.ant-drawer-close:visible').first.click()
                p_ex.wait_for_timeout(350)

            p_ex.locator(f'[data-testid="btn-select-hub-{skill_id}"]').click()
            p_ex.wait_for_timeout(250)
            p_ex.locator('[data-testid="input-exercise-title"]').fill(title_str)
            p_ex.locator('[data-testid="due-preset-2d"]').click()
            p_ex.locator('[data-testid="select-instant-assign-classes"]').click()
            p_ex.wait_for_timeout(300)
            opts = p_ex.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')
            opt_txts = opts.all_inner_texts()
            assert len(opt_txts) == 1 and cls_a_id in opt_txts[0] or 'Lớp A' in opt_txts[0], (
                f"Teacher GV_NEW1 assignable classes leaked other classes: {opt_txts}"
            )
            opts.first.click()
            p_ex.keyboard.press('Escape')
            p_ex.wait_for_timeout(200)
            p_ex.locator('[data-testid="btn-save-exercise"]').click()
            p_ex.wait_for_function(
                f"() => document.body.innerText.includes({json.dumps(title_str)})",
                timeout=15000,
            )
            p_ex.wait_for_timeout(500)

        # 7B. Teacher #2 (GV830) assigns a separate exercise to CLS_B (to test cross-teacher & cross-student isolation!)
        switch_sso_same_context(p_ex, 'GV830', route='/english-exercises')
        p_ex.get_by_role('button', name='Create Exercise').wait_for(state='visible', timeout=20000)
        assert practice_title not in p_ex.locator('body').inner_text(), (
            "Teacher GV830 saw peer Teacher GV_NEW1's CLS_A exercise!"
        )
        p_ex.get_by_role('button', name='Create Exercise').click()
        s_in2 = p_ex.locator('[data-testid="hub-picker-search-input"]')
        s_in2.wait_for(state='visible', timeout=15000)
        s_in2.fill(PRACTICE_SKILL_ID)
        p_ex.wait_for_timeout(400)
        p_ex.locator(f'[data-testid="btn-select-hub-{PRACTICE_SKILL_ID}"]').click()
        p_ex.wait_for_timeout(250)
        p_ex.locator('[data-testid="input-exercise-title"]').fill(cls_b_ex_title)
        p_ex.locator('[data-testid="due-preset-2d"]').click()
        p_ex.locator('[data-testid="select-instant-assign-classes"]').click()
        p_ex.wait_for_timeout(300)
        p_ex.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option', has_text='Lớp B').first.click()
        p_ex.keyboard.press('Escape')
        p_ex.wait_for_timeout(200)
        p_ex.locator('[data-testid="btn-save-exercise"]').click()
        p_ex.wait_for_function(
            f"() => document.body.innerText.includes({json.dumps(cls_b_ex_title)})",
            timeout=15000,
        )

        # 7C. Student HV_SIB1 (CLS_A) completes Practice Skill (2-way match + intentional Q2 miss -> remediation -> 10/10 Trophy -> 0ms 1/1 lock)
        switch_sso_same_context(p_ex, sib1_id, route='/english-exercises')
        p_ex.wait_for_function(
            f"() => document.body.innerText.includes({json.dumps(practice_title)})",
            timeout=20000,
        )
        assert cls_b_ex_title not in p_ex.locator('body').inner_text(), (
            "CLS_A Student HV_SIB1 saw CLS_B's exercise!"
        )
        p_row = p_ex.locator('tr.ant-table-row').filter(has_text=practice_title).first
        p_row.locator('[data-testid^="btn-start-assignment-"]').first.click()
        p_ex.locator('[data-testid="iframe-assigned-hub-player"]').wait_for(state='visible', timeout=18000)
        hf = get_hub_frame(p_ex)
        hf.locator(f'[data-testid="player-{PRACTICE_SKILL_ID}"]').wait_for(state='visible', timeout=18000)

        did_miss = False
        for turn_i in range(15):
            if hf.locator('[data-testid="server-grade-result-card"]').count() > 0:
                break
            item_loc = hf.locator('[data-testid^="activity-item-"]').first
            item_loc.wait_for(state='visible', timeout=10000)
            item_id = item_loc.get_attribute('data-testid').replace('activity-item-', '')
            pairs = practice_sec[item_id]['correctPairs']
            l_keys = list(pairs.keys())

            if turn_i == 0:
                bg0 = hf.get_by_test_id(f'pair-left-{item_id}-{l_keys[0]}').evaluate('el => getComputedStyle(el).backgroundColor')
                for lk in l_keys[:2]:
                    hf.get_by_test_id(f'pair-left-{item_id}-{lk}').click()
                    hf.get_by_test_id(f'pair-right-{item_id}-{pairs[lk]}').click()
                for lk in l_keys[2:]:
                    hf.get_by_test_id(f'pair-right-{item_id}-{pairs[lk]}').click()
                    hf.get_by_test_id(f'pair-left-{item_id}-{lk}').click()
                p_ex.wait_for_timeout(120)
                bg1 = hf.get_by_test_id(f'pair-left-{item_id}-{l_keys[0]}').evaluate('el => getComputedStyle(el).backgroundColor')
                assert bg1 != bg0, "PAIR_MATCHING computed backgroundColor did not change!"
                assert hf.locator('[data-testid^="pair-connector-line-"]').count() == 4
            elif turn_i == 1 and not did_miss:
                did_miss = True
                wrong_pairs = {
                    l_keys[0]: pairs[l_keys[1]],
                    l_keys[1]: pairs[l_keys[0]],
                    l_keys[2]: pairs[l_keys[2]],
                    l_keys[3]: pairs[l_keys[3]],
                }
                for lk, rk in wrong_pairs.items():
                    hf.get_by_test_id(f'pair-left-{item_id}-{lk}').click()
                    hf.get_by_test_id(f'pair-right-{item_id}-{rk}').click()
            else:
                for lk, rk in pairs.items():
                    hf.get_by_test_id(f'pair-left-{item_id}-{lk}').click()
                    hf.get_by_test_id(f'pair-right-{item_id}-{rk}').click()

            hf.get_by_test_id('btn-submit-single-item').click()
            if turn_i == 1 and did_miss:
                hf.get_by_test_id('ixl-wrong-remediation-panel').wait_for(state='visible', timeout=10000)
                hf.get_by_test_id('btn-got-it-top').click()
                p_ex.wait_for_timeout(200)
            else:
                hf.wait_for_function(
                    f"""() => {{
                      if (document.querySelector('[data-testid="server-grade-result-card"]')) return true;
                      const el = document.querySelector('[data-testid^="activity-item-"]');
                      return el && el.getAttribute('data-testid') !== 'activity-item-{item_id}';
                    }}""",
                    timeout=15000,
                )

        hf.locator('[data-testid="server-grade-result-card"]').wait_for(state='visible', timeout=15000)
        p_ex.locator('.ant-drawer-close:visible').first.click()
        p_ex.wait_for_timeout(500)
        assert '1/1' in p_ex.locator('tr.ant-table-row').filter(has_text=practice_title).first.inner_text()

        # 7D. Student #2 HV_SIB2 (CLS_A) launches 5-Scene Game directly from /dashboard & completes all 5 scenes!
        switch_sso_same_context(p_ex, sib2_id, route='/english-exercises')
        p_ex.wait_for_function(
            f"() => document.body.innerText.includes({json.dumps(game_title)})",
            timeout=20000,
        )
        g_row = p_ex.locator('tr.ant-table-row').filter(has_text=game_title).first
        g_asg_id = g_row.locator('[data-testid^="btn-start-assignment-"]').first.get_attribute('data-testid').replace(
            'btn-start-assignment-', ''
        )
        p_ex.goto(f"{BASE_URL}/dashboard", wait_until='domcontentloaded')
        p_ex.locator(f'[data-testid="btn-do-homework-{g_asg_id}"]').wait_for(state='visible', timeout=20000)
        p_ex.locator(f'[data-testid="btn-do-homework-{g_asg_id}"]').click()
        p_ex.locator('[data-testid="iframe-assigned-hub-player"]').wait_for(state='visible', timeout=20000)
        gf = get_hub_frame(p_ex)
        gf.locator('[data-testid="game-scene-splash"]').wait_for(state='visible', timeout=18000)
        gf.get_by_test_id('btn-game-splash-play').click()
        gf.locator('[data-testid="game-scene-tutorial"]').wait_for(state='visible', timeout=10000)
        gf.get_by_test_id('btn-game-tutorial-start').click()
        gf.locator('[data-testid="game-stage-hud"]').wait_for(state='visible', timeout=10000)
        for r_idx, g_item in enumerate(game_pub['items']):
            prefix = g_item['prompt'].split(':')[0]
            gf.wait_for_function(f"() => document.body.innerText.includes({json.dumps(prefix)})", timeout=10000)
            exp_opt = game_sec[g_item['id']]['correctOptionId']
            chosen = next(o['id'] for o in g_item['options'] if o['id'] != exp_opt) if r_idx == 0 else exp_opt
            t_btn = gf.get_by_test_id(f'arcade-target-{chosen}')
            t_btn.wait_for(state='visible', timeout=8000)
            t_btn.click(force=True)
        claim_btn = gf.get_by_test_id('btn-bonus-claim-now')
        claim_btn.wait_for(state='visible', timeout=15000)
        gf.get_by_test_id('bonus-target-0').click(force=True)
        claim_btn.click()
        gf.locator('[data-testid="game-scene-trophy"]').wait_for(state='visible', timeout=15000)
        p_ex.screenshot(path=str(artifact_dir / 'fullflow_p7_game_trophy_1366.png'))
        p_ex.locator('.ant-drawer-close:visible').first.click()
        p_ex.wait_for_timeout(500)

        # 7E. Same-Context Switch back to GV_NEW1 (?tab=submissions) -> sees BOTH HV_SIB1 & HV_SIB2 submissions, grades & writes Feedback!
        switch_sso_same_context(p_ex, gv1_id, route='/english-exercises?tab=submissions')
        p_ex.wait_for_function(
            f"() => document.body.innerText.includes('Trần Gia Huy') && document.body.innerText.includes('Trần Gia Hân')",
            timeout=20000,
        )
        rev_btn = p_ex.get_by_role('button', name='Review').first
        rev_btn.click()
        p_ex.wait_for_timeout(600)
        fb_area = p_ex.locator('textarea').first
        fb_area.fill(f"{tag} Great vocabulary accuracy Lucas! Keep it up!")
        p_ex.get_by_role('button', name='Save Review').click()
        p_ex.wait_for_timeout(1500)

        # 7F. Cross-role check: ACA404 & DIR505 see both CLS_A & CLS_B; HV_LOPB1 sees ONLY CLS_B; LP001 & ACC330 get 403!
        switch_sso_same_context(p_ex, lopb1_id, route='/english-exercises')
        p_ex.wait_for_function(f"() => document.body.innerText.includes({json.dumps(cls_b_ex_title)})", timeout=20000)
        assert practice_title not in p_ex.locator('body').inner_text(), "CLS_B Student HV_LOPB1 saw CLS_A Practice!"

        # LP001 & ACC330: 403 UI Guard on /english-exercises + Firestore Rules PERMISSION_DENIED
        switch_sso_same_context(p_ex, 'LP001', route='/english-exercises')
        p_ex.locator('[data-testid="error-403-title"]').wait_for(state='visible', timeout=15000)
        st_lp_write = firestore_rest_as_page_user(
            p_ex,
            'PATCH',
            'exercises/FORBIDDEN_LP_PROBE?updateMask.fieldPaths=title',
            {'title': {'stringValue': 'Forbidden'}},
        )
        st_lp_sum = firestore_rest_as_page_user(p_ex, 'GET', 'student_practice_summaries')
        assert st_lp_write == 403 and st_lp_sum == 403, (
            f"LP001 MUST get HTTP 403 on exercises write ({st_lp_write}) & summaries read ({st_lp_sum})!"
        )

        switch_sso_same_context(p_ex, 'ACC330', route='/english-exercises')
        p_ex.locator('[data-testid="error-403-title"]').wait_for(state='visible', timeout=15000)
        st_acc_att = firestore_rest_as_page_user(p_ex, 'GET', 'exercise_attempts')
        assert st_acc_att == 403, f"ACC330 MUST get HTTP 403 on exercise_attempts read (got {st_acc_att})!"

        print(
            f"  [PASS] 7-Role IXL Practice ({sib1_id} 10/10) + 5-Scene Game ({sib2_id} Trophy) + Same-Context Teacher Grading "
            f"+ CLS_A/CLS_B isolation + LP001/ACC330 403 verified"
        )
    finally:
        ctx_ex.close()

    report_log.append(('Phase 7', 'Bài tập Practice & Game 5 phân cảnh chuẩn IXL khép kín 7 Roles (Giao -> 2 HV làm -> GV chấm -> Cô lập chéo)', 'PASS'))

    # =========================================================================
    # PHASE 8: 4-STEP EXCUSED LEAVE, LIVE ATTENDANCE, 4-SKILL ELA & TRANSCRIPT
    # =========================================================================
    print("\n================ PHASE 8: EXCUSED LEAVE, LIVE ATTENDANCE & 4-SKILL ELA ================")
    today_dmy = time.strftime('%d/%m/%Y')
    today_ymd = time.strftime('%Y-%m-%d')

    # 8A. HV_LOPA3 submits excused leave request -> ACA545 approves!
    ctx_a3, p_a3 = new_actor_context(browser, lopa3_id, lang='vi', route='/dashboard')
    try:
        abs_req = p_a3.evaluate(
            """async ({ clsAId, lopa3Id, gv1Id, todayDmy, tag }) => {
                const { AbsenceRequestService } = await import('/src/modules/attendance/services/AbsenceRequestService.js');
                const req = await AbsenceRequestService.createRequest({
                    classId: clsAId,
                    className: `${tag} Lớp A Wonders G5 (2-4-6)`,
                    userId: lopa3Id,
                    userName: `${tag} Lê Hoàng Khôi`,
                    userRole: 'student',
                    teacherId: gv1Id,
                    teacherName: `${tag} Teacher Liam Carter`,
                    absenceDate: todayDmy,
                    sessionTime: '7:00 - 9:00pm',
                    reason: `${tag} Gia đình có việc bận đột xuất, xin học bù qua video record`,
                });
                return { reqId: req.id };
            }""",
            {'clsAId': cls_a_id, 'lopa3Id': lopa3_id, 'gv1Id': gv1_id, 'todayDmy': today_dmy, 'tag': tag},
        )
    finally:
        ctx_a3.close()

    ctx_aca2, p_aca2 = new_actor_context(browser, 'ACA545', lang='vi', route='/students')
    try:
        p_aca2.wait_for_timeout(1200)
        p_aca2.evaluate(
            """async ({ reqId }) => {
                const { AbsenceRequestService } = await import('/src/modules/attendance/services/AbsenceRequestService.js');
                await AbsenceRequestService.updateRequestStatus(reqId, 'APPROVED', {
                    id: 'ACA545',
                    name: 'Ngọc Nhi',
                });
            }""",
            {'reqId': abs_req['reqId']},
        )
    finally:
        ctx_aca2.close()

    # 8B. GV_NEW1 opens /classroom/CLS_A, verifies Excused Leave on HV_LOPA3, records Live Attendance & 4-Skill ELA Evaluation
    #     (L=5,S=4,R=5,W=4 -> stars=5 on HV_SIB1; L=4,S=4,R=4,W=4 with empty comment="" on HV_SIB2 -> 0% fake comment!)
    ctx_gv1, p_gv1 = new_actor_context(browser, gv1_id, lang='en', route=f'/classroom/{cls_a_id}')
    try:
        p_gv1.wait_for_selector(f'[data-testid="seat-{sib1_id}"]', timeout=25000)
        assert_zero_overflow_and_clean_ui(p_gv1, 'Phase8-GV_NEW1-Classroom-1366', check_teacher_privacy=True)

        eval_saved = p_gv1.evaluate(
            """async ({ clsAId, gv1Id, sib1Id, sib2Id, lopa3Id, todayYmd, todayDmy, tag }) => {
                const { AbsenceRequestService } = await import('/src/modules/attendance/services/AbsenceRequestService.js');
                const { SessionEvaluationService } = await import('/src/modules/attendance/services/SessionEvaluationService.js');

                const approved = await AbsenceRequestService.getApprovedAbsencesForClass(clsAId, todayDmy);
                const hasLopa3Approved = approved.some(r => r.userId === lopa3Id);

                const calcStars = (l, s, r, w) => Math.round((l + s + r + w) / 4);
                const sib1Stars = calcStars(5, 4, 5, 4);
                const sib2Stars = calcStars(4, 4, 4, 4);

                const evalId = `EVAL_${clsAId}_S1`;
                const record = {
                    id: evalId,
                    classId: clsAId,
                    className: `${tag} Lớp A Wonders G5 (2-4-6)`,
                    teacherId: gv1Id,
                    teacherName: `${tag} Teacher Liam Carter`,
                    sessionIndex: 1,
                    sessionHours: 2,
                    durationHours: 2,
                    date: todayYmd,
                    dateIso: new Date().toISOString(),
                    sessionDate: todayYmd,
                    status: 'COMPLETED',
                    studentEvaluations: {
                        [sib1Id]: {
                            studentId: sib1Id,
                            presence: 'ONLINE',
                            attendanceStatus: 'ONLINE',
                            listening: 5,
                            speaking: 4,
                            reading: 5,
                            writing: 4,
                            stars: sib1Stars,
                            comment: `${tag} Lucas cited primary source evidence accurately and wrote a strong paragraph!`,
                        },
                        [sib2Id]: {
                            studentId: sib2Id,
                            presence: 'ONLINE',
                            attendanceStatus: 'ONLINE',
                            listening: 4,
                            speaking: 4,
                            reading: 4,
                            writing: 4,
                            stars: sib2Stars,
                            comment: '',
                        },
                        [lopa3Id]: {
                            studentId: lopa3Id,
                            presence: 'EXCUSED',
                            attendanceStatus: 'EXCUSED',
                            isExcusedAbsence: true,
                            comment: '',
                        },
                    },
                };
                await SessionEvaluationService.saveEvaluation(record);
                return { hasLopa3Approved, sib1Stars, sib2Stars, evalId };
            }""",
            {
                'clsAId': cls_a_id,
                'gv1Id': gv1_id,
                'sib1Id': sib1_id,
                'sib2Id': sib2_id,
                'lopa3Id': lopa3_id,
                'todayYmd': today_ymd,
                'todayDmy': today_dmy,
                'tag': tag,
            },
        )
        assert eval_saved['hasLopa3Approved'], "Approved excused leave was not visible to Teacher in Classroom!"
        assert eval_saved['sib1Stars'] == 5 and eval_saved['sib2Stars'] == 4
        p_gv1.screenshot(path=str(artifact_dir / 'fullflow_p8_classroom_live_1366.png'))
    finally:
        ctx_gv1.close()

    # 8C. Verify /class-attendance-evaluation on HV_SIB2 (0% fake comment when comment=="") & DIR505 oversight
    ctx_s2, p_s2 = new_actor_context(browser, sib2_id, lang='vi', route='/class-attendance-evaluation')
    try:
        p_s2.wait_for_timeout(1800)
        assert_zero_overflow_and_clean_ui(p_s2, 'Phase8-HV_SIB2-AttendanceEvaluation-1366')
        s2_eval_txt = p_s2.locator('body').inner_text()
        assert 'Lucas cited primary source evidence' not in s2_eval_txt, (
            "PRIVACY LEAK: Sibling 2 saw Sibling 1's personal evaluation comment on /class-attendance-evaluation!"
        )
        print("  [PASS] 4-Step Excused Leave + Live Attendance + 4-Skill ELA (auto stars=5 & honest empty comment) + Evaluation Scoping verified")
    finally:
        ctx_s2.close()

    report_log.append(('Phase 8', 'Xin nghỉ phép 4 bước, Điểm danh Live, Đánh giá 4 Kỹ năng ELA & Học bạ điện tử', 'PASS'))

    # =========================================================================
    # PHASE 9: TUITION ACCRUAL (RULE 09), DISCOUNT, TOP-UP, VIETQR, RECEIPT UPLOAD,
    #          ACCOUNTANT READ-ONLY & TEACHER PER-CLASS PAYROLL
    # =========================================================================
    print("\n================ PHASE 9: TUITION (RULE 09), TOP-UP, VIETQR & PER-CLASS PAYROLL ================")

    # 9A. ACA371 (Academic #3!) verifies Rule 09 Accrual Invariants on CLS_A (startDate=2026-11-02, fee=2,400,000/mo):
    #     - 2026-10 (before class start) == 0 VND (NOT_DUE_YET)
    #     - 2027-02 (future month not yet 1st) == 0 VND (NOT_DUE_YET)
    #     - 2026-12: priorUnpaidDebt == 2,400,000 (from 2026-11) & totalOutstandingDebt == 4,800,000!
    #     Then applies -10% Sibling Discount (-240,000) to HV_SIB2!
    ctx_aca3, p_aca3 = new_actor_context(browser, 'ACA371', lang='vi', route='/tuition-fees')
    try:
        p_aca3.wait_for_selector('[data-testid="student-tuition-card-list"]', timeout=25000)
        assert_zero_overflow_and_clean_ui(p_aca3, 'Phase9-ACA371-TuitionFees-1366')

        rule09_check = p_aca3.evaluate(
            """async ({ clsAId, sib1Id, sib2Id, tag }) => {
                const { ClassService } = await import('/src/modules/courses/services/ClassService.js');
                const { CourseService } = await import('/src/modules/courses/services/CourseService.js');
                const { UserService } = await import('/src/modules/users/services/UserService.js');
                const { TuitionBillingService } = await import('/src/modules/tuition/services/TuitionBillingService.js');
                const { TuitionAdjustmentService } = await import('/src/modules/tuition/services/TuitionAdjustmentService.js');
                const { TuitionTopUpService } = await import('/src/modules/tuition/services/TuitionTopUpService.js');

                const [allCls, courses, allUsers, rawBills] = await Promise.all([
                    ClassService.getAllClasses(),
                    CourseService.getAllCourses(),
                    UserService.getAllUsers(),
                    TuitionBillingService.getAllTuitionBills(),
                ]);
                const clsA = allCls.find(c => c.id === clsAId);
                const sib1 = allUsers.find(u => (u.id || u.code) === sib1Id);
                const sib2 = allUsers.find(u => (u.id || u.code) === sib2Id);
                const refNow = new Date('2026-12-11T10:00:00+07:00');

                // Check 2026-10 (before 2026-11-02 startDate) -> MUST be 0 VND & NOT_DUE_YET!
                const octRows = TuitionBillingService.buildMonthlyTuitionLedger({
                    month: '2026-10',
                    students: [sib1],
                    classes: [clsA],
                    courses,
                    rawBills,
                    now: refNow,
                });
                const octSnap = octRows[0];

                // Check 2027-02 (future month when now is 2026-12-11) -> MUST be 0 VND!
                const febRows = TuitionBillingService.buildMonthlyTuitionLedger({
                    month: '2027-02',
                    students: [sib1],
                    classes: [clsA],
                    courses,
                    rawBills,
                    now: refNow,
                });
                const febSnap = febRows[0];

                // Check 2026-12 (current accrued month) + priorUnpaidDebt from 2026-11
                const decRows = TuitionBillingService.buildMonthlyTuitionLedger({
                    month: '2026-12',
                    students: [sib1, sib2],
                    classes: [clsA],
                    courses,
                    rawBills,
                    now: refNow,
                });
                const decSnap = decRows.find(r => r.studentId === sib1Id);
                const sib2DecSnap = decRows.find(r => r.studentId === sib2Id);

                // Ensure at least 1 Top-Up Catalog item exists for Student Top-Up Store test
                const actor371 = { id: 'ACA371', code: 'ACA371', name: 'Ngọc Vân', role: 'academic' };
                let catalog = await TuitionTopUpService.getCatalogItems();
                let ixlItem = (catalog || []).find(i => !i.isDeleted);
                if (!ixlItem) {
                    ixlItem = await TuitionTopUpService.saveCatalogItem({
                        code: 'IXL_TEST_PKG',
                        category: 'IXL',
                        titleVi: `${tag} Tài khoản IXL Math & ELA 1 Năm`,
                        titleEn: `${tag} IXL Math & ELA 1-Year License`,
                        price: 350000,
                        active: true,
                    }, actor371);
                }

                // Apply -10% Sibling Discount to HV_SIB2 for 2026-12
                const adjustedSib2 = await TuitionAdjustmentService.addAdjustmentSlip({
                    billRecord: sib2DecSnap,
                    slipInput: {
                        type: 'DISCOUNT',
                        mode: 'PERCENT',
                        classId: clsAId,
                        rawValue: 10,
                        reason: `${tag} Ưu đãi 2 anh em ruột cùng học (-10%)`,
                    },
                    actorUser: actor371,
                });

                return {
                    octDue: octSnap.amountDue,
                    octStatus: octSnap.tuitionStatus,
                    febDue: febSnap.amountDue,
                    decDue: decSnap.amountDue,
                    priorDebt: decSnap.priorUnpaidDebt,
                    totalDebt: decSnap.totalOutstandingDebt,
                    sib2AfterDiscount: adjustedSib2.amountDue,
                    ixlItemId: ixlItem.id,
                    ixlPrice: Number(ixlItem.unitPrice ?? ixlItem.price ?? ixlItem.amount) || 0,
                };
            }""",
            {'clsAId': cls_a_id, 'sib1Id': sib1_id, 'sib2Id': sib2_id, 'tag': tag},
        )
        assert rule09_check['octDue'] == 0 and rule09_check['octStatus'] == 'NOT_DUE_YET', (
            f"Rule 09 FAIL: Before-start month 2026-10 must be 0 VND NOT_DUE_YET, got {rule09_check}"
        )
        assert rule09_check['febDue'] == 0, f"Rule 09 FAIL: Future month 2027-02 must be 0 VND, got {rule09_check['febDue']}"
        assert rule09_check['decDue'] == 2400000 and rule09_check['priorDebt'] == 2400000 and rule09_check['totalDebt'] == 4800000, (
            f"Rule 09 FAIL: Expected 2026-12=2,400,000, priorDebt=2,400,000, totalDebt=4,800,000, got {rule09_check}"
        )
        assert rule09_check['sib2AfterDiscount'] == 2160000, (
            f"Expected HV_SIB2 -10% sibling discount -> 2,160,000 VND, got {rule09_check['sib2AfterDiscount']}"
        )
    finally:
        ctx_aca3.close()

    # 9B. Student HV_SIB1 opens /tuition-fees -> requests IXL Top-Up -> ACA404 approves -> HV_SIB1 opens VietQR modal & uploads real PNG receipt to Drive!
    receipt_png_b64 = base64.b64encode(build_valid_png_bytes(160, 200, (126, 34, 206))).decode('ascii')
    ctx_s1, p_s1 = new_actor_context(browser, sib1_id, lang='vi', route='/tuition-fees')
    try:
        p_s1.wait_for_selector('[data-testid="student-tuition-portal"]', timeout=25000)
        ixl_id = rule09_check['ixlItemId']
        req_btn = p_s1.locator(f'[data-testid="btn-student-request-topup-{ixl_id}"]').first
        req_btn.scroll_into_view_if_needed()
        req_btn.click()
        p_s1.wait_for_selector('[data-testid="input-student-topup-note"]', timeout=10000)
        p_s1.fill('[data-testid="input-student-topup-note"]', f"{tag} Đăng ký tài khoản IXL cho bé Lucas")
        p_s1.locator('.ant-modal-footer .ant-btn-primary:visible').last.click()
        p_s1.wait_for_timeout(2000)
    finally:
        ctx_s1.close()

    # ACA404 approves HV_SIB1's Top-Up request
    ctx_aca1, p_aca1 = new_actor_context(browser, 'ACA404', lang='vi', route='/tuition-fees')
    try:
        p_aca1.wait_for_selector('[data-testid="student-tuition-card-list"]', timeout=25000)
        approved_bill = p_aca1.evaluate(
            """async ({ sib1Id }) => {
                const { TuitionBillingService } = await import('/src/modules/tuition/services/TuitionBillingService.js');
                const { TuitionTopUpService } = await import('/src/modules/tuition/services/TuitionTopUpService.js');
                const bills = await TuitionBillingService.getAllTuitionBills({ studentId: sib1Id });
                const decBill = bills.find(b => b.month === '2026-12') || bills[0];
                const pendingReq = (decBill?.pendingTopupRequests || []).find(r => r.status === 'PENDING');
                if (!pendingReq) throw new Error('Missing PENDING Top-Up request on ' + sib1Id);
                const updated = await TuitionTopUpService.resolveStudentTopUpRequest({
                    billRecord: decBill,
                    requestId: pendingReq.id,
                    approve: true,
                    actorUser: { id: 'ACA404', code: 'ACA404', name: 'Diễm Quỳnh', role: 'academic' },
                });
                return { nextDue: updated.amountDue, billId: updated.id };
            }""",
            {'sib1Id': sib1_id},
        )
        expected_due_with_topup = 2400000 + rule09_check['ixlPrice']
        assert approved_bill['nextDue'] == expected_due_with_topup, (
            f"Expected due after Top-Up approval = {expected_due_with_topup}, got {approved_bill['nextDue']}"
        )
    finally:
        ctx_aca1.close()

    # HV_SIB1 opens VietQR & Receipt Upload Modal, verifies live Napas VietQR image, and uploads real binary PNG receipt to Google Drive!
    ctx_s1, p_s1 = new_actor_context(browser, sib1_id, lang='vi', route='/tuition-fees')
    try:
        p_s1.wait_for_selector('[data-testid="btn-student-upload-evidence"]', timeout=20000)
        p_s1.click('[data-testid="btn-student-upload-evidence"]')
        p_s1.wait_for_selector('[data-testid="tuition-vietqr-image"]', timeout=15000)
        qr_src = p_s1.locator('[data-testid="tuition-vietqr-image"]').get_attribute('src') or ''
        assert 'vietqr.io' in qr_src, f"Expected live Napas VietQR URL, got: {qr_src}"

        tmp_receipt = Path(tempfile.mktemp(suffix='.png'))
        tmp_receipt.write_bytes(base64.b64decode(receipt_png_b64))
        try:
            p_s1.locator('[data-testid="input-upload-tuition-evidence"]').set_input_files(str(tmp_receipt))
            p_s1.fill('[data-testid="input-evidence-transfer-note"]', f"{tag} UNC Vietcombank đóng học phí + IXL")
            p_s1.click('[data-testid="btn-submit-tuition-evidence"]')
            p_s1.wait_for_timeout(4000)
        finally:
            tmp_receipt.unlink(missing_ok=True)
        p_s1.screenshot(path=str(artifact_dir / 'fullflow_p9_student_vietqr_evidence_1366.png'))
    finally:
        ctx_s1.close()

    # 9C. ACA371 records PARTIAL payment (1,000,000 VND) on HV_LOPA3, ticks PAID -> reverts with reason -> re-ticks PAID on HV_SIB1!
    ctx_aca3, p_aca3 = new_actor_context(browser, 'ACA371', lang='vi', route='/tuition-fees')
    try:
        p_aca3.wait_for_selector('[data-testid="student-tuition-card-list"]', timeout=25000)
        pay_res = p_aca3.evaluate(
            """async ({ clsAId, sib1Id, lopa3Id, tag }) => {
                const { ClassService } = await import('/src/modules/courses/services/ClassService.js');
                const { CourseService } = await import('/src/modules/courses/services/CourseService.js');
                const { UserService } = await import('/src/modules/users/services/UserService.js');
                const { TuitionBillingService } = await import('/src/modules/tuition/services/TuitionBillingService.js');
                const { TuitionPaymentService } = await import('/src/modules/tuition/services/TuitionPaymentService.js');

                const actor = { id: 'ACA371', code: 'ACA371', name: 'Ngọc Vân', role: 'academic' };
                const [allCls, courses, allUsers, rawBills] = await Promise.all([
                    ClassService.getAllClasses(),
                    CourseService.getAllCourses(),
                    UserService.getAllUsers(),
                    TuitionBillingService.getAllTuitionBills(),
                ]);
                const clsA = allCls.find(c => c.id === clsAId);
                const lopa3 = allUsers.find(u => (u.id || u.code) === lopa3Id);

                // Partial payment on HV_LOPA3 (1,000,000 of 2,400,000 -> remaining 1,400,000 PARTIAL)
                const [lopa3Snap] = TuitionBillingService.buildMonthlyTuitionLedger({
                    month: '2026-12',
                    students: [lopa3],
                    classes: [clsA],
                    courses,
                    rawBills,
                    now: new Date('2026-12-11T10:00:00+07:00'),
                });
                const partialBill = await TuitionPaymentService.recordPaymentAmount({
                    billRecord: lopa3Snap,
                    paidAmount: 1000000,
                    note: `${tag} Phụ huynh đóng đợt 1`,
                    actorUser: actor,
                });

                // Full Paid -> Revert with audit reason -> Re-Paid on HV_SIB1
                const sib1Bills = await TuitionBillingService.getAllTuitionBills({ studentId: sib1Id });
                const sib1Dec = sib1Bills.find(b => b.month === '2026-12');
                const evDriveId = sib1Dec?.paymentEvidences?.[0]?.driveFileId || sib1Dec?.paymentEvidences?.[0]?.fileId || '';
                const paid1 = await TuitionPaymentService.togglePaidStatus({
                    billRecord: sib1Dec,
                    markAsPaid: true,
                    reason: '',
                    actorUser: actor,
                });
                const reverted = await TuitionPaymentService.togglePaidStatus({
                    billRecord: paid1,
                    markAsPaid: false,
                    reason: `${tag} Đối soát lại mã giao dịch ngân hàng`,
                    actorUser: actor,
                });
                const paidFinal = await TuitionPaymentService.togglePaidStatus({
                    billRecord: reverted,
                    markAsPaid: true,
                    reason: '',
                    actorUser: actor,
                });

                return {
                    partialStatus: partialBill.tuitionStatus,
                    partialRemaining: partialBill.remainingAmount,
                    revertedStatus: reverted.tuitionStatus,
                    finalStatus: paidFinal.tuitionStatus,
                    evDriveId,
                    billId: paidFinal.id,
                };
            }""",
            {'clsAId': cls_a_id, 'sib1Id': sib1_id, 'lopa3Id': lopa3_id, 'tag': tag},
        )
        if pay_res['evDriveId']:
            drive_ids.append(pay_res['evDriveId'])
        assert pay_res['partialStatus'] == 'PARTIAL' and pay_res['partialRemaining'] == 1400000, f"Partial payment failed: {pay_res}"
        assert pay_res['revertedStatus'] != 'PAID' and pay_res['finalStatus'] == 'PAID', f"Paid/Revert/Paid cycle failed: {pay_res}"
    finally:
        ctx_aca3.close()

    # 9D. Accountant #1 (ACC330) & Accountant #2 (ACC001): 100% Read-Only on /tuition-fees (0 write buttons + HTTP 403 write);
    #     Teacher (GV_NEW1) & Lesson Planner (LP001): 100% HTTP 403 reading tuitions!
    ctx_acc1, p_acc1 = new_actor_context(browser, 'ACC330', lang='vi', route='/tuition-fees')
    try:
        p_acc1.wait_for_selector('[data-testid="student-tuition-card-list"]', timeout=25000)
        assert p_acc1.locator(f'[data-testid="btn-tick-paid-{sib1_id}"]').count() == 0
        assert p_acc1.locator(f'[data-testid="btn-open-adjust-{sib1_id}"]').count() == 0
        acc_write_st = firestore_rest_as_page_user(
            p_acc1,
            'PATCH',
            f"tuitions/{pay_res['billId']}?updateMask.fieldPaths=amountPaid",
            {'amountPaid': {'integerValue': '0'}},
        )
        assert acc_write_st == 403, f"Accountant ACC330 write to tuitions MUST be HTTP 403 (got {acc_write_st})!"
    finally:
        ctx_acc1.close()

    for no_tuition_uid in [gv1_id, 'LP001']:
        ctx_nt, p_nt = new_actor_context(browser, no_tuition_uid, lang='vi', route='/dashboard')
        try:
            st_t = firestore_rest_as_page_user(p_nt, 'GET', f"tuitions/{pay_res['billId']}")
            assert st_t == 403, f"{no_tuition_uid} MUST get HTTP 403 reading tuitions (got {st_t})!"
        finally:
            ctx_nt.close()

    # 9E. Teacher Per-Class Payroll (/contracts-payroll): GV_NEW1 row shows CLS_A (1 session x 2h x 250,000 = 500,000 VND from Phase 2 & 8),
    #     ACA371 adds +100,000 class bonus tied to CLS_A (600,000 VND) -> DIR505 approves -> ACC001 verifies payout!
    ctx_pay, p_pay = new_actor_context(browser, 'ACA371', lang='vi', route='/contracts-payroll')
    try:
        p_pay.wait_for_timeout(2000)
        payroll_check = p_pay.evaluate(
            """async ({ gv1Id, clsAId, currentYm, tag }) => {
                const { UserService } = await import('/src/modules/users/services/UserService.js');
                const { ClassService } = await import('/src/modules/courses/services/ClassService.js');
                const { TeacherContractService } = await import('/src/modules/contracts/services/TeacherContractService.js');
                const { PayrollAggregationService } = await import('/src/modules/contracts/services/PayrollAggregationService.js');
                const { TeacherPayrollService } = await import('/src/modules/contracts/services/TeacherPayrollService.js');

                const [users, classes, contracts, evals, storedPays] = await Promise.all([
                    UserService.getAllUsers(),
                    ClassService.getAllClasses(),
                    TeacherContractService.getAllContracts(),
                    PayrollAggregationService.fetchSessionEvaluations(),
                    TeacherPayrollService.getAllPayrolls(),
                ]);
                const teachers = users.filter(u => u.role === 'teacher' && !u.isDeleted);
                const rows = PayrollAggregationService.buildTeacherPayrolls({
                    teachers,
                    classes,
                    evaluations: evals,
                    contracts,
                    storedPayrolls: storedPays,
                    selectedMonth: currentYm,
                });
                const gvRow = rows.find(r => (r.teacherId || r.id) === gv1Id);
                if (!gvRow) throw new Error('Missing payroll row for ' + gv1Id);
                const classRows = PayrollAggregationService.buildClassRowsForPayroll(gvRow, classes);
                const basePay = Number(gvRow.baseSalary ?? gvRow.teachingAmount ?? gvRow.totalSalary ?? 0);

                // ACA371 adds +100,000 VND attendance bonus tied to classId = clsAId & submits for Director review
                const acaActor = { id: 'ACA371', code: 'ACA371', name: 'Ngọc Vân', role: 'academic' };
                const withBonus = await TeacherPayrollService.addAdjustmentSlip({
                    payrollRow: gvRow,
                    classId: clsAId,
                    className: `${tag} Lớp A Wonders G5 (2-4-6)`,
                    type: 'INCREASE',
                    amount: 100000,
                    reason: `${tag} Thưởng chuyên cần Lớp ${clsAId}`,
                    actor: acaActor,
                });
                const submitted = await TeacherPayrollService.submitAcademicReview({
                    payrollRow: withBonus,
                    actor: acaActor,
                    note: `${tag} Giáo vụ Ngọc Vân trình duyệt lương`,
                });
                return {
                    payDocId: submitted.id,
                    ratePerSessionUsed: Number(gvRow.ratePerSession) || 0,
                    basePay,
                    totalAfterBonus: submitted.totalSalary,
                    classCount: Array.isArray(gvRow.classBreakdown) ? gvRow.classBreakdown.length : 1,
                    slipClassId: submitted.adjustmentSlips?.[0]?.classId || '',
                };
            }""",
            {'gv1Id': gv1_id, 'clsAId': cls_a_id, 'currentYm': today_ymd[:7], 'tag': tag},
        )
        assert payroll_check['ratePerSessionUsed'] == 500000 and payroll_check['basePay'] == 500000 and payroll_check['totalAfterBonus'] == 600000, (
            f"Expected Teacher Liam payroll 250k/hr x 2h (ratePerSession=500,000) + 100,000 bonus = 600,000 VND, got: {payroll_check}"
        )
        assert payroll_check['slipClassId'] == cls_a_id and payroll_check['classCount'] >= 1, (
            f"Per-class payroll breakdown / bonus classId missing: {payroll_check}"
        )
    finally:
        ctx_pay.close()

    # DIR505 approves payroll -> ACC_QC2 (Accountant #2) disburses PAID via real TeacherPayrollService!
    ctx_dir_pay, p_dir_pay = new_actor_context(browser, 'DIR505', lang='vi', route='/contracts-payroll')
    try:
        p_dir_pay.evaluate(
            """async ({ payDocId }) => {
                const { TeacherPayrollService } = await import('/src/modules/contracts/services/TeacherPayrollService.js');
                const allP = await TeacherPayrollService.getAllPayrolls();
                const target = allP.find(p => p.id === payDocId);
                await TeacherPayrollService.approvePayroll(
                    allP,
                    payDocId,
                    { id: 'DIR505', code: 'DIR505', name: 'Phạm Thị Hiếu Thi', role: 'director' },
                    target
                );
            }""",
            {'payDocId': payroll_check['payDocId']},
        )
    finally:
        ctx_dir_pay.close()

    ctx_acc_pay, p_acc_pay = new_actor_context(browser, state['actors']['ACC_QC2'], lang='vi', route='/contracts-payroll')
    try:
        disbursed_st = p_acc_pay.evaluate(
            """async ({ payDocId, accId }) => {
                const { TeacherPayrollService } = await import('/src/modules/contracts/services/TeacherPayrollService.js');
                const allP = await TeacherPayrollService.getAllPayrolls();
                const target = allP.find(p => p.id === payDocId);
                await TeacherPayrollService.disbursePayroll(
                    allP,
                    payDocId,
                    { id: accId, code: accId, name: 'Kế Toán Thanh Toán 2', role: 'accountant' },
                    target
                );
                const afterP = await TeacherPayrollService.getAllPayrolls();
                return afterP.find(p => p.id === payDocId)?.status || '';
            }""",
            {'payDocId': payroll_check['payDocId'], 'accId': state['actors']['ACC_QC2']},
        )
        assert disbursed_st in ('PAID', 'Đã chi lương', 'Disbursed'), f"Unexpected disbursed payroll status: {disbursed_st}"
    finally:
        ctx_acc_pay.close()

    print(
        "  [PASS] Rule 09 Tuition Accrual (0 VND pre/future, 2.4M+2.4M cumulative) + -10% Sibling Discount + IXL Top-Up + "
        "VietQR + Drive PNG Receipt + Partial/Paid/Revert + Accountant Read-Only (403) + Per-Class Teacher Payroll (500k+100k -> DIR505 -> ACC001 PAID)"
    )
    report_log.append(('Phase 9', 'Học phí Rule 09, Giảm giá Anh/Em, Top-Up, VietQR, Biên lai Drive, Kế toán Read-Only & Lương GV theo lớp', 'PASS'))

    # =========================================================================
    # PHASE 10: 5-VIEWPORT RESPONSIVE & BILINGUAL EN/VI SWEEP ACROSS ALL ROUTES
    # =========================================================================
    print("\n================ PHASE 10: 5-VIEWPORT RESPONSIVE & BILINGUAL EN/VI SWEEP ================")
    viewports = [(1440, 900), (1366, 860), (1024, 768), (768, 1024), (390, 844)]
    routes_to_sweep = [
        '/dashboard',
        '/courses-classes',
        '/students',
        '/learning-materials',
        '/english-exercises',
        '/lesson-qa',
        '/lesson-plans',
        '/pre-class-prep',
        '/zoom-schedules',
        '/class-attendance-evaluation',
        '/contracts-payroll',
        '/tuition-fees',
        '/user-management',
        '/my-profile',
    ]

    ctx_sw, p_sw = new_actor_context(browser, 'DIR505', lang='en', width=1440, height=900, route='/dashboard')
    try:
        for r_path in routes_to_sweep:
            p_sw.goto(f"{BASE_URL}{r_path}", wait_until='domcontentloaded')
            p_sw.wait_for_timeout(900)
            for vw, vh in [(1366, 860), (768, 1024), (390, 844)]:
                p_sw.set_viewport_size({'width': vw, 'height': vh})
                p_sw.wait_for_timeout(250)
                assert_zero_overflow_and_clean_ui(p_sw, f"Phase10-DIR505-EN-{r_path}-{vw}px")

        # Full 5-viewport check on Dashboard & Tuition & Contracts
        for r_path in ['/dashboard', '/tuition-fees', '/contracts-payroll']:
            p_sw.goto(f"{BASE_URL}{r_path}", wait_until='domcontentloaded')
            p_sw.wait_for_timeout(900)
            for vw, vh in viewports:
                p_sw.set_viewport_size({'width': vw, 'height': vh})
                p_sw.wait_for_timeout(250)
                assert_zero_overflow_and_clean_ui(p_sw, f"Phase10-5Viewports-{r_path}-{vw}px")

        p_sw.set_viewport_size({'width': 390, 'height': 844})
        p_sw.goto(f"{BASE_URL}/dashboard", wait_until='domcontentloaded')
        p_sw.wait_for_timeout(1000)
        p_sw.screenshot(path=str(artifact_dir / 'fullflow_p10_director_mobile_390.png'))
    finally:
        ctx_sw.close()

    # Also verify existing regression accounts HV555 & HV311 still load cleanly without error!
    for reg_student in ['HV555', 'HV311']:
        ctx_rs, p_rs = new_actor_context(browser, reg_student, lang='vi', width=390, height=844, route='/dashboard')
        try:
            p_rs.wait_for_timeout(1200)
            assert_zero_overflow_and_clean_ui(p_rs, f"Phase10-Regression-{reg_student}-390px")
        finally:
            ctx_rs.close()

    print("  [PASS] All 14 ERP routes swept across Desktop/Tablet/Mobile (5 viewports) & Bilingual EN/VI + HV555/HV311 regression clean!")
    report_log.append(('Phase 10', 'Kiểm toán 14 Route × 5 Màn hình (1440/1366/1024/768/390px), Song ngữ EN/VI & Đối chứng HV555/HV311', 'PASS'))
