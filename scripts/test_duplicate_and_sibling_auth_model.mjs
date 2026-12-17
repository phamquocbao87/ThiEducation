import test from 'node:test';
import assert from 'node:assert/strict';
import {
  USER_ROLES,
  USER_STATUS,
  normalizePhoneNumber,
  normalizeComparableStudentName,
  normalizeComparableDateOfBirth,
  isActiveUserProfile,
  filterActiveLoginProfiles,
  redactSensitiveAuditData,
  classifyStudentDuplicateCandidates,
} from '../src/modules/users/models/user.model.js';

test('BG-20261216-02 [1]: normalizePhoneNumber unifies +84 / 84 / 0084 / spaces / punctuation to 0-prefixed VN phone while preserving non-VN international codes', () => {
  assert.equal(normalizePhoneNumber('0914555167'), '0914555167');
  assert.equal(normalizePhoneNumber('0914 555 167'), '0914555167');
  assert.equal(normalizePhoneNumber('+84 914-555-167'), '0914555167');
  assert.equal(normalizePhoneNumber('(+84) 914.555.167'), '0914555167');
  assert.equal(normalizePhoneNumber('84914555167'), '0914555167');
  assert.equal(normalizePhoneNumber('0084914555167'), '0914555167');
  assert.equal(normalizePhoneNumber('+63 917 123 4567'), '639171234567');
  assert.equal(normalizePhoneNumber(''), '');
});

test('BG-20261216-02 [2]: normalizeComparableStudentName & normalizeComparableDateOfBirth handle Vietnamese diacritics, Đ/đ, spacing, and date formats', () => {
  assert.equal(
    normalizeComparableStudentName('  Nguyễn   Văn Khôi   Nguyên '),
    'nguyen van khoi nguyen'
  );
  assert.equal(
    normalizeComparableStudentName('Đặng Đức Đạt'),
    normalizeComparableStudentName('dang duc dat')
  );
  assert.equal(normalizeComparableDateOfBirth('21/09/2013'), '21/09/2013');
  assert.equal(normalizeComparableDateOfBirth('21-9-2013'), '21/09/2013');
  assert.equal(normalizeComparableDateOfBirth('2013-09-21'), '21/09/2013');
});

test('BG-20261216-02 [3]: filterActiveLoginProfiles strips soft-deleted and disabled accounts (exact 0914555167 HV248/HV377/HV991 reproduction)', () => {
  const rawMatched = [
    { id: 'HV248', code: 'HV248', name: 'Nguyen Van Khoi Nguyen', isDeleted: true, status: 'deleted' },
    { id: 'HV377', code: 'HV377', name: 'Nguyen Van Khoi Nguyen', isDeleted: true, status: 'deleted' },
    { id: 'HV888', code: 'HV888', name: 'Disabled Sibling', isDeleted: false, status: 'disabled' },
    { id: 'HV991', code: 'HV991', name: 'Nguyen Van Khoi Nguyen', status: 'active' },
    { id: 'hv991', code: 'HV991', name: 'Duplicate Entry', status: 'active' },
  ];
  const active = filterActiveLoginProfiles(rawMatched);
  assert.equal(active.length, 1);
  assert.equal(active[0].id, 'HV991');
  assert.equal(isActiveUserProfile(rawMatched[0]), false);
  assert.equal(isActiveUserProfile(rawMatched[2]), false);
  assert.equal(isActiveUserProfile(rawMatched[3]), true);
});

test('BG-20261216-02 [4]: redactSensitiveAuditData masks password, newPassword, rawPasswordForProvision, and ixlPassword recursively', () => {
  const rawChanges = {
    name: 'Nguyen Van Khoi Nguyen',
    password: '555167',
    ixlPassword: 'ixlSecret99',
    undefField: undefined,
    newRecord: {
      id: 'HV991',
      password: '$2b$10$hashedPasswordString',
      rawPasswordForProvision: '555167',
    },
  };
  const sanitized = redactSensitiveAuditData(rawChanges);
  assert.equal(sanitized.password, '[REDACTED]');
  assert.equal(sanitized.ixlPassword, '[REDACTED]');
  assert.equal('undefField' in sanitized, false);
  assert.equal(sanitized.newRecord.password, '[REDACTED]');
  assert.equal(sanitized.newRecord.rawPasswordForProvision, '[REDACTED]');
  assert.equal(sanitized.name, 'Nguyen Van Khoi Nguyen');
});

test('BG-20261216-02 [5]: classifyStudentDuplicateCandidates enforces all 4 duplicate/sibling business rules accurately', () => {
  const existingUsers = [
    // Soft-deleted records must be 100% ignored
    {
      id: 'HV248',
      role: USER_ROLES.STUDENT,
      name: 'Nguyen Van Khoi Nguyen',
      phoneNumber: '0914555167',
      isDeleted: true,
      status: USER_STATUS.DELETED,
    },
    // Active student HV991
    {
      id: 'HV991',
      code: 'HV991',
      role: USER_ROLES.STUDENT,
      name: 'Nguyen Van Khoi Nguyen',
      dateOfBirth: '21/09/2013',
      phoneNumber: '0914555167',
      email: 'oanhnguyen1981987@gmail.com',
      status: USER_STATUS.ACTIVE,
    },
    // Active teacher
    {
      id: 'GV952',
      code: 'GV952',
      role: USER_ROLES.TEACHER,
      name: 'Teacher Maj',
      phoneNumber: '0902223333',
      email: 'maj@lakeducation.com',
      status: USER_STATUS.ACTIVE,
    },
  ];

  // Rule 1: Same primary phone (+84 format) + Same child name (with Vietnamese accents) -> HARD BLOCK
  const case1 = classifyStudentDuplicateCandidates({
    name: 'Nguyễn Văn Khôi Nguyên',
    phoneNumber: '+84 914 555 167',
    email: '',
    targetRole: USER_ROLES.STUDENT,
    existingUsers,
  });
  assert.equal(case1.exactSameChildOnSamePhone?.id, 'HV991');

  // Rule 2: Same primary phone + DIFFERENT child name (younger sister) + SHARED mother email -> ALLOWED SIBLING!
  const case2 = classifyStudentDuplicateCandidates({
    name: 'Nguyễn Thị Minh Anh',
    phoneNumber: '0914-555-167',
    email: 'oanhnguyen1981987@gmail.com',
    targetRole: USER_ROLES.STUDENT,
    existingUsers,
  });
  assert.equal(case2.exactSameChildOnSamePhone, null);
  assert.equal(case2.emailConflictUser, null);
  assert.equal(case2.siblingsOnSamePhone.length, 1);
  assert.equal(case2.siblingsOnSamePhone[0].id, 'HV991');

  // Rule 3A: Different primary phone + Same name + DIFFERENT DOB (2 genuinely different kids) -> ALLOWED, 0 warnings!
  const case3a = classifyStudentDuplicateCandidates({
    name: 'Nguyễn Văn Khôi Nguyên',
    dateOfBirth: '15/05/2015',
    phoneNumber: '0988111222',
    email: 'otherfamily@gmail.com',
    targetRole: USER_ROLES.STUDENT,
    existingUsers,
  });
  assert.equal(case3a.exactSameChildOnSamePhone, null);
  assert.equal(case3a.sameNameAndDobDifferentPhone.length, 0);
  assert.equal(case3a.emailConflictUser, null);

  // Rule 3B: Different primary phone (Dad's phone) + Same name + SAME DOB -> SOFT WARNING requiring confirmation
  const case3b = classifyStudentDuplicateCandidates({
    name: 'Nguyễn Văn Khôi Nguyên',
    dateOfBirth: '2013-09-21',
    phoneNumber: '0988111222',
    email: '',
    targetRole: USER_ROLES.STUDENT,
    existingUsers,
  });
  assert.equal(case3b.exactSameChildOnSamePhone, null);
  assert.equal(case3b.sameNameAndDobDifferentPhone.length, 1);
  assert.equal(case3b.sameNameAndDobDifferentPhone[0].id, 'HV991');

  // Rule 4: Different family trying to reuse Mother Oanh's email or Teacher Maj's email -> HARD BLOCK
  const case4a = classifyStudentDuplicateCandidates({
    name: 'Trần Gia Bảo',
    phoneNumber: '0977666555',
    email: 'oanhnguyen1981987@gmail.com',
    targetRole: USER_ROLES.STUDENT,
    existingUsers,
  });
  assert.equal(case4a.emailConflictUser?.id, 'HV991');

  const case4b = classifyStudentDuplicateCandidates({
    name: 'Nguyễn Thị Minh Anh',
    phoneNumber: '0914555167',
    email: 'maj@lakeducation.com',
    targetRole: USER_ROLES.STUDENT,
    existingUsers,
  });
  assert.equal(case4b.emailConflictUser?.id, 'GV952');
});
