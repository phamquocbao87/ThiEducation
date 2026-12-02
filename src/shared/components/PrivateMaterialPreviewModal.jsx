import React, { useEffect, useState } from 'react';
import { Alert, Button, Card, Modal, Space, Spin, Tag, Typography } from 'antd';
import {
  CloudDownloadOutlined,
  CustomerServiceOutlined,
  FileImageOutlined,
  FilePdfOutlined,
  FileTextOutlined,
  LockOutlined,
  VideoCameraOutlined,
} from '@ant-design/icons';
import { auth } from '../../core/services/firebase';
import { useLanguage } from '../../core/context/LanguageContext';

const { Text, Title, Paragraph } = Typography;

const DEFAULT_PRIVATE_API_BASE = 'https://hosting-store-api.phuchungvang.com/api/private-storage';

function getPrivateStorageApiBase() {
  if (typeof window !== 'undefined' && window.__LAK_PRIVATE_STORAGE_API_BASE__) {
    return String(window.__LAK_PRIVATE_STORAGE_API_BASE__).replace(/\/$/, '');
  }
  if (import.meta?.env?.VITE_PRIVATE_STORAGE_API_BASE) {
    return String(import.meta.env.VITE_PRIVATE_STORAGE_API_BASE).replace(/\/$/, '');
  }
  return DEFAULT_PRIVATE_API_BASE;
}

function detectSharedPrivateMaterialKind(material) {
  const mime = String(material?.mimeType || '').toLowerCase();
  const type = String(material?.type || material?.category || '').toUpperCase();
  const name = String(material?.fileName || material?.title || '').toLowerCase();
  if (mime.includes('pdf') || name.endsWith('.pdf') || type === 'PDF') return 'PDF';
  if (mime.startsWith('image/') || /\.(jpg|jpeg|png|webp|gif)$/.test(name) || type === 'IMAGE') return 'IMAGE';
  if (mime.startsWith('audio/') || /\.(mp3|wav)$/.test(name) || type === 'AUDIO') return 'AUDIO';
  if (mime.startsWith('video/') || name.endsWith('.mp4') || type === 'VIDEO') return 'VIDEO';
  return 'OFFICE';
}

async function createPrivatePlaybackUrl(materialId, { download = false } = {}) {
  const current = auth?.currentUser;
  if (!current || typeof current.getIdToken !== 'function') {
    throw new Error(
      'Phiên đăng nhập chưa sẵn sàng. Vui lòng đăng nhập lại bằng tài khoản được cấp để xem tài liệu nội bộ.'
    );
  }
  const token = await current.getIdToken();
  const apiBase = getPrivateStorageApiBase();
  const res = await fetch(`${apiBase}/files/${encodeURIComponent(materialId)}/playback-ticket`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({}),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false || !json?.data?.ticket) {
    throw new Error(json.error || `Không thể truy cập tài liệu nội bộ (HTTP ${res.status}).`);
  }
  const qs = new URLSearchParams({ ticket: json.data.ticket });
  if (download) qs.set('download', '1');
  return {
    url: `${apiBase}/files/${encodeURIComponent(materialId)}/content?${qs.toString()}`,
    meta: json.data.material || null,
  };
}

async function downloadPrivateMaterialBlob(material) {
  const targetId = material?.materialId || material?.id;
  if (!targetId) throw new Error('Không tìm thấy mã tài liệu để tải xuống.');
  const current = auth?.currentUser;
  if (!current || typeof current.getIdToken !== 'function') {
    throw new Error('Phiên đăng nhập chưa sẵn sàng để tải tài liệu nội bộ.');
  }
  const token = await current.getIdToken();
  const apiBase = getPrivateStorageApiBase();
  const res = await fetch(`${apiBase}/files/${encodeURIComponent(targetId)}/content?download=1`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new Error(`Không thể tải xuống tài liệu (HTTP ${res.status}).`);
  }
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = material.fileName || material.title || 'material';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  } finally {
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  }
}

export const PrivateMaterialPreviewModal = ({ open, material, onClose }) => {
  const { isEnglish } = useLanguage();
  const [state, setState] = useState({ id: null, loading: false, error: '', url: '', meta: null });

  const activeId = open && (material?.materialId || material?.id) ? (material.materialId || material.id) : null;
  const effectiveMaterial = state.id === activeId && state.meta ? { ...material, ...state.meta } : material;
  const kind = detectSharedPrivateMaterialKind(effectiveMaterial);
  const sizeBytes = Number(effectiveMaterial?.size || 0);
  const pdfTooBigForInline = kind === 'PDF' && sizeBytes > 25 * 1024 * 1024;

  useEffect(() => {
    let cancelled = false;
    if (!activeId) return () => {};

    Promise.resolve()
      .then(() => {
        if (!cancelled) setState({ id: activeId, loading: true, error: '', url: '', meta: null });
        return createPrivatePlaybackUrl(activeId, { download: false });
      })
      .then(({ url, meta }) => {
        if (!cancelled) setState({ id: activeId, loading: false, error: '', url, meta });
      })
      .catch((err) => {
        if (!cancelled) {
          setState({
            id: activeId,
            loading: false,
            error: err?.message || 'Không thể mở tài liệu nội bộ.',
            url: '',
            meta: null,
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeId]);

  const loading = Boolean(activeId && (state.id !== activeId || state.loading));
  const error = state.id === activeId ? state.error : '';
  const playbackUrl = state.id === activeId ? state.url : '';

  const handleDownload = async () => {
    try {
      await downloadPrivateMaterialBlob(effectiveMaterial);
    } catch (err) {
      setState((prev) => ({ ...prev, error: err?.message || 'Tải xuống thất bại.' }));
    }
  };

  return (
    <Modal
      open={Boolean(open && material)}
      onCancel={onClose}
      width={kind === 'VIDEO' || kind === 'PDF' ? 'min(920px, 96vw)' : 'min(680px, 95vw)'}
      destroyOnHidden
      title={
        <Space wrap>
          {kind === 'PDF' && <FilePdfOutlined style={{ color: '#ef4444' }} />}
          {kind === 'IMAGE' && <FileImageOutlined style={{ color: '#10b981' }} />}
          {kind === 'AUDIO' && <CustomerServiceOutlined style={{ color: '#f97316' }} />}
          {kind === 'VIDEO' && <VideoCameraOutlined style={{ color: '#8b5cf6' }} />}
          {kind === 'OFFICE' && <FileTextOutlined style={{ color: '#3b82f6' }} />}
          <span>{effectiveMaterial?.title || effectiveMaterial?.fileName || 'Reference Material'}</span>
          <Tag color="geekblue" icon={<LockOutlined />}>
            {isEnglish ? 'Internal Staff Access Only' : 'Tài Liệu Nội Bộ'}
          </Tag>
        </Space>
      }
      footer={[
        <Button key="download" type="primary" icon={<CloudDownloadOutlined />} onClick={handleDownload}>
          {isEnglish ? 'Download File' : 'Tải Tài Liệu Xuống'}
        </Button>,
        <Button key="close" onClick={onClose}>
          {isEnglish ? 'Close' : 'Đóng'}
        </Button>,
      ]}
    >
      {loading && (
        <div style={{ textAlign: 'center', padding: 48 }}>
          <Spin size="large" />
          <div style={{ marginTop: 12 }}>
            <Text type="secondary">
              {isEnglish ? 'Loading internal reference material...' : 'Đang chuẩn bị nội dung tài liệu nội bộ...'}
            </Text>
          </div>
        </div>
      )}

      {!loading && error && <Alert type="error" showIcon message={error} />}

      {!loading && !error && effectiveMaterial && (
        <>
          {kind === 'PDF' && !pdfTooBigForInline && playbackUrl && (
            <iframe
              src={playbackUrl}
              title={effectiveMaterial.title || 'Private PDF'}
              style={{ width: '100%', height: 560, border: '1px solid #e2e8f0', borderRadius: 8 }}
            />
          )}

          {kind === 'PDF' && pdfTooBigForInline && (
            <Alert
              type="info"
              showIcon
              message={isEnglish ? 'Large PDF (>25MB)' : 'Tệp PDF dung lượng lớn (>25MB)'}
              description={
                isEnglish
                  ? 'Please click "Download File" below to view the full document on your device.'
                  : 'Tài liệu vượt kích thước xem nhanh trực tiếp. Vui lòng bấm "Tải Tài Liệu Xuống" để xem đầy đủ.'
              }
            />
          )}

          {kind === 'IMAGE' && playbackUrl && (
            <div style={{ textAlign: 'center', background: '#0f172a', padding: 16, borderRadius: 10 }}>
              <img
                src={playbackUrl}
                alt={effectiveMaterial.title || 'Internal Image'}
                style={{ maxWidth: '100%', maxHeight: 520, objectFit: 'contain', borderRadius: 6 }}
              />
            </div>
          )}

          {kind === 'AUDIO' && playbackUrl && (
            <Card style={{ background: '#fff7ed', borderColor: '#fed7aa', textAlign: 'center' }}>
              <CustomerServiceOutlined style={{ fontSize: 38, color: '#ea580c', marginBottom: 12 }} />
              <Title level={5} style={{ marginTop: 0 }}>{effectiveMaterial.fileName || effectiveMaterial.title}</Title>
              <audio controls src={playbackUrl} style={{ width: '100%' }} />
            </Card>
          )}

          {kind === 'VIDEO' && playbackUrl && (
            <div style={{ background: '#000', borderRadius: 10, overflow: 'hidden' }}>
              <video controls playsInline src={playbackUrl} style={{ width: '100%', maxHeight: 520, display: 'block' }} />
            </div>
          )}

          {kind === 'OFFICE' && (
            <Card style={{ background: '#f8fafc', borderColor: '#cbd5e1', textAlign: 'center' }}>
              <LockOutlined style={{ fontSize: 36, color: '#2563eb', marginBottom: 12 }} />
              <Title level={5} style={{ marginTop: 0 }}>{effectiveMaterial.fileName || effectiveMaterial.title}</Title>
              <Paragraph type="secondary" style={{ maxWidth: 520, margin: '0 auto 12px' }}>
                {isEnglish
                  ? 'Office documents (Word, PowerPoint, Excel) in the internal library are protected from public sharing. Click "Download File" below to open on your computer.'
                  : 'Tài liệu Word, PowerPoint hoặc Excel trong kho nội bộ được bảo mật hạn chế chia sẻ công khai. Vui lòng bấm "Tải Tài Liệu Xuống" để mở trên máy.'}
              </Paragraph>
              <Tag color="blue">{effectiveMaterial.category || effectiveMaterial.type || 'Document'}</Tag>
            </Card>
          )}
        </>
      )}
    </Modal>
  );
};

export default PrivateMaterialPreviewModal;
