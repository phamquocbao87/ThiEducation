import React, { useEffect, useState } from 'react';
import { Alert, Button, Card, Col, Input, Modal, Radio, Row, Select, Space, Tag, Typography } from 'antd';
import { CheckCircleOutlined, ExportOutlined, RocketOutlined } from '@ant-design/icons';
import { isHubLinkedExercise, isManualNoteExercise, QUESTION_TYPES } from '../models/exercise.model';
import { VoiceRecorder } from './VoiceRecorder';
import { useAuth } from '../../../core/context/AuthContext';
import { useLanguage } from '../../../core/context/LanguageContext';
import { StudentIxlAccountBanner } from '../../../shared/components/StudentIxlAccountBanner';

const { Text } = Typography;

const extractDriveId = (media) => {
  if (media?.id && !media.id.startsWith('http') && media.id.length >= 20) return media.id;
  const target = media?.driveUrl || media?.url || '';
  const matchD = target.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (matchD && matchD[1]) return matchD[1];
  const matchId = target.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (matchId && matchId[1]) return matchId[1];
  return null;
};

const extractYouTubeId = (url = '') => {
  if (!url || typeof url !== 'string') return null;
  const match = url.match(/(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/|youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/);
  return match ? match[1] : null;
};

const renderQuestionMedia = (media, isEnglish) => {
  if (!media) return null;
  const mime = String(media.mimeType || '').toLowerCase();
  const rawUrl = media.url || '';
  const driveId = extractDriveId(media);
  const ytId = extractYouTubeId(rawUrl);
  const isImage = mime.startsWith('image/') || /\.(png|jpe?g|webp|gif|svg)$/i.test(rawUrl);
  const isAudio = mime.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|aac)$/i.test(rawUrl) || Boolean(media.name?.match(/\.(mp3|wav|ogg|m4a|aac)$/i));
  const isVideo = mime.startsWith('video/') || ytId || /\.(mp4|webm|mov|mkv)$/i.test(rawUrl) || Boolean(media.name?.match(/\.(mp4|webm|mov|mkv)$/i));

  // 1. Hình ảnh
  if (isImage) {
    const imgSrc = driveId
      ? `https://lh3.googleusercontent.com/d/${driveId}=s800`
      : rawUrl;
    return (
      <div key={media.url || media.id} style={{ marginBottom: 14 }}>
        <img
          src={imgSrc}
          alt={media.name || 'Question visual'}
          style={{
            maxWidth: '100%',
            maxHeight: 320,
            objectFit: 'contain',
            display: 'block',
            borderRadius: 8,
            border: '1px solid #e2e8f0',
          }}
        />
      </div>
    );
  }

  // 2. Audio Luyện Nghe
  if (isAudio) {
    if (driveId) {
      const driveView = media.driveUrl || `https://drive.google.com/file/d/${driveId}/view`;
      return (
        <div
          key={media.url || media.id}
          style={{
            marginBottom: 14,
            borderRadius: 10,
            overflow: 'hidden',
            border: '1px solid #fed7aa',
            backgroundColor: '#fffbeb',
          }}
        >
          <div
            style={{
              padding: '8px 12px',
              backgroundColor: '#fef3c7',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              borderBottom: '1px solid #fde68a',
            }}
          >
            <Text strong style={{ fontSize: 13, color: '#92400e' }}>
              🎧 {media.name || (isEnglish ? 'Listening Track' : 'File Âm Thanh Luyện Nghe')}
            </Text>
            <a
              href={driveView}
              target="_blank"
              rel="noreferrer"
              style={{ fontSize: 12, color: '#b45309', fontWeight: 600 }}
            >
              {isEnglish ? 'Open on Drive ↗' : 'Mở trên Google Drive ↗'}
            </a>
          </div>
          <iframe
            src={`https://drive.google.com/file/d/${driveId}/preview`}
            title={media.name || 'Audio Listening'}
            style={{
              width: '100%',
              height: 120,
              border: 'none',
              display: 'block',
              backgroundColor: '#ffffff',
            }}
            allow="autoplay"
          />
        </div>
      );
    }

    return (
      <div
        key={media.url || media.id}
        style={{
          marginBottom: 14,
          padding: '8px 12px',
          borderRadius: 8,
          backgroundColor: '#f8fafc',
          border: '1px solid #e2e8f0',
        }}
      >
        <Text strong style={{ fontSize: 13, color: '#1e293b', display: 'block', marginBottom: 6 }}>
          🎧 {media.name || (isEnglish ? 'Listening Track' : 'File Âm Thanh Luyện Nghe')}
        </Text>
        <audio controls src={rawUrl} style={{ width: '100%', height: 40 }} />
      </div>
    );
  }

  // 3. Video Bài Học
  if (isVideo) {
    if (ytId) {
      return (
        <div
          key={media.url || media.id}
          style={{
            position: 'relative',
            width: '100%',
            paddingBottom: '56.25%',
            height: 0,
            marginBottom: 14,
            borderRadius: 10,
            overflow: 'hidden',
            boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
          }}
        >
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${ytId}?rel=0`}
            title={media.name || 'Lesson Video'}
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: '100%',
              height: '100%',
              border: 'none',
            }}
            allow="autoplay; fullscreen"
          />
        </div>
      );
    }

    if (driveId) {
      const driveView = media.driveUrl || `https://drive.google.com/file/d/${driveId}/view`;
      return (
        <div
          key={media.url || media.id}
          style={{
            marginBottom: 14,
            borderRadius: 10,
            overflow: 'hidden',
            border: '1px solid #e2e8f0',
            backgroundColor: '#0f172a',
          }}
        >
          <div
            style={{
              padding: '8px 12px',
              backgroundColor: '#1e293b',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <Text style={{ fontSize: 13, color: '#f1f5f9', fontWeight: 600 }}>
              🎬 {media.name || (isEnglish ? 'Lesson Video' : 'Video Bài Học')}
            </Text>
            <a
              href={driveView}
              target="_blank"
              rel="noreferrer"
              style={{ fontSize: 12, color: '#93c5fd', fontWeight: 600 }}
            >
              {isEnglish ? 'Open on Drive ↗' : 'Mở trên Google Drive ↗'}
            </a>
          </div>
          <iframe
            src={`https://drive.google.com/file/d/${driveId}/preview`}
            title={media.name || 'Lesson Video'}
            style={{
              width: '100%',
              height: 300,
              border: 'none',
              display: 'block',
            }}
            allow="autoplay; fullscreen"
          />
        </div>
      );
    }

    return (
      <div key={media.url || media.id} style={{ marginBottom: 14 }}>
        <video
          controls
          src={rawUrl}
          style={{
            width: '100%',
            maxHeight: 320,
            borderRadius: 8,
            backgroundColor: '#000',
            display: 'block',
          }}
        />
      </div>
    );
  }

  return null;
};

export const ExercisePlayerModal = ({
  assignment,
  exercise,
  open,
  submitting,
  onSubmit,
  onLaunchHub,
  onCancel,
}) => {
  const { currentUser } = useAuth();
  const { isEnglish, t } = useLanguage();
  const [answers, setAnswers] = useState({});
  const draftKey =
    assignment?.id && exercise?.id
      ? `lak_exercise_draft_${assignment.id}_${exercise.id}`
      : '';

  useEffect(() => {
    if (open) {
      try {
        setAnswers(JSON.parse(localStorage.getItem(draftKey) || '{}'));
      } catch {
        setAnswers({});
      }
    }
  }, [open, assignment?.id, draftKey]);

  useEffect(() => {
    if (open && draftKey) localStorage.setItem(draftKey, JSON.stringify(answers));
  }, [answers, open, draftKey]);

  if (!exercise) return null;

  const update = (id, value) => setAnswers((prev) => ({ ...prev, [id]: value }));

  const submit = async () => {
    if (await onSubmit(answers)) {
      if (draftKey) localStorage.removeItem(draftKey);
    }
  };

  const isPreview = Boolean(assignment?.id?.startsWith('preview_'));
  const isHubLinked =
    isHubLinkedExercise(exercise) || Boolean(assignment?.hubRef?.lakSkillId);
  const isManual = !isHubLinked && isManualNoteExercise(exercise);
  const hasQuestions = Array.isArray(exercise.questions) && exercise.questions.length > 0;
  const isEmptyInteractive = !isManual && !isHubLinked && !hasQuestions;
  const manualInstructionText = String(exercise.manualContent || exercise.description || '').trim();
  const externalUrl = String(exercise.externalUrl || '').trim();
  const mentionsIxl = Boolean(
    externalUrl.toLowerCase().includes('ixl') ||
      /\bixl\b/i.test(`${exercise.title || ''} ${manualInstructionText} ${assignment?.notes || ''}`)
  );

  return (
    <Modal
      open={open}
      onCancel={onCancel}
      width={820}
      destroyOnClose
      title={exercise.title}
      footer={
        <Space>
          <Button onClick={onCancel}>
            {isHubLinked
              ? isEnglish
                ? 'Close'
                : 'Đóng'
              : t('exercises.saveLater', isEnglish ? 'Save & Exit' : 'Làm Sau')}
          </Button>
          {isHubLinked ? (
            <Button
              type="primary"
              icon={<RocketOutlined />}
              onClick={onLaunchHub}
              data-testid="btn-fallback-launch-hub"
              style={{ backgroundColor: '#0284c7', borderColor: '#0284c7', fontWeight: 600 }}
            >
              {isEnglish ? 'Open on LAK Practice Hub' : 'Mở Bài Tập Trên LAK Hub'}
            </Button>
          ) : (
            <Button
              type="primary"
              icon={isManual ? <CheckCircleOutlined /> : undefined}
              loading={submitting}
              disabled={isEmptyInteractive && !isPreview}
              onClick={submit}
              data-testid="btn-submit-exercise-player"
            >
              {isManual
                ? isEnglish
                  ? 'Mark Completed & Submit'
                  : 'Xác Nhận Đã Làm & Nộp Bài'
                : t('exercises.submit', isEnglish ? 'Submit' : 'Nộp Bài')}
            </Button>
          )}
        </Space>
      }
    >
      {isPreview && (
        <Alert
          type="info"
          showIcon
          message={t('exercises.previewBanner', isEnglish ? 'Preview Mode (No record will be saved)' : 'Chế Độ Xem Thử (Không lưu kết quả bài làm)')}
          style={{ marginBottom: 12, borderRadius: 8 }}
        />
      )}

      {isHubLinked ? (
        <Alert
          type="info"
          showIcon
          message={
            isEnglish
              ? 'Interactive LAK Practice Hub Exercise'
              : 'Bài Tập Tương Tác Trên Thư Viện LAK Hub'
          }
          description={
            isEnglish
              ? 'This skill has interactive questions and instant grading on LAK Practice Hub. Click "Open on LAK Practice Hub" below to begin.'
              : 'Bài tập này gồm hệ thống câu hỏi tương tác và chấm điểm tự động trên LAK Hub. Vui lòng bấm "Mở Bài Tập Trên LAK Hub" bên dưới để bắt đầu làm bài.'
          }
          style={{ borderRadius: 10 }}
        />
      ) : isManual ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div
            data-testid="manual-exercise-note-card"
            style={{
              padding: '16px 18px',
              borderRadius: 12,
              backgroundColor: '#faf5ff',
              border: '1.5px solid #d8b4fe',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
              <Text strong style={{ color: '#581c87', fontSize: 14 }}>
                📋 {isEnglish ? 'Homework Instructions & Notes:' : 'Hướng Dẫn & Ghi Chú Bài Tập:'}
              </Text>
              <Tag color="purple" style={{ margin: 0, borderRadius: 6, fontWeight: 600 }}>
                {isEnglish ? 'Self-Practice Task' : 'Bài Tập Tự Luyện'}
              </Tag>
            </div>

            <div
              style={{
                fontSize: 14,
                color: '#1e293b',
                lineHeight: 1.65,
                whiteSpace: 'pre-line',
                backgroundColor: '#ffffff',
                padding: '12px 14px',
                borderRadius: 8,
                border: '1px solid #ede9fe',
              }}
            >
              {manualInstructionText ||
                assignment?.notes ||
                (isEnglish
                  ? 'Please complete the assigned practice task and click Submit below when finished.'
                  : 'Vui lòng hoàn thành bài tập theo dặn dò của giáo viên và bấm Xác nhận nộp bài bên dưới.')}
            </div>

            {assignment?.notes && assignment.notes !== manualInstructionText && (
              <div style={{ marginTop: 10, fontSize: 13, color: '#6d28d9', fontStyle: 'italic' }}>
                💬 {isEnglish ? 'Teacher note:' : 'Lời dặn thêm:'} "{assignment.notes}"
              </div>
            )}

            {externalUrl && !externalUrl.toLowerCase().includes('ixl') && (
              <div style={{ marginTop: 12 }}>
                <Button
                  type="primary"
                  icon={<ExportOutlined />}
                  href={externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ borderRadius: 8, fontWeight: 600, backgroundColor: '#7c3aed', borderColor: '#7c3aed' }}
                >
                  {isEnglish ? 'Open Practice Link' : 'Mở Trang Làm Bài'}
                </Button>
              </div>
            )}
          </div>

          {currentUser?.role === 'student' && mentionsIxl && (
            <StudentIxlAccountBanner studentUser={currentUser} compact />
          )}

          <div>
            <Text strong style={{ display: 'block', fontSize: 13, color: '#334155', marginBottom: 6 }}>
              ✍️ {isEnglish ? 'Student Completion Note (Optional):' : 'Ghi Chú Của Học Sinh Khi Nộp Bài (Tùy Chọn):'}
            </Text>
            <Input.TextArea
              data-testid="input-manual-completion-note"
              value={answers.__manualCompletionNote || ''}
              onChange={(e) => update('__manualCompletionNote', e.target.value)}
              placeholder={
                isEnglish
                  ? 'e.g. Completed on IXL (SmartScore 95) / Finished Practice Book pp. 12–14...'
                  : 'VD: Con đã làm xong trên IXL (SmartScore 95) / Đã hoàn thành sách bài tập...'
              }
              autoSize={{ minRows: 2, maxRows: 5 }}
              style={{ borderRadius: 8 }}
            />
          </div>
        </div>
      ) : (
        <>
          {exercise.description && (
            <Text type="secondary" style={{ display: 'block', marginBottom: 12, whiteSpace: 'pre-line' }}>
              {exercise.description}
            </Text>
          )}
          {isEmptyInteractive && (
            <Alert
              type="warning"
              showIcon
              message={
                isEnglish
                  ? 'This interactive exercise has no questions yet and cannot be submitted.'
                  : 'Đề bài tương tác này chưa có câu hỏi nào nên chưa thể nộp bài.'
              }
              style={{ marginBottom: 12, borderRadius: 8 }}
            />
          )}
          {currentUser?.role === 'student' && mentionsIxl && (
            <StudentIxlAccountBanner studentUser={currentUser} compact style={{ marginBottom: 12 }} />
          )}
        </>
      )}

      {(exercise.questions || []).map((question, index) => {
        const isAudioImage = question.type === QUESTION_TYPES.AUDIO_IMAGE;
        const images = (question.media || []).filter((m) => {
          const mime = String(m.mimeType || '').toLowerCase();
          const url = m.url || '';
          return mime.startsWith('image/') || /\.(png|jpe?g|webp|gif|svg)$/i.test(url);
        });
        const audios = (question.media || []).filter((m) => {
          const mime = String(m.mimeType || '').toLowerCase();
          const url = m.url || '';
          return mime.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|aac)$/i.test(url) || Boolean(m.name?.match(/\.(mp3|wav|ogg|m4a|aac)$/i));
        });
        const others = (question.media || []).filter((m) => !images.includes(m) && !audios.includes(m));
        const hasBothImageAndAudio = images.length > 0 && audios.length > 0;

        return (
          <Card
            key={question.id}
            size="small"
            style={{ marginTop: 14, borderRadius: 10 }}
            title={
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                <span>
                  {index + 1}. {question.prompt} ({question.points} {isEnglish ? 'pts' : 'điểm'})
                </span>
                {isAudioImage && (
                  <Tag color="purple" style={{ borderRadius: 6, fontWeight: 600 }}>
                    🎧 {isEnglish ? 'Look & Listen' : 'Nhìn Tranh & Nghe Audio'}
                  </Tag>
                )}
              </div>
            }
          >
            {/* Nếu có cả Hình ảnh và Âm thanh: Bố cục Audio-Visual chuyên dụng */}
            {hasBothImageAndAudio ? (
              <div
                style={{
                  marginBottom: 16,
                  padding: '12px 14px',
                  borderRadius: 12,
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                }}
              >
                <Row gutter={[16, 16]} align="middle">
                  <Col xs={24} md={12}>
                    {images.map((img) => renderQuestionMedia(img, isEnglish))}
                  </Col>
                  <Col xs={24} md={12}>
                    <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                      <Text strong style={{ color: '#4338ca', fontSize: 13, marginBottom: 8, display: 'block' }}>
                        🎧 {isEnglish ? 'Listen carefully to the audio track:' : 'Lắng nghe kỹ đoạn âm thanh:'}
                      </Text>
                      {audios.map((aud) => renderQuestionMedia(aud, isEnglish))}
                    </div>
                  </Col>
                </Row>
                {others.map((oth) => renderQuestionMedia(oth, isEnglish))}
              </div>
            ) : (
              (question.media || []).map((media) => renderQuestionMedia(media, isEnglish))
            )}

            {[QUESTION_TYPES.MULTIPLE_CHOICE, QUESTION_TYPES.AUDIO_IMAGE].includes(question.type) && (
              <Radio.Group
                value={answers[question.id]}
                onChange={(e) => update(question.id, e.target.value)}
                style={{ width: '100%', marginTop: 8 }}
              >
                <Space direction="vertical" style={{ width: '100%' }}>
                  {question.options?.map((option, optionIndex) => (
                    <Radio key={optionIndex} value={String(optionIndex)}>
                      <span style={{ fontSize: 14 }}>{option}</span>
                    </Radio>
                  ))}
                </Space>
              </Radio.Group>
            )}

          {[QUESTION_TYPES.FILL_BLANK, QUESTION_TYPES.SHORT_ANSWER, QUESTION_TYPES.WORD_ORDER].includes(
            question.type
          ) && (
            <Input
              value={answers[question.id] || ''}
              onChange={(e) => update(question.id, e.target.value)}
              placeholder={
                question.type === QUESTION_TYPES.WORD_ORDER
                  ? t('exercises.typeOrderedSentence', isEnglish ? 'Type the ordered sentence...' : 'Nhập câu đã sắp xếp đúng...')
                  : t('exercises.yourAnswer', isEnglish ? 'Your answer...' : 'Câu trả lời của em...')
              }
              style={{ height: 40 }}
            />
          )}

          {question.type === QUESTION_TYPES.MATCHING && (
            <Space direction="vertical" style={{ width: '100%' }}>
              {(question.pairs || []).map((pair) => (
                <Space key={pair.left} style={{ width: '100%' }}>
                  <Text style={{ minWidth: 130 }}>{pair.left}</Text>
                  <Select
                    value={answers[question.id]?.[pair.left]}
                    onChange={(value) =>
                      update(question.id, {
                        ...(answers[question.id] || {}),
                        [pair.left]: value,
                      })
                    }
                    options={(question.pairs || []).map((item) => ({
                      value: item.right,
                      label: item.right,
                    }))}
                    style={{ minWidth: 220, height: 40 }}
                  />
                </Space>
              ))}
            </Space>
          )}

          {question.type === QUESTION_TYPES.WRITING && (
            <Input.TextArea
              value={answers[question.id] || ''}
              onChange={(e) => update(question.id, e.target.value)}
              placeholder={t('exercises.writeYourAnswer', isEnglish ? 'Write your answer...' : 'Viết câu trả lời của em...')}
              autoSize={{ minRows: 5, maxRows: 10 }}
            />
          )}

          {question.type === QUESTION_TYPES.SPEAKING && (
            <VoiceRecorder
              exerciseId={`${assignment.id}/${question.id}`}
              answer={answers[question.id]}
              onChange={(value) => update(question.id, value)}
            />
          )}
        </Card>
      );
    })}
    </Modal>
  );
};
export default ExercisePlayerModal;
