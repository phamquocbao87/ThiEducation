/**
 * Shared Private Binary Transfer Helper (`Rule 02` Shared Layer)
 * Upload nhị phân Resumable & tải xuống Blob bảo mật có Bearer Token
 * dùng chung cho Kho Tài Liệu Riêng Tư (`lesson-plans`) và Kho Hợp Đồng Pháp Lý (`contracts`).
 */
export const PRIVATE_ALLOWED_EXTENSIONS = [
  'pdf', 'doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx',
  'jpg', 'jpeg', 'png', 'webp', 'mp3', 'wav', 'mp4',
];

const MAX_STANDARD_BYTES = 100 * 1024 * 1024;
const MAX_VIDEO_BYTES = 500 * 1024 * 1024;

export function validatePrivateFile(file, allowedExts = PRIVATE_ALLOWED_EXTENSIONS) {
  if (!file) throw new Error('Vui lòng chọn tệp tin.');
  const name = String(file.name || '').toLowerCase();
  const ext = name.includes('.') ? name.split('.').pop() : '';
  if (!allowedExts.includes(ext)) {
    throw new Error(
      `Định dạng .${ext || 'unknown'} không hợp lệ. Chỉ chấp nhận: ${allowedExts.map((e) => `.${e}`).join(', ')}.`
    );
  }
  const isVideo = ext === 'mp4';
  const maxBytes = isVideo ? MAX_VIDEO_BYTES : MAX_STANDARD_BYTES;
  if (typeof file.size === 'number' && file.size > maxBytes) {
    throw new Error(`Dung lượng tệp vượt giới hạn (${isVideo ? '500 MB' : '100 MB'}).`);
  }
  return true;
}

export function resolveLocalUploadEndpoint(uploadUrl) {
  if (
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
  ) {
    return String(uploadUrl).replace('https://www.googleapis.com', '/google-upload');
  }
  return uploadUrl;
}

export async function putBinaryToResumableUrl(file, uploadUrl, onProgress = null) {
  const effectiveUrl = resolveLocalUploadEndpoint(uploadUrl);
  const contentRange = file.size > 0 ? `bytes 0-${file.size - 1}/${file.size}` : 'bytes */0';
  const contentType = file.type || 'application/octet-stream';

  if (typeof XMLHttpRequest !== 'undefined') {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('PUT', effectiveUrl);
      xhr.setRequestHeader('Content-Type', contentType);
      xhr.setRequestHeader('Content-Range', contentRange);
      xhr.upload.onprogress = (evt) => {
        if (typeof onProgress === 'function' && evt.lengthComputable && evt.total > 0) {
          onProgress(10 + Math.round((evt.loaded / evt.total) * 78));
        }
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            resolve(JSON.parse(xhr.responseText || '{}'));
          } catch {
            resolve({});
          }
        } else {
          reject(new Error(`Tải tệp lên hệ thống lưu trữ thất bại (HTTP ${xhr.status}).`));
        }
      };
      xhr.onerror = () => reject(new Error('Lỗi kết nối mạng khi tải tài liệu nội bộ.'));
      xhr.send(file);
    });
  }

  const putRes = await fetch(effectiveUrl, {
    method: 'PUT',
    headers: { 'Content-Type': contentType, 'Content-Range': contentRange },
    body: file,
  });
  if (!putRes.ok) {
    throw new Error(`Tải tệp thất bại (HTTP ${putRes.status}).`);
  }
  return putRes.json().catch(() => ({}));
}

export function triggerBrowserBlobDownload(blob, fileName = 'document.docx') {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const objectUrl = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  } finally {
    setTimeout(() => URL.revokeObjectURL(objectUrl), 2000);
  }
}

export async function triggerAuthenticatedBlobDownload(downloadUrl, fileName, bearerToken) {
  const headers = bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {};
  const res = await fetch(downloadUrl, { method: 'GET', headers });
  if (!res.ok) {
    throw new Error(`Không thể tải xuống tài liệu (HTTP ${res.status}).`);
  }
  const blob = await res.blob();
  triggerBrowserBlobDownload(blob, fileName || 'material');
}
