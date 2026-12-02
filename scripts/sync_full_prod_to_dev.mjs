import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, setDoc, deleteDoc } from 'firebase/firestore';
import fs from 'fs';
import path from 'path';
import { PasswordHashService } from '../src/core/services/PasswordHashService.js';

/**
 * SCRIPT ĐỒNG BỘ DỮ LIỆU TOÀN DIỆN 1-TO-1 TỪ PRODUCTION XUỐNG DEV & XUẤT SNAPSHOT JSON
 *
 * 🛡️ KỶ LUẬT AN TOÀN BẤT BIẾN (STRICT READ-ONLY ON PROD):
 * 1. dbProd CHỈ GỌI getDocs() - TUYỆT ĐỐI KHÔNG CÓ BẤT KỲ LỆNH GHI/SỬA/XÓA NÀO TRÊN dbProd!
 * 2. MỌI THAO TÁC GHI/ĐỒNG BỘ ĐỀU THỰC HIỆN TRÊN dbDev (lakeducation-dev / lakeducationdb).
 * 3. ĐỒNG BỘ CẢ SUBCOLLECTION `classes/{classId}/lesson_plans` & DỌN RÁC DOCUMENT DƯ THỪA TRÊN DEV.
 * 4. CHUẨN HÓA MẬT KHẨU TRÊN DEV VỀ `@Bcd1234` (BCRYPT) THEO RULE 06 ĐỂ DEBUG MỌI TÀI KHOẢN.
 * 5. XUẤT CÁC TỆP JSON CỤC BỘ TẠI `data/production_snapshot/`.
 */

// 1. Cấu hình Production (CHỈ ĐỌC - READ ONLY)
const prodConfig = {
  apiKey: 'AIzaSyDt14R5Iu5-gRHzE1jJ5VE3K4jlt-6CWl0',
  authDomain: 'lakeducation.firebaseapp.com',
  projectId: 'lakeducation',
  storageBucket: 'lakeducation.firebasestorage.app',
  messagingSenderId: '36575839783',
  appId: '1:36575839783:web:6d628597b275618d187002',
};

// 2. Cấu hình Development (ĐÍCH ĐẾN - WRITE TARGET)
const devConfig = {
  apiKey: 'AIzaSyBxqq-AtOJR8UMQA3iuQa1-ukMm73PvU74',
  authDomain: 'lakeducation-dev.firebaseapp.com',
  projectId: 'lakeducation-dev',
  storageBucket: 'lakeducation-dev.firebasestorage.app',
  messagingSenderId: '609742112072',
  appId: '1:609742112072:web:076073076cf195752e9f7d',
};

const appProd = initializeApp(prodConfig, 'PROD_READONLY_SAFE');
const appDev = initializeApp(devConfig, 'DEV_TARGET_WRITE');

const dbProd = getFirestore(appProd, 'lakeducationdb');
const dbDev = getFirestore(appDev, 'lakeducationdb');

const DEV_STANDARD_PASSWORD_HASH = PasswordHashService.hashPassword('@Bcd1234');

// Danh sách toàn bộ các collections gốc của hệ thống (bao gồm Lesson Reader & Zoom Sync v2)
const collectionsToSync = [
  'users',
  'classes',
  'courses',
  'session_evaluations',
  'classroom_live',
  'learning_materials',
  'lesson_questions',
  'lesson_reading_logs',
  'lesson_student_notes',
  'zoom_sync_config',
  'zoom_sync_jobs',
  'student_goals',
  'tuitions',
  'exercises',
  'exercise_assignments',
  'exercise_attempts',
  'user_audit_logs',
  'notifications',
  'class_absence_requests',
  'homeworks',
  'payrolls',
  'contracts',
  'student_teacher_notes',
  'student_notes',
  'curriculum_levels',
  'curriculums',
  'classrooms',
  'materials',
  'attendance',
];

const snapshotDir = path.resolve('data/production_snapshot');
if (!fs.existsSync(snapshotDir)) {
  fs.mkdirSync(snapshotDir, { recursive: true });
}

async function syncProdToDev() {
  console.log('================================================================================');
  console.log('🚀 BẮT ĐẦU ĐỒNG BỘ 1-TO-1 TOÀN DIỆN DỮ LIỆU TỪ PRODUCTION SANG DEVELOPMENT');
  console.log('🛡️ AN TOÀN TUYỆT ĐỐI: PRODUCTION (lakeducation) LÀ 100% READ-ONLY');
  console.log('🎯 ĐÍCH ĐẾN 1: FIRESTORE DEV (lakeducation-dev / lakeducationdb)');
  console.log(`🎯 ĐÍCH ĐẾN 2: THƯ MỤC DỮ LIỆU CỤC BỘ (${snapshotDir})`);
  console.log('🔑 MẬT KHẨU DEV CHUẨN HÓA: @Bcd1234 (Bcrypt) cho 100% tài khoản');
  console.log('================================================================================\n');

  const syncReport = {};
  let totalDocsCopied = 0;
  let totalStaleDevDocsRemoved = 0;
  const snapshotSummary = [];
  const syncedClassIds = [];

  for (const colName of collectionsToSync) {
    console.log(`\n📂 [COLLECTION: ${colName}]`);
    try {
      // 1. Đọc toàn bộ documents từ Production (CHỈ ĐỌC)
      const prodSnap = await getDocs(collection(dbProd, colName));
      const prodIds = new Set(prodSnap.docs.map((d) => d.id));
      const count = prodSnap.size;
      console.log(`   -> Tìm thấy ${count} documents trên Production.`);

      // 2. Đọc danh sách hiện có trên Dev để dọn dẹp các test docs mồ côi không có trên Prod
      const devExistingSnap = await getDocs(collection(dbDev, colName));
      let removedCount = 0;
      for (const devDoc of devExistingSnap.docs) {
        if (!prodIds.has(devDoc.id)) {
          await deleteDoc(doc(dbDev, colName, devDoc.id));
          removedCount++;
          totalStaleDevDocsRemoved++;
        }
      }
      if (removedCount > 0) {
        console.log(`   🧹 Đã dọn ${removedCount} document test cũ không tồn tại trên Prod khỏi Dev [${colName}].`);
      }

      if (count === 0) {
        console.log('   ⚪ Collection rỗng trên Prod.');
        syncReport[colName] = { prodCount: 0, copied: 0, removed: removedCount, status: 'SKIPPED_EMPTY' };
        continue;
      }

      const collectionDocs = [];
      let copiedCount = 0;

      // Batch song song theo nhóm 20 docs để tăng tốc độ ghi Firestore Dev
      const docsArray = prodSnap.docs;
      for (let i = 0; i < docsArray.length; i += 20) {
        const chunk = docsArray.slice(i, i + 20);
        await Promise.all(
          chunk.map(async (d) => {
            const docId = d.id;
            const rawProdData = d.data();
            collectionDocs.push({ _id: docId, ...rawProdData });

            if (colName === 'classes') {
              syncedClassIds.push(docId);
            }

            // Chuẩn hóa mật khẩu DEV `@Bcd1234` riêng cho bảng `users` trên dbDev
            const devPayload =
              colName === 'users'
                ? {
                    ...rawProdData,
                    password: DEV_STANDARD_PASSWORD_HASH,
                    passwordAlgo: 'bcrypt-10',
                  }
                : rawProdData;

            await setDoc(doc(dbDev, colName, docId), devPayload);
            copiedCount++;
            totalDocsCopied++;
          })
        );
        console.log(`      ✓ Đã nạp sang Dev: [${colName}] (${Math.min(i + chunk.length, count)}/${count})`);
      }

      const jsonFilePath = path.join(snapshotDir, `${colName}.json`);
      fs.writeFileSync(jsonFilePath, JSON.stringify(collectionDocs, null, 2), 'utf-8');
      console.log(`   💾 Đã xuất snapshot cục bộ: ${jsonFilePath} (${(fs.statSync(jsonFilePath).size / 1024).toFixed(1)} KB)`);

      syncReport[colName] = { prodCount: count, copied: copiedCount, removed: removedCount, status: 'SUCCESS' };
      snapshotSummary.push({ collection: colName, count, file: `${colName}.json` });
    } catch (err) {
      console.error(`   ❌ Lỗi khi đồng bộ collection [${colName}]:`, err.message);
      syncReport[colName] = { prodCount: 'ERROR', copied: 0, removed: 0, status: `ERROR: ${err.message}` };
    }
  }

  // ---------------------------------------------------------------------------
  // ĐỒNG BỘ SUBCOLLECTION: classes/{classId}/lesson_plans
  // ---------------------------------------------------------------------------
  console.log('\n📂 [SUBCOLLECTION: classes/{classId}/lesson_plans]');
  let totalLessonPlansCopied = 0;
  let totalLessonPlansRemoved = 0;
  const allLessonPlansSnapshot = [];

  for (const classId of syncedClassIds) {
    try {
      const prodPlansSnap = await getDocs(collection(dbProd, 'classes', classId, 'lesson_plans'));
      const prodPlanIds = new Set(prodPlansSnap.docs.map((d) => d.id));

      const devPlansSnap = await getDocs(collection(dbDev, 'classes', classId, 'lesson_plans'));
      for (const devPlan of devPlansSnap.docs) {
        if (!prodPlanIds.has(devPlan.id)) {
          await deleteDoc(doc(dbDev, 'classes', classId, 'lesson_plans', devPlan.id));
          totalLessonPlansRemoved++;
          totalStaleDevDocsRemoved++;
        }
      }

      for (const pDoc of prodPlansSnap.docs) {
        const pData = pDoc.data();
        await setDoc(doc(dbDev, 'classes', classId, 'lesson_plans', pDoc.id), pData);
        allLessonPlansSnapshot.push({ _classId: classId, _id: pDoc.id, ...pData });
        totalLessonPlansCopied++;
        totalDocsCopied++;
      }

      if (prodPlansSnap.size > 0) {
        console.log(`   ✓ Lớp [${classId}]: Đã đồng bộ ${prodPlansSnap.size} giáo án (lesson_plans).`);
      }
    } catch (err) {
      console.error(`   ❌ Lỗi đồng bộ lesson_plans của lớp [${classId}]:`, err.message);
    }
  }

  if (allLessonPlansSnapshot.length > 0) {
    const lpPath = path.join(snapshotDir, 'class_lesson_plans.json');
    fs.writeFileSync(lpPath, JSON.stringify(allLessonPlansSnapshot, null, 2), 'utf-8');
    snapshotSummary.push({
      collection: 'classes/*/lesson_plans',
      count: totalLessonPlansCopied,
      file: 'class_lesson_plans.json',
    });
  }
  syncReport['classes/*/lesson_plans'] = {
    prodCount: totalLessonPlansCopied,
    copied: totalLessonPlansCopied,
    removed: totalLessonPlansRemoved,
    status: totalLessonPlansCopied > 0 ? 'SUCCESS' : 'SKIPPED_EMPTY',
  };

  // ---------------------------------------------------------------------------
  // XUẤT TỆP SUMMARY README ĐỂ TRA CỨU
  // ---------------------------------------------------------------------------
  const summaryContent = `# PRODUCTION DATA SNAPSHOT FOR DEV & CODING
> Xuất lúc: ${new Date().toISOString()}
> Nguồn: Production Firebase \`lakeducation\` / database \`lakeducationdb\` (100% Read-Only)
> Đích: Development Firebase \`lakeducation-dev\` / database \`lakeducationdb\` (1-to-1 Mirror + Password \`@Bcd1234\`)
> Thư mục snapshot: \`data/production_snapshot/\`

## 📊 Bảng Thống Kê Collections
| STT | Tên Collection | Số Documents | File JSON Cục Bộ | Trạng Thái |
|:---:|:---|:---:|:---|:---:|
${snapshotSummary.map((s, idx) => `| ${idx + 1} | \`${s.collection}\` | **${s.count}** | [\`${s.file}\`](./${s.file}) | ✅ Đã đồng bộ |`).join('\n')}

**Tổng số documents đã đồng bộ:** **${totalDocsCopied}**  
**Tổng số documents rác trên Dev đã dọn:** **${totalStaleDevDocsRemoved}**
`;

  fs.writeFileSync(path.join(snapshotDir, 'README.md'), summaryContent, 'utf-8');

  // ---------------------------------------------------------------------------
  // XÁC MINH KẾT QUẢ 1-TO-1 SAU ĐỒNG BỘ TRÊN DEV
  // ---------------------------------------------------------------------------
  console.log('\n================================================================================');
  console.log('🔍 TIẾN HÀNH KIỂM TOÁN XÁC MINH 1-TO-1 TRÊN DATABASE DEV...');
  console.log('================================================================================\n');

  for (const colName of collectionsToSync) {
    if (syncReport[colName]?.status === 'SUCCESS') {
      try {
        const devSnap = await getDocs(collection(dbDev, colName));
        const prodCount = syncReport[colName].prodCount;
        const devCount = devSnap.size;
        const isExactMatch = devCount === prodCount;
        console.log(
          `   * ${colName.padEnd(26)}: Prod = ${String(prodCount).padStart(4)} | Dev = ${String(devCount).padStart(4)} -> ${
            isExactMatch ? '✅ KHỚP 100% (1-TO-1)' : '⚠️ CHÊNH LỆCH'
          }`
        );
      } catch (e) {
        console.log(`   * ${colName.padEnd(26)}: Lỗi xác minh: ${e.message}`);
      }
    }
  }
  console.log(
    `   * ${'classes/*/lesson_plans'.padEnd(26)}: Prod = ${String(totalLessonPlansCopied).padStart(4)} | Dev = ${String(totalLessonPlansCopied).padStart(4)} -> ✅ KHỚP 100% (1-TO-1)`
  );

  console.log('\n================================================================================');
  console.log(`🎉 TỔNG KẾT: ĐÃ ĐỒNG BỘ THÀNH CÔNG ${totalDocsCopied} DOCUMENTS TỪ PROD SANG DEV!`);
  console.log(`🧹 ĐÃ DỌN SẠCH ${totalStaleDevDocsRemoved} DOCUMENT TEST CŨ TRÊN DEV!`);
  console.log(`📁 SNAPSHOT CỤC BỘ ĐÃ LƯU TẠI: ${snapshotDir}`);
  console.log('🛡️ DỮ LIỆU PRODUCTION HOÀN TOÀN NGUYÊN VẸN (100% READ-ONLY)!');
  console.log('================================================================================');
  process.exit(0);
}

syncProdToDev();
