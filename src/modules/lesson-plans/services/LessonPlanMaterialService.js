import { auth } from '../../../core/services/firebase';
import { BaseModuleService } from '../../../shared/services/BaseModuleService';
import {
  PRIVATE_ALLOWED_EXTENSIONS,
  putBinaryToResumableUrl,
  triggerAuthenticatedBlobDownload,
  validatePrivateFile,
} from './PrivateBinaryTransferHelper';

export { PRIVATE_ALLOWED_EXTENSIONS };

const DEFAULT_PRIVATE_API_BASE = 'https://hosting-store-api.phuchungvang.com/api/private-storage';

/**
 * LessonPlanMaterialService — Quản lý Kho Tài Liệu Tham Khảo Nội Bộ cho Lesson Planner.
 * - Mọi request đều gửi mã xác thực người dùng thực (Bearer ID Token).
 * - Không mở quyền chia sẻ công khai, không cấp phát mật khẩu lưu trữ về trình duyệt.
 */
export class LessonPlanMaterialService extends BaseModuleService {
  static validateFile(file) {
    return validatePrivateFile(file);
  }

  static getApiBase() {
    if (typeof window !== 'undefined' && window.__LAK_PRIVATE_STORAGE_API_BASE__) {
      return String(window.__LAK_PRIVATE_STORAGE_API_BASE__).replace(/\/$/, '');
    }
    if (import.meta?.env?.VITE_PRIVATE_STORAGE_API_BASE) {
      return String(import.meta.env.VITE_PRIVATE_STORAGE_API_BASE).replace(/\/$/, '');
    }
    return DEFAULT_PRIVATE_API_BASE;
  }

  static async getAuthToken() {
    const current = auth?.currentUser;
    if (!current || typeof current.getIdToken !== 'function') {
      throw new Error('Phiên đăng nhập chưa sẵn sàng. Vui lòng đăng nhập lại bằng tài khoản được cấp để xem tài liệu nội bộ.');
    }
    return current.getIdToken();
  }

  static async authFetch(path, options = {}) {
    const token = await this.getAuthToken();
    const headers = { ...(options.headers || {}), Authorization: `Bearer ${token}` };
    if (!(options.body instanceof FormData) && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    const res = await fetch(`${this.getApiBase()}${path}`, { ...options, headers });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json.success === false) {
      throw new Error(json.error || `Không thể truy cập tài liệu nội bộ (HTTP ${res.status}).`);
    }
    return json;
  }

  static async listMaterials({ q = '', category = 'all', courseId = 'ALL' } = {}) {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (category && category !== 'all') params.set('category', category);
    if (courseId && courseId !== 'ALL') params.set('courseId', courseId);
    const qs = params.toString();
    const res = await this.authFetch(`/files${qs ? `?${qs}` : ''}`, { method: 'GET' });
    return res.data || [];
  }

  static async uploadMaterial(file, metadata = {}, onProgress = null) {
    validatePrivateFile(file);
    if (typeof onProgress === 'function') onProgress(5);

    const sessionRes = await this.authFetch('/upload-session', {
      method: 'POST',
      body: JSON.stringify({
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        fileSize: file.size,
        subFolder: metadata.folderPath || 'references',
        folderPath: metadata.folderPath || 'references',
        replaceFileId: metadata.replaceFileId || undefined,
      }),
    });

    const { uploadUrl, folderId, folderPath, mode } = sessionRes.data || {};
    if (!uploadUrl) {
      throw new Error('Không khởi tạo được phiên tải tài liệu lên hệ thống.');
    }

    const driveResult = await putBinaryToResumableUrl(file, uploadUrl, onProgress);
    const driveFileId = driveResult?.id || metadata.replaceDriveFileId || '';
    if (!driveFileId && mode !== 'replace') {
      throw new Error('Hệ thống lưu trữ không trả về mã tệp hợp lệ.');
    }

    if (typeof onProgress === 'function') onProgress(92);

    const confirmRes = await this.authFetch('/confirm', {
      method: 'POST',
      body: JSON.stringify({
        fileId: driveFileId,
        materialId: metadata.replaceFileId || undefined,
        title: metadata.title || file.name,
        description: metadata.description || '',
        category: metadata.category || 'reference',
        courseId: metadata.courseId || '',
        tags: Array.isArray(metadata.tags) ? metadata.tags : [],
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        fileSize: file.size,
        folderPath,
        folderId,
        sharedRoles: metadata.sharedRoles || ['lesson_planner', 'teacher', 'academic', 'director', 'admin'],
      }),
    });

    if (typeof onProgress === 'function') onProgress(100);
    return confirmRes.data;
  }

  static async uploadOrReplaceMaterial(file, options = {}) {
    return this.uploadMaterial(
      file,
      {
        title: options.title,
        description: options.description,
        category: options.category,
        courseId: options.courseId,
        tags: options.tags,
        folderPath: options.folderPath || 'references',
        replaceFileId: options.replaceMaterialId || options.replaceFileId || undefined,
      },
      options.onProgress || null
    );
  }

  static async updateMaterialMetadata(materialId, patch = {}) {
    const res = await this.authFetch(`/files/${encodeURIComponent(materialId)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    return res.data;
  }

  static async deleteMaterial(materialId, mode = 'permanent', force = false) {
    const qs = new URLSearchParams({ mode });
    if (force) qs.set('force', 'true');
    const res = await this.authFetch(`/files/${encodeURIComponent(materialId)}?${qs.toString()}`, {
      method: 'DELETE',
    });
    return res.data;
  }

  static findReferencingLessonPlans(materialId, classes = []) {
    if (!materialId || !Array.isArray(classes)) return [];
    const refs = [];
    for (const cls of classes) {
      const plans = cls?.lessonPlans || {};
      for (const [sessionKey, plan] of Object.entries(plans)) {
        if (!plan || !Array.isArray(plan.attachedMaterials)) continue;
        const matched = plan.attachedMaterials.some(
          (m) => String(m.id) === String(materialId) || String(m.materialId || '') === String(materialId)
        );
        if (matched) {
          refs.push({
            classId: cls.id,
            className: cls.name || cls.code || cls.id,
            sessionIndex: Number(plan.sessionIndex || sessionKey) || 1,
            lessonTitle: plan.lessonTitle || '',
          });
        }
      }
    }
    return refs;
  }

  static async createPlaybackUrl(materialId, { download = false } = {}) {
    const res = await this.authFetch(`/files/${encodeURIComponent(materialId)}/playback-ticket`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
    const ticket = res?.data?.ticket;
    if (!ticket) {
      throw new Error('Không thể khởi tạo phiên xem tài liệu nội bộ.');
    }
    const qs = new URLSearchParams({ ticket });
    if (download) qs.set('download', '1');
    return `${this.getApiBase()}/files/${encodeURIComponent(materialId)}/content?${qs.toString()}`;
  }

  static async downloadSecureBlob(material) {
    if (!material?.id) throw new Error('Không tìm thấy mã tài liệu để tải xuống.');
    const token = await this.getAuthToken();
    const url = `${this.getApiBase()}/files/${encodeURIComponent(material.id)}/content?download=1`;
    return triggerAuthenticatedBlobDownload(url, material.fileName || material.title || 'material', token);
  }

  static async trigger24hReminderScan({ nowMs = null, windowHours = 24 } = {}) {
    const res = await this.authFetch('/reminders/run-scan', {
      method: 'POST',
      body: JSON.stringify({ ...(nowMs ? { nowMs } : {}), windowHours }),
    });
    return res.data;
  }
}

export default LessonPlanMaterialService;
