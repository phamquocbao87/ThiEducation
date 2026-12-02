"""Exercise the candidate rules only against disposable local emulators."""
import json
from urllib.error import HTTPError
from urllib.request import Request, urlopen

ROOT = 'http://127.0.0.1:18080/v1/projects/demo-lesson-planner/databases/lakeducationdb/documents'
AUTH = 'http://127.0.0.1:19099/identitytoolkit.googleapis.com/v1/accounts:'

def call(url, method='GET', body=None, token=None):
    headers = {'Content-Type': 'application/json'}
    if token:
        headers['Authorization'] = 'Bearer ' + token
    request = Request(url, data=json.dumps(body).encode() if body is not None else None,
                      headers=headers, method=method)
    try:
        with urlopen(request, timeout=10) as response:
            return response.status, json.load(response)
    except HTTPError as error:
        return error.code, json.loads(error.read())

def document(**fields):
    def value(item):
        if isinstance(item, int):
            return {'integerValue': str(item)}
        return {'stringValue': item}
    return {'fields': {key: value(item) for key, item in fields.items()}}

def expect(label, result, allowed):
    status = result[0]
    assert (200 <= status < 300) if allowed else status == 403, (label, result)
    print('PASS', label, flush=True)

def main():
    tokens = {}
    for role in ('lesson_planner', 'student', 'teacher', 'academic'):
        status, user = call(AUTH + 'signUp?key=demo', 'POST',
                            {'email': role + '@example.test', 'password': 'FixturePass123!', 'returnSecureToken': True})
        assert status == 200, user
        uid = user['localId']
        tokens[role] = (uid, user['idToken'])
        expect('seed ' + role, call(ROOT + '/security_profiles/' + uid, 'PATCH',
                                   document(role=role, status='active'), 'owner'), True)
    expect('seed salary', call(ROOT + '/payroll/private', 'PATCH', document(amount=123), 'owner'), True)
    uid, token = tokens['lesson_planner']
    path = ROOT + '/lesson_plan_workspaces/class1/sessions/1'
    expect('planner creates plan', call(path, 'PATCH', document(content='Lesson', version=1, updatedBy=uid), token), True)
    expect('planner reads plan', call(path, token=token), True)
    expect('planner denied payroll', call(ROOT + '/payroll/private', token=token), False)
    expect('anonymous denied plan', call(path), False)
    expect('student denied plan', call(path, token=tokens['student'][1]), False)
    expect('planner cannot change own role', call(ROOT + '/security_profiles/' + uid, 'PATCH', document(role='admin', status='active'), token), False)
    expect('stale version rejected', call(path, 'PATCH', document(content='stale', version=1, updatedBy=uid), token), False)
    expect('planner updates next version', call(path, 'PATCH', document(content='updated', version=2, updatedBy=uid), token), True)
    expect('planner cannot add attendance', call(path, 'PATCH', document(content='x', version=3, updatedBy=uid, attendance='x'), token), False)
    expect('manager reads plan', call(path, token=tokens['academic'][1]), True)
    expect('disabled planner seed', call(ROOT + '/security_profiles/' + uid, 'PATCH', document(role='lesson_planner', status='disabled'), 'owner'), True)
    expect('disabled planner denied', call(path, token=token), False)

if __name__ == '__main__':
    main()
