import { BaseModuleService } from '../../../shared/services/BaseModuleService';
import { auth, db, IS_FIREBASE_ENABLED } from '../../../core/services/firebase';
import { DriveStorageService } from '../../../core/services/DriveStorageService';
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc } from 'firebase/firestore';
import {
  BUILT_IN_CONTRACT_TEMPLATES,
  DEFAULT_OFFICIAL_CONTRACT_TEMPLATE,
} from '../models/contractTemplate.model';
import { base64ToUint8Array, uint8ArrayToBase64 } from '../models/contractDocxInjector.model';
import { ContractDocxEngineService } from './ContractDocxEngineService';

const MAX_INLINE_TEMPLATE_BYTES = 700 * 1024; // 700KB inline binary (covers 99.9% of .docx templates with zero CORS risk)

/**
 * ContractTemplateService — Quản lý Kho Mẫu Hợp Đồng Word Gốc (`contract_templates`)
 * - Độc quyền `admin` (`IT Admin`) được Upload / Sửa / Xóa mẫu gốc.
 * - `director`, `academic`, `teacher`, `accountant` có quyền đọc mẫu để tạo/ký/tải file `.docx`.
 */
export class ContractTemplateService extends BaseModuleService {
  static COLLECTION_NAME = 'contract_templates';

  static async _waitForAuth() {
    if (auth && typeof auth.authStateReady === 'function') {
      await auth.authStateReady();
    }
  }

  static sanitizePayload(obj) {
    if (obj === null || typeof obj !== 'object') return obj;
    if (Array.isArray(obj)) return obj.map((v) => this.sanitizePayload(v));
    const clean = {};
    Object.entries(obj).forEach(([k, v]) => {
      if (v !== undefined) {
        clean[k] = this.sanitizePayload(v);
      }
    });
    return clean;
  }

  static async listTemplates() {
    const builtIns = BUILT_IN_CONTRACT_TEMPLATES.map((item) => ({ ...item }));
    if (!IS_FIREBASE_ENABLED || !db) return builtIns;

    await this._waitForAuth();
    try {
      const snap = await getDocs(collection(db, this.COLLECTION_NAME));
      const customList = snap.docs
        .map((d) => ({ ...d.data(), id: d.id }))
        .filter((item) => !item.isDeleted);

      const customIds = new Set(customList.map((item) => item.id));
      const remainingBuiltIns = builtIns.filter((b) => !customIds.has(b.id));
      const merged = [...remainingBuiltIns, ...customList];
      return merged.sort((a, b) => {
        if (a.isBuiltInDefault && !b.isBuiltInDefault) return -1;
        if (!a.isBuiltInDefault && b.isBuiltInDefault) return 1;
        if (a.isBuiltInSystem && !b.isBuiltInSystem) return -1;
        if (!a.isBuiltInSystem && b.isBuiltInSystem) return 1;
        return String(b.updatedAt || b.createdAt || '').localeCompare(
          String(a.updatedAt || a.createdAt || '')
        );
      });
    } catch (err) {
      console.warn('[ContractTemplateService] Lỗi đọc contract_templates:', err.message);
      return builtIns;
    }
  }

  static async loadTemplateArrayBuffer(
    templateOrId = DEFAULT_OFFICIAL_CONTRACT_TEMPLATE.id,
    isEnglish = false
  ) {
    let tpl =
      typeof templateOrId === 'object' && templateOrId !== null ? templateOrId : null;

    if (!tpl) {
      const targetId = String(templateOrId || DEFAULT_OFFICIAL_CONTRACT_TEMPLATE.id);
      const foundBuiltIn = BUILT_IN_CONTRACT_TEMPLATES.find((b) => b.id === targetId);
      if (foundBuiltIn) {
        tpl = foundBuiltIn;
      } else if (IS_FIREBASE_ENABLED && db) {
        await this._waitForAuth();
        const snap = await getDoc(doc(db, this.COLLECTION_NAME, targetId));
        if (snap.exists()) {
          tpl = { ...snap.data(), id: snap.id };
        }
      }
    }

    if (!tpl) {
      tpl = DEFAULT_OFFICIAL_CONTRACT_TEMPLATE;
    }

    if (tpl.templateBase64) {
      const bytes = base64ToUint8Array(tpl.templateBase64);
      if (bytes && bytes.byteLength > 0) {
        return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
      }
    }

    if (tpl.driveFileId && !tpl.staticPublicUrl) {
      try {
        const tokRes = await fetch(`${DriveStorageService.CONFIG.API_BASE}/credentials/drive-token`, {
          method: 'GET',
          headers: DriveStorageService.getHeaders(),
        });
        const tokJson = await tokRes.json().catch(() => ({}));
        const accessToken = tokJson?.data?.accessToken;
        if (accessToken) {
          const isLocal =
            typeof window !== 'undefined' &&
            (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
          const driveBase = isLocal ? '/google-upload' : 'https://www.googleapis.com';
          const dlRes = await fetch(
            `${driveBase}/drive/v3/files/${encodeURIComponent(tpl.driveFileId)}?alt=media`,
            { headers: { Authorization: `Bearer ${accessToken}` } }
          );
          if (dlRes.ok) return dlRes.arrayBuffer();
        }
      } catch {
        // fallback below
      }
    }

    const fetchUrl =
      tpl.staticPublicUrl ||
      tpl.downloadUrl ||
      DEFAULT_OFFICIAL_CONTRACT_TEMPLATE.staticPublicUrl;
    const res = await fetch(fetchUrl);
    if (!res.ok) {
      throw new Error(
        isEnglish
          ? `Unable to download Word template (${res.status}).`
          : `Không thể tải tệp mẫu Word (${res.status}).`
      );
    }
    return res.arrayBuffer();
  }

  static async uploadTemplate({
    file,
    name,
    nameEn = '',
    contractType = 'ALL',
    version = '1.0',
    actor,
    existingTemplateId = null,
    onProgress = null,
    isEnglish = false,
  }) {
    if (String(actor?.role || '').toLowerCase() !== 'admin') {
      throw new Error(
        isEnglish
          ? 'Only System Administrators (IT Admin) can upload or modify master contract templates.'
          : 'Chỉ Quản trị hệ thống (IT Admin) mới có quyền tải lên hoặc chỉnh sửa Mẫu Hợp đồng gốc.'
      );
    }
    if (!file || !String(file.name || '').toLowerCase().endsWith('.docx')) {
      throw new Error(
        isEnglish
          ? 'Please select a valid Microsoft Word (.docx) template file.'
          : 'Vui lòng chọn tệp mẫu định dạng Microsoft Word (.docx).'
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const inspection = await ContractDocxEngineService.inspectTemplateBuffer(
      arrayBuffer,
      isEnglish
    );
    if (!inspection.valid) {
      throw new Error(
        isEnglish
          ? `Word template placeholder syntax error: ${inspection.syntaxErrors.join('; ')}`
          : `Mẫu Word có lỗi cú pháp thẻ biến: ${inspection.syntaxErrors.join('; ')}`
      );
    }

    if (typeof onProgress === 'function') onProgress(30);

    let templateBase64 = '';
    if (arrayBuffer.byteLength <= MAX_INLINE_TEMPLATE_BYTES) {
      templateBase64 = uint8ArrayToBase64(new Uint8Array(arrayBuffer));
    }

    let driveMeta = null;
    try {
      driveMeta = await DriveStorageService.uploadFile(file, {
        folderPath: `${DriveStorageService.FOLDERS.CONTRACTS_PDF}/templates`,
        tag: 'contract_word_template',
        title: name || file.name,
        purpose: 'teacher_contract_template',
        onProgress,
      });
    } catch (driveErr) {
      if (!templateBase64) {
        throw driveErr;
      }
      console.warn('[ContractTemplateService] Bỏ qua bản sao Drive, dùng inline Base64:', driveErr.message);
    }

    const nowIso = new Date().toISOString();
    const tplId =
      existingTemplateId ||
      `TPL_DOCX_${Date.now()}_${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

    const record = this.sanitizePayload({
      id: tplId,
      name: String(name || file.name.replace(/\.docx$/i, '')).trim(),
      nameEn: String(nameEn || name || file.name.replace(/\.docx$/i, '')).trim(),
      contractType: contractType || 'ALL',
      languageMode: 'VI-EN',
      fileName: file.name,
      fileSize: file.size,
      version: String(version || '1.0').trim(),
      placeholders: inspection.placeholders,
      knownTags: inspection.knownTags,
      customTags: inspection.customTags,
      templateBase64,
      driveFileId: driveMeta?.fileId || driveMeta?.id || '',
      downloadUrl: driveMeta?.downloadUrl || '',
      isBuiltInDefault: false,
      isActive: true,
      isDeleted: false,
      uploadedBy: actor?.id || actor?.code || 'ADM001',
      uploadedByName: actor?.name || 'IT Admin',
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    if (IS_FIREBASE_ENABLED && db) {
      await this._waitForAuth();
      await setDoc(doc(db, this.COLLECTION_NAME, tplId), record, { merge: true });
    }
    if (typeof onProgress === 'function') onProgress(100);
    return record;
  }

  static async deleteTemplate(templateId, actor, isEnglish = false) {
    if (String(actor?.role || '').toLowerCase() !== 'admin') {
      throw new Error(
        isEnglish
          ? 'Only System Administrators (IT Admin) can delete master contract templates.'
          : 'Chỉ Quản trị hệ thống (IT Admin) mới có quyền xóa Mẫu Hợp đồng gốc.'
      );
    }
    if (!templateId || templateId === DEFAULT_OFFICIAL_CONTRACT_TEMPLATE.id) {
      throw new Error(
        isEnglish
          ? 'Cannot delete the official built-in contract template.'
          : 'Không thể xóa Mẫu Hợp đồng mặc định chuẩn của hệ thống.'
      );
    }
    if (IS_FIREBASE_ENABLED && db) {
      await this._waitForAuth();
      const snap = await getDoc(doc(db, this.COLLECTION_NAME, templateId));
      const existing = snap.exists() ? snap.data() : null;
      if (existing?.driveFileId) {
        await DriveStorageService.moveFileToTrash(existing.driveFileId).catch(() => {});
      }
      await deleteDoc(doc(db, this.COLLECTION_NAME, templateId));
    }
    return true;
  }
}

export default ContractTemplateService;
