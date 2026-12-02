import React, { useEffect, useState } from 'react';
import { Button, Form, Input, Modal, Segmented, Select, Space, Tag, Typography } from 'antd';
import { FileTextOutlined, LinkOutlined, PlusOutlined, UnorderedListOutlined } from '@ant-design/icons';
import {
  createQuestion,
  EXERCISE_MODES,
  EXERCISE_STATUS,
  isManualNoteExercise,
  QUESTION_TYPES,
} from '../models/exercise.model';
import { QuestionEditor } from './QuestionEditor';
import { useLanguage } from '../../../core/context/LanguageContext';

const { Text } = Typography;

export const ExerciseBuilderModal = ({ open, initialItem, saving, onSave, onCancel }) => {
  const { isEnglish, t } = useLanguage();
  const [form] = Form.useForm();
  const [exerciseMode, setExerciseMode] = useState(EXERCISE_MODES.INTERACTIVE);
  const [questions, setQuestions] = useState([]);
  const [draftId, setDraftId] = useState('');

  useEffect(() => {
    if (open) {
      const isEditing = Boolean(initialItem?.id);
      const id = initialItem?.id || `ex_${Date.now()}`;
      const detectedMode = isEditing
        ? isManualNoteExercise(initialItem)
          ? EXERCISE_MODES.MANUAL_NOTE
          : EXERCISE_MODES.INTERACTIVE
        : initialItem?.exerciseMode || EXERCISE_MODES.INTERACTIVE;

      setDraftId(id);
      setExerciseMode(detectedMode);
      form.setFieldsValue(
        isEditing
          ? {
              ...initialItem,
              description: initialItem.manualContent || initialItem.description || '',
              externalUrl: initialItem.externalUrl || '',
            }
          : {
              id,
              title: '',
              status: initialItem?.status || EXERCISE_STATUS.DRAFT,
              attemptsAllowed: 1,
              description: '',
              externalUrl: '',
            }
      );
      setQuestions(
        Array.isArray(initialItem?.questions) && initialItem.questions.length > 0
          ? initialItem.questions
          : [createQuestion(QUESTION_TYPES.MULTIPLE_CHOICE)]
      );
    }
  }, [open, initialItem, form]);

  const handleInsertManualSnippet = (snippetText) => {
    const current = String(form.getFieldValue('description') || '');
    const next = current.trim() ? `${current.replace(/\s+$/, '')}\n${snippetText}` : snippetText;
    form.setFieldsValue({ description: next });
  };

  const save = async () => {
    const values = await form.validateFields();
    const isManual = exerciseMode === EXERCISE_MODES.MANUAL_NOTE;
    onSave({
      ...initialItem,
      ...values,
      id: initialItem?.id || draftId,
      exerciseMode: isManual ? EXERCISE_MODES.MANUAL_NOTE : EXERCISE_MODES.INTERACTIVE,
      manualContent: isManual ? String(values.description || '').trim() : '',
      externalUrl: isManual ? String(values.externalUrl || '').trim() : (values.externalUrl || ''),
      questions: isManual ? [] : questions,
    });
  };

  const isManualMode = exerciseMode === EXERCISE_MODES.MANUAL_NOTE;

  return (
    <Modal
      open={open}
      onCancel={onCancel}
      width={920}
      title={
        initialItem?.id
          ? t('exercises.editExercise', isEnglish ? 'Edit Exercise' : 'Chỉnh Sửa Bài Tập')
          : t('exercises.createExercise', isEnglish ? 'Create Exercise' : 'Tạo Bài Tập')
      }
      footer={
        <Space>
          <Button onClick={onCancel}>{t('exercises.cancel', isEnglish ? 'Cancel' : 'Hủy Bỏ')}</Button>
          <Button type="primary" loading={saving} onClick={save} data-testid="btn-save-exercise">
            {t('exercises.saveExercise', isEnglish ? 'Save Exercise' : 'Lưu Bài Tập')}
          </Button>
        </Space>
      }
      destroyOnClose
    >
      {/* Bộ chọn chế độ tạo bài tập: Trắc nghiệm tương tác vs Nhập tay ghi chú bài tập (Mục 13 Thẻ 3) */}
      <div
        style={{
          marginBottom: 16,
          padding: '10px 12px',
          backgroundColor: '#f8fafc',
          borderRadius: 10,
          border: '1px solid #e2e8f0',
        }}
      >
        <Text strong style={{ display: 'block', fontSize: 12, color: '#475569', marginBottom: 6 }}>
          {isEnglish ? 'Exercise Format:' : 'Hình Thức Giao Bài Tập:'}
        </Text>
        <Segmented
          block
          data-testid="segmented-exercise-mode"
          value={exerciseMode}
          onChange={(val) => {
            setExerciseMode(val);
            if (val === EXERCISE_MODES.MANUAL_NOTE && !initialItem?.id) {
              form.setFieldsValue({ status: EXERCISE_STATUS.PUBLISHED });
            }
          }}
          options={[
            {
              value: EXERCISE_MODES.INTERACTIVE,
              label: (
                <span style={{ fontWeight: 600 }} data-testid="mode-interactive-questions">
                  <UnorderedListOutlined style={{ marginRight: 6, color: '#4f46e5' }} />
                  {isEnglish ? 'Interactive Questions' : 'Câu Hỏi Tương Tác'}
                </span>
              ),
            },
            {
              value: EXERCISE_MODES.MANUAL_NOTE,
              label: (
                <span style={{ fontWeight: 600 }} data-testid="mode-manual-note">
                  <FileTextOutlined style={{ marginRight: 6, color: '#7c3aed' }} />
                  {isEnglish ? 'Manual Homework Note (Like Lesson Plan)' : 'Nhập Tay Ghi Chú Bài Tập (Giống Giáo Án)'}
                </span>
              ),
            },
          ]}
        />
      </div>

      <Form form={form} layout="vertical">
        <Form.Item
          name="title"
          label={t('exercises.exerciseTitle', isEnglish ? 'Exercise Title' : 'Tên Bài Tập')}
          rules={[{ required: true, message: isEnglish ? 'Please enter exercise title' : 'Vui lòng nhập tên bài tập' }]}
        >
          <Input
            data-testid="input-exercise-title"
            placeholder={
              isManualMode
                ? isEnglish
                  ? 'e.g. IXL Skill: Sort short and long vowel words / Practice Book pp. 12–15'
                  : 'VD: IXL Skill: Sort short and long vowel words / Sách bài tập trang 12–15'
                : t('exercises.exerciseTitlePlaceholder', isEnglish ? 'Enter exercise title...' : 'Nhập tên bài tập...')
            }
            style={{ height: 40 }}
          />
        </Form.Item>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
          <Form.Item
            name="status"
            label={t('exercises.status', isEnglish ? 'Status' : 'Trạng Thái')}
          >
            <Select
              data-testid="select-exercise-status"
              options={[
                { value: 'DRAFT', label: t('exercises.statusDraft', isEnglish ? 'Draft' : 'Bản Nháp') },
                { value: 'PUBLISHED', label: t('exercises.statusPublished', isEnglish ? 'Published' : 'Đã Xuất Bản') },
              ]}
              style={{ height: 40 }}
            />
          </Form.Item>

          <Form.Item
            name="dueAt"
            label={t('exercises.dueAt', isEnglish ? 'Due Date & Time' : 'Hạn Nộp')}
          >
            <Input type="datetime-local" style={{ height: 40 }} />
          </Form.Item>

          <Form.Item
            name="attemptsAllowed"
            label={t('exercises.attemptsAllowed', isEnglish ? 'Allowed Attempts' : 'Số Lần Làm')}
          >
            <Input type="number" min="1" style={{ height: 40 }} />
          </Form.Item>
        </div>

        {isManualMode ? (
          <div
            style={{
              padding: '14px 16px',
              borderRadius: 12,
              backgroundColor: '#faf5ff',
              border: '1.5px solid #d8b4fe',
              marginBottom: 8,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
              <Space size={6} wrap>
                <Text strong style={{ color: '#581c87', fontSize: 13 }}>
                  📋 {isEnglish ? 'Teacher Homework Instructions / Note:' : 'Nội Dung Dặn Dò & Ghi Chú Bài Tập Nhập Tay:'}
                </Text>
                <Tag color="purple" style={{ margin: 0, fontSize: 11, borderRadius: 4 }}>
                  {isEnglish ? 'No quiz items needed' : 'Không cần tạo câu hỏi'}
                </Tag>
              </Space>

              <Space size={4} wrap>
                <Text style={{ fontSize: 11, color: '#6b21a8' }}>
                  {isEnglish ? 'Quick insert:' : 'Chèn nhanh:'}
                </Text>
                <Tag
                  color="green"
                  style={{ cursor: 'pointer', margin: 0 }}
                  onClick={() => {
                    handleInsertManualSnippet('• 💻 IXL Practice: Check this skill assigned in your IXL account.');
                    if (!form.getFieldValue('externalUrl')) {
                      form.setFieldsValue({ externalUrl: 'https://www.ixl.com/signin' });
                    }
                  }}
                >
                  + IXL Skill
                </Tag>
                <Tag
                  color="geekblue"
                  style={{ cursor: 'pointer', margin: 0 }}
                  onClick={() => handleInsertManualSnippet('• 📖 Practice Book: Complete pages ')}
                >
                  + Practice Book
                </Tag>
                <Tag
                  color="purple"
                  style={{ cursor: 'pointer', margin: 0 }}
                  onClick={() => handleInsertManualSnippet('• 📚 Reading Companion: Read & answer pages ')}
                >
                  + Companion
                </Tag>
                <Tag
                  color="orange"
                  style={{ cursor: 'pointer', margin: 0 }}
                  onClick={() => handleInsertManualSnippet('• ✍️ Writing / Notebook: ')}
                >
                  + Writing Note
                </Tag>
              </Space>
            </div>

            <Form.Item
              name="description"
              rules={[
                {
                  required: true,
                  message: isEnglish
                    ? 'Please enter homework instructions or notes for students'
                    : 'Vui lòng nhập nội dung ghi chú bài tập cho học sinh',
                },
              ]}
              style={{ marginBottom: 12 }}
            >
              <Input.TextArea
                data-testid="textarea-manual-homework-note"
                placeholder={
                  isEnglish
                    ? '• 💻 Complete assigned skill on IXL (reach 80+ SmartScore)\n• 📖 Practice Book pp. 12, 14\n• ✍️ Write 3 sentences using this week’s vocabulary words'
                    : '• 💻 Làm kỹ năng đã giao trên tài khoản IXL (đạt 80+ SmartScore)\n• 📖 Làm Practice Book trang 12, 14\n• ✍️ Viết 3 câu sử dụng từ vựng mới vào vở'
                }
                autoSize={{ minRows: 4, maxRows: 10 }}
                style={{ borderRadius: 8 }}
              />
            </Form.Item>

            <Form.Item
              name="externalUrl"
              label={
                <Space size={6}>
                  <LinkOutlined style={{ color: '#16a34a' }} />
                  <span style={{ fontWeight: 600, fontSize: 13 }}>
                    {isEnglish ? 'External Practice Link (Optional — e.g. IXL, Raz-Kids, Google Docs)' : 'Đường Dẫn Làm Bài Bên Ngoài (Tùy Chọn — VD: IXL, Raz-Kids)'}
                  </span>
                </Space>
              }
              style={{ marginBottom: 0 }}
            >
              <Input
                data-testid="input-manual-external-url"
                placeholder="https://www.ixl.com/signin"
                style={{ height: 38, borderRadius: 8 }}
              />
            </Form.Item>
          </div>
        ) : (
          <Form.Item
            name="description"
            label={t('exercises.instructions', isEnglish ? 'Instructions' : 'Hướng Dẫn Làm Bài')}
          >
            <Input.TextArea
              placeholder={t('exercises.instructionsPlaceholder', isEnglish ? 'Enter instructions for learners...' : 'Nhập hướng dẫn làm bài cho học viên...')}
              autoSize={{ minRows: 2, maxRows: 4 }}
            />
          </Form.Item>
        )}
      </Form>

      {!isManualMode && (
        <>
          {questions.map((question, index) => (
            <QuestionEditor
              key={question.id}
              question={question}
              index={index}
              exerciseId={draftId}
              onChange={(next) =>
                setQuestions((list) => list.map((item) => (item.id === next.id ? next : item)))
              }
              onDelete={() => setQuestions((list) => list.filter((item) => item.id !== question.id))}
            />
          ))}

          <Button
            block
            icon={<PlusOutlined />}
            onClick={() => setQuestions((list) => [...list, createQuestion()])}
            style={{ marginTop: 8, height: 40, borderRadius: 8 }}
          >
            {t('exercises.addQuestion', isEnglish ? 'Add Question' : 'Thêm Câu Hỏi')}
          </Button>
        </>
      )}
    </Modal>
  );
};
export default ExerciseBuilderModal;
