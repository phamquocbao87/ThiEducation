import {
  Firestore,
  collection,
  doc,
  getDocs,
  setDoc,
} from '../config/adminFirestoreCompat';
import { ZoomOAuthClient } from '../clients/zoomOAuthClient';
import {
  matchZoomEventToLakClass,
  normalizeZoomMeetingId,
  parseHmToMinutes,
  toVietnamDateParts,
} from './zoomClassMatcher';
import { getZoomRouterConfig, LakEnvKey } from '../config/firestoreRouter';
import { syncSingleZoomMeetingRecordingToTargets } from './zoomRecordingStreamService';
import { writeZoomAuditLog } from './zoomAuditLogService';

export function mergeMeetingStartedLiveState(params: {
  prevLive: any;
  incomingUuid?: string;
  startedAt?: string;
  nowIso: string;
  apiSnapshot?: {
    isLiveOnZoom: boolean;
    currentMeetingUuid?: string;
    activeParticipants?: Array<{
      zoomUserName: string;
      participantUserId: string;
      joinedAt: string;
    }>;
  } | null;
}) {
  const { prevLive = {}, incomingUuid = '', startedAt, nowIso, apiSnapshot = null } = params;
  const prevUuid = String(prevLive.currentMeetingUuid || '').trim();
  const nextUuid = String(incomingUuid || apiSnapshot?.currentMeetingUuid || prevUuid).trim();

  const isSameMeetingRetry = Boolean(
    prevLive.isLiveOnZoom &&
      prevUuid &&
      nextUuid &&
      prevUuid === nextUuid
  );

  // Học viên vào phòng trước Host (join_before_host: true) trong vòng 30 phút trước khi meeting.started nổ
  const prevWebhookMs = Date.parse(prevLive.lastWebhookAt || '') || 0;
  const nowMs = Date.parse(nowIso) || Date.now();
  const hasRecentJoinBeforeHost = Boolean(
    prevLive.isLiveOnZoom &&
      !prevUuid &&
      Array.isArray(prevLive.activeParticipants) &&
      prevLive.activeParticipants.length > 0 &&
      nowMs - prevWebhookMs <= 30 * 60 * 1000
  );

  const baseList: any[] =
    isSameMeetingRetry || hasRecentJoinBeforeHost
      ? Array.isArray(prevLive.activeParticipants)
        ? [...prevLive.activeParticipants]
        : []
      : [];

  const apiList: any[] = Array.isArray(apiSnapshot?.activeParticipants)
    ? apiSnapshot!.activeParticipants!
    : [];

  // Nếu có snapshot thực tế từ Zoom Live Metrics API, hợp nhất để không sót ai và vẫn giữ người đã bắt qua webhook
  const mergedMap = new Map<string, any>();
  for (const p of [...apiList, ...baseList]) {
    if (!p || !p.zoomUserName) continue;
    const key = String(p.zoomUserName).trim().toLowerCase();
    if (!mergedMap.has(key)) {
      mergedMap.set(key, p);
    }
  }
  const mergedParticipants = Array.from(mergedMap.values()).slice(-60);

  return {
    ...prevLive,
    isLiveOnZoom: true,
    currentMeetingUuid: nextUuid,
    startedAt:
      (isSameMeetingRetry && prevLive.startedAt) ||
      startedAt ||
      mergedParticipants[0]?.joinedAt ||
      nowIso,
    endedAt: null,
    liveParticipantCount: mergedParticipants.length,
    activeParticipants: mergedParticipants,
    recentLeaves:
      isSameMeetingRetry && Array.isArray(prevLive.recentLeaves)
        ? prevLive.recentLeaves
        : [],
    lastWebhookAt: nowIso,
    lastEventType: isSameMeetingRetry ? 'meeting.started_retry_preserved' : 'meeting.started',
  };
}

/**
 * Đồng bộ trực tiếp danh sách người đang trong phòng Zoom từ Zoom Live Metrics API cho 1 hoặc toàn bộ lớp đã liên kết
 */
export async function syncLiveParticipantsForTargets(
  targets: Array<{ env: LakEnvKey; db: Firestore }>,
  options: { classId?: string } = {}
) {
  const nowIso = new Date().toISOString();
  const filterClassId = options.classId ? String(options.classId).trim() : '';
  const snapshotCache = new Map<string, Awaited<ReturnType<typeof ZoomOAuthClient.fetchLiveMeetingParticipants>>>();
  const syncedItems: Array<{
    env: LakEnvKey;
    classId: string;
    zoomMeetingId: string;
    isLiveOnZoom: boolean;
    liveParticipantCount: number;
    activeParticipants: any[];
  }> = [];

  for (const target of targets) {
    const clsSnap = await getDocs(collection(target.db, 'classes'));
    const allClasses = clsSnap.docs
      .map((d) => ({ ...(d.data() as any), id: d.id }))
      .filter((c) => c && !c.isDeleted && c.status !== 'Deleted');

    for (const cls of allClasses) {
      if (filterClassId && String(cls.id) !== filterClassId) continue;
      const cleanId =
        normalizeZoomMeetingId(cls.zoomConfig?.zoomMeetingId) ||
        normalizeZoomMeetingId(cls.meetingId);
      if (!cls.zoomConfig?.isLinked || !cleanId) continue;

      let liveSnap = snapshotCache.get(cleanId);
      if (!liveSnap) {
        liveSnap = await ZoomOAuthClient.fetchLiveMeetingParticipants(cleanId);
        snapshotCache.set(cleanId, liveSnap);
      }

      const prevLive = cls.zoomLiveState || {};
      const sameSession = Boolean(
        liveSnap.isLiveOnZoom &&
          liveSnap.currentMeetingUuid &&
          prevLive.currentMeetingUuid === liveSnap.currentMeetingUuid
      );

      const nextLiveState = liveSnap.isLiveOnZoom
        ? {
            ...prevLive,
            isLiveOnZoom: true,
            currentMeetingUuid: liveSnap.currentMeetingUuid || prevLive.currentMeetingUuid || '',
            startedAt:
              (sameSession && prevLive.startedAt) ||
              liveSnap.startedAt ||
              prevLive.startedAt ||
              nowIso,
            endedAt: null,
            liveParticipantCount: liveSnap.liveParticipantCount,
            activeParticipants: liveSnap.activeParticipants,
            recentLeaves: Array.isArray(prevLive.recentLeaves) && sameSession ? prevLive.recentLeaves : [],
            lastWebhookAt: nowIso,
            lastEventType: 'live_metrics.synced',
          }
        : {
            ...prevLive,
            isLiveOnZoom: false,
            endedAt: prevLive.isLiveOnZoom ? nowIso : prevLive.endedAt || null,
            liveParticipantCount: 0,
            activeParticipants: [],
            lastWebhookAt: nowIso,
            lastEventType: 'live_metrics.idle',
          };

      await setDoc(
        doc(target.db, 'classes', cls.id),
        { zoomLiveState: nextLiveState },
        { merge: true }
      );

      syncedItems.push({
        env: target.env,
        classId: cls.id,
        zoomMeetingId: cleanId,
        isLiveOnZoom: nextLiveState.isLiveOnZoom,
        liveParticipantCount: nextLiveState.liveParticipantCount,
        activeParticipants: nextLiveState.activeParticipants,
      });
    }
  }

  return syncedItems;
}

function normalizePersonName(s = ''): string {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isHostOrStaffDisplayName(zoomName = '', userEmail = ''): boolean {
  const n = normalizePersonName(zoomName);
  const em = String(userEmail || '').toLowerCase();
  if (em.includes('lakeducation.com') || em.includes('marjorie')) return true;
  if (
    n.includes('lak education') ||
    n.includes('lak s staff') ||
    n.includes('laks staff') ||
    n.includes('teacher ') ||
    n.startsWith('ms ') ||
    n.startsWith('mr ')
  ) {
    return true;
  }
  return false;
}

function resolveEnrolledStudent(zoomUserName: string, enrolledUsers: any[]): any | null {
  const zNorm = normalizePersonName(zoomUserName);
  if (!zNorm) return null;

  for (const stu of enrolledUsers) {
    const candidates = [
      stu.zoomDisplayName,
      stu.englishName,
      stu.nickname,
      stu.name,
      stu.fullName,
    ]
      .filter(Boolean)
      .map((x) => normalizePersonName(x));

    for (const c of candidates) {
      if (!c) continue;
      if (zNorm === c || zNorm.includes(c) || (c.length >= 4 && c.includes(zNorm))) {
        return stu;
      }
    }
  }
  return null;
}

/**
 * Yêu cầu #5, #6, #9, #10: Xử lý toàn bộ sự kiện Realtime Webhook từ Zoom theo đúng Target Router (DEV / PROD)
 */
export async function handleIncomingZoomWebhookEvent(
  eventType: string,
  payload: any,
  targets: Array<{ env: LakEnvKey; db: Firestore }>
) {
  const routerCfg = await getZoomRouterConfig();
  const obj = payload?.object || {};
  const zoomMeetingId = normalizeZoomMeetingId(obj.id);
  const topic = obj.topic || '';
  const nowIso = new Date().toISOString();

  // 1. Sự kiện hoàn tất bản ghi Cloud (#9 -> tự kích hoạt download & báo tiến trình #10)
  if (eventType === 'recording.completed') {
    return syncSingleZoomMeetingRecordingToTargets({
      zoomMeetingUuid: obj.uuid,
      targets,
      triggerSource: 'WEBHOOK_AUTO',
      directDownloadToken: payload?.download_token,
    });
  }

  // 2. Các sự kiện Realtime trong lớp học (#5 & #6)
  let matchedAnyTarget = false;
  let primaryMatchedClass: { id: string; name: string } | null = null;
  let primaryMatchReason = '';
  let primarySessionDate = toVietnamDateParts(obj.start_time || nowIso).isoDate;

  for (const target of targets) {
    const clsSnap = await getDocs(collection(target.db, 'classes'));
    const allClasses = clsSnap.docs.map((d) => ({ ...(d.data() as any), id: d.id }));
    const match = matchZoomEventToLakClass(zoomMeetingId, topic, obj.start_time, allClasses);
    if (!match.matchedClass) continue;

    matchedAnyTarget = true;
    if (!primaryMatchedClass) {
      primaryMatchedClass = {
        id: match.matchedClass.id,
        name: match.matchedClass.name || match.matchedClass.id,
      };
      primaryMatchReason = match.reason || '';
      primarySessionDate = match.sessionDate;
    }

    const cls = match.matchedClass;
    const prevLive = cls.zoomLiveState || {};
    const activeList: any[] = Array.isArray(prevLive.activeParticipants)
      ? [...prevLive.activeParticipants]
      : [];
    const recentLeaves: any[] = Array.isArray(prevLive.recentLeaves)
      ? [...prevLive.recentLeaves]
      : [];

    if (eventType === 'meeting.started') {
      const apiSnapshot = zoomMeetingId
        ? await ZoomOAuthClient.fetchLiveMeetingParticipants(zoomMeetingId).catch(() => null)
        : null;
      const nextLiveState = mergeMeetingStartedLiveState({
        prevLive,
        incomingUuid: obj.uuid || '',
        startedAt: obj.start_time || nowIso,
        nowIso,
        apiSnapshot,
      });
      await setDoc(
        doc(target.db, 'classes', cls.id),
        { zoomLiveState: nextLiveState },
        { merge: true }
      );
    } else if (eventType === 'meeting.ended') {
      // Vừa kết thúc ca học -> cập nhật trạng thái lớp VÀ tạo ngay Job ENCODING_ON_ZOOM để khóa nút upload trên Card (#9, #10)!
      const sessionDate = toVietnamDateParts(obj.start_time || nowIso).isoDate;
      const jobDocId = `JOB_${cls.id}_${sessionDate}`;

      await Promise.all([
        setDoc(
          doc(target.db, 'classes', cls.id),
          {
            zoomLiveState: {
              ...prevLive,
              isLiveOnZoom: false,
              endedAt: nowIso,
              liveParticipantCount: 0,
              activeParticipants: [],
              lastWebhookAt: nowIso,
              lastEventType: eventType,
            },
          },
          { merge: true }
        ),
        setDoc(
          doc(target.db, 'zoom_sync_jobs', jobDocId),
          {
            id: jobDocId,
            classId: cls.id,
            className: cls.name,
            sessionDate,
            zoomMeetingId,
            zoomMeetingUuid: obj.uuid || '',
            status: 'ENCODING_ON_ZOOM',
            progressPercent: 8,
            triggerSource: 'WEBHOOK_AUTO',
            statusMessage:
              'Ca học vừa kết thúc — Đang chờ Zoom nén video & tự động tải về LAK Education...',
            updatedAt: nowIso,
          },
          { merge: true }
        ),
      ]);
    } else if (eventType === 'meeting.participant_joined') {
      const part = obj.participant || {};
      const pName = part.user_name || 'Participant';
      const filtered = activeList.filter((p) => p.zoomUserName !== pName);
      filtered.push({
        zoomUserName: pName,
        participantUserId: part.participant_user_id || part.user_id || '',
        joinedAt: part.join_time || nowIso,
      });

      await setDoc(
        doc(target.db, 'classes', cls.id),
        {
          zoomLiveState: {
            ...prevLive,
            isLiveOnZoom: true,
            currentMeetingUuid: obj.uuid || prevLive.currentMeetingUuid || '',
            liveParticipantCount: filtered.length,
            activeParticipants: filtered.slice(-40),
            lastWebhookAt: nowIso,
            lastEventType: eventType,
          },
        },
        { merge: true }
      );
    } else if (eventType === 'meeting.participant_left') {
      const part = obj.participant || {};
      const pName = part.user_name || 'Học viên';
      const pEmail = part.email || '';
      const leaveTimeIso = part.leave_time || nowIso;
      const leaveReason = part.leave_reason || '';

      const remaining = activeList.filter((p) => p.zoomUserName !== pName);

      // Đối chiếu danh sách học sinh trong lớp
      const usersSnap = await getDocs(collection(target.db, 'users'));
      const classStudentSet = new Set(cls.studentIds || []);
      const enrolledUsers = usersSnap.docs
        .map((d) => ({ ...(d.data() as any), id: d.id }))
        .filter((u) => classStudentSet.has(u.id));

      const matchedStudent = resolveEnrolledStudent(pName, enrolledUsers);
      const isStaffOrHost = !matchedStudent && isHostOrStaffDisplayName(pName, pEmail);

      // Kiểm tra ngưỡng rời lớp giữa giờ (trước giờ tan lớp >= earlyLeaveThresholdMinutes, mặc định 10 phút)
      const vnLeave = toVietnamDateParts(leaveTimeIso);
      const classEndMin = parseHmToMinutes(cls.scheduleData?.endTime);
      const classStartMin = parseHmToMinutes(cls.scheduleData?.startTime);

      const isDuringClassBeforeCutoff =
        classStartMin !== null && classEndMin !== null
          ? vnLeave.minutesOfDay >= classStartMin - 10 &&
            vnLeave.minutesOfDay <= classEndMin - routerCfg.earlyLeaveThresholdMinutes
          : true;

      const leaveRecord = {
        zoomUserName: pName,
        studentId: matchedStudent?.id || null,
        studentName: matchedStudent?.name || matchedStudent?.fullName || pName,
        leftAt: leaveTimeIso,
        vnTimeHm: vnLeave.timeHm,
        leaveReason,
        notifiedEarlyLeave: Boolean(!isStaffOrHost && isDuringClassBeforeCutoff),
      };

      const nextRecentLeaves = [leaveRecord, ...recentLeaves].slice(0, 20);

      await setDoc(
        doc(target.db, 'classes', cls.id),
        {
          zoomLiveState: {
            ...prevLive,
            liveParticipantCount: remaining.length,
            activeParticipants: remaining,
            recentLeaves: nextRecentLeaves,
            lastWebhookAt: nowIso,
            lastEventType: eventType,
          },
        },
        { merge: true }
      );

      // Bắn thông báo chuông Realtime cho Giáo viên đứng lớp & Giáo vụ / Giám đốc / IT (Yêu cầu #6)
      if (!isStaffOrHost && isDuringClassBeforeCutoff) {
        const notifId = `notif_zoom_leave_${cls.id}_${Date.now()}`;
        const studentLabel = matchedStudent
          ? `${matchedStudent.name || matchedStudent.fullName} (${matchedStudent.id} • Zoom: "${pName}")`
          : `"${pName}"`;
        const reasonVi = leaveReason.toLowerCase().includes('network')
          ? 'do sự cố kết nối mạng'
          : 'vừa rời khỏi phòng học Zoom';

        const targetKeys = ['ROLE:academic', 'ROLE:director', 'ROLE:admin'];
        if (cls.teacherId) {
          targetKeys.unshift(`USER:${cls.teacherId}`);
        }

        await setDoc(doc(target.db, 'notifications', notifId), {
          id: notifId,
          type: 'ZOOM_STUDENT_LEFT_EARLY',
          title: `⚠️ Học viên rời Zoom giữa giờ — ${cls.name}`,
          titleEn: `⚠️ Student left Zoom early — ${cls.name}`,
          message: `Học viên ${studentLabel} ${reasonVi} lúc ${vnLeave.timeHm} (trước giờ tan lớp). Giáo vụ & Giáo viên vui lòng kiểm tra hỗ trợ học viên vào lại phòng.`,
          messageEn: `Student ${studentLabel} left the Zoom room at ${vnLeave.timeHm} (${
            leaveReason || 'mid-session'
          }). Please check on the student.`,
          recipientId: null,
          recipientRole: 'academic',
          targetKeys,
          relatedId: cls.id,
          actionUrl: `/classroom/${cls.id}`,
          readBy: [],
          readAt: {},
          createdBy: 'ZOOM_WEBHOOK_GUARD',
          createdByName: 'Zoom Live Guard',
          createdByRole: 'system',
          createdAt: nowIso,
        });

        await writeZoomAuditLog([target], {
          severity: 'WARN',
          category: 'PARTICIPANT_EVENT',
          eventType,
          stage: 'STUDENT_LEFT_EARLY',
          status: 'WARNING',
          routingMode: routerCfg.routingMode,
          zoomMeetingId,
          zoomMeetingUuid: obj.uuid || '',
          topic,
          sessionDate: vnLeave.isoDate,
          classId: cls.id,
          className: cls.name || cls.id,
          actorId: matchedStudent?.id || pName,
          actorRole: 'student',
          triggerSource: 'WEBHOOK_AUTO',
          messageVi: `Cảnh báo rời Zoom giữa giờ tại lớp ${cls.name}: Học viên ${studentLabel} ${reasonVi}.`,
          messageEn: `Early Zoom leave alert in ${cls.name}: Student ${studentLabel} left mid-session (${leaveReason || 'left meeting'}).`,
        });
      }
    }
  }

  // Ghi nhận nhật ký đóng/mở phòng học Zoom (kể cả khi phòng chưa liên kết lớp nào để phát hiện sớm trước khi ca dạy kết thúc!)
  if (eventType === 'meeting.started' || eventType === 'meeting.ended') {
    if (matchedAnyTarget && primaryMatchedClass) {
      await writeZoomAuditLog(targets, {
        severity: 'INFO',
        category: 'MEETING_LIFECYCLE',
        eventType,
        stage: eventType === 'meeting.started' ? 'MEETING_STARTED' : 'MEETING_ENDED',
        status: 'SUCCESS',
        routingMode: routerCfg.routingMode,
        zoomMeetingId,
        zoomMeetingUuid: obj.uuid || '',
        topic,
        sessionDate: primarySessionDate,
        classId: primaryMatchedClass.id,
        className: primaryMatchedClass.name,
        matchReason: primaryMatchReason,
        triggerSource: 'WEBHOOK_AUTO',
        messageVi:
          eventType === 'meeting.started'
            ? `Phòng Zoom ${zoomMeetingId} của lớp ${primaryMatchedClass.name} đã bắt đầu ca học trực tuyến.`
            : `Phòng Zoom ${zoomMeetingId} của lớp ${primaryMatchedClass.name} vừa kết thúc ca học — đã chuyển sang chờ Zoom nén video.`,
        messageEn:
          eventType === 'meeting.started'
            ? `Zoom room ${zoomMeetingId} for ${primaryMatchedClass.name} started live session.`
            : `Zoom room ${zoomMeetingId} for ${primaryMatchedClass.name} ended — waiting for Zoom Cloud recording encoding.`,
      });
    } else if (zoomMeetingId) {
      await writeZoomAuditLog(targets, {
        severity: 'WARN',
        category: 'MEETING_LIFECYCLE',
        eventType,
        stage: 'UNLINKED_MEETING_EVENT',
        status: 'WARNING',
        routingMode: routerCfg.routingMode,
        zoomMeetingId,
        zoomMeetingUuid: obj.uuid || '',
        topic,
        sessionDate: primarySessionDate,
        errorCode: 'UNLINKED_ZOOM_ROOM',
        triggerSource: 'WEBHOOK_AUTO',
        messageVi: `Phòng Zoom "${topic || zoomMeetingId}" (${eventType}) chưa được liên kết với lớp học nào trên LAK — nếu ghi hình sẽ cần gán lớp thủ công.`,
        messageEn: `Zoom room "${topic || zoomMeetingId}" (${eventType}) is not linked to any LAK class — recordings from this room will require manual class assignment.`,
      });
    }
  }

  return { handled: true, eventType, targetEnvs: targets.map((t) => t.env) };
}
