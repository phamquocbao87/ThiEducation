// Isolated emulator: verify persistence opt-in rejects writes denied by rules.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { deleteDoc, doc, getDoc, terminate } from 'firebase/firestore';

if (process.env.LAK_USE_FIREBASE_EMULATOR !== 'true') throw new Error('Refusing to run outside emulator');
const server = await createServer({ configFile: false, server: { middlewareMode: true }, appType: 'custom' });
let db, accepted;
try {
  const firebase = await server.ssrLoadModule('/src/core/services/firebase.js');
  assert.equal(firebase.firebaseConfig.projectId, 'demo-lakeducation');
  assert.equal(firebase.IS_LOCAL_EMULATOR, true);
  db = firebase.db;
  const { NotificationService } = await server.ssrLoadModule('/src/core/services/NotificationService.js');
  const cache = new Map();
  globalThis.localStorage = { getItem: (key) => cache.get(key) || null, setItem: (key, value) => cache.set(key, value) };
  const id = `QC_PERSIST_${Date.now()}`;
  accepted = doc(db, 'notifications', id);
  await NotificationService.sendNotification({ id, recipientId: 'QC_RECIPIENT', recipientRole: 'teacher', title: 'QC', requirePersistence: true });
  assert.deepEqual((await getDoc(accepted)).data().targetKeys, ['USER:QC_RECIPIENT']);
  assert.equal(NotificationService.getLocalCache('QC_RECIPIENT')[0].id, id);
  await assert.rejects(NotificationService.sendNotification({ id: 'DENIED_STRICT', recipientId: 'QC_RECIPIENT', title: 'QC', requirePersistence: true }),
    (error) => error.code === 'permission-denied');
  assert.equal(NotificationService.getLocalCache('QC_RECIPIENT')[0].id, id, 'failed strict write must not update cache');
  const legacy = await NotificationService.sendNotification({ id: 'DENIED_LEGACY', title: 'QC' });
  assert.equal(legacy.id, 'DENIED_LEGACY');
  console.log('PASS: strict notification persists or rejects; legacy denial remains nonthrowing');
} finally {
  if (accepted) await deleteDoc(accepted);
  if (accepted) assert.equal((await getDoc(accepted)).exists(), false, 'notification fixture residue');
  if (db) await terminate(db);
  await server.close();
}
