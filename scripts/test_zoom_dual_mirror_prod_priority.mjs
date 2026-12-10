import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const requireZoom = createRequire(path.resolve(ROOT, 'zoom-sync-service/package.json'));

const { prioritizeProdFirstTargets } = requireZoom('./lib/config/firestoreRouter.js');
const { resolveAuthoritativeClassMatchAcrossTargets } = requireZoom(
  './lib/services/zoomRecordingStreamService.js'
);

test('BG-20261208-03: prioritizeProdFirstTargets always places prod ahead of dev in DUAL_MIRROR', () => {
  const ordered = prioritizeProdFirstTargets([{ env: 'dev' }, { env: 'prod' }]);
  assert.deepEqual(
    ordered.map((t) => t.env),
    ['prod', 'dev']
  );

  const devOnly = prioritizeProdFirstTargets([{ env: 'dev' }]);
  assert.deepEqual(
    devOnly.map((t) => t.env),
    ['dev']
  );
});

test('BG-20261208-03: newly created PROD class (LH007 WP05) missing on DEV matches 100% via PROD Source of Truth', () => {
  const classesByEnv = {
    dev: [
      {
        id: 'LH004',
        name: 'WP02 G5 Ms. Maj/246 7:20-9:20 pm',
        status: 'Active',
        isDeleted: false,
        zoomConfig: { isLinked: true, zoomMeetingId: '97784357897' },
      },
      // LH007 intentionally absent on DEV (exact reproduction of 2026-12-07 21:42 webhook)
    ],
    prod: [
      {
        id: 'LH004',
        name: 'WP02 G5 Ms. Maj/246 7:20-9:20 pm',
        status: 'Active',
        isDeleted: false,
        zoomConfig: { isLinked: true, zoomMeetingId: '97784357897' },
      },
      {
        id: 'LH007',
        name: 'WP05 G5 Ms. Aira/246 7:20-9:20 pm',
        status: 'Active',
        isDeleted: false,
        zoomConfig: { isLinked: true, zoomMeetingId: '91968804675' },
      },
    ],
  };

  // Even if caller passed [dev, prod] in legacy order, resolveAuthoritativeClassMatchAcrossTargets prioritizes prod first
  const res = resolveAuthoritativeClassMatchAcrossTargets({
    orderedTargets: [{ env: 'dev' }, { env: 'prod' }],
    classesByEnv,
    meetingId: '91968804675',
    topic: 'WP05 G5 Ms. Aira/246 7:20-9:20 pm',
    startTimeUtc: '2026-12-07T12:13:14Z',
  });

  assert.equal(res.matchedClass?.id, 'LH007');
  assert.equal(res.sourceEnv, 'prod');
  assert.equal(res.sessionDate, '2026-12-07');
  assert.equal(res.dmyDate, '07/12/2026');
});

test('BG-20261208-03: classes present on both PROD and DEV do NOT collide as duplicate shared rooms', () => {
  const sharedClass = {
    id: 'LH004',
    name: 'WP02 G5 Ms. Maj/246 7:20-9:20 pm',
    status: 'Active',
    isDeleted: false,
    zoomConfig: { isLinked: true, zoomMeetingId: '97784357897' },
  };

  const res = resolveAuthoritativeClassMatchAcrossTargets({
    orderedTargets: [{ env: 'prod' }, { env: 'dev' }],
    classesByEnv: {
      prod: [sharedClass],
      dev: [sharedClass],
    },
    meetingId: '97784357897',
    topic: 'WP02 G5 Ms. Maj/246 7:20-9:20 pm',
    startTimeUtc: '2026-12-07T12:11:09Z',
  });

  assert.equal(res.matchedClass?.id, 'LH004');
  assert.equal(res.sourceEnv, 'prod');
  assert.equal(res.sessionDate, '2026-12-07');
});

test('BG-20261208-03: overrideClassId resolves from PROD even when missing on DEV and formats overrideSessionDate', () => {
  const res = resolveAuthoritativeClassMatchAcrossTargets({
    orderedTargets: [{ env: 'dev' }, { env: 'prod' }],
    classesByEnv: {
      dev: [],
      prod: [
        {
          id: 'LH007',
          name: 'WP05 G5 Ms. Aira/246 7:20-9:20 pm',
          status: 'Active',
          isDeleted: false,
        },
      ],
    },
    meetingId: '5667591308',
    topic: "LAK EDUCATION's Personal Meeting Room",
    startTimeUtc: '2026-12-07T12:13:14Z',
    overrideClassId: 'LH007',
    overrideSessionDate: '2026-12-07',
  });

  assert.equal(res.matchedClass?.id, 'LH007');
  assert.equal(res.sourceEnv, 'prod');
  assert.equal(res.sessionDate, '2026-12-07');
  assert.equal(res.dmyDate, '07/12/2026');
});

