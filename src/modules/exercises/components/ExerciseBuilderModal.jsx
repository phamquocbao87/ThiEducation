import React, { useEffect, useMemo, useState } from 'react';
import { Button, Col, Form, Input, Modal, Row, Segmented, Space, Tag, Typography, message } from 'antd';
import {
  FileTextOutlined,
  LinkOutlined,
  PlusOutlined,
  RocketOutlined,
  SendOutlined,
  UnorderedListOutlined,
} from '@ant-design/icons';
import {
  createQuestion,
  EXERCISE_MODES,
  EXERCISE_STATUS,
  isHubLinkedExercise,
  isManualNoteExercise,
  QUESTION_TYPES,
} from '../models/exercise.model';
import { formatGradeShortLabel } from '../models/hubCatalogSort.model';
import {
  buildBatchHubExercisesPayload,
  buildUniqueExerciseId,
  formatSaveActionLabel,
  resolveClassOptionsWithRoster,
  toggleHubSelection,
} from '../models/hubMultiSelect.model';
import { QuestionEditor } from './QuestionEditor';
import { HubCatalogPickerPanel } from './HubCatalogPickerPanel';
import { ExerciseMetadataFields } from './ExerciseMetadataFields';
import { useLanguage } from '../../../core/context/LanguageContext';
import { useIsMobile } from '../../../shared/hooks/useIsMobile';

const { Text } = Typography;

export const ExerciseBuilderModal = ({
  open,
  initialItem,
  saving,
  onSave,
  onCancel,
  onPreviewHubSkill,
  preferredLevels = [],
  assignableClasses = [],
  assignableStudents = [],
}) => {
  const { isEnglish, t } = useLanguage();
  const isMobile = useIsMobile();
  const [form] = Form.useForm();
  const [exerciseMode, setExerciseMode] = useState(EXERCISE_MODES.HUB_LINKED);
  const [questions, setQuestions] = useState([]);
  const [selectedHubItems, setSelectedHubItems] = useState([]);
  const [instantClassIds, setInstantClassIds] = useState([]);
  const [draftId, setDraftId] = useState('');

  const isEditing = Boolean(initialItem?.id);

  const classOptions = useMemo(
    () => resolveClassOptionsWithRoster(assignableClasses, assignableStudents),
    [assignableClasses, assignableStudents]
  );

  useEffect(() => {
    if (open) {
      const editing = Boolean(initialItem?.id);
      const id = initialItem?.id || buildUniqueExerciseId(0);
      const detectedMode = editing
        ? isHubLinkedExercise(initialItem)
          ? EXERCISE_MODES.HUB_LINKED
          : isManualNoteExercise(initialItem)
            ? EXERCISE_MODES.MANUAL_NOTE
            : EXERCISE_MODES.INTERACTIVE
        : initialItem?.exerciseMode || EXERCISE_MODES.HUB_LINKED;

      setDraftId(id);
      setExerciseMode(detectedMode);
      setSelectedHubItems(initialItem?.hubRef?.lakSkillId ? [initialItem.hubRef] : []);
      setInstantClassIds([]);

      form.setFieldsValue(
        editing
          ? {
            ...initialItem,
            description: initialItem.manualContent || initialItem.description || '',
            externalUrl: initialItem.externalUrl || '',
            batchPrefix: '',
          }
          : {
            id,
            title: '',
            batchPrefix: '',
            status:
              initialItem?.status ||
              (detectedMode === EXERCISE_MODES.INTERACTIVE
                ? EXERCISE_STATUS.DRAFT
                : EXERCISE_STATUS.PUBLISHED),
            attemptsAllowed: 1,
            dueAt: '',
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

  const syncSingleSelectionToForm = (list) => {
    if (list.length === 1) {
      const hubAct = list[0];
      const gradeLabel = formatGradeShortLabel(hubAct, isEnglish);
      form.setFieldsValue({
        title: `[${gradeLabel}] ${hubAct.title}`,
        status: EXERCISE_STATUS.PUBLISHED,
        description: isEnglish
          ? hubAct.instructionsEn || ''
          : hubAct.instructionsVi || hubAct.instructionsEn || '',
      });
    } else if (list.length === 0 && !isEditing) {
      form.setFieldsValue({ title: '', description: '' });
    }
  };

  const handleToggleHubActivity = (hubAct) => {
    const nextList = toggleHubSelection(selectedHubItems, hubAct, !isEditing);
    setSelectedHubItems(nextList);
    syncSingleSelectionToForm(nextList);
  };

  const handleRemoveHubItem = (lakSkillId) => {
    const nextList = selectedHubItems.filter((x) => x.lakSkillId !== lakSkillId);
    setSelectedHubItems(nextList);
    syncSingleSelectionToForm(nextList);
  };

  const handleClearAllHubItems = () => {
    setSelectedHubItems([]);
    if (!isEditing) {
      form.setFieldsValue({ title: '', description: '' });
    }
  };

  const handleInsertManualSnippet = (snippetText) => {
    const current = String(form.getFieldValue('description') || '');
    const next = current.trim() ? `${current.replace(/\s+$/, '')}\n${snippetText}` : snippetText;
    form.setFieldsValue({ description: next });
  };

  const save = async () => {
    const isHub = exerciseMode === EXERCISE_MODES.HUB_LINKED;
    if (isHub && selectedHubItems.length === 0) {
      message.warning(
        isEnglish
          ? 'Please select at least one exercise or game from LAK Hub library first.'
          : 'Vui lòng chọn ít nhất một bài tập hoặc trò chơi từ Thư viện LAK Hub trước khi lưu.'
      );
      return;
    }

    const values = await form.validateFields();
    const isManual = exerciseMode === EXERCISE_MODES.MANUAL_NOTE;

    if (isHub) {
      const batchPayloads = buildBatchHubExercisesPayload(selectedHubItems, values, {
        isEnglish,
        existingExercise: isEditing ? initialItem : null,
      });
      onSave({
        __isBuilderResult: true,
        exercises: batchPayloads,
        instantClassIds: isEditing ? [] : instantClassIds,
        dueAt: values.dueAt || '',
        attemptsAllowed: Number(values.attemptsAllowed || 1),
      });
      return;
    }

    const singlePayload = {
      ...initialItem,
      ...values,
      dueAt: values.dueAt || '',
      description: values.description || '',
      id: initialItem?.id || draftId,
      exerciseMode: isManual ? EXERCISE_MODES.MANUAL_NOTE : EXERCISE_MODES.INTERACTIVE,
      level: initialItem?.level || '',
      hubRef: null,
      manualContent: isManual ? String(values.description || '').trim() : '',
      externalUrl: isManual ? String(values.externalUrl || '').trim() : values.externalUrl || '',
      questions: isManual ? [] : questions,
    };

    onSave({
      __isBuilderResult: true,
      exercises: [singlePayload],
      instantClassIds: isEditing ? [] : instantClassIds,
      dueAt: values.dueAt || '',
      attemptsAllowed: Number(values.attemptsAllowed || 1),
    });
  };

  const isManualMode = exerciseMode === EXERCISE_MODES.MANUAL_NOTE;
  const isHubMode = exerciseMode === EXERCISE_MODES.HUB_LINKED;
  const selectedIds = useMemo(() => selectedHubItems.map((x) => x.lakSkillId), [selectedHubItems]);

  const scrollToQuestion = (qId) => {
    const el = document.getElementById(`builder-q-${qId}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const saveBtnLabel = formatSaveActionLabel({
    isHubMode,
    selectedCount: selectedHubItems.length,
    instantClassCount: isEditing ? 0 : instantClassIds.length,
    isEditing,
    isEnglish,
    defaultSaveLabel: t('exercises.saveExercise', isEnglish ? 'Save Exercise' : 'Lưu Bài Tập'),
  });

  return (
    <Modal
      open={open}
      onCancel={onCancel}
      width={isMobile ? 'calc(100vw - 16px)' : 1040}
      style={{ top: isMobile ? 10 : 20, maxWidth: '100%' }}
      styles={{
        body: {
          paddingTop: 8,
          paddingBottom: 6,
          maxHeight: isMobile ? 'calc(100vh - 145px)' : 'calc(100vh - 150px)',
          overflowY: 'auto',
        },
      }}
      title={
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
            paddingRight: 24,
          }}
        >
          <span>
            {isEditing
              ? t('exercises.editExercise', isEnglish ? 'Edit Exercise' : 'Chỉnh Sửa Bài Tập')
              : t('exercises.createExercise', isEnglish ? 'Create Exercise' : 'Tạo Bài Tập')}
          </span>
          <Text type="secondary" style={{ fontSize: 12, fontWeight: 400 }}>
            {isHubMode
              ? isEnglish
                ? 'Multi-select skills & games → Save or assign to classes in 1 click'
                : 'Tích chọn nhiều bài tập & game → Lưu hoặc giao ngay cho lớp trong 1 click'
              : isManualMode
                ? isEnglish
                  ? 'Assign workbook pages or external homework notes'
                  : 'Giao bài sách giấy hoặc ghi chú dặn dò nhanh'
                : isEnglish
                  ? 'Author custom interactive quiz, audio, or speaking items'
                  : 'Tự biên soạn câu hỏi trắc nghiệm, nghe, nối từ hoặc thu âm'}
          </Text>
        </div>
      }
      footer={
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <Text type="secondary" style={{ fontSize: 12 }}>
            {isHubMode && selectedHubItems.length >= 2
              ? isEnglish
                ? `✓ ${selectedHubItems.length} Hub activities selected`
                : `✓ Đang chọn ${selectedHubItems.length} bài tập & game từ LAK Hub`
              : isHubMode && selectedHubItems.length === 1
                ? isEnglish
                  ? `✓ Ready: ${selectedHubItems[0].title}`
                  : `✓ Đã chọn: ${selectedHubItems[0].title}`
                : !isHubMode && !isManualMode
                  ? isEnglish
                    ? `${questions.length} question(s) in this exercise`
                    : `Đang có ${questions.length} câu hỏi trong bài tập`
                  : ''}
          </Text>
          <Space>
            <Button onClick={onCancel} style={{ minHeight: isMobile ? 40 : 34, borderRadius: 8 }}>
              {t('exercises.cancel', isEnglish ? 'Cancel' : 'Hủy Bỏ')}
            </Button>
            <Button
              type="primary"
              loading={saving}
              icon={!isEditing && instantClassIds.length > 0 ? <SendOutlined /> : null}
              onClick={save}
              data-testid="btn-save-exercise"
              style={{ minHeight: isMobile ? 40 : 34, borderRadius: 8, fontWeight: 600 }}
            >
              {saveBtnLabel}
            </Button>
          </Space>
        </div>
      }
      destroyOnClose
    >
      {/* Slim Mode Switcher */}
      <div style={{ marginBottom: 12 }}>
        <Segmented
          block
          size={isMobile ? 'middle' : 'large'}
          data-testid="segmented-exercise-mode"
          value={exerciseMode}
          onChange={(val) => {
            setExerciseMode(val);
            if ((val === EXERCISE_MODES.MANUAL_NOTE || val === EXERCISE_MODES.HUB_LINKED) && !isEditing) {
              form.setFieldsValue({ status: EXERCISE_STATUS.PUBLISHED });
            }
          }}
          options={[
            {
              value: EXERCISE_MODES.HUB_LINKED,
              label: (
                <span style={{ fontWeight: 600, fontSize: isMobile ? 12 : 13.5 }} data-testid="mode-hub-linked">
                  <RocketOutlined style={{ marginRight: 4, color: '#0284c7' }} />
                  {isEnglish ? (isMobile ? 'LAK Hub' : 'LAK Hub Library') : isMobile ? 'LAK Hub' : 'Import Thư Viện LAK Hub'}
                </span>
              ),
            },
            {
              value: EXERCISE_MODES.INTERACTIVE,
              label: (
                <span
                  style={{ fontWeight: 600, fontSize: isMobile ? 12 : 13.5 }}
                  data-testid="mode-interactive-questions"
                >
                  <UnorderedListOutlined style={{ marginRight: 4, color: '#4f46e5' }} />
                  {isEnglish ? (isMobile ? 'Quiz' : 'Custom Quiz') : isMobile ? 'Tự Soạn' : 'Tự Soạn Câu Hỏi'}
                </span>
              ),
            },
            {
              value: EXERCISE_MODES.MANUAL_NOTE,
              label: (
                <span style={{ fontWeight: 600, fontSize: isMobile ? 12 : 13.5 }} data-testid="mode-manual-note">
                  <FileTextOutlined style={{ marginRight: 4, color: '#7c3aed' }} />
                  {isEnglish ? (isMobile ? 'Note' : 'Homework Note') : isMobile ? 'Ghi Chú' : 'Nhập Tay Ghi Chú'}
                </span>
              ),
            },
          ]}
        />
      </div>

      <Form form={form} layout="vertical">
        {isHubMode ? (
          <Row gutter={[12, 12]} align="top">
            <Col xs={24} lg={15}>
              <HubCatalogPickerPanel
                defaultLevelFilter={
                  isEditing && initialItem?.hubRef?.curriculumLevel
                    ? initialItem.hubRef.curriculumLevel
                    : preferredLevels.length === 1
                      ? preferredLevels[0]
                      : 'ALL'
                }
                selectedSkillId={selectedIds[0] || ''}
                selectedSkillIds={selectedIds}
                allowMultiSelect={!isEditing}
                onSelectHubActivity={handleToggleHubActivity}
                onClearAllSelected={handleClearAllHubItems}
                onPreviewSkill={onPreviewHubSkill}
                preferredLevels={preferredLevels}
                isMobile={isMobile}
              />
            </Col>
            <Col xs={24} lg={9}>
              <ExerciseMetadataFields
                form={form}
                isEnglish={isEnglish}
                t={t}
                isMobile={isMobile}
                isHubMode
                isManualMode={false}
                isEditing={isEditing}
                selectedHubItem={selectedHubItems[0] || null}
                selectedHubItems={selectedHubItems}
                onRemoveHubItem={handleRemoveHubItem}
                onClearAllHubItems={handleClearAllHubItems}
                onPreviewHubSkill={onPreviewHubSkill}
                classOptions={classOptions}
                instantClassIds={instantClassIds}
                onChangeInstantClassIds={setInstantClassIds}
              />
            </Col>
          </Row>
        ) : isManualMode ? (
          <Row gutter={[12, 12]} align="top">
            <Col xs={24} lg={14}>
              <div
                style={{
                  padding: isMobile ? 12 : 14,
                  borderRadius: 12,
                  backgroundColor: '#faf5ff',
                  border: '1px solid #d8b4fe',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 6,
                    marginBottom: 8,
                  }}
                >
                  <Space size={6} wrap>
                    <Text strong style={{ color: '#581c87', fontSize: 13 }}>
                      📋 {isEnglish ? 'Homework Note:' : 'Nội Dung Dặn Dò Bài Tập:'}
                    </Text>
                    <Tag color="purple" style={{ margin: 0, fontSize: 11, borderRadius: 6 }}>
                      {isEnglish ? 'No quiz items needed' : 'Không cần tạo câu hỏi'}
                    </Tag>
                  </Space>

                  <Space size={4} wrap>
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
                  style={{ marginBottom: 10 }}
                >
                  <Input.TextArea
                    data-testid="textarea-manual-homework-note"
                    placeholder={
                      isEnglish
                        ? '• 📖 Practice Book pp. 12, 14\n• ✍️ Write 3 sentences using this week’s vocabulary words'
                        : '• 📖 Làm Practice Book trang 12, 14\n• ✍️ Viết 3 câu sử dụng từ vựng mới vào vở'
                    }
                    autoSize={{ minRows: 5, maxRows: 9 }}
                    style={{ borderRadius: 8 }}
                  />
                </Form.Item>

                <Form.Item
                  name="externalUrl"
                  label={
                    <Space size={6}>
                      <LinkOutlined style={{ color: '#16a34a' }} />
                      <span style={{ fontWeight: 600, fontSize: 12.5 }}>
                        {isEnglish
                          ? 'External Reference Link (Optional)'
                          : 'Đường Dẫn Tham Khảo Ngoài (Tùy Chọn)'}
                      </span>
                    </Space>
                  }
                  style={{ marginBottom: 0 }}
                >
                  <Input
                    data-testid="input-manual-external-url"
                    placeholder="https://..."
                    style={{ width: '100%', height: 38, borderRadius: 8 }}
                  />
                </Form.Item>
              </div>
            </Col>

            <Col xs={24} lg={10}>
              <ExerciseMetadataFields
                form={form}
                isEnglish={isEnglish}
                t={t}
                isMobile={isMobile}
                isHubMode={false}
                isManualMode
                isEditing={isEditing}
                selectedHubItem={null}
                classOptions={classOptions}
                instantClassIds={instantClassIds}
                onChangeInstantClassIds={setInstantClassIds}
              />
            </Col>
          </Row>
        ) : (
          <>
            <ExerciseMetadataFields
              form={form}
              isEnglish={isEnglish}
              t={t}
              isMobile={isMobile}
              isHubMode={false}
              isManualMode={false}
              isEditing={isEditing}
              compactTopBar
              selectedHubItem={null}
              classOptions={classOptions}
              instantClassIds={instantClassIds}
              onChangeInstantClassIds={setInstantClassIds}
            />

            {/* Compact Question Navigator & Add Bar */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 8,
                padding: '8px 12px',
                borderRadius: 10,
                backgroundColor: '#eef2ff',
                border: '1px solid #c7d2fe',
                marginBottom: 10,
              }}
            >
              <Space size={5} wrap>
                <Text strong style={{ color: '#3730a3', fontSize: 12.5 }}>
                  {isEnglish ? 'Questions:' : 'Câu hỏi:'}
                </Text>
                {questions.map((q, idx) => (
                  <Tag
                    key={q.id}
                    color="geekblue"
                    style={{ cursor: 'pointer', margin: 0, borderRadius: 6, fontWeight: 600 }}
                    onClick={() => scrollToQuestion(q.id)}
                  >
                    #{idx + 1}
                  </Tag>
                ))}
              </Space>

              <Button
                size="small"
                type="primary"
                ghost
                icon={<PlusOutlined />}
                onClick={() => setQuestions((list) => [...list, createQuestion()])}
                style={{ borderRadius: 7, minHeight: isMobile ? 36 : 30, fontWeight: 600 }}
              >
                {t('exercises.addQuestion', isEnglish ? 'Add Question' : 'Thêm Câu Hỏi')}
              </Button>
            </div>

            {questions.map((question, index) => (
              <div key={question.id} id={`builder-q-${question.id}`}>
                <QuestionEditor
                  question={question}
                  index={index}
                  exerciseId={draftId}
                  onChange={(next) =>
                    setQuestions((list) => list.map((item) => (item.id === next.id ? next : item)))
                  }
                  onDelete={() => setQuestions((list) => list.filter((item) => item.id !== question.id))}
                />
              </div>
            ))}

            <Button
              block
              type="dashed"
              icon={<PlusOutlined />}
              onClick={() => setQuestions((list) => [...list, createQuestion()])}
              style={{ marginTop: 8, height: 40, borderRadius: 8, fontWeight: 600 }}
            >
              {t('exercises.addQuestion', isEnglish ? 'Add Question' : 'Thêm Câu Hỏi')}
            </Button>
          </>
        )}
      </Form>
    </Modal>
  );
};
export default ExerciseBuilderModal;
