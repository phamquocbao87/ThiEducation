import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { auth, db, IS_DEVELOPMENT_FIREBASE } from '../../core/services/firebase';

export function resolvePracticeBridgeApiBase() {
  if (typeof window !== 'undefined' && ['localhost', '127.0.0.1'].includes(window.location.hostname)) {
    return `${window.location.protocol}//${window.location.hostname}:3100/api/practice-bridge`;
  }
  return 'https://hosting-store-api.phuchungvang.com/api/practice-bridge';
}

export function resolvePracticeHubWebOrigin() {
  if (typeof window !== 'undefined') {
    const h = window.location.hostname;
    if (h === 'localhost' || h === '127.0.0.1') {
      return `${window.location.protocol}//${h}:3100`;
    }
    if (IS_DEVELOPMENT_FIREBASE || h.includes('dev.lakeducation') || h.includes('-dev')) {
      return 'https://lak-exercise-hub-dev.web.app';
    }
  }
  return 'https://lak-exercise-hub.web.app';
}

let _catalogMemoryCache = { rows: null, expiresAt: 0 };

export class PracticeHubBridgeService {
  static async fetchVerifiedCatalog({ forceRefresh = false } = {}) {
    const now = Date.now();
    if (!forceRefresh && Array.isArray(_catalogMemoryCache.rows) && _catalogMemoryCache.expiresAt > now) {
      return _catalogMemoryCache.rows;
    }
    const res = await fetch(`${resolvePracticeBridgeApiBase()}/catalog`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      throw new Error(json.error || 'Unable to load LAK Practice Hub catalog.');
    }
    const rows = Array.isArray(json.data?.activities) ? json.data.activities : [];
    _catalogMemoryCache = { rows, expiresAt: now + 60_000 };
    return rows;
  }

  static async createSignedLaunchUrl({
    classId = '',
    skillId = '',
    assignmentId = '',
    exerciseId = '',
    preview = false,
    embed = false,
    qcTest = false,
    returnUrl: customReturnUrl = '',
  } = {}) {
    if (typeof auth?.authStateReady === 'function') {
      await auth.authStateReady();
    }
    const fbUser = auth?.currentUser;
    if (!fbUser) {
      throw new Error('Firebase Auth session required to launch LAK Practice Hub.');
    }
    const idToken = await fbUser.getIdToken();
    let returnUrl = customReturnUrl;
    if (!returnUrl && typeof window !== 'undefined') {
      try {
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete('playAssignmentId');
        cleanUrl.searchParams.delete('sso_uid');
        returnUrl = cleanUrl.toString();
      } catch {
        returnUrl = window.location.href;
      }
    }

    const res = await fetch(`${resolvePracticeBridgeApiBase()}/sso/issue-launch`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        classId,
        skillId,
        assignmentId,
        exerciseId,
        preview: Boolean(preview),
        returnUrl,
      }),
    });

    const json = await res.json();
    if (!res.ok || !json.success || !json.data?.launchToken) {
      throw new Error(json.error || 'Unable to mint SSO launch token.');
    }

    const params = new URLSearchParams();
    params.set('token', json.data.launchToken);
    if (embed) params.set('embed', '1');
    if (qcTest) params.set('qcTest', '1');
    const lang = typeof window !== 'undefined' ? localStorage.getItem('lak_lang') || localStorage.getItem('i18nextLng') || '' : '';
    if (lang.startsWith('vi')) params.set('lang', 'vi');
    else if (lang.startsWith('en')) params.set('lang', 'en');

    return `${resolvePracticeHubWebOrigin()}/?${params.toString()}`;
  }

  static subscribeRecentSummaries({ currentUser, teacherClassIds = [], onData }) {
    const role = currentUser?.role;
    const uid = currentUser?.id || currentUser?.code;
    if (!db || !role || !uid || ['accountant', 'lesson_planner'].includes(role)) {
      onData([]);
      return () => {};
    }

    const colRef = collection(db, 'student_practice_summaries');
    let q = null;

    if (role === 'student') {
      q = query(colRef, where('studentId', '==', uid), limit(12));
    } else if (role === 'teacher') {
      const scoped = (teacherClassIds || []).filter(Boolean).slice(0, 10);
      if (scoped.length === 0) {
        onData([]);
        return () => {};
      }
      q = query(colRef, where('classId', 'in', scoped), limit(20));
    } else if (['admin', 'director', 'academic'].includes(role)) {
      q = query(colRef, limit(20));
    } else {
      onData([]);
      return () => {};
    }

    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => String(b.completedAt || '').localeCompare(String(a.completedAt || '')));
        onData(list);
      },
      () => {
        // Gracefully ignore permission errors before PROD rules cutover if collection restricted
        onData([]);
      }
    );
  }
}
