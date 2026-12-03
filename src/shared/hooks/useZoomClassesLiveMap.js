import { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { collection, doc, getDoc, onSnapshot, query, where } from 'firebase/firestore';
import { auth, db } from '../../core/services/firebase';

let cachedMap = new Map();
const subscribers = new Set();
let unsubscribeFirestore = null;
let unsubscribeAuth = null;
let activeAuthUid = null;

function applyDocsToCache(docs) {
  const next = new Map();
  docs.forEach((d) => {
    const data = d.data() || {};
    if (data.zoomConfig || data.zoomLiveState) {
      next.set(d.id, {
        zoomConfig: data.zoomConfig || null,
        zoomLiveState: data.zoomLiveState || null,
      });
    }
  });
  cachedMap = next;
  subscribers.forEach((cb) => cb(cachedMap));
}

function teardownFirestoreListener() {
  if (unsubscribeFirestore) {
    unsubscribeFirestore();
    unsubscribeFirestore = null;
  }
}

async function startFirestoreListenerForCurrentAuth() {
  teardownFirestoreListener();
  if (!db) return;

  const fbUser = auth?.currentUser || null;
  if (!fbUser) return;

  const colRef = collection(db, 'classes');
  let source = colRef;

  try {
    const profSnap = await getDoc(doc(db, 'security_profiles', fbUser.uid));
    if (profSnap.exists()) {
      const prof = profSnap.data() || {};
      if (String(prof.role || '').toLowerCase() === 'teacher' && prof.userId) {
        source = query(colRef, where('teacherId', '==', String(prof.userId)));
      }
    }
  } catch {
    // Fallback to collection listener if security_profiles check fails
  }

  unsubscribeFirestore = onSnapshot(
    source,
    (snap) => applyDocsToCache(snap.docs),
    () => {
      // Reset handle so next auth transition can cleanly re-subscribe
      unsubscribeFirestore = null;
    }
  );
}

function ensureSharedSubscription() {
  if (!db) return;
  if (!unsubscribeAuth && auth) {
    unsubscribeAuth = onAuthStateChanged(auth, (fbUser) => {
      const nextUid = fbUser?.uid || null;
      if (nextUid !== activeAuthUid || !unsubscribeFirestore) {
        activeAuthUid = nextUid;
        if (nextUid) {
          startFirestoreListenerForCurrentAuth();
        } else {
          teardownFirestoreListener();
          cachedMap = new Map();
          subscribers.forEach((cb) => cb(cachedMap));
        }
      }
    });
  }
  if (!unsubscribeFirestore && auth?.currentUser) {
    activeAuthUid = auth.currentUser.uid;
    startFirestoreListenerForCurrentAuth();
  }
}

/**
 * Singleton Realtime Hook (1 listener duy nhất cho toàn bộ ứng dụng, tự kết nối lại theo Auth):
 * Cấp phát trạng thái `zoomConfig` & `zoomLiveState` 0ms cho mọi Card Lớp Học
 * trên Dashboard, Courses & Classes, Live Schedules và Classroom Detail.
 */
export function useZoomClassesLiveMap() {
  const [liveMap, setLiveMap] = useState(() => cachedMap);

  useEffect(() => {
    subscribers.add(setLiveMap);
    ensureSharedSubscription();
    if (cachedMap.size > 0) {
      setLiveMap(cachedMap);
    }
    return () => {
      subscribers.delete(setLiveMap);
      if (subscribers.size === 0) {
        teardownFirestoreListener();
        if (unsubscribeAuth) {
          unsubscribeAuth();
          unsubscribeAuth = null;
          activeAuthUid = null;
        }
      }
    };
  }, []);

  return liveMap;
}
