import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { ZoomOAuthClient } = require('../../zoom-sync-service/lib/clients/zoomOAuthClient.js');
const {
  mergeMeetingStartedLiveState,
} = require('../../zoom-sync-service/lib/services/zoomRealtimeEventService.js');

test('BG-20261205-04: extractActiveZoomParticipants filters left users and deduplicates reconnects', () => {
  const raw = [
    { user_name: 'Vu Tuong Vi 02290', user_id: '101', participant_uuid: 'U1', join_time: '2026-12-05T12:10:31Z', status: 'in_meeting' },
    // Sam joined, disconnected at 12:30, then rejoined at 12:31 (no leave_time on second row)
    { user_name: 'Sam', user_id: '102', participant_uuid: 'U2_OLD', join_time: '2026-12-05T12:21:13Z', leave_time: '2026-12-05T12:30:00Z', status: 'left' },
    { user_name: 'Sam', user_id: '102', participant_uuid: 'U2_NEW', join_time: '2026-12-05T12:31:02Z', leave_time: '', status: 'in_meeting' },
    // Duplicate row for same participant_uuid
    { user_name: 'Sam', user_id: '102', participant_uuid: 'U2_NEW', join_time: '2026-12-05T12:31:02Z', leave_time: '', status: 'in_meeting' },
    // Student who left early and has not returned
    { user_name: 'EarlyLeaver', user_id: '103', participant_uuid: 'U3', join_time: '2026-12-05T12:20:00Z', leave_time: '2026-12-05T12:45:00Z', status: 'in_meeting' },
  ];

  const active = ZoomOAuthClient.extractActiveZoomParticipants(raw);
  assert.equal(active.length, 2);
  assert.deepEqual(
    active.map((p) => p.zoomUserName),
    ['Vu Tuong Vi 02290', 'Sam']
  );
  assert.equal(active[1].joinedAt, '2026-12-05T12:31:02Z');
});

test('BG-20261205-04: late retry meeting.started with same UUID preserves all 13 active participants and recentLeaves', () => {
  const existing13 = Array.from({ length: 13 }, (_, idx) => ({
    zoomUserName: `Student_${idx + 1}`,
    participantUserId: `P_${idx + 1}`,
    joinedAt: '2026-12-05T12:20:00Z',
  }));
  const prevLive = {
    isLiveOnZoom: true,
    currentMeetingUuid: 'VoOrXe6+SRiHmNZDHTpeIg==',
    startedAt: '2026-12-05T12:10:31Z',
    liveParticipantCount: 13,
    activeParticipants: existing13,
    recentLeaves: [{ zoomUserName: 'TempDrop', vnTimeHm: '19:25', notifiedEarlyLeave: true }],
    lastWebhookAt: '2026-12-05T12:23:30Z',
    lastEventType: 'meeting.participant_joined',
  };

  // Simulate Zoom retry of meeting.started arriving 25 minutes late even when Metrics API temporarily returns null
  const nextState = mergeMeetingStartedLiveState({
    prevLive,
    incomingUuid: 'VoOrXe6+SRiHmNZDHTpeIg==',
    startedAt: '2026-12-05T12:10:31Z',
    nowIso: '2026-12-05T12:35:45.876Z',
    apiSnapshot: null,
  });

  assert.equal(nextState.isLiveOnZoom, true);
  assert.equal(nextState.liveParticipantCount, 13);
  assert.equal(nextState.activeParticipants.length, 13);
  assert.equal(nextState.recentLeaves.length, 1);
  assert.equal(nextState.lastEventType, 'meeting.started_retry_preserved');
});

test('BG-20261205-04: brand-new session UUID clears yesterday participants while keeping live join_before_host API snapshot', () => {
  const prevLive = {
    isLiveOnZoom: true,
    currentMeetingUuid: 'OLD_SESSION_UUID==',
    startedAt: '2026-12-03T12:15:00Z',
    liveParticipantCount: 5,
    activeParticipants: [{ zoomUserName: 'OldStudent', participantUserId: '1', joinedAt: '2026-12-03T12:15:00Z' }],
    recentLeaves: [{ zoomUserName: 'OldLeave', vnTimeHm: '20:00' }],
    lastWebhookAt: '2026-12-03T14:00:00Z',
  };

  const nextState = mergeMeetingStartedLiveState({
    prevLive,
    incomingUuid: 'NEW_SESSION_UUID==',
    startedAt: '2026-12-05T12:15:00Z',
    nowIso: '2026-12-05T12:15:05Z',
    apiSnapshot: {
      isLiveOnZoom: true,
      currentMeetingUuid: 'NEW_SESSION_UUID==',
      activeParticipants: [
        { zoomUserName: 'EarlyJoinerKenji', participantUserId: '99', joinedAt: '2026-12-05T12:12:00Z' },
      ],
    },
  });

  assert.equal(nextState.currentMeetingUuid, 'NEW_SESSION_UUID==');
  assert.equal(nextState.liveParticipantCount, 1);
  assert.equal(nextState.activeParticipants[0].zoomUserName, 'EarlyJoinerKenji');
  assert.equal(nextState.recentLeaves.length, 0);
  assert.equal(nextState.lastEventType, 'meeting.started');
});
