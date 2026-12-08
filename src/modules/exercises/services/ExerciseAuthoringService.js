import { collection, doc, getDocs, setDoc, writeBatch } from 'firebase/firestore';
import { auth, db, IS_FIREBASE_ENABLED } from '../../../core/services/firebase';
import { BaseModuleService } from '../../../shared/services/BaseModuleService';
import { buildUniqueExerciseId } from '../models/hubMultiSelect.model';

function normalizeExercisePayload(data, actor, index = 0) {
  const id = data.id || buildUniqueExerciseId(index);
  const nowIso = new Date().toISOString();
  const rawPayload = {
    ...data,
    id,
    dueAt: data.dueAt || '',
    description: data.description || '',
    externalUrl: data.externalUrl || '',
    manualContent: data.manualContent || '',
    questions: data.questions || [],
    isDeleted: false,
    createdBy: data.createdBy || actor?.id || '',
    createdByName: data.createdByName || actor?.name || '',
    createdAt: data.createdAt || nowIso,
    updatedAt: nowIso,
  };
  return Object.fromEntries(Object.entries(rawPayload).filter(([, v]) => v !== undefined));
}

export class ExerciseAuthoringService extends BaseModuleService {
  static COLLECTION_NAME = 'exercises';

  static async getAll() {
    if (!IS_FIREBASE_ENABLED || !db) return [];
    if (typeof auth?.authStateReady === 'function') {
      await auth.authStateReady().catch(() => {});
    }
    const snap = await getDocs(collection(db, this.COLLECTION_NAME));
    return snap.docs
      .map((item) => ({ id: item.id, ...item.data() }))
      .filter((item) => !item.isDeleted)
      .sort((a, b) =>
        String(b.updatedAt || b.createdAt || '').localeCompare(
          String(a.updatedAt || a.createdAt || '')
        )
      );
  }

  static async save(data, actor) {
    const payload = normalizeExercisePayload(data, actor, 0);
    if (IS_FIREBASE_ENABLED && db) {
      await setDoc(doc(db, this.COLLECTION_NAME, payload.id), payload, { merge: true });
    }
    return payload;
  }

  static async saveBatch(itemsData = [], actor) {
    const list = Array.isArray(itemsData) ? itemsData : [];
    if (list.length === 0) return [];
    const payloads = list.map((item, idx) => normalizeExercisePayload(item, actor, idx));
    if (IS_FIREBASE_ENABLED && db) {
      const batch = writeBatch(db);
      for (const p of payloads) {
        batch.set(doc(db, this.COLLECTION_NAME, p.id), p, { merge: true });
      }
      await batch.commit();
    }
    return payloads;
  }

  static async softDelete(id) {
    if (IS_FIREBASE_ENABLED && db && id) {
      await setDoc(
        doc(db, this.COLLECTION_NAME, id),
        { isDeleted: true, deletedAt: new Date().toISOString() },
        { merge: true }
      );
    }
  }

  static scope(records, user) {
    if (['admin', 'director', 'academic'].includes(user?.role)) return records;
    if (user?.role === 'teacher') {
      const uid = user.id || user.code;
      return records.filter(
        (item) =>
          item.createdBy === uid ||
          item.teacherId === uid ||
          (user.code && (item.createdBy === user.code || item.teacherId === user.code))
      );
    }
    return records.filter((item) => item.status === 'PUBLISHED');
  }
}
