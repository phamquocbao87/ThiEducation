import { LESSON_PLAN_STATUS } from '../../../shared/models/classroom.model';

export const TYPING_RECOVERY_MS = 3500;

export const LESSON_PLAN_FILTER_STATUSES = {
  ALL: 'ALL',
  READY: LESSON_PLAN_STATUS.READY,
  DRAFT: LESSON_PLAN_STATUS.DRAFT,
  UNPLANNED: 'UNPLANNED',
};

export const LESSON_PLAN_STATUS_FILTERS = [
  { value: 'ALL', labelEn: 'All Statuses', labelVi: 'Tất cả trạng thái' },
  { value: LESSON_PLAN_STATUS.READY, labelEn: '🟢 Ready', labelVi: '🟢 Đã soạn (Ready)' },
  { value: LESSON_PLAN_STATUS.DRAFT, labelEn: '✏️ Draft', labelVi: '✏️ Bản nháp' },
  { value: 'UNPLANNED', labelEn: '⚪ Unplanned', labelVi: '⚪ Chưa soạn' },
];

export const PRIVATE_MATERIAL_CATEGORIES = [
  { value: 'reference', labelEn: 'Reference Guide', labelVi: 'Tài liệu tham khảo' },
  { value: 'slides', labelEn: 'Slides / Worksheet', labelVi: 'Slides / Phiếu bài tập' },
  { value: 'audio', labelEn: 'Audio Track (MP3/WAV)', labelVi: 'Tệp nghe (MP3/WAV)' },
  { value: 'video', labelEn: 'Video Demo (MP4 <= 500MB)', labelVi: 'Video minh họa (MP4 <= 500MB)' },
];

export const PRIVATE_ACCEPT_ATTR =
  '.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.jpg,.jpeg,.png,.webp,.mp3,.wav,.mp4';

export function isSessionPlanned(plan) {
  if (!plan || typeof plan !== 'object') return false;
  return Boolean(
    String(plan.lessonTitle || '').trim() ||
      String(plan.objectives || '').trim() ||
      String(plan.studentPrep || '').trim() ||
      String(plan.readingLessonGoals || '').trim() ||
      String(plan.writingLessonGoals || '').trim() ||
      plan.status === LESSON_PLAN_STATUS.READY
  );
}

export function buildPrivateAttachmentItem(found) {
  if (!found) return null;
  return {
    id: found.id,
    materialId: found.id,
    title: found.title || found.fileName || found.id,
    type: found.category || 'PRIVATE_REF',
    url: '', // Keep restricted: never store public URL on lesson plan document
    matchScope: 'PRIVATE_VAULT',
    pageLocation: '',
  };
}

export const buildSafePrivateAttachment = buildPrivateAttachmentItem;

export function detectPrivateMaterialKind(material) {
  const mime = String(material?.mimeType || '').toLowerCase();
  const name = String(material?.fileName || material?.title || '').toLowerCase();
  if (mime.includes('pdf') || name.endsWith('.pdf')) return 'PDF';
  if (mime.startsWith('image/') || /\.(jpg|jpeg|png|webp|gif)$/.test(name)) return 'IMAGE';
  if (mime.startsWith('audio/') || /\.(mp3|wav)$/.test(name)) return 'AUDIO';
  if (mime.startsWith('video/') || name.endsWith('.mp4')) return 'VIDEO';
  return 'OFFICE';
}
