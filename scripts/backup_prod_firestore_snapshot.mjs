#!/usr/bin/env node
/**
 * Complete Read-Only Snapshot Backup of Production Firestore (`lakeducation` / `lakeducationdb`)
 * Saves every root collection AND nested subcollections to gitignored `data/production_snapshot/`.
 * Strictly READ-ONLY on Firestore (`0` writes).
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const PROJECT_ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SA_PATH = path.resolve(PROJECT_ROOT, '../hosting-store/functions/lakeducation-prod-service-account.json');
const fnRequire = createRequire(path.resolve(PROJECT_ROOT, '../hosting-store/functions/package.json'));
const admin = fnRequire('firebase-admin');
const { getFirestore } = fnRequire('firebase-admin/firestore');

const sa = JSON.parse(fs.readFileSync(SA_PATH, 'utf8'));
if (sa.project_id !== 'lakeducation') {
  throw new Error(`SAFETY ABORT: Expected lakeducation service account, got ${sa.project_id}`);
}

const app = admin.initializeApp(
  { credential: admin.credential.cert(sa), projectId: 'lakeducation' },
  'PROD_READONLY_SNAPSHOT'
);
const db = getFirestore(app, 'lakeducationdb');

async function dumpCollectionRecursive(colRef) {
  const snap = await colRef.get();
  const docs = {};
  for (const docSnap of snap.docs) {
    const subCols = await docSnap.ref.listCollections();
    const subData = {};
    for (const sc of subCols) {
      subData[sc.id] = await dumpCollectionRecursive(sc);
    }
    docs[docSnap.id] = {
      data: docSnap.data(),
      ...(Object.keys(subData).length > 0 ? { _subcollections: subData } : {}),
    };
  }
  return docs;
}

async function main() {
  const stamp = 'prod_pre_rules_cutover_20261202';
  const outDir = path.join(PROJECT_ROOT, 'data/production_snapshot', stamp);
  fs.mkdirSync(outDir, { recursive: true });

  const rootCols = await db.listCollections();
  const summary = {
    projectId: 'lakeducation',
    databaseId: 'lakeducationdb',
    exportedAt: new Date().toISOString(),
    collections: {},
    totalRootDocs: 0,
  };

  for (const col of rootCols) {
    const dumped = await dumpCollectionRecursive(col);
    const count = Object.keys(dumped).length;
    fs.writeFileSync(path.join(outDir, `${col.id}.json`), JSON.stringify(dumped, null, 2), 'utf8');
    summary.collections[col.id] = count;
    summary.totalRootDocs += count;
  }

  fs.writeFileSync(path.join(outDir, '_manifest.json'), JSON.stringify(summary, null, 2), 'utf8');
  console.log(`✅ PROD Read-Only Backup Complete -> ${outDir}`);
  console.log(`   Collections: ${Object.keys(summary.collections).length} | Root Docs: ${summary.totalRootDocs}`);
  await app.delete();
}

main().catch((err) => {
  console.error('❌ Backup failed:', err);
  process.exit(1);
});
