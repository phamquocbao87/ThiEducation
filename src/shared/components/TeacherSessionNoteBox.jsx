import React, { useEffect, useState } from 'react';
import { Button, Input, Space, Tag, Typography, message } from 'antd';
import { BellOutlined, EditOutlined, NotificationOutlined } from '@ant-design/icons';
import { TeacherSessionNoteService } from '../services/TeacherSessionNoteService.js';

const { Text } = Typography;

export function TeacherSessionNoteBox({
  cls,
  sessionIndex,
  sessionDate = '',
  currentUser,
  userRole,
  noteRecord = null,
  onNoteSaved,
  isEnglish = false,
  isMobile = false,
}) {
  const effectiveRole = String(userRole || currentUser?.role || '').toLowerCase();
  const canRead = TeacherSessionNoteService.canReadNotes(effectiveRole);
  const canWrite = TeacherSessionNoteService.canWriteNotes(currentUser, cls);

  const [draft, setDraft] = useState(noteRecord?.noteText || '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(noteRecord?.noteText || '');
  }, [noteRecord?.noteText, sessionIndex, cls?.id]);

  if (!canRead) return null;

  const handleSave = async () => {
    const trimmed = String(draft || '').trim();
    if (trimmed.length < 2) {
      message.warning(
        isEnglish
          ? 'Please enter a session note before saving.'
          : 'Vui lòng nhập nội dung ghi chú trước khi lưu.'
      );
      return;
    }
    setSaving(true);
    try {
      const saved = await TeacherSessionNoteService.saveSessionNote({
        cls,
        sessionIndex,
        sessionDate,
        noteText: trimmed,
        actor: currentUser,
      });
      onNoteSaved?.(sessionIndex, saved);
      message.success(
        isEnglish
          ? 'Saved note and notified Admin & Academic Coordinator!'
          : 'Đã lưu ghi chú và gửi thông báo cho Admin & Giáo vụ!'
      );
    } catch (err) {
      message.error(err?.message || 'Error saving session note');
    } finally {
      setSaving(false);
    }
  };

  const formattedUpdatedTime = noteRecord?.updatedAt
    ? new Date(noteRecord.updatedAt).toLocaleString(isEnglish ? 'en-US' : 'vi-VN')
    : '';

  return (
    <div
      data-testid="teacher-session-note-box"
      style={{
        marginTop: 14,
        background: '#fffbeb',
        border: '1px solid #fde68a',
        borderRadius: 12,
        padding: isMobile ? '10px 12px' : '12px 14px',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 6,
          marginBottom: 8,
        }}
      >
        <Space wrap size={6}>
          <NotificationOutlined style={{ color: '#d97706' }} />
          <Text strong style={{ fontSize: 13, color: '#92400e' }}>
            {isEnglish
              ? `Teacher Session Handover Note (Session ${sessionIndex})`
              : `Ghi Chú Bàn Giao Buổi Dạy Cho Giáo Vụ & Admin (Buổi ${sessionIndex})`}
          </Text>
          <Tag color="gold" style={{ margin: 0, fontSize: 11 }}>
            {isEnglish ? 'Internal Staff Only' : 'Nội bộ GV • Giáo vụ • Admin'}
          </Tag>
        </Space>
        {noteRecord?.updatedByName && (
          <Text type="secondary" style={{ fontSize: 11 }}>
            {noteRecord.updatedByName} • {formattedUpdatedTime}
          </Text>
        )}
      </div>

      {canWrite ? (
        <div
          style={{
            display: 'flex',
            flexDirection: isMobile ? 'column' : 'row',
            gap: 8,
            alignItems: isMobile ? 'stretch' : 'flex-end',
          }}
        >
          <Input.TextArea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            autoSize={{ minRows: 2, maxRows: 4 }}
            data-testid="input-teacher-session-note"
            placeholder={
              isEnglish
                ? 'e.g., Taught up to Slide 18 of Lesson 2; please pay special attention to Minh on phonics...'
                : 'VD: Đang dạy đến Slide 18 của bài này; bé nào cần đặc biệt chú ý để báo Giáo vụ & Admin...'
            }
            style={{ flex: 1, borderRadius: 8, background: '#fff' }}
          />
          <Button
            type="primary"
            icon={noteRecord ? <EditOutlined /> : <BellOutlined />}
            loading={saving}
            onClick={handleSave}
            data-testid="btn-save-teacher-session-note"
            style={{
              background: '#d97706',
              borderColor: '#d97706',
              borderRadius: 8,
              minHeight: isMobile ? 40 : 36,
              fontWeight: 600,
              whiteSpace: 'nowrap',
            }}
          >
            {isEnglish ? 'Save & Notify Admin/Academic' : 'Lưu & Báo Giáo Vụ / Admin'}
          </Button>
        </div>
      ) : noteRecord?.noteText ? (
        <div
          style={{
            background: '#fff',
            border: '1px solid #fef3c7',
            borderRadius: 8,
            padding: '8px 12px',
            fontSize: 13,
            color: '#334155',
            whiteSpace: 'pre-wrap',
          }}
          data-testid="readonly-teacher-session-note"
        >
          {noteRecord.noteText}
        </div>
      ) : (
        <Text type="secondary" style={{ fontSize: 12 }} data-testid="empty-teacher-session-note">
          {isEnglish
            ? 'No teacher handover note recorded for this session yet.'
            : 'Chưa có ghi chú tiến độ / học viên cần lưu ý từ Giáo viên cho buổi này.'}
        </Text>
      )}
    </div>
  );
}

export default TeacherSessionNoteBox;
