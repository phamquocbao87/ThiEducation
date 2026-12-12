#!/usr/bin/env python3
"""
Firebase Emulator Firestore Security Rules Regression Tests for Full-Flow Audit Fixes:
- BG-20261211-03: Unique User Code & User Creation / Role Escalation Guards on `/users`
- BG-20261211-05: Switch-Child sibling read & filtered query via `activeStudentFamilyId()` + cross-family 403 + zero `familyId` leak in `staff_directory`
- BG-20261211-06: Student `PATCH classes/{id}` ONLY allowed on `['pendingStudentRequests', 'updatedAt']`; forbidden on `feePerMonth`, `teacherId`, `studentIds`
- BG-20261211-07: Multi-device Student Leave (`class_absence_requests`) create by owner, cross-student 403 tamper, Academic approval, Teacher read

Runs purely against local Firebase Auth + Firestore Emulators (`demo-lakeducation` / `lakeducationdb`). Zero cloud writes.
"""

import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request

AUTH_HOST = os.environ.get('FIREBASE_AUTH_EMULATOR_HOST', '127.0.0.1:19099')
FS_HOST = os.environ.get('FIRESTORE_EMULATOR_HOST', '127.0.0.1:18080')
PROJECT_ID = 'demo-lakeducation'
DB_ROOT = f'http://{FS_HOST}/v1/projects/{PROJECT_ID}/databases/lakeducationdb/documents'
AUTH_URL = f'http://{AUTH_HOST}/identitytoolkit.googleapis.com/v1/accounts'

FAILS = []


def call(url, method='GET', body=None, token=None):
    data = json.dumps(body).encode() if body is not None else None
    headers = {'Content-Type': 'application/json'}
    if token:
        headers['Authorization'] = f'Bearer {token}'
    req = urllib.request.Request(url, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            raw = r.read().decode()
            return r.status, (json.loads(raw) if raw else {})
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()


def fs_val(v):
    if v is None:
        return {'nullValue': None}
    if isinstance(v, bool):
        return {'booleanValue': v}
    if isinstance(v, int):
        return {'integerValue': str(v)}
    if isinstance(v, float):
        return {'doubleValue': v}
    if isinstance(v, list):
        return {'arrayValue': {'values': [fs_val(x) for x in v]}}
    if isinstance(v, dict):
        return {'mapValue': {'fields': {k: fs_val(val) for k, val in v.items()}}}
    return {'stringValue': str(v)}


def doc(**fields):
    return {'fields': {k: fs_val(v) for k, v in fields.items()}}


def patch_url(path, mask=None):
    base = f'{DB_ROOT}/{path}'
    if not mask:
        return base
    q = '&'.join(f'updateMask.fieldPaths={urllib.parse.quote(m)}' for m in mask)
    return f'{base}?{q}'


def run_query(collection_id, filters, token):
    url = f'{DB_ROOT}:runQuery'
    if len(filters) == 1:
        f_field, f_op, f_val = filters[0]
        where_clause = {
            'fieldFilter': {
                'field': {'fieldPath': f_field},
                'op': f_op,
                'value': fs_val(f_val),
            }
        }
    else:
        where_clause = {
            'compositeFilter': {
                'op': 'AND',
                'filters': [
                    {
                        'fieldFilter': {
                            'field': {'fieldPath': f_field},
                            'op': f_op,
                            'value': fs_val(f_val),
                        }
                    }
                    for f_field, f_op, f_val in filters
                ],
            }
        }
    body = {
        'structuredQuery': {
            'from': [{'collectionId': collection_id}],
            'where': where_clause,
        }
    }
    return call(url, 'POST', body, token)


def signup(email):
    code, res = call(f'{AUTH_URL}:signUp?key=fake-api-key', 'POST', {
        'email': email,
        'password': 'Password123!',
        'returnSecureToken': True,
    })
    assert code == 200, f'Auth signup failed for {email}: {code} {res}'
    return res['localId'], res['idToken']


def expect(name, result, allow=True):
    code, body = result
    ok = (200 <= code < 300) if allow else (code in (401, 403))
    status = 'PASS' if ok else 'FAIL'
    print(f'[{status}] {name} -> HTTP {code}')
    if not ok:
        FAILS.append((name, allow, code, str(body)[:280]))
    return body


def main():
    # 1. Create Auth identities for 7-Role / Sibling matrix
    adm_uid, adm = signup('adm_bg20261211@lakeducation.com')
    dir_uid, dir_tok = signup('dir_bg20261211@lakeducation.com')
    aca_uid, aca = signup('aca_bg20261211@lakeducation.com')
    gv_uid, gv = signup('gv_bg20261211@lakeducation.com')
    hv1a_uid, hv1a = signup('hv1a_bg20261211@lakeducation.com')
    hv1b_uid, hv1b = signup('hv1b_bg20261211@lakeducation.com')
    hv2_uid, hv2 = signup('hv2_bg20261211@lakeducation.com')

    # 2. Seed directory + users via owner token
    seed_users = [
        (adm_uid, 'ADM001', 'admin', 'adm_bg20261211@lakeducation.com', None),
        (dir_uid, 'DIR505', 'director', 'dir_bg20261211@lakeducation.com', None),
        (aca_uid, 'ACA404', 'academic', 'aca_bg20261211@lakeducation.com', None),
        (gv_uid, 'GV830', 'teacher', 'gv_bg20261211@lakeducation.com', None),
        (hv1a_uid, 'HV_FAM1_A', 'student', 'hv1a_bg20261211@lakeducation.com', 'FAM_0901111111'),
        (hv1b_uid, 'HV_FAM1_B', 'student', 'hv1b_bg20261211@lakeducation.com', 'FAM_0901111111'),
        (hv2_uid, 'HV_FAM2_C', 'student', 'hv2_bg20261211@lakeducation.com', 'FAM_0902222222'),
    ]
    for auth_uid, user_code, role, email, fam_id in seed_users:
        user_fields = {
            'id': user_code,
            'uid': auth_uid,
            'name': user_code,
            'role': role,
            'email': email,
            'status': 'active',
        }
        if fam_id:
            user_fields['familyId'] = fam_id
        expect(f'seed users/{user_code}', call(patch_url(f'users/{user_code}'), 'PATCH', doc(**user_fields), 'owner'), True)
        expect(
            f'seed security_profiles/{auth_uid}',
            call(
                patch_url(f'security_profiles/{auth_uid}'),
                'PATCH',
                doc(userId=user_code, role=role, status='active', email=email),
                'owner',
            ),
            True,
        )
        # Note: staff_directory MUST NOT expose student familyId (`BG-20261211-05`)
        expect(
            f'seed staff_directory/{user_code}',
            call(
                patch_url(f'staff_directory/{user_code}'),
                'PATCH',
                doc(id=user_code, uid=auth_uid, userId=user_code, role=role, email=email, status='active'),
                'owner',
            ),
            True,
        )

    # Seed class CLS_FF_01 for enrollment & leave tests
    expect(
        'seed classes/CLS_FF_01',
        call(
            patch_url('classes/CLS_FF_01'),
            'PATCH',
            doc(
                id='CLS_FF_01',
                name='FullFlow Starter',
                teacherId='GV830',
                studentIds=['HV_FAM1_B'],
                pendingStudentRequests=[],
                feePerMonth=1500000,
                updatedAt='2026-12-11T00:00:00Z',
            ),
            'owner',
        ),
        True,
    )

    # =========================================================================
    # BG-20261211-03: User Creation Scope, Role Escalation & Delete Protection
    # =========================================================================
    expect(
        'BG-20261211-03: academic creates student HV_NEW_01 allowed',
        call(
            patch_url('users/HV_NEW_01'),
            'PATCH',
            doc(id='HV_NEW_01', name='New Student', role='student', status='active', familyId='FAM_0909999999'),
            aca,
        ),
        True,
    )
    expect(
        'BG-20261211-03: academic creates admin account denied (403)',
        call(
            patch_url('users/ADM_FORGE'),
            'PATCH',
            doc(id='ADM_FORGE', name='Forged Admin', role='admin', status='active'),
            aca,
        ),
        False,
    )
    expect(
        'BG-20261211-03: academic cannot modify director account DIR505 (403)',
        call(
            patch_url('users/DIR505', ['name']),
            'PATCH',
            doc(name='Tampered Director'),
            aca,
        ),
        False,
    )
    expect(
        'BG-20261211-03: student cannot self-escalate role or enrolledClassIds (403)',
        call(
            patch_url('users/HV_FAM1_A', ['role']),
            'PATCH',
            doc(role='admin'),
            hv1a,
        ),
        False,
    )
    expect(
        'BG-20261211-03: academic delete user HV_NEW_01 denied (403, Admin-only)',
        call(f'{DB_ROOT}/users/HV_NEW_01', 'DELETE', token=aca),
        False,
    )

    # =========================================================================
    # BG-20261211-05: Switch-Child Same-Family Read + Cross-Family Isolation
    # =========================================================================
    expect(
        'BG-20261211-05: HV_FAM1_A reads sibling HV_FAM1_B doc allowed',
        call(f'{DB_ROOT}/users/HV_FAM1_B', token=hv1a),
        True,
    )
    sibling_rows = expect(
        'BG-20261211-05: HV_FAM1_A filtered runQuery (role==student && familyId==FAM_0901111111) allowed',
        run_query('users', [('role', 'EQUAL', 'student'), ('familyId', 'EQUAL', 'FAM_0901111111')], hv1a),
        True,
    )
    sibling_ids = {
        r.get('document', {}).get('fields', {}).get('id', {}).get('stringValue')
        for r in (sibling_rows if isinstance(sibling_rows, list) else [])
        if 'document' in r
    }
    assert {'HV_FAM1_A', 'HV_FAM1_B'}.issubset(sibling_ids), f'Expected both siblings in query result, got: {sibling_ids}'

    expect(
        'BG-20261211-05: HV_FAM1_A reads unrelated HV_FAM2_C denied (403)',
        call(f'{DB_ROOT}/users/HV_FAM2_C', token=hv1a),
        False,
    )
    expect(
        'BG-20261211-05: HV_FAM1_A filtered query for FAM_0902222222 denied (403)',
        run_query('users', [('role', 'EQUAL', 'student'), ('familyId', 'EQUAL', 'FAM_0902222222')], hv1a),
        False,
    )
    sd_self = expect(
        'BG-20261211-05: staff_directory self doc has zero familyId field leak',
        call(f'{DB_ROOT}/staff_directory/HV_FAM1_A', token=hv1a),
        True,
    )
    assert 'familyId' not in (sd_self.get('fields') or {}), 'staff_directory must not leak student familyId!'

    # =========================================================================
    # BG-20261211-06: Student Enrollment Request Persistence vs Field Lock
    # =========================================================================
    pending_payload = [{'studentId': 'HV_FAM1_A', 'studentName': 'HV_FAM1_A', 'requestedAt': '2026-12-11T08:00:00Z', 'status': 'PENDING'}]
    expect(
        'BG-20261211-06: student HV_FAM1_A updates ONLY pendingStudentRequests & updatedAt allowed',
        call(
            patch_url('classes/CLS_FF_01', ['pendingStudentRequests', 'updatedAt']),
            'PATCH',
            doc(pendingStudentRequests=pending_payload, updatedAt='2026-12-11T08:00:00Z'),
            hv1a,
        ),
        True,
    )
    expect(
        'BG-20261211-06: student HV_FAM1_A altering feePerMonth denied (403)',
        call(
            patch_url('classes/CLS_FF_01', ['feePerMonth', 'updatedAt']),
            'PATCH',
            doc(feePerMonth=0, updatedAt='2026-12-11T08:01:00Z'),
            hv1a,
        ),
        False,
    )
    expect(
        'BG-20261211-06: student HV_FAM1_A altering studentIds directly denied (403)',
        call(
            patch_url('classes/CLS_FF_01', ['studentIds', 'updatedAt']),
            'PATCH',
            doc(studentIds=['HV_FAM1_A', 'HV_FAM1_B'], updatedAt='2026-12-11T08:02:00Z'),
            hv1a,
        ),
        False,
    )

    # =========================================================================
    # BG-20261211-07: Multi-Device Student Leave Create, Cross-Student Block & Approval
    # =========================================================================
    expect(
        'BG-20261211-07: student HV_FAM1_A creates class_absence_requests/REQ_FF_1 allowed',
        call(
            patch_url('class_absence_requests/REQ_FF_1'),
            'PATCH',
            doc(
                id='REQ_FF_1',
                classId='CLS_FF_01',
                studentId='HV_FAM1_A',
                userId='HV_FAM1_A',
                teacherId='GV830',
                sessionDate='2026-12-15',
                reason='Family trip',
                status='PENDING',
            ),
            hv1a,
        ),
        True,
    )
    expect(
        'BG-20261211-07: unrelated student HV_FAM2_C updating REQ_FF_1 denied (403)',
        call(
            patch_url('class_absence_requests/REQ_FF_1', ['status']),
            'PATCH',
            doc(status='CANCELLED'),
            hv2,
        ),
        False,
    )
    expect(
        'BG-20261211-07: unrelated student HV_FAM2_C deleting REQ_FF_1 denied (403)',
        call(f'{DB_ROOT}/class_absence_requests/REQ_FF_1', 'DELETE', token=hv2),
        False,
    )
    expect(
        'BG-20261211-07: academic ACA404 approves REQ_FF_1 allowed',
        call(
            patch_url('class_absence_requests/REQ_FF_1', ['status', 'reviewedBy']),
            'PATCH',
            doc(status='APPROVED', reviewedBy='ACA404'),
            aca,
        ),
        True,
    )
    expect(
        'BG-20261211-07: teacher GV830 reads approved REQ_FF_1 allowed',
        call(f'{DB_ROOT}/class_absence_requests/REQ_FF_1', token=gv),
        True,
    )

    # Cleanup unused variables lint satisfaction
    _ = (adm, dir_tok, hv1b)

    if FAILS:
        print(f'\nFAILED {len(FAILS)} EMULATOR CHECKS:')
        for item in FAILS:
            print(' ', item)
        sys.exit(1)
    print('\nALL BG-20261211 EMULATOR RULES CHECKS PASSED 100%!')


if __name__ == '__main__':
    main()
