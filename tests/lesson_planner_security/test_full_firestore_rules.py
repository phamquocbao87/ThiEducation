"""Comprehensive RBAC & isolation test against the REAL root firestore.rules."""
import json
import os
from urllib.error import HTTPError
from urllib.parse import quote
from urllib.request import Request, urlopen

FS_HOST = os.environ.get('FIRESTORE_EMULATOR_HOST', '127.0.0.1:8080')
AUTH_HOST = os.environ.get('FIREBASE_AUTH_EMULATOR_HOST', '127.0.0.1:9099')
DB_ROOT = f'http://{FS_HOST}/v1/projects/demo-lakeducation/databases/lakeducationdb/documents'
AUTH_URL = f'http://{AUTH_HOST}/identitytoolkit.googleapis.com/v1/accounts:'


def call(url, method='GET', body=None, token=None):
    headers = {'Content-Type': 'application/json'}
    if token:
        headers['Authorization'] = f'Bearer {token}'
    data = json.dumps(body).encode() if body is not None else None
    req = Request(url, data=data, headers=headers, method=method)
    try:
        with urlopen(req, timeout=10) as resp:
            raw = resp.read().decode()
            return resp.status, json.loads(raw) if raw else {}
    except HTTPError as err:
        raw = err.read().decode()
        return err.code, json.loads(raw) if raw else {}


def fs_val(v):
    if v is None:
        return {'nullValue': None}
    if isinstance(v, bool):
        return {'booleanValue': v}
    if isinstance(v, int):
        return {'integerValue': str(v)}
    if isinstance(v, list):
        return {'arrayValue': {'values': [fs_val(i) for i in v]}}
    if isinstance(v, dict):
        return {'mapValue': {'fields': {k: fs_val(val) for k, val in v.items()}}}
    return {'stringValue': str(v)}


def doc(**fields):
    return {'fields': {k: fs_val(v) for k, v in fields.items()}}


def patch_url(path, mask_fields=None):
    base = f'{DB_ROOT}/{path}'
    if not mask_fields:
        return base
    qs = '&'.join(f'updateMask.fieldPaths={quote(f)}' for f in mask_fields)
    return f'{base}?{qs}'


def expect(label, res, allowed):
    status = res[0]
    ok = (200 <= status < 300) if allowed else status == 403
    assert ok, f'FAIL {label}: expected allowed={allowed}, got {res}'
    print(f'PASS {label} ({status})', flush=True)


def signup(email, password='Password123!'):
    status, payload = call(
        f'{AUTH_URL}signUp?key=demo',
        'POST',
        {'email': email, 'password': password, 'returnSecureToken': True},
    )
    assert status == 200, (email, status, payload)
    return payload['localId'], payload['idToken']


def main():
    roles = {
        'admin': ('ADM001', 'active'),
        'director': ('DIR505', 'active'),
        'academic': ('ACA404', 'active'),
        'teacher': ('GV_MAIN', 'active'),
        'teacher_other': ('GV_OTHER', 'active', 'teacher'),
        'lesson_planner': ('LP_MAIN', 'active'),
        'lp_disabled': ('LP_DIS', 'disabled', 'lesson_planner'),
        'accountant': ('ACC330', 'active'),
        'student': ('HV_MAIN', 'active'),
        'student_other': ('HV_OTHER', 'active', 'student'),
    }

    users = {}
    for key, spec in roles.items():
        user_id = spec[0]
        status_val = spec[1]
        actual_role = spec[2] if len(spec) > 2 else key
        uid, token = signup(f'{key}@lak.test')
        users[key] = {'uid': uid, 'token': token, 'userId': user_id, 'role': actual_role}
        expect(
            f'seed security_profile {key}',
            call(
                patch_url(f'security_profiles/{uid}'),
                'PATCH',
                doc(userId=user_id, role=actual_role, status=status_val, email=f'{key}@lak.test'),
                'owner',
            ),
            True,
        )
        expect(
            f'seed users/{user_id}',
            call(
                patch_url(f'users/{user_id}'),
                'PATCH',
                doc(id=user_id, name=f'User {user_id}', role=actual_role, status=status_val, phone='0909123456', baseSalary=15000000),
                'owner',
            ),
            True,
        )
        expect(
            f'seed staff_directory/{user_id}',
            call(
                patch_url(f'staff_directory/{user_id}'),
                'PATCH',
                doc(id=user_id, name=f'User {user_id}', role=actual_role, status=status_val),
                'owner',
            ),
            True,
        )

    # Seed domain fixtures
    expect('seed contract T1', call(patch_url('contracts/CON_T1'), 'PATCH', doc(id='CON_T1', teacherId='GV_MAIN', salary=2000), 'owner'), True)
    expect('seed contract T2', call(patch_url('contracts/CON_T2'), 'PATCH', doc(id='CON_T2', teacherId='GV_OTHER', salary=2500), 'owner'), True)
    expect('seed payroll T1', call(patch_url('payrolls/PAY_T1'), 'PATCH', doc(id='PAY_T1', teacherId='GV_MAIN', net=1800), 'owner'), True)
    expect('seed payroll T2', call(patch_url('payrolls/PAY_T2'), 'PATCH', doc(id='PAY_T2', teacherId='GV_OTHER', net=2200), 'owner'), True)
    expect('seed staff_payroll', call(patch_url('staff_payrolls/SP_1'), 'PATCH', doc(id='SP_1', staffId='ACA404', net=12000000), 'owner'), True)
    expect('seed tuition S1', call(patch_url('tuitions/TUI_S1'), 'PATCH', doc(id='TUI_S1', studentId='HV_MAIN', amount=5000000), 'owner'), True)
    expect('seed class CLS_01', call(patch_url('classes/CLS_01'), 'PATCH', doc(id='CLS_01', name='Wonders G1', teacherId='GV_MAIN', studentIds=['HV_MAIN'], pendingStudentRequests=[], lessonPlans={}), 'owner'), True)
    expect('seed subcol lesson_plan', call(patch_url('classes/CLS_01/lesson_plans/SESSION_1'), 'PATCH', doc(lessonTitle='Initial Plan', updatedAt=100), 'owner'), True)
    expect('seed lp workspace', call(patch_url('lesson_plan_workspaces/CLS_01/sessions/1'), 'PATCH', doc(content='V1', version=1, updatedBy=users['lesson_planner']['uid']), 'owner'), True)
    expect('seed q_priv_main', call(patch_url('lesson_questions/Q_PRIV_1'), 'PATCH', doc(id='Q_PRIV_1', studentId='HV_MAIN', classId='CLS_01', visibility='PRIVATE_MENTOR', questionText='Help?'), 'owner'), True)
    expect('seed q_priv_other', call(patch_url('lesson_questions/Q_PRIV_2'), 'PATCH', doc(id='Q_PRIV_2', studentId='HV_OTHER', classId='CLS_01', visibility='PRIVATE_MENTOR', questionText='Other?'), 'owner'), True)
    expect('seed q_shared', call(patch_url('lesson_questions/Q_SHARED'), 'PATCH', doc(id='Q_SHARED', studentId='HV_OTHER', classId='CLS_01', visibility='CLASS_SHARED', questionText='Shared?'), 'owner'), True)
    expect('seed mat_rec', call(patch_url('learning_materials/MAT_REC'), 'PATCH', doc(id='MAT_REC', title='Zoom Rec', isSessionRecording=True), 'owner'), True)
    expect('seed mat_pub', call(patch_url('learning_materials/MAT_PUB'), 'PATCH', doc(id='MAT_PUB', title='Course Doc', isSessionRecording=False), 'owner'), True)
    expect('seed lp_mat', call(patch_url('lesson_planner_materials/LP_MAT_1'), 'PATCH', doc(id='LP_MAT_1', title='Private Ref PDF', driveFileId='drv_1', sharedRoles=['lesson_planner', 'academic'], visibility='PRIVATE_SERVER_AUTH'), 'owner'), True)
    expect('seed reminder', call(patch_url('reminder_jobs/JOB_1'), 'PATCH', doc(id='JOB_1', kind='LESSON_PLAN_24H', classId='CLS_01', status='SENT'), 'owner'), True)
    expect('seed notif_lp', call(patch_url('notifications/N_LP'), 'PATCH', doc(id='N_LP', targetRole='lesson_planner', isRead=False), 'owner'), True)
    expect('seed notif_dir', call(patch_url('notifications/N_DIR'), 'PATCH', doc(id='N_DIR', targetRole='director', isRead=False), 'owner'), True)
    expect('seed session_eval', call(patch_url('session_evaluations/SE_1'), 'PATCH', doc(id='SE_1', classId='CLS_01'), 'owner'), True)

    lp = users['lesson_planner']['token']
    lp_uid = users['lesson_planner']['uid']
    adm = users['admin']['token']
    dir_tok = users['director']['token']
    aca = users['academic']['token']
    tch = users['teacher']['token']
    tch_other = users['teacher_other']['token']
    acc = users['accountant']['token']
    stu = users['student']['token']
    stu_other = users['student_other']['token']
    dis = users['lp_disabled']['token']

    # SEC-01 Unauthenticated blocked everywhere
    for path in ('users/HV_MAIN', 'staff_directory/GV_MAIN', 'contracts/CON_T1', 'payrolls/PAY_T1', 'staff_payrolls/SP_1', 'tuitions/TUI_S1', 'classes/CLS_01', 'lesson_planner_materials/LP_MAT_1', 'reminder_jobs/JOB_1'):
        expect(f'anon denied {path}', call(f'{DB_ROOT}/{path}'), False)

    # SEC-02 lesson_planner strictly denied payroll/contracts/tuitions/other-users/recordings
    for path in ('contracts/CON_T1', 'payrolls/PAY_T1', 'staff_payrolls/SP_1', 'tuitions/TUI_S1', 'users/GV_MAIN', 'users/HV_MAIN', 'learning_materials/MAT_REC', 'notifications/N_DIR', 'system_health/LIVE'):
        expect(f'lp denied read {path}', call(f'{DB_ROOT}/{path}', token=lp), False)
    expect('lp write contract denied', call(patch_url('contracts/CON_NEW'), 'PATCH', doc(id='CON_NEW'), lp), False)
    expect('lp write payroll denied', call(patch_url('payrolls/PAY_NEW'), 'PATCH', doc(id='PAY_NEW'), lp), False)
    expect('lp write tuition denied', call(patch_url('tuitions/TUI_NEW'), 'PATCH', doc(id='TUI_NEW'), lp), False)

    # SEC-02 positive lesson_planner reads
    for path in ('users/LP_MAIN', 'staff_directory/GV_MAIN', 'learning_materials/MAT_PUB', 'classes/CLS_01', 'classes/CLS_01/lesson_plans/SESSION_1', 'lesson_planner_materials/LP_MAT_1', 'reminder_jobs/JOB_1', 'notifications/N_LP'):
        expect(f'lp allowed read {path}', call(f'{DB_ROOT}/{path}', token=lp), True)

    # SEC-03 Privilege escalation blocked
    expect('lp self-escalate role denied', call(patch_url(f'security_profiles/{lp_uid}'), 'PATCH', doc(role='admin', status='active'), lp), False)
    expect('stu self-escalate user role denied', call(patch_url('users/HV_MAIN'), 'PATCH', doc(role='admin'), stu), False)
    expect('admin update security_profile allowed', call(patch_url(f'security_profiles/{lp_uid}', ['userId']), 'PATCH', doc(userId='LP_MAIN'), adm), True)

    # SEC-04 Scoped class lessonPlans vs protected class fields
    expect('lp update classes.lessonPlans allowed', call(patch_url('classes/CLS_01', ['lessonPlans', 'updatedAt']), 'PATCH', doc(lessonPlans={'1': {'lessonTitle': 'Unit 1'}}, updatedAt=200), lp), True)
    expect('lp update classes.teacherId denied', call(patch_url('classes/CLS_01', ['teacherId']), 'PATCH', doc(teacherId='LP_MAIN'), lp), False)
    expect('lp update classes.studentIds denied', call(patch_url('classes/CLS_01', ['studentIds']), 'PATCH', doc(studentIds=[]), lp), False)
    expect('lp write subcol lesson_plans allowed', call(patch_url('classes/CLS_01/lesson_plans/SESSION_1'), 'PATCH', doc(lessonTitle='Updated', updatedAt=201), lp), True)
    expect('lp create class denied', call(patch_url('classes/CLS_NEW'), 'PATCH', doc(id='CLS_NEW'), lp), False)
    expect('stu write lesson_plans denied', call(patch_url('classes/CLS_01/lesson_plans/SESSION_1'), 'PATCH', doc(lessonTitle='Hack'), stu), False)
    expect('stu write classes.lessonPlans denied', call(patch_url('classes/CLS_01', ['lessonPlans']), 'PATCH', doc(lessonPlans={}), stu), False)
    expect('stu read private material denied', call(f'{DB_ROOT}/lesson_planner_materials/LP_MAT_1', token=stu), False)
    expect('tch read private material denied', call(f'{DB_ROOT}/lesson_planner_materials/LP_MAT_1', token=tch), False)
    expect('acc read private material denied', call(f'{DB_ROOT}/lesson_planner_materials/LP_MAT_1', token=acc), False)

    # SEC-05 Questions & Answers boundary
    expect('lp answer question allowed', call(patch_url('lesson_questions/Q_PRIV_1', ['answerText', 'answeredBy', 'answeredAt', 'status', 'updatedAt']), 'PATCH', doc(answerText='Use page 12', answeredBy='LP_MAIN', answeredAt='2026-12-02', status='ANSWERED', updatedAt='2026-12-02'), lp), True)
    expect('lp overwrite student questionText denied', call(patch_url('lesson_questions/Q_PRIV_1', ['questionText']), 'PATCH', doc(questionText='Tampered'), lp), False)
    expect('stu read own private question allowed', call(f'{DB_ROOT}/lesson_questions/Q_PRIV_1', token=stu), True)
    expect('stu read other private question denied', call(f'{DB_ROOT}/lesson_questions/Q_PRIV_2', token=stu), False)
    expect('stu read class shared question allowed', call(f'{DB_ROOT}/lesson_questions/Q_SHARED', token=stu), True)
    expect('stu answer question denied', call(patch_url('lesson_questions/Q_PRIV_1', ['answerText']), 'PATCH', doc(answerText='Self answer'), stu), False)

    # SEC-06 Disabled user blocked immediately
    expect('disabled lp read classes denied', call(f'{DB_ROOT}/classes/CLS_01', token=dis), False)
    expect('disabled lp write lesson_plan denied', call(patch_url('classes/CLS_01/lesson_plans/SESSION_1'), 'PATCH', doc(lessonTitle='Dead'), dis), False)

    # SEC-07 Workspace version concurrency + remaining 6 roles cross-module checks
    expect('workspace stale version denied', call(patch_url('lesson_plan_workspaces/CLS_01/sessions/1'), 'PATCH', doc(content='stale', version=1, updatedBy=lp_uid), lp), False)
    expect('workspace next version allowed', call(patch_url('lesson_plan_workspaces/CLS_01/sessions/1'), 'PATCH', doc(content='V2', version=2, updatedBy=lp_uid), lp), True)
    expect('tch read own contract allowed', call(f'{DB_ROOT}/contracts/CON_T1', token=tch), True)
    expect('tch read other contract denied', call(f'{DB_ROOT}/contracts/CON_T2', token=tch), False)
    expect('tch read own payroll allowed', call(f'{DB_ROOT}/payrolls/PAY_T1', token=tch), True)
    expect('tch read other payroll denied', call(f'{DB_ROOT}/payrolls/PAY_T2', token=tch), False)
    expect('tch read own class allowed', call(f'{DB_ROOT}/classes/CLS_01', token=tch), True)
    expect('tch_other read GV_MAIN class denied', call(f'{DB_ROOT}/classes/CLS_01', token=tch_other), False)
    expect('tch write own session note allowed', call(patch_url('teacher_session_notes/CLS_01__1'), 'PATCH', doc(id='CLS_01__1', classId='CLS_01', teacherId='GV_MAIN', sessionIndex=1, noteText='Slide 18'), tch), True)
    expect('tch_other write GV_MAIN session note denied', call(patch_url('teacher_session_notes/CLS_01__1'), 'PATCH', doc(id='CLS_01__1', classId='CLS_01', teacherId='GV_OTHER', sessionIndex=1, noteText='Tamper'), tch_other), False)
    expect('tch_other read GV_MAIN session note denied', call(f'{DB_ROOT}/teacher_session_notes/CLS_01__1', token=tch_other), False)
    expect('aca read session note allowed', call(f'{DB_ROOT}/teacher_session_notes/CLS_01__1', token=aca), True)
    expect('lp read session note allowed', call(f'{DB_ROOT}/teacher_session_notes/CLS_01__1', token=lp), True)
    expect('lp write session note denied', call(patch_url('teacher_session_notes/CLS_01__1'), 'PATCH', doc(id='CLS_01__1', classId='CLS_01', teacherId='GV_MAIN', sessionIndex=1, noteText='LP edit'), lp), False)
    expect('stu read session note denied', call(f'{DB_ROOT}/teacher_session_notes/CLS_01__1', token=stu), False)
    expect('acc read session note denied', call(f'{DB_ROOT}/teacher_session_notes/CLS_01__1', token=acc), False)
    expect('acc read staff_payrolls allowed', call(f'{DB_ROOT}/staff_payrolls/SP_1', token=acc), True)
    expect('acc read tuition allowed', call(f'{DB_ROOT}/tuitions/TUI_S1', token=acc), True)
    expect('acc read session_eval denied', call(f'{DB_ROOT}/session_evaluations/SE_1', token=acc), False)
    expect('dir read payroll allowed', call(f'{DB_ROOT}/payrolls/PAY_T1', token=dir_tok), True)
    expect('aca read contract allowed', call(f'{DB_ROOT}/contracts/CON_T1', token=aca), True)
    expect('aca read payroll allowed', call(f'{DB_ROOT}/payrolls/PAY_T1', token=aca), True)
    expect('aca write payroll allowed', call(patch_url('payrolls/PAY_T1', ['bonus', 'adjustmentReason']), 'PATCH', doc(bonus=100000, adjustmentReason='Bonus QC'), aca), True)
    expect('aca read staff_payrolls denied', call(f'{DB_ROOT}/staff_payrolls/SP_1', token=aca), False)
    expect('aca write private material allowed', call(patch_url('lesson_planner_materials/LP_MAT_2'), 'PATCH', doc(id='LP_MAT_2', title='Academic Ref'), aca), True)
    expect('lp mark own role notification read allowed', call(patch_url('notifications/N_LP', ['isRead']), 'PATCH', doc(isRead=True), lp), True)
    expect('lp resolve reminder status allowed', call(patch_url('reminder_jobs/JOB_1', ['status', 'resolvedAt']), 'PATCH', doc(status='RESOLVED', resolvedAt='2026-12-02'), lp), True)
    expect('lp create reminder denied', call(patch_url('reminder_jobs/JOB_FORGE'), 'PATCH', doc(id='JOB_FORGE'), lp), False)

    # SEC-08 Impact regression: curriculum_levels & teacher roster read
    expect('seed curriculum_level G5', call(patch_url('curriculum_levels/G5'), 'PATCH', doc(id='G5', name='Wonders Grade 5'), 'owner'), True)
    expect('tch read curriculum_levels allowed', call(f'{DB_ROOT}/curriculum_levels/G5', token=tch), True)
    expect('lp read curriculum_levels allowed', call(f'{DB_ROOT}/curriculum_levels/G5', token=lp), True)
    expect('lp write curriculum_levels denied', call(patch_url('curriculum_levels/G5'), 'PATCH', doc(name='Tampered'), lp), False)
    expect('stu read curriculum_levels denied', call(f'{DB_ROOT}/curriculum_levels/G5', token=stu), False)
    expect('tch read student roster doc allowed', call(f'{DB_ROOT}/users/HV_MAIN', token=tch), True)
    expect('tch read other teacher salary doc denied', call(f'{DB_ROOT}/users/GV_OTHER', token=tch), False)

    # SEC-09 Atomic revocation when Academic/Director locks users/LP_MAIN
    expect('academic locks LP_MAIN in users', call(patch_url('users/LP_MAIN', ['status']), 'PATCH', doc(status='disabled'), aca), True)
    expect('locked LP_MAIN immediately denied classes read', call(f'{DB_ROOT}/classes/CLS_01', token=lp), False)
    expect('locked LP_MAIN immediately denied lesson_plans write', call(patch_url('classes/CLS_01/lesson_plans/SESSION_1'), 'PATCH', doc(lessonTitle='BlockedAfterLock'), lp), False)
    expect('academic unlocks LP_MAIN in users', call(patch_url('users/LP_MAIN', ['status']), 'PATCH', doc(status='active'), aca), True)
    expect('unlocked LP_MAIN restored classes read', call(f'{DB_ROOT}/classes/CLS_01', token=lp), True)

    # SEC-10 Student Tuition, Top-Up Catalog, Bank Settings & Accountant Read-Only Guard (FT-20261205-01)
    expect('aca write tuition_addons_catalog allowed', call(patch_url('tuition_addons_catalog/TOP_IXL_12M'), 'PATCH', doc(id='TOP_IXL_12M', titleVi='IXL 12M', unitPrice=450000, isActive=True), aca), True)
    expect('aca write tuition_settings BANK_CONFIG allowed', call(patch_url('tuition_settings/BANK_CONFIG'), 'PATCH', doc(id='BANK_CONFIG', bankId='VCB', accountNo='1029384756'), aca), True)
    expect('acc read tuition_addons_catalog allowed', call(f'{DB_ROOT}/tuition_addons_catalog/TOP_IXL_12M', token=acc), True)
    expect('acc read tuition_settings allowed', call(f'{DB_ROOT}/tuition_settings/BANK_CONFIG', token=acc), True)
    expect('acc write tuitions denied (Read-Only)', call(patch_url('tuitions/TUI_S1', ['tuitionStatus']), 'PATCH', doc(tuitionStatus='PAID'), acc), False)
    expect('acc write tuition_addons_catalog denied (Read-Only)', call(patch_url('tuition_addons_catalog/TOP_IXL_12M', ['unitPrice']), 'PATCH', doc(unitPrice=1000), acc), False)
    expect('acc write tuition_settings denied (Read-Only)', call(patch_url('tuition_settings/BANK_CONFIG', ['accountNo']), 'PATCH', doc(accountNo='99999'), acc), False)
    expect('tch read tuitions denied', call(f'{DB_ROOT}/tuitions/TUI_S1', token=tch), False)
    expect('tch read tuition_addons_catalog denied', call(f'{DB_ROOT}/tuition_addons_catalog/TOP_IXL_12M', token=tch), False)
    expect('tch read tuition_settings denied', call(f'{DB_ROOT}/tuition_settings/BANK_CONFIG', token=tch), False)
    expect('lp read tuition_addons_catalog denied', call(f'{DB_ROOT}/tuition_addons_catalog/TOP_IXL_12M', token=lp), False)
    expect('lp read tuition_settings denied', call(f'{DB_ROOT}/tuition_settings/BANK_CONFIG', token=lp), False)
    expect('stu read own tuition allowed', call(f'{DB_ROOT}/tuitions/TUI_S1', token=stu), True)
    expect('stu_other read HV_MAIN tuition denied', call(f'{DB_ROOT}/tuitions/TUI_S1', token=stu_other), False)
    expect('stu read tuition_addons_catalog allowed', call(f'{DB_ROOT}/tuition_addons_catalog/TOP_IXL_12M', token=stu), True)
    expect('stu read tuition_settings allowed', call(f'{DB_ROOT}/tuition_settings/BANK_CONFIG', token=stu), True)
    expect(
        'stu upload paymentEvidences & pendingTopupRequests allowed',
        call(
            patch_url('tuitions/TUI_S1', ['paymentEvidences', 'pendingTopupRequests', 'tuitionStatus', 'updatedAt']),
            'PATCH',
            doc(
                paymentEvidences=[{'id': 'EVI_1', 'fileId': 'drv_unc_1'}],
                pendingTopupRequests=[{'id': 'REQ_1', 'addonId': 'TOP_IXL_12M', 'status': 'PENDING'}],
                tuitionStatus='PENDING_VERIFICATION',
                updatedAt='2026-12-05T10:00:00Z',
            ),
            stu,
        ),
        True,
    )
    expect(
        'stu self-mark PAID denied',
        call(
            patch_url('tuitions/TUI_S1', ['tuitionStatus', 'updatedAt']),
            'PATCH',
            doc(tuitionStatus='PAID', updatedAt='2026-12-05T10:01:00Z'),
            stu,
        ),
        False,
    )
    expect(
        'stu tamper amountDue denied',
        call(
            patch_url('tuitions/TUI_S1', ['amountDue', 'updatedAt']),
            'PATCH',
            doc(amountDue=0, updatedAt='2026-12-05T10:02:00Z'),
            stu,
        ),
        False,
    )
    expect(
        'stu safe initial bill create allowed',
        call(
            patch_url('tuitions/TUI_HV_MAIN_2026-12'),
            'PATCH',
            doc(
                id='TUI_HV_MAIN_2026-12',
                studentId='HV_MAIN',
                month='2026-12',
                amountDue=2500000,
                amountPaid=0,
                adjustmentSlips=[],
                topupItems=[],
                pendingTopupRequests=[{'id': 'REQ_2', 'addonId': 'TOP_IXL_12M', 'status': 'PENDING'}],
                paymentEvidences=[],
                tuitionStatus='UNPAID',
            ),
            stu,
        ),
        True,
    )
    expect(
        'stu forged PAID initial bill create denied',
        call(
            patch_url('tuitions/TUI_HV_MAIN_FORGED'),
            'PATCH',
            doc(
                id='TUI_HV_MAIN_FORGED',
                studentId='HV_MAIN',
                month='2026-12',
                amountDue=2500000,
                amountPaid=2500000,
                adjustmentSlips=[],
                topupItems=[],
                tuitionStatus='PAID',
            ),
            stu,
        ),
        False,
    )

    # SEC-11..SEC-14 Master Lesson Plan Vault (`lesson_plan_templates` — FT-20261206-01)
    expect(
        'lp create OFFICIAL lesson_plan_template allowed',
        call(
            patch_url('lesson_plan_templates/TPL_G5_U1W1_L5'),
            'PATCH',
            doc(
                id='TPL_G5_U1W1_L5',
                code='G5-U1W1-L5',
                curriculumLevel='WONDERS-G5',
                templateScope='OFFICIAL',
                ownerTeacherId='',
                lessonTitle='Essential Question: How can experiencing nature change the way you think about it?',
                usageCount=0,
                version=1,
            ),
            lp,
        ),
        True,
    )
    expect('aca read OFFICIAL template allowed', call(f'{DB_ROOT}/lesson_plan_templates/TPL_G5_U1W1_L5', token=aca), True)
    expect('tch read OFFICIAL template allowed', call(f'{DB_ROOT}/lesson_plan_templates/TPL_G5_U1W1_L5', token=tch), True)
    expect('stu read OFFICIAL template denied (403)', call(f'{DB_ROOT}/lesson_plan_templates/TPL_G5_U1W1_L5', token=stu), False)
    expect('acc read OFFICIAL template denied (403)', call(f'{DB_ROOT}/lesson_plan_templates/TPL_G5_U1W1_L5', token=acc), False)

    # SEC-12 Teacher PERSONAL template isolation & OFFICIAL write block
    # Teacher must be able to pre-check a non-existent template ID inside runTransaction (`resource == null`) -> 404 (not 403!)
    st_nonexist, _ = call(f'{DB_ROOT}/lesson_plan_templates/TPL_NONEXISTENT_TX_CHECK', token=tch)
    assert st_nonexist == 404, f'FAIL tch get non-existent template before tx.set: expected 404, got {st_nonexist}'
    print(f'PASS tch get non-existent template before tx.set ({st_nonexist})', flush=True)
    expect(
        'tch forge OFFICIAL template denied (403)',
        call(
            patch_url('lesson_plan_templates/TPL_TCH_FORGED_OFF'),
            'PATCH',
            doc(
                id='TPL_TCH_FORGED_OFF',
                code='G5-FORGE',
                curriculumLevel='WONDERS-G5',
                templateScope='OFFICIAL',
                ownerTeacherId='GV_MAIN',
                lessonTitle='Forged Official',
            ),
            tch,
        ),
        False,
    )
    expect(
        'tch create own PERSONAL template allowed',
        call(
            patch_url('lesson_plan_templates/TPL_PERSONAL_GV_MAIN'),
            'PATCH',
            doc(
                id='TPL_PERSONAL_GV_MAIN',
                code='G5-MY-1',
                curriculumLevel='WONDERS-G5',
                templateScope='PERSONAL',
                ownerTeacherId='GV_MAIN',
                lessonTitle='Teacher Maj Personal Template',
                version=1,
            ),
            tch,
        ),
        True,
    )
    expect('tch_other read GV_MAIN PERSONAL template denied (403)', call(f'{DB_ROOT}/lesson_plan_templates/TPL_PERSONAL_GV_MAIN', token=tch_other), False)
    expect(
        'tch_other tamper GV_MAIN PERSONAL template denied (403)',
        call(
            patch_url('lesson_plan_templates/TPL_PERSONAL_GV_MAIN', ['lessonTitle']),
            'PATCH',
            doc(lessonTitle='Tampered by other teacher'),
            tch_other,
        ),
        False,
    )
    expect(
        'tch increment OFFICIAL usageCount +1 allowed',
        call(
            patch_url('lesson_plan_templates/TPL_G5_U1W1_L5', ['usageCount', 'updatedAt']),
            'PATCH',
            doc(usageCount=1, updatedAt='2026-12-06T12:00:00Z'),
            tch,
        ),
        True,
    )
    expect(
        'tch overwrite OFFICIAL lessonTitle denied (403)',
        call(
            patch_url('lesson_plan_templates/TPL_G5_U1W1_L5', ['lessonTitle', 'updatedAt']),
            'PATCH',
            doc(lessonTitle='Tampered Official Title', updatedAt='2026-12-06T12:01:00Z'),
            tch,
        ),
        False,
    )
    expect(
        'aca promote PERSONAL template to OFFICIAL allowed',
        call(
            patch_url('lesson_plan_templates/TPL_PERSONAL_GV_MAIN', ['templateScope', 'version', 'updatedAt']),
            'PATCH',
            doc(templateScope='OFFICIAL', version=2, updatedAt='2026-12-06T12:02:00Z'),
            aca,
        ),
        True,
    )
    expect(
        'stu write lesson_plan_templates denied (403)',
        call(
            patch_url('lesson_plan_templates/TPL_STU_HACK'),
            'PATCH',
            doc(id='TPL_STU_HACK', templateScope='PERSONAL', ownerTeacherId='HV_MAIN', lessonTitle='Hack'),
            stu,
        ),
        False,
    )

    print('ALL 7-ROLE FIRESTORE RULES & IMPACT ASSERTIONS PASSED!')


if __name__ == '__main__':
    main()
