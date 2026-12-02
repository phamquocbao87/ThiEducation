import {
  Firestore,
  CollectionReference,
  DocumentReference,
  SetOptions,
} from 'firebase-admin/firestore';

export type { Firestore };

export interface CompatDocSnapshot<T = FirebaseFirestore.DocumentData> {
  id: string;
  exists: () => boolean;
  data: () => T;
}

export interface CompatQueryDocSnapshot<T = FirebaseFirestore.DocumentData> {
  id: string;
  data: () => T;
}

export interface CompatQuerySnapshot<T = FirebaseFirestore.DocumentData> {
  empty: boolean;
  size: number;
  docs: Array<CompatQueryDocSnapshot<T>>;
}

export function collection(db: Firestore, collectionPath: string): CollectionReference {
  return db.collection(collectionPath);
}

export function doc(db: Firestore, collectionPath: string, docId: string): DocumentReference {
  return db.collection(collectionPath).doc(docId);
}

export async function getDoc<T = FirebaseFirestore.DocumentData>(
  docRef: DocumentReference
): Promise<CompatDocSnapshot<T>> {
  const snap = await docRef.get();
  return {
    id: snap.id,
    exists: () => snap.exists,
    data: () => (snap.data() || {}) as T,
  };
}

export async function getDocs<T = FirebaseFirestore.DocumentData>(
  colRef: CollectionReference
): Promise<CompatQuerySnapshot<T>> {
  const snap = await colRef.get();
  return {
    empty: snap.empty,
    size: snap.size,
    docs: snap.docs.map((d) => ({
      id: d.id,
      data: () => d.data() as T,
    })),
  };
}

export async function setDoc(
  docRef: DocumentReference,
  data: Record<string, any>,
  options?: SetOptions
): Promise<void> {
  if (options) {
    await docRef.set(data, options);
  } else {
    await docRef.set(data);
  }
}

export async function deleteDoc(docRef: DocumentReference): Promise<void> {
  await docRef.delete();
}
