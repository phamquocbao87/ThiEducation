import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { PasswordHashService } from '../src/core/services/PasswordHashService.js';

/**
 * SCRIPT ĐỒNG BỘ DỮ LIỆU TOÀN DIỆN 1-TO-1 TỪ PRODUCTION XUỐNG DEV & XUẤT SNAPSHOT JSON
 *
 * 🛡️ KỶ LUẬT AN TOÀN BẤT BIẾN (STRICT READ-ONLY ON PROD VIA ADMIN SDK):
 * 1. dbProd CHỈ GỌI listCollections() & .get() — TUYỆT ĐỐI KHÔNG CÓ LỆNH GHI/SỬA/XÓA NÀO TRÊN dbProd!
 * 2. MỌI THAO TÁC GHI/ĐỒNG BỘ ĐỀU THỰC HIỆN TRÊN dbDev (lakeducation-dev / lakeducationdb).
 * 3. ĐỒNG BỘ TOÀN BỘ COLLECTIONS & SUBCOLLECTIONS (`classes/{id}/lesson_plans`, `lesson_plan_workspaces/{id}/sessions`...),
 *    TRỪ `security_profiles` & `staff_directory` (được đồng bộ khớp UID DEV qua `sync_dev_security_profiles.mjs`).
 * 4. CHUẨN HÓA MẬT KHẨU TRÊN DEV VỀ `@Bcd1234` (BCRYPT) ĐỂ DEBUG MỌI TÀI KHOẢN.
 * 5. XUẤT CÁC TỆP JSON CỤC BỘ TẠI `data/production_snapshot/`.
 */

const require = createRequire(import.meta.url);
const PROJECT_ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const fnRequire = createRequire(path.resolve(PROJECT_ROOT, '../hosting-store/functions/package.json'));
const admin = fnRequire('firebase-admin');
const { getFirestore } = fnRequire('firebase-admin/firestore');

const prodSaPath = path.resolve(PROJECT_ROOT, '../hosting-store/functions/lakeducation-prod-service-account.json');
const devSaPath = path.resolve(PROJECT_ROOT, '../hosting-store/functions/lakeducation-dev-service-account.json');

const prodSa = JSON.parse(fs.readFileSync(prodSaPath, 'utf8'));
const devSa = JSON.parse(fs.readFileSync(devSaPath, 'utf8'));
if (prodSa.project_id !== 'lakeducation') {
  throw new Error(`SAFETY ABORT: Expected PROD project lakeducation, got ${prodSa.project_id}`);
}
if (devSa.project_id !== 'lakeducation-dev') {
  throw new Error(`SAFETY ABORT: Expected DEV project lakeducation-dev, got ${devSa.project_id}`);
}

const appProd = admin.initializeApp({ credential: admin.credential.cert(prodSa), projectId: 'lakeducation' }, 'PROD_READONLY_SAFE');
const appDev = admin.initializeApp({ credential: admin.credential.cert(devSa), projectId: 'lakeducation-dev' }, 'DEV_TARGET_WRITE');

const dbProd = getFirestore(appProd, 'lakeducationdb');
const dbDev = getFirestore(appDev, 'lakeducationdb');
dbDev.settings({ ignoreUndefinedProperties: true });

const DEV_STANDARD_PASSWORD_HASH = PasswordHashService.hashPassword('@Bcd1234');
const SKIP_IDENTITY_COLLECTIONS = new Set(['security_profiles', 'staff_directory']);

const snapshotDir = path.resolve(PROJECT_ROOT, 'data/production_snapshot');
if (!fs.existsSync(snapshotDir)) {
  fs.mkdirSync(snapshotDir, { recursive: true });
}

async function syncSubcollections(prodDocRef, devDocRef, docPath, stats, subSnapshots) {
  const prodSubCols = await prodDocRef.listCollections();
  const devSubCols = await devDocRef.listCollections();
  const prodSubNames = new Set(prodSubCols.map((c) => c.id));

  for (const devSc of devSubCols) {
    if (!prodSubNames.has(devSc.id)) {
      const stale = await devSc.get();
      for (const sd of stale.docs) {
        await sd.ref.delete();
        stats.removed++;
      }
    }
  }

  for (const prodSc of prodSubCols) {
    const devSc = devDocRef.collection(prodSc.id);
    const [pSnap, dSnap] = await Promise.all([prodSc.get(), devSc.get()]);
    const pIds = new Set(pSnap.docs.map((d) => d.id));

    for (const dDoc of dSnap.docs) {
      if (!pIds.has(dDoc.id)) {
        await dDoc.ref.delete();
        stats.removed++;
      }
    }

    for (const pDoc of pSnap.docs) {
      const pData = pDoc.data();
      await devSc.doc(pDoc.id).set(pData);
      stats.copied++;
      subSnapshots.push({ _parentPath: docPath, _subcollection: prodSc.id, _id: pDoc.id, ...pData });
      await syncSubcollections(pDoc.ref, devSc.doc(pDoc.id), `${docPath}/${prodSc.id}/${pDoc.id}`, stats, subSnapshots);
    }
  }
}

async function syncProdToDev() {
  console.log('================================================================================');
  console.log('🚀 BẮT ĐẦU ĐỒNG BỘ 1-TO-1 TOÀN DIỆN DỮ LIỆU TỪ PRODUCTION SANG DEVELOPMENT (ADMIN SDK)');
  console.log('🛡️ AN TOÀN TUYỆT ĐỐI: PRODUCTION (lakeducation) LÀ 100% READ-ONLY');
  console.log('🎯 ĐÍCH ĐẾN 1: FIRESTORE DEV (lakeducation-dev / lakeducationdb)');
  console.log(`🎯 ĐÍCH ĐẾN 2: THƯ MỤC DỮ LIỆU CỤC BỘ (${snapshotDir})`);
  console.log('🔑 MẬT KHẨU DEV CHUẨN HÓA: @Bcd1234 (Bcrypt) cho 100% tài khoản');
  console.log('================================================================================\n');

  const prodRootCols = await dbProd.listCollections();
  const syncReport = {};
  let totalDocsCopied = 0;
  let totalStaleDevDocsRemoved = 0;
  const snapshotSummary = [];
  const allSubSnapshots = [];

  for (const prodColRef of prodRootCols) {
    const colName = prodColRef.id;
    if (SKIP_IDENTITY_COLLECTIONS.has(colName)) {
      console.log(`\n⏭️  [SKIP IDENTITY COLLECTION: ${colName}] (đồng bộ riêng theo UID DEV)`);
      continue;
    }

    console.log(`\n📂 [COLLECTION: ${colName}]`);
    try {
      const prodSnap = await prodColRef.get();
      const prodIds = new Set(prodSnap.docs.map((d) => d.id));
      const count = prodSnap.size;
      console.log(`   -> Tìm thấy ${count} documents trên Production.`);

      const devColRef = dbDev.collection(colName);
      const devExistingSnap = await devColRef.get();
      let removedCount = 0;
      for (const devDoc of devExistingSnap.docs) {
        if (!prodIds.has(devDoc.id)) {
          await devDoc.ref.delete();
          removedCount++;
          totalStaleDevDocsRemoved++;
        }
      }
      if (removedCount > 0) {
        console.log(`   🧹 Đã dọn ${removedCount} document cũ không tồn tại trên Prod khỏi Dev [${colName}].`);
      }

      if (count === 0) {
        syncReport[colName] = { prodCount: 0, copied: 0, removed: removedCount, status: 'SKIPPED_EMPTY' };
        continue;
      }

      const collectionDocs = [];
      let copiedCount = 0;
      const docsArray = prodSnap.docs;

      for (let i = 0; i < docsArray.length; i += 20) {
        const chunk = docsArray.slice(i, i + 20);
        await Promise.all(
          chunk.map(async (d) => {
            const docId = d.id;
            const rawProdData = d.data();
            collectionDocs.push({ _id: docId, ...rawProdData });

            let devPayload = rawProdData;
            if (colName === 'users') {
              const { uid: _prodUid, ...restUser } = rawProdData;
              devPayload = {
                ...restUser,
                password: DEV_STANDARD_PASSWORD_HASH,
                passwordAlgo: 'bcrypt-10',
              };
            }

            const devDocRef = devColRef.doc(docId);
            await devDocRef.set(devPayload);
            copiedCount++;
            totalDocsCopied++;

            const subStats = { copied: 0, removed: 0 };
            await syncSubcollections(d.ref, devDocRef, `${colName}/${docId}`, subStats, allSubSnapshots);
            totalDocsCopied += subStats.copied;
            totalStaleDevDocsRemoved += subStats.removed;
          })
        );
        console.log(`      ✓ Đã nạp sang Dev: [${colName}] (${Math.min(i + chunk.length, count)}/${count})`);
      }

      const jsonFilePath = path.join(snapshotDir, `${colName}.json`);
      fs.writeFileSync(jsonFilePath, JSON.stringify(collectionDocs, null, 2), 'utf-8');
      syncReport[colName] = { prodCount: count, copied: copiedCount, removed: removedCount, status: 'SUCCESS' };
      snapshotSummary.push({ collection: colName, count, file: `${colName}.json` });
    } catch (err) {
      console.error(`   ❌ Lỗi khi đồng bộ collection [${colName}]:`, err.message);
      syncReport[colName] = { prodCount: 'ERROR', copied: 0, removed: 0, status: `ERROR: ${err.message}` };
    }
  }

  if (allSubSnapshots.length > 0) {
    const lpPath = path.join(snapshotDir, 'subcollections_snapshot.json');
    fs.writeFileSync(lpPath, JSON.stringify(allSubSnapshots, null, 2), 'utf-8');
    snapshotSummary.push({
      collection: '*/*/subcollections',
      count: allSubSnapshots.length,
      file: 'subcollections_snapshot.json',
    });
  }

  const summaryContent = `# PRODUCTION DATA SNAPSHOT FOR DEV & CODING
> Xuất lúc: ${new Date().toISOString()}
> Nguồn: Production Firebase \`lakeducation\` / database \`lakeducationdb\` (100% Read-Only)
> Đích: Development Firebase \`lakeducation-dev\` / database \`lakeducationdb\` (1-to-1 Mirror + Password \`@Bcd1234\`)
> Thư mục snapshot: \`data/production_snapshot/\`

## 📊 Bảng Thống Kê Collections
| STT | Tên Collection | Số Documents | File JSON Cục Bộ | Trạng Thái |
|:---:|:---|:---:|:---|:---:|
${snapshotSummary.map((s, idx) => `| ${idx + 1} | \`${s.collection}\` | **${s.count}** | [\`${s.file}\`](./${s.file}) | ✅ Đã đồng bộ |`).join('\n')}

**Tổng số documents (gồm subcollections) đã đồng bộ:** **${totalDocsCopied}**  
**Tổng số documents rác trên Dev đã dọn:** **${totalStaleDevDocsRemoved}**
`;

  fs.writeFileSync(path.join(snapshotDir, 'README.md'), summaryContent, 'utf-8');

  console.log('\n================================================================================');
  console.log('🔍 TIẾN HÀNH KIỂM TOÁN XÁC MINH 1-TO-1 TRÊN DATABASE DEV...');
  console.log('================================================================================\n');

  for (const [colName, info] of Object.entries(syncReport)) {
    if (info?.status === 'SUCCESS') {
      const devSnap = await dbDev.collection(colName).get();
      const isExactMatch = devSnap.size === info.prodCount;
      console.log(
        `   * ${colName.padEnd(26)}: Prod = ${String(info.prodCount).padStart(4)} | Dev = ${String(devSnap.size).padStart(4)} -> ${
          isExactMatch ? '✅ KHỚP 100% (1-TO-1)' : '⚠️ CHÊNH LỆCH'
        }`
      );
    }
  }

  console.log('\n================================================================================');
  console.log(`🎉 TỔNG KẾT: ĐÃ ĐỒNG BỘ THÀNH CÔNG ${totalDocsCopied} DOCUMENTS TỪ PROD SANG DEV!`);
  console.log(`🧹 ĐÃ DỌN SẠCH ${totalStaleDevDocsRemoved} DOCUMENT CŨ TRÊN DEV!`);
  console.log(`📁 SNAPSHOT CỤC BỘ ĐÃ LƯU TẠI: ${snapshotDir}`);
  console.log('🛡️ DỮ LIỆU PRODUCTION HOÀN TOÀN NGUYÊN VẸN (100% READ-ONLY)!');
  console.log('================================================================================');
  await Promise.all([appProd.delete(), appDev.delete()]);
  process.exit(0);
}

syncProdToDev().catch((err) => {
  console.error('❌ Lỗi nghiêm trọng syncProdToDev:', err);
  process.exit(1);
});
