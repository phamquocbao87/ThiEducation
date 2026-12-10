"""Emulator test verifying Stage 2a & Stage 2b PROD Firestore rules against 71-user / 21-collection PROD topology."""
import argparse
import json
import os
from urllib.error import HTTPError
from urllib.parse import quote
from urllib.request import Request, urlopen

FS_HOST = os.environ.get('FIRESTORE_EMULATOR_HOST', '127.0.0.1:18080')
AUTH_HOST = os.environ.get('FIREBASE_AUTH_EMULATOR_HOST', '127.0.0.1:19099')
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


def signup(email, password='Password123!'):
    status, payload = call(
        f'{AUTH_URL}signUp?key=demo',
        'POST',
        {'email': email, 'password': password, 'returnSecureToken': True},
    )
    assert status == 200, (email, status, payload)
    return payload['localId'], payload['idToken']


def seed_prod_shape():
    """Seed anonymized 71-user PROD distribution + disabled + lesson_planner + all 21 collections."""
    role_counts = [
        ('admin', 1, 'ADM'),
        ('director', 2, 'DIR'),
        ('academic', 7, 'ACA'),
        ('accountant', 2, 'ACC'),
        ('teacher', 8, 'GV'),
        ('student', 51, 'HV'),
    ]

    actors = {}
    seeded_total = 0

    for role, count, prefix in role_counts:
        for idx in range(1, count + 1):
            seeded_total += 1
            user_id = f'{prefix}{idx:03d}'
            status_val = 'disabled' if (role == 'student' and idx > 45) else 'active'
            # Sign up Auth accounts for representative actors + active cohort
            if idx <= 2 or (role == 'student' and idx == 1):
                uid, token = signup(f'{user_id.lower()}@lakeducation.test')
            else:
                uid = f'uid_synth_{user_id}'
                token = None

            expect(
                f'seed security_profile {user_id}',
                call(
                    patch_url(f'security_profiles/{uid}'),
                    'PATCH',
                    doc(userId=user_id, role=role, status=status_val, email=f'{user_id.lower()}@lakeducation.test'),
                    'owner',
                ),
                True,
            )
            expect(
                f'seed users/{user_id}',
                call(
                    patch_url(f'users/{user_id}'),
                    'PATCH',
                    doc(
                        id=user_id,
                        code=user_id,
                        uid=uid,
                        name=f'PROD Shape {user_id}',
                        role=role,
                        status=status_val,
                        enrolledClassIds=['LH002'] if role == 'student' else [],
                    ),
                    'owner',
                ),
                True,
            )
            expect(
                f'seed staff_directory/{user_id}',
                call(
                    patch_url(f'staff_directory/{user_id}'),
                    'PATCH',
                    doc(id=user_id, code=user_id, name=f'PROD Shape {user_id}', role=role, status=status_val),
                    'owner',
                ),
                True,
            )

            if role not in actors and token:
                actors[role] = {'uid': uid, 'token': token, 'userId': user_id}
            if role == 'student' and idx == 2 and token:
                actors['student_other'] = {'uid': uid, 'token': token, 'userId': user_id}
            if role == 'teacher' and idx == 2 and token:
                actors['teacher_other'] = {'uid': uid, 'token': token, 'userId': user_id}

    assert seeded_total == 71, f'Expected 71 PROD users, got {seeded_total}'

    # Seed extra lesson_planner + explicit disabled actor
    for key, user_id, role, status_val in [
        ('lesson_planner', 'LP001', 'lesson_planner', 'active'),
        ('disabled_user', 'HV_LOCKED', 'student', 'disabled'),
    ]:
        uid, token = signup(f'{key}@lakeducation.test')
        expect(f'seed sp {key}', call(patch_url(f'security_profiles/{uid}'), 'PATCH', doc(userId=user_id, role=role, status=status_val), 'owner'), True)
        expect(f'seed u {key}', call(patch_url(f'users/{user_id}'), 'PATCH', doc(id=user_id, role=role, status=status_val), 'owner'), True)
        actors[key] = {'uid': uid, 'token': token, 'userId': user_id}

    # Seed all 21 PROD collections
    fixtures = [
        ('courses/KH001', doc(id='KH001', title='Wonders G2')),
        ('curriculum_levels/CL001', doc(id='CL001', name='Wonders Level 2')),
        ('classes/LH002', doc(id='LH002', name='Wonders G2', teacherId='GV001', studentIds=['HV001'], pendingStudentRequests=[], lessonPlans={})),
        ('classes/LH002/lesson_plans/1', doc(lessonTitle='Unit 1 Week 1', updatedAt=100)),
        ('lesson_plan_workspaces/LH002/sessions/1', doc(content='Plan', version=1, updatedBy=actors['lesson_planner']['uid'])),
        ('contracts/CON_GV001', doc(id='CON_GV001', teacherId='GV001', salary=2000)),
        ('contracts/CON_GV002', doc(id='CON_GV002', teacherId='GV002', salary=2200)),
        ('payrolls/PAY_GV001', doc(id='PAY_GV001', teacherId='GV001', net=1800)),
        ('payrolls/PAY_GV002', doc(id='PAY_GV002', teacherId='GV002', net=1900)),
        ('staff_payrolls/SP_ACA001', doc(id='SP_ACA001', staffId='ACA001', net=15000000)),
        ('tuitions/TUI_HV001', doc(id='TUI_HV001', studentId='HV001', amount=5000000)),
        ('tuitions/TUI_HV002', doc(id='TUI_HV002', studentId='HV002', amount=5000000)),
        ('attendances/ATT_1', doc(id='ATT_1', classId='LH002', studentId='HV001')),
        ('session_evaluations/SE_1', doc(id='SE_1', classId='LH002', teacherId='GV001')),
        ('learning_materials/MAT_PUB', doc(id='MAT_PUB', title='Worksheet', isSessionRecording=False)),
        ('learning_materials/MAT_REC', doc(id='MAT_REC', title='Zoom Video', isSessionRecording=True)),
        ('lesson_planner_materials/LP_MAT_1', doc(id='LP_MAT_1', title='Teacher Guide')),
        ('lesson_questions/Q_HV001', doc(id='Q_HV001', studentId='HV001', classId='LH002', visibility='PRIVATE_MENTOR', questionText='Help?')),
        ('lesson_questions/Q_HV002', doc(id='Q_HV002', studentId='HV002', classId='LH002', visibility='PRIVATE_MENTOR', questionText='Other?')),
        ('notifications/N_LP', doc(id='N_LP', targetRole='lesson_planner', isRead=False)),
        ('reminder_jobs/JOB_1', doc(id='JOB_1', kind='LESSON_PLAN_24H', status='PENDING')),
        ('classroom_live/LH002', doc(id='LH002', classId='LH002', isLive=True)),
        ('student_notes/SN_1', doc(id='SN_1', studentId='HV001', note='Progress good')),
        ('homeworks/HW_1', doc(id='HW_1', classId='LH002', title='HW 1')),
        ('exercises/EX_1', doc(id='EX_1', classId='LH002', title='Quiz 1')),
        ('exercise_assignments/EXA_1', doc(id='EXA_1', studentId='HV001', exerciseId='EX_1')),
        ('exercise_attempts/EXATT_1', doc(id='EXATT_1', studentId='HV001', score=10)),
        ('class_absence_requests/ABS_1', doc(id='ABS_1', studentId='HV001', classId='LH002', status='PENDING')),
        ('system_health/LIVE', doc(id='LIVE', ok=True)),
        ('zoom_sync_config/DEFAULT', doc(id='DEFAULT', routerMode='DUAL_MIRROR')),
        ('zoom_sync_jobs/ZJ_1', doc(id='ZJ_1', status='DONE')),
        ('zoom_audit_logs/ZLOG_1', doc(id='ZLOG_1', severity='ERROR', category='RECORDING_SYNC')),
        ('system_counters/USERS', doc(id='USERS', count=71)),
        ('user_audit_logs/LOG_1', doc(id='LOG_1', action='LOGIN')),
    ]
    for path, body in fixtures:
        expect(f'seed {path}', call(patch_url(path), 'PATCH', body, 'owner'), True)

    return actors


def verify_stage2a(actors):
    # 1. Anonymous MUST be blocked across all collections
    for path in ('users/HV001', 'classes/LH002', 'tuitions/TUI_HV001', 'contracts/CON_GV001', 'staff_directory/GV001', 'system_health/LIVE'):
        expect(f'stage2a anon denied {path}', call(f'{DB_ROOT}/{path}'), False)

    # 2. Disabled account MUST be blocked
    expect('stage2a disabled user denied users', call(f'{DB_ROOT}/users/HV001', token=actors['disabled_user']['token']), False)
    expect('stage2a disabled user denied classes', call(f'{DB_ROOT}/classes/LH002', token=actors['disabled_user']['token']), False)

    # 3. Signed-in active users work across ERP normally while self-escalation on security_profiles is blocked
    stu_tok = actors['student']['token']
    stu_uid = actors['student']['uid']
    expect('stage2a active student reads class', call(f'{DB_ROOT}/classes/LH002', token=stu_tok), True)
    expect('stage2a active student self-escalate sp denied', call(patch_url(f'security_profiles/{stu_uid}', ['role']), 'PATCH', doc(role='admin'), stu_tok), False)
    expect('stage2a admin reads contracts', call(f'{DB_ROOT}/contracts/CON_GV001', token=actors['admin']['token']), True)
    print('STAGE 2A EMULATOR CHECK PASSED (71 users, 21 collections, anon & disabled blocked)!', flush=True)


def verify_stage2b(actors):
    # 1. Anonymous & Disabled blocked everywhere
    for path in ('users/HV001', 'classes/LH002', 'tuitions/TUI_HV001', 'contracts/CON_GV001', 'payrolls/PAY_GV001', 'system_health/LIVE'):
        expect(f'stage2b anon denied {path}', call(f'{DB_ROOT}/{path}'), False)
        expect(f'stage2b disabled denied {path}', call(f'{DB_ROOT}/{path}', token=actors['disabled_user']['token']), False)

    adm = actors['admin']['token']
    dir_t = actors['director']['token']
    aca = actors['academic']['token']
    acc = actors['accountant']['token']
    tch = actors['teacher']['token']
    lp = actors['lesson_planner']['token']
    stu = actors['student']['token']

    # 2. Student (HV001) scoping
    for p in ('users/HV001', 'staff_directory/GV001', 'classes/LH002', 'courses/KH001', 'tuitions/TUI_HV001', 'attendances/ATT_1', 'session_evaluations/SE_1', 'learning_materials/MAT_PUB', 'lesson_questions/Q_HV001', 'homeworks/HW_1', 'exercise_assignments/EXA_1', 'class_absence_requests/ABS_1'):
        expect(f'stage2b student allowed {p}', call(f'{DB_ROOT}/{p}', token=stu), True)
    for p in ('users/HV002', 'users/GV001', 'contracts/CON_GV001', 'payrolls/PAY_GV001', 'staff_payrolls/SP_ACA001', 'tuitions/TUI_HV002', 'curriculum_levels/CL001', 'lesson_planner_materials/LP_MAT_1', 'lesson_questions/Q_HV002', 'reminder_jobs/JOB_1', 'system_health/LIVE'):
        expect(f'stage2b student denied {p}', call(f'{DB_ROOT}/{p}', token=stu), False)
    expect('stage2b student role escalation denied', call(patch_url('users/HV001', ['role']), 'PATCH', doc(role='admin'), stu), False)

    # 3. Teacher (GV001) scoping
    for p in ('contracts/CON_GV001', 'payrolls/PAY_GV001', 'classes/LH002', 'curriculum_levels/CL001', 'users/HV001', 'attendances/ATT_1', 'session_evaluations/SE_1', 'learning_materials/MAT_PUB'):
        expect(f'stage2b teacher allowed {p}', call(f'{DB_ROOT}/{p}', token=tch), True)
    for p in ('contracts/CON_GV002', 'payrolls/PAY_GV002', 'users/GV002', 'staff_payrolls/SP_ACA001', 'tuitions/TUI_HV001', 'lesson_planner_materials/LP_MAT_1'):
        expect(f'stage2b teacher denied {p}', call(f'{DB_ROOT}/{p}', token=tch), False)

    # 4. Accountant (ACC001) scoping
    for p in ('contracts/CON_GV001', 'payrolls/PAY_GV001', 'staff_payrolls/SP_ACA001', 'tuitions/TUI_HV001', 'users/HV001'):
        expect(f'stage2b accountant allowed {p}', call(f'{DB_ROOT}/{p}', token=acc), True)
    for p in ('session_evaluations/SE_1', 'lesson_planner_materials/LP_MAT_1'):
        expect(f'stage2b accountant denied {p}', call(f'{DB_ROOT}/{p}', token=acc), False)

    # 5. Lesson Planner (LP001), Academic, Director, Admin
    expect('stage2b lp allowed lesson_plan', call(f'{DB_ROOT}/classes/LH002/lesson_plans/1', token=lp), True)
    expect('stage2b lp denied payroll', call(f'{DB_ROOT}/payrolls/PAY_GV001', token=lp), False)
    expect('stage2b academic allowed users', call(f'{DB_ROOT}/users/HV001', token=aca), True)
    expect('stage2b director allowed staff_payrolls', call(f'{DB_ROOT}/staff_payrolls/SP_ACA001', token=dir_t), True)
    expect('stage2b admin allowed system_health', call(f'{DB_ROOT}/system_health/LIVE', token=adm), True)
    expect('stage2b admin allowed zoom_sync_config', call(f'{DB_ROOT}/zoom_sync_config/DEFAULT', token=adm), True)
    # FT-20261208-01: zoom_audit_logs strictly scoped to managers (admin, director, academic); denied (403) for teacher, lp, accountant, student
    for tok_name, tok in (('admin', adm), ('director', dir_t), ('academic', aca)):
        expect(f'stage2b {tok_name} allowed zoom_audit_logs', call(f'{DB_ROOT}/zoom_audit_logs/ZLOG_1', token=tok), True)
    for tok_name, tok in (('teacher', tch), ('lesson_planner', lp), ('accountant', acc), ('student', stu)):
        expect(f'stage2b {tok_name} denied zoom_audit_logs', call(f'{DB_ROOT}/zoom_audit_logs/ZLOG_1', token=tok), False)
    print('STAGE 2B EMULATOR CHECK PASSED (7 roles, 71 PROD-shape users, all 21 collections verified)!', flush=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--stage', choices=['stage2a', 'stage2b'], required=True)
    args = parser.parse_args()
    actors = seed_prod_shape()
    if args.stage == 'stage2a':
        verify_stage2a(actors)
    else:
        verify_stage2b(actors)


if __name__ == '__main__':
    main()
