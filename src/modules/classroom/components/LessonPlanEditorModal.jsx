import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Button, Form, Input, Modal, Radio, Select, Space, Tag, Typography, Row, Col } from 'antd';
import { BookOutlined, CalendarOutlined, CopyOutlined, FolderOpenOutlined, RocketOutlined, SaveOutlined, ThunderboltOutlined } from '@ant-design/icons';
import { useAuth } from '../../../core/context/AuthContext';
import { useLanguage } from '../../../core/context/LanguageContext';
import { useIsMobile } from '../../../shared/hooks/useIsMobile';
import { canManageLessonHubActivities, LESSON_PLAN_STATUS } from '../../../shared/models/classroom.model';
import { LessonPlanHomeworkSyncService, sanitizeLessonHubActivities } from '../../../shared/practice-hub';
import { generateClassSessionDates } from '../../../shared/utils/classSessionUtils';
import { MaterialService } from '../../materials/services/MaterialService';
import { SimpleObjectivesEditor, parseObjectivesList } from './SimpleObjectivesEditor';
import { LessonMaterialAutocomplete } from './LessonMaterialAutocomplete';
import { LessonHubActivitySelector } from './LessonHubActivitySelector';
import {
  canAccessLessonVault,
  LessonPlanVaultPickerModal,
  SaveSessionToVaultModal,
} from '../../../shared/lesson-vault';

const { TextArea } = Input;
const { Text } = Typography;

export const LessonPlanEditorModal = ({
  open,
  cls,
  sessionIndex = 1,
  initialPlan = null,
  previousPlan = null,
  loading = false,
  onSave,
  onCancel,
  privateMaterials = [],
  conflictBanner = '',
  onReloadConflict = null,
}) => {
  const { currentUser } = useAuth();
  const { t, isEnglish } = useLanguage();
  const isMobile = useIsMobile();
  const canImportHub = canManageLessonHubActivities(currentUser?.role);
  const [form] = Form.useForm();
  const [isManualSchedule, setIsManualSchedule] = useState(false);
  const [selectedSessionVal, setSelectedSessionVal] = useState(sessionIndex);
  const [classSharedMaterials, setClassSharedMaterials] = useState([]);
  const [loadingMaterials, setLoadingMaterials] = useState(false);
  const [classCurriculumLevel, setClassCurriculumLevel] = useState('ALL');
  const [reloadSeq, setReloadSeq] = useState(0);
  const [vaultPickerOpen, setVaultPickerOpen] = useState(false);
  const [saveVaultDraft, setSaveVaultDraft] = useState(null);
  const selectedSourceTplRef = useRef(null);
  const initializedKey = useRef(null);
  const planVersion = useRef(null);
  const canUseVault = canAccessLessonVault(currentUser?.role);

  // Nạp danh sách học liệu đã được chia sẻ cho lớp hiện tại để gợi ý Autocomplete
  useEffect(() => {
    if (!open || !cls?.id) return;
    let mounted = true;
    setLoadingMaterials(true);
    MaterialService.getAllMaterials()
      .then((all) => {
        if (!mounted) return;
        const shared = MaterialService.getMaterialsSharedForClass(all, cls);
        setClassSharedMaterials(shared);
      })
      .catch((err) => {
        console.warn('[LessonPlanEditorModal] Lỗi nạp tài liệu chia sẻ cho lớp:', err?.message);
        if (mounted) setClassSharedMaterials([]);
      })
      .finally(() => {
        if (mounted) setLoadingMaterials(false);
      });
    return () => {
      mounted = false;
    };
  }, [open, cls?.id, cls?.courseId]);

  useEffect(() => {
    if (!open || !cls || !canImportHub) return;
    let mounted = true;
    LessonPlanHomeworkSyncService.resolveClassCurriculumLevel(cls)
      .then((lvl) => {
        if (mounted) setClassCurriculumLevel(lvl || 'ALL');
      })
      .catch(() => {
        if (mounted) setClassCurriculumLevel('ALL');
      });
    return () => {
      mounted = false;
    };
  }, [open, cls, canImportHub]);

  // Sinh danh sách các buổi học chuẩn theo thời khóa biểu của lớp học
  const scheduleSessions = useMemo(() => {
    const total = Math.max(Number(cls?.totalSessions) || 12, Number(selectedSessionVal) || 1, Number(sessionIndex) || 1, 30);
    return generateClassSessionDates(cls, total, isEnglish);
  }, [cls, isEnglish, selectedSessionVal, sessionIndex]);

  const combinedMaterials = useMemo(() => {
    const merged = [...classSharedMaterials];
    const seen = new Set(merged.map((m) => String(m?.id || '')));
    (privateMaterials || []).forEach((pm) => {
      if (pm?.id && !seen.has(String(pm.id))) {
        merged.push({
          ...pm,
          matchScope: 'PRIVATE_VAULT',
          type: pm.type || 'PRIVATE',
          url: pm.url || '',
        });
        seen.add(String(pm.id));
      }
    });
    return merged;
  }, [classSharedMaterials, privateMaterials]);

  const effectivePreviousPlan = useMemo(() => {
    const prevIdx = Math.max(1, Number(selectedSessionVal || sessionIndex) - 1);
    if (Number(selectedSessionVal || sessionIndex) <= 1) return null;
    return (
      cls?.lessonPlans?.[prevIdx] ||
      cls?.lessonPlans?.[String(prevIdx)] ||
      (selectedSessionVal === sessionIndex ? previousPlan : null)
    );
  }, [cls?.lessonPlans, selectedSessionVal, sessionIndex, previousPlan]);

  useEffect(() => {
    if (!open) {
      initializedKey.current = null;
      selectedSourceTplRef.current = null;
      return;
    }
    if (open) {
      const targetSession = initialPlan?.sessionIndex || sessionIndex || 1;
      const key = `${cls?.id || ''}:${targetSession}:${reloadSeq}`;
      if (initializedKey.current === key) return;
      initializedKey.current = key;
      setSelectedSessionVal(targetSession);
      const matchedSchedule = scheduleSessions.find((s) => s.sessionIndex === targetSession);
      const planToUse = initialPlan || cls?.lessonPlans?.[targetSession] || null;
      planVersion.current = planToUse?.updatedAt || null;
      const manualMode = Boolean(planToUse?.isManualDate);
      setIsManualSchedule(manualMode);

      if (planToUse) {
        form.setFieldsValue({
          sessionIndex: targetSession,
          date: manualMode
            ? (planToUse.date || matchedSchedule?.date || '')
            : (matchedSchedule?.date || planToUse.date || ''),
          unitWeek: planToUse.unitWeek || matchedSchedule?.unitWeek || '',
          lessonTitle: planToUse.lessonTitle || '',
          objectives: Array.isArray(planToUse.objectives) ? planToUse.objectives.join('\n') : (planToUse.objectives || ''),
          studentPrep: planToUse.studentPrep || '',
          homework: planToUse.homework || '',
          readingLessonGoals: planToUse.readingLessonGoals || '',
          writingLessonGoals: planToUse.writingLessonGoals || '',
          slideLink: planToUse.slideLink || '',
          attachedMaterials: Array.isArray(planToUse.attachedMaterials) ? planToUse.attachedMaterials : [],
          attachedHubActivities: Array.isArray(planToUse.attachedHubActivities) ? planToUse.attachedHubActivities : [],
          teacherNotes: planToUse.teacherNotes || '',
          status: planToUse.status || LESSON_PLAN_STATUS.READY,
        });
      } else {
        setIsManualSchedule(false);
        form.resetFields();
        form.setFieldsValue({
          sessionIndex: targetSession,
          date: matchedSchedule?.date || '',
          unitWeek: matchedSchedule?.unitWeek || '',
          lessonTitle: '',
          objectives: '',
          studentPrep: '',
          homework: '',
          readingLessonGoals: '',
          writingLessonGoals: '',
          slideLink: '',
          attachedMaterials: [],
          attachedHubActivities: [],
          teacherNotes: '',
          status: LESSON_PLAN_STATUS.READY,
        });
      }
    }
  }, [open, initialPlan, sessionIndex, form, scheduleSessions, cls?.lessonPlans, reloadSeq]);

  const handleSelectScheduleSession = (val) => {
    selectedSourceTplRef.current = null;
    setSelectedSessionVal(val);
    const matched = scheduleSessions.find((s) => s.sessionIndex === val);
    const targetPlan = cls?.lessonPlans?.[val] || cls?.lessonPlans?.[String(val)] || null;
    planVersion.current = targetPlan?.updatedAt || null;
    const manualMode = Boolean(targetPlan?.isManualDate);
    setIsManualSchedule(manualMode);

    if (targetPlan) {
      form.setFieldsValue({
        sessionIndex: val,
        date: manualMode
          ? (targetPlan.date || matched?.date || '')
          : (matched?.date || targetPlan.date || ''),
        unitWeek: targetPlan.unitWeek || matched?.unitWeek || '',
        lessonTitle: targetPlan.lessonTitle || '',
        objectives: Array.isArray(targetPlan.objectives)
          ? targetPlan.objectives.join('\n')
          : (targetPlan.objectives || ''),
        studentPrep: targetPlan.studentPrep || '',
        homework: targetPlan.homework || '',
        readingLessonGoals: targetPlan.readingLessonGoals || '',
        writingLessonGoals: targetPlan.writingLessonGoals || '',
        slideLink: targetPlan.slideLink || '',
        attachedMaterials: Array.isArray(targetPlan.attachedMaterials) ? targetPlan.attachedMaterials : [],
        attachedHubActivities: Array.isArray(targetPlan.attachedHubActivities) ? targetPlan.attachedHubActivities : [],
        teacherNotes: targetPlan.teacherNotes || '',
        status: targetPlan.status || LESSON_PLAN_STATUS.READY,
      });
    } else {
      form.setFieldsValue({
        sessionIndex: val,
        date: matched?.date || '',
        unitWeek: matched?.unitWeek || '',
        lessonTitle: '',
        objectives: '',
        studentPrep: '',
        homework: '',
        readingLessonGoals: '',
        writingLessonGoals: '',
        slideLink: '',
        attachedMaterials: [],
        attachedHubActivities: [],
        teacherNotes: '',
        status: LESSON_PLAN_STATUS.READY,
      });
    }
  };

  const handleApplyWondersTemplate = () => {
    const matched = scheduleSessions.find((s) => s.sessionIndex === selectedSessionVal);
    form.setFieldsValue({
      unitWeek: form.getFieldValue('unitWeek') || matched?.unitWeek || 'Unit 1 Week 1 · Lesson 1',
      date: matched?.date || form.getFieldValue('date') || '',
      lessonTitle: 'Text Set 1: Narrative Nonfiction\nEssential Question: How can experiencing nature change the way you think about it?',
      objectives: [
        '• 📖 Shared Read: "A Life in the Woods" (T8–T11)',
        '• 🔤 Phonics: Short vowels & academic vocabulary (T12–T25)',
        '• 🧩 Grammar: Sentences & S-V-O Structure (T270)',
      ].join('\n'),
      readingLessonGoals: [
        '• I can read and understand narrative nonfiction.',
        '• I can use text evidence to respond to narrative nonfiction.',
        '• I know how experiencing nature can change the way people think about it.',
      ].join('\n'),
      writingLessonGoals: '• I can write an argumentative essay.',
      studentPrep: 'Literature Anthology, pp. 10–25; Companion pp. 30–35',
      homework: 'Practice Book trang 12, 14, 16 và 18',
      status: LESSON_PLAN_STATUS.READY,
    });
  };

  const handleCopyPrevious = () => {
    if (effectivePreviousPlan) {
      form.setFieldsValue({
        unitWeek: effectivePreviousPlan.unitWeek || form.getFieldValue('unitWeek'),
        studentPrep: effectivePreviousPlan.studentPrep || '',
        homework: effectivePreviousPlan.homework || '',
        readingLessonGoals: effectivePreviousPlan.readingLessonGoals || '',
        writingLessonGoals: effectivePreviousPlan.writingLessonGoals || '',
        objectives: Array.isArray(effectivePreviousPlan.objectives)
          ? effectivePreviousPlan.objectives.join('\n')
          : (effectivePreviousPlan.objectives || ''),
        attachedMaterials: Array.isArray(effectivePreviousPlan.attachedMaterials)
          ? effectivePreviousPlan.attachedMaterials
          : [],
        ...(canImportHub
          ? {
            attachedHubActivities: Array.isArray(effectivePreviousPlan.attachedHubActivities)
              ? effectivePreviousPlan.attachedHubActivities
              : [],
          }
          : {}),
      });
    }
  };

  const handleApplyVaultTemplate = (tpl) => {
    if (!tpl) return;
    selectedSourceTplRef.current = {
      sourceTemplateId: tpl.id || '',
      sourceTemplateCode: tpl.code || '',
      sourceTemplateTitle: String(tpl.lessonTitle || '').slice(0, 120),
      sourceTemplateVersion: Number(tpl.version) || 1,
    };
    const matched = scheduleSessions.find((s) => s.sessionIndex === selectedSessionVal);
    form.setFieldsValue({
      date: matched?.date || form.getFieldValue('date') || '',
      unitWeek: tpl.unitWeek || form.getFieldValue('unitWeek') || '',
      lessonTitle: tpl.lessonTitle || '',
      objectives: Array.isArray(tpl.objectives)
        ? tpl.objectives.join('\n')
        : tpl.objectives || '',
      studentPrep: tpl.studentPrep || '',
      homework: tpl.homework || '',
      readingLessonGoals: tpl.readingLessonGoals || '',
      writingLessonGoals: tpl.writingLessonGoals || '',
      slideLink: tpl.slideLink || '',
      teacherNotes: tpl.teacherNotes || '',
      attachedMaterials: Array.isArray(tpl.attachedMaterials) ? tpl.attachedMaterials : [],
      ...(canImportHub
        ? {
          attachedHubActivities: Array.isArray(tpl.attachedHubActivities)
            ? tpl.attachedHubActivities
            : [],
        }
        : {}),
    });
    setVaultPickerOpen(false);
  };

  const handleOpenSaveCurrentFormToVault = () => {
    const vals = form.getFieldsValue(true);
    setSaveVaultDraft({
      ...vals,
      objectives: parseObjectivesList(vals.objectives),
      sessionIndex: Number(vals.sessionIndex) || selectedSessionVal || sessionIndex,
    });
  };

  const handleFinish = (values) => {
    const rawObjectives = values.objectives;
    const objectives = parseObjectivesList(rawObjectives);

    const actualSessionIndex = Number(values.sessionIndex) || selectedSessionVal || sessionIndex;
    const matchedSchedule = scheduleSessions.find(
      (s) => Number(s.sessionIndex) === Number(actualSessionIndex)
    );
    const resolvedDate =
      !isManualSchedule && matchedSchedule?.date
        ? matchedSchedule.date
        : String(values.date || form.getFieldValue('date') || matchedSchedule?.date || '').trim();

    const cleanedMaterials = Array.isArray(values.attachedMaterials)
      ? values.attachedMaterials
        .filter((m) => m && m.id && m.title)
        .map((m) => ({
          id: String(m.id).trim(),
          title: String(m.title).trim(),
          type: String(m.type || 'PDF').trim(),
          url: String(m.url || '').trim(),
          matchScope: String(m.matchScope || 'CLASS').trim(),
          pageLocation: String(m.pageLocation || '').trim(),
        }))
      : [];

    const payload = {
      ...values,
      ...(selectedSourceTplRef.current || {}),
      sessionIndex: actualSessionIndex,
      date: resolvedDate,
      isManualDate: Boolean(isManualSchedule),
      objectives,
      attachedMaterials: cleanedMaterials,
      expectedUpdatedAt: planVersion.current,
    };

    if (canImportHub) {
      payload.attachedHubActivities = sanitizeLessonHubActivities(values.attachedHubActivities);
    } else {
      delete payload.attachedHubActivities;
    }

    onSave?.(actualSessionIndex, payload);
  };

  return (
    <Modal
      open={open}
      wrapClassName="lesson-plan-modal-wrapper"
      title={
        <Space orientation="horizontal" size="small" data-testid="lesson-plan-modal-title">
          <BookOutlined style={{ color: '#1890ff' }} />
          <span>
            {t('classroom.editorTitle') || 'Soạn Giáo Án'}:{' '}
            <strong>{isEnglish ? `Session ${selectedSessionVal}` : `Buổi ${selectedSessionVal}`}</strong>
          </span>
        </Space>
      }
      onCancel={onCancel}
      width={isMobile ? 'calc(100vw - 16px)' : 740}
      styles={{ body: { overflowX: 'hidden', paddingInline: isMobile ? 12 : undefined } }}
      footer={[
        <Button key="cancel" onClick={onCancel} style={isMobile ? { minHeight: 38 } : undefined}>
          {t('common.cancel') || 'Hủy'}
        </Button>,
        <Button
          key="save"
          type="primary"
          loading={loading}
          data-testid="btn-save-lesson-plan"
          onClick={() => form.submit()}
          style={isMobile ? { minHeight: 38 } : undefined}
        >
          {t('classroom.saveLessonPlanAction') || 'Lưu Giáo Án (0ms)'}
        </Button>,
      ]}
      destroyOnHidden
    >
      {conflictBanner && (
        <Alert
          type="error"
          showIcon
          message={conflictBanner}
          style={{ marginBottom: 12 }}
          action={
            onReloadConflict ? (
              <Button
                size="small"
                onClick={async () => {
                  await onReloadConflict(selectedSessionVal);
                  setReloadSeq((n) => n + 1);
                }}
              >
                {isEnglish ? 'Reload Latest' : 'Tải bản mới'}
              </Button>
            ) : null
          }
        />
      )}

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: '#e6f7ff',
          padding: '8px 12px',
          borderRadius: 8,
          marginBottom: 16,
          border: '1px solid #91d5ff',
          gap: 8,
        }}
      >
        <Text style={{ fontSize: 12, color: '#0050b3' }}>
          ⚡ <strong>{isEnglish ? 'Lesson Authoring Shortcuts:' : 'Tiện ích tăng tốc độ soạn bài:'}</strong>
        </Text>
        <Space orientation="horizontal" size="small" wrap>
          {canUseVault && (
            <Button
              size="small"
              type="primary"
              icon={<BookOutlined />}
              onClick={() => setVaultPickerOpen(true)}
              data-testid="btn-editor-open-vault-picker"
            >
              {isEnglish ? 'Choose from Vault' : 'Chọn Từ Kho Mẫu'}
            </Button>
          )}
          <Button
            size="small"
            icon={<ThunderboltOutlined />}
            onClick={handleApplyWondersTemplate}
            data-testid="btn-template-wonders"
          >
            {isEnglish ? 'Load Wonders Template' : 'Nạp Mẫu Wonders'}
          </Button>
          {effectivePreviousPlan && (
            <Button
              size="small"
              icon={<CopyOutlined />}
              onClick={handleCopyPrevious}
              data-testid="btn-copy-previous"
            >
              {isEnglish ? 'Copy Previous Session' : 'Sao Chép Buổi Trước'}
            </Button>
          )}
          {canUseVault && (
            <Button
              size="small"
              icon={<SaveOutlined />}
              onClick={handleOpenSaveCurrentFormToVault}
              data-testid="btn-editor-save-to-vault"
            >
              {isEnglish ? 'Save as Template' : 'Lưu Thành Mẫu'}
            </Button>
          )}
        </Space>
      </div>

      <Form
        form={form}
        layout="vertical"
        scrollToFirstError
        onFinish={handleFinish}
        initialValues={{
          status: LESSON_PLAN_STATUS.READY,
          readingLessonGoals: '',
          writingLessonGoals: '',
        }}
      >
        <Form.Item name="sessionIndex" hidden>
          <Input />
        </Form.Item>

        {/* 1. KHUNG BÀI HỌC & NGÀY GIẢNG DẠY (GỘP 1 Ô CHỌN THÔNG MINH THEO TKB) */}
        <Form.Item
          label={
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <CalendarOutlined style={{ color: '#1890ff' }} />
              <span style={{ fontWeight: 600 }}>
                {isEnglish ? 'Class Schedule Session & Planned Date' : 'Khung Bài Học & Ngày Giảng Dạy (Theo Thời Khóa Biểu)'}
              </span>
              <Tag color="blue" style={{ fontSize: 10, margin: 0, padding: '0 6px', borderRadius: 4, whiteSpace: 'nowrap' }}>
                {isEnglish ? 'Auto-Calculated' : 'Tự Động Tính'}
              </Tag>
            </span>
          }
          extra={
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
              <span style={{ fontSize: 11, color: '#8c8c8c' }}>
                {isEnglish
                  ? 'Select session from class timetable to link date automatically.'
                  : 'Chọn buổi học từ thời khóa biểu để tự động liên kết ngày dạy.'}
              </span>
              <Button
                type="link"
                size="small"
                style={{ fontSize: 11, padding: 0, whiteSpace: 'nowrap' }}
                onClick={() => {
                  setIsManualSchedule((prev) => {
                    const nextManual = !prev;
                    if (!nextManual) {
                      const matched = scheduleSessions.find(
                        (s) => Number(s.sessionIndex) === Number(selectedSessionVal)
                      );
                      if (matched?.date) {
                        form.setFieldsValue({ date: matched.date });
                      }
                    }
                    return nextManual;
                  });
                }}
                data-testid="btn-toggle-manual-schedule"
              >
                {isManualSchedule
                  ? (isEnglish ? '← Choose from Timetable' : '← Chọn từ Thời Khóa Biểu')
                  : (isEnglish ? '✏️ Custom manual date' : '✏️ Tùy chỉnh ngày thủ công')}
              </Button>
            </div>
          }
        >
          {!isManualSchedule && scheduleSessions.length > 0 ? (
            <>
              <Select
                value={selectedSessionVal}
                onChange={handleSelectScheduleSession}
                options={scheduleSessions.map((s) => ({
                  value: s.sessionIndex,
                  label: s.label,
                }))}
                style={{ width: '100%', height: 40 }}
                placeholder={isEnglish ? 'Select session from timetable...' : 'Chọn buổi học từ thời khóa biểu...'}
                data-testid="select-schedule-session"
              />
              <Form.Item name="date" hidden>
                <Input type="hidden" />
              </Form.Item>
            </>
          ) : (
            <Form.Item name="date" style={{ marginBottom: 0 }}>
              <Input
                placeholder="DD/MM/YYYY (Ví dụ: 16/11/2026)"
                style={{ height: 38, borderRadius: 8 }}
                data-testid="input-manual-lesson-date"
              />
            </Form.Item>
          )}
        </Form.Item>

        <Row gutter={isMobile ? 0 : 12}>
          <Col xs={24} sm={10}>
            <Form.Item
              name="unitWeek"
              label={
                <span style={{ fontWeight: 600 }}>
                  {isEnglish ? 'Unit & Week Progress' : 'Tiến Độ Unit & Week'}
                </span>
              }
              extra={
                <span style={{ fontSize: 10, color: '#8c8c8c' }}>
                  {isEnglish ? 'Teacher/Staff custom input' : 'GV/Giáo vụ tự nhập theo lớp'}
                </span>
              }
            >
              <Input
                placeholder={isEnglish ? 'e.g. Unit 1 Week 1 or Review...' : 'VD: Unit 1 Week 1 hoặc Ôn tập...'}
                data-testid="input-lesson-plan-unit-week"
                style={{ height: 38, borderRadius: 8 }}
              />
            </Form.Item>
          </Col>

          <Col xs={24} sm={14}>
            <Form.Item
              name="lessonTitle"
              label={
                <span style={{ fontWeight: 600 }}>
                  {isEnglish
                    ? 'Text Set & Essential Questions (Multiline Supported)'
                    : 'Chủ Đề Text Set & Essential Questions (Hỗ Trợ Xuống Dòng)'}
                </span>
              }
              extra={
                <span style={{ fontSize: 10, color: '#8c8c8c' }}>
                  {isEnglish
                    ? 'Press Enter to write Text Set on line 1 and Essential Question on line 2'
                    : 'Nhấn Enter để xuống dòng (Dòng 1: Text Set • Dòng 2: Essential Question)'}
                </span>
              }
              rules={[{ required: true, message: isEnglish ? 'Please enter lesson topic or essential question' : 'Vui lòng nhập tiêu đề bài học hoặc câu hỏi trọng tâm' }]}
            >
              <TextArea
                autoSize={{ minRows: 2, maxRows: 4 }}
                placeholder={
                  isEnglish
                    ? 'Text Set 1: Narrative Nonfiction\nEssential Question: How can experiencing nature change the way you think about it?'
                    : 'Text Set 1: Narrative Nonfiction\nEssential Question: How can experiencing nature change the way you think about it?'
                }
                data-testid="input-lesson-plan-title"
                style={{ borderRadius: 8 }}
              />
            </Form.Item>
          </Col>
        </Row>

        {/* 2. MỤC TIÊU BÀI HỌC & NGỮ ÂM (TRÌNH SOẠN THẢO ĐƠN GIẢN) */}
        <Form.Item
          name="objectives"
          label={
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <span style={{ fontWeight: 600 }}>
                {isEnglish ? 'Lesson Objectives & Phonics (Simple Editor)' : 'Mục Tiêu Bài Học & Ngữ Âm (Trình Soạn Thảo Đơn Giản)'}
              </span>
              <Tag color="cyan" style={{ fontSize: 10, margin: 0, padding: '0 6px', borderRadius: 4, whiteSpace: 'nowrap' }}>
                {isEnglish ? '1-Touch Snippets' : 'Phím Tắt 1 Chạm'}
              </Tag>
            </span>
          }
        >
          <SimpleObjectivesEditor
            testId="lesson-objectives-editor"
            placeholder={isEnglish
              ? '• 🎯 Essential Question: What is your neighborhood like?\n• 📖 Anchor Text: "Six Kids" & "A Surprise for Bear"\n• 🔤 Phonics: Short i sound blending (in, it, pin, win)\n• 💬 High-Frequency Words: down, out, up, very\n• 🧩 Grammar: Sentences & S-V-O Structure'
              : '• 🎯 Essential Question: What is your neighborhood like?\n• 📖 Anchor Text: "Six Kids" & "A Surprise for Bear"\n• 🔤 Phonics: Short i sound blending (in, it, pin, win)\n• 💬 High-Frequency Words: down, out, up, very\n• 🧩 Grammar: Sentences & S-V-O Structure'}
          />
        </Form.Item>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(260px, 100%), 1fr))', gap: '0 16px', alignItems: 'start' }}>
          <Form.Item
            name="studentPrep"
            label={<span style={{ fontWeight: 600 }}>{isEnglish ? 'Student Pre-Class Reading' : 'Học Sinh Đọc Chuẩn Bị (Student Prep)'}</span>}
            extra={
              <span style={{ fontSize: 11, color: '#8c8c8c' }}>
                {isEnglish ? 'Shown in Student Lesson Overview' : 'Hiển thị ở phần chuẩn bị bài của học viên'}
              </span>
            }
          >
            <TextArea
              autoSize={{ minRows: 2, maxRows: 4 }}
              placeholder="Ví dụ: Companion pp. 36–42; Decodable #4"
              style={{ borderRadius: 8 }}
            />
          </Form.Item>

          <Form.Item
            name="homework"
            label={<span style={{ fontWeight: 600 }}>{isEnglish ? 'Homework & Practice Tasks' : 'Bài Tập Về Nhà (Homework)'}</span>}
            extra={
              <span style={{ fontSize: 11, color: '#8c8c8c' }}>
                {isEnglish ? 'Auto-filled into after-class report' : 'Tự động điền vào báo cáo sau buổi học'}
              </span>
            }
          >
            <TextArea
              autoSize={{ minRows: 2, maxRows: 4 }}
              placeholder="Ví dụ: Practice Book pp. 20, 22, 24"
              style={{ borderRadius: 8, color: '#389e0d', fontWeight: 600 }}
            />
          </Form.Item>
        </div>

        {/* 3. MỤC TIÊU ĐỌC HIỂU & VIẾT CHUẨN MCGRAW-HILL WONDERS (READING & WRITING LESSON GOALS) */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(260px, 100%), 1fr))', gap: '0 16px', alignItems: 'start' }}>
          <Form.Item
            name="readingLessonGoals"
            label={
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span style={{ fontWeight: 600, color: '#096dd9' }}>
                  📖 {isEnglish ? 'Reading Lesson Goals' : 'Mục Tiêu Đọc Hiểu (Reading Lesson Goals)'}
                </span>
                <Tag color="blue" style={{ fontSize: 10, margin: 0, padding: '0 5px', borderRadius: 4 }}>
                  Wonders
                </Tag>
              </span>
            }
          >
            <TextArea
              data-testid="input-reading-lesson-goals"
              autoSize={{ minRows: 2, maxRows: 5 }}
              placeholder={
                '• I can read and understand narrative nonfiction.\n• I can use text evidence to respond to narrative nonfiction.'
              }
              style={{ borderRadius: 8 }}
            />
          </Form.Item>

          <Form.Item
            name="writingLessonGoals"
            label={
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span style={{ fontWeight: 600, color: '#389e0d' }}>
                  ✍️ {isEnglish ? 'Writing Lesson Goals' : 'Mục Tiêu Kỹ Năng Viết (Writing Lesson Goals)'}
                </span>
                <Tag color="green" style={{ fontSize: 10, margin: 0, padding: '0 5px', borderRadius: 4 }}>
                  Wonders
                </Tag>
              </span>
            }
          >
            <TextArea
              data-testid="input-writing-lesson-goals"
              autoSize={{ minRows: 2, maxRows: 5 }}
              placeholder={'• I can write an argumentative essay.'}
              style={{ borderRadius: 8 }}
            />
          </Form.Item>
        </div>

        {/* 3.5. Ô AUTOCOMPLETE CHỌN TÀI LIỆU ĐÃ ĐƯỢC CHIA SẺ CHO LỚP */}
        <Form.Item
          name="attachedMaterials"
          label={
            <Space size={6} wrap>
              <FolderOpenOutlined style={{ color: '#7e22ce' }} />
              <span style={{ fontWeight: 600 }}>
                {isEnglish ? 'Attached Class Materials (Autocomplete)' : 'Tài Liệu Đính Kèm Cho Buổi Học (Gõ Chọn Tài Liệu Đã Share Cho Lớp)'}
              </span>
              <Tag color="purple" style={{ fontSize: 10, margin: 0, padding: '0 6px', borderRadius: 4 }}>
                {combinedMaterials.length} {isEnglish ? 'available' : 'tài liệu khả dụng'}
              </Tag>
            </Space>
          }
          extra={
            <span style={{ fontSize: 11, color: '#64748b' }}>
              {isEnglish
                ? 'Each row pairs 1 shared class material with a page/section reminder for students (e.g. pp. 10–25, Phonics section).'
                : 'Mỗi dòng gồm 1 ô gõ chọn tài liệu đã share cho lớp + 1 ô nhắc học viên xem trang mấy / vị trí nào.'}
            </span>
          }
        >
          <LessonMaterialAutocomplete
            materials={combinedMaterials}
            loading={loadingMaterials}
            classId={cls?.id || cls?.code || ''}
          />
        </Form.Item>

        {/* 3.6. IMPORT BÀI TẬP & GAME LAK HUB (CHỈ DÀNH CHO 4 VAI TRÒ: ADMIN, DIRECTOR, ACADEMIC, TEACHER) */}
        {canImportHub && (
          <Form.Item
            name="attachedHubActivities"
            label={
              <Space size={6} wrap>
                <RocketOutlined style={{ color: '#0284c7' }} />
                <span style={{ fontWeight: 600 }}>
                  {isEnglish
                    ? 'Interactive Exercises & Games (LAK Hub / IXL)'
                    : 'Bài Tập & Game Tương Tác Đính Kèm (LAK Hub / IXL)'}
                </span>
                <Tag color="blue" style={{ fontSize: 10, margin: 0, padding: '0 6px', borderRadius: 4 }}>
                  {isEnglish ? 'Live Class & Auto-Homework' : 'Chiếu Lớp & Tự Giao Về Nhà'}
                </Tag>
              </Space>
            }
          >
            <LessonHubActivitySelector
              cls={cls}
              defaultLevel={classCurriculumLevel}
              onHomeworkAdded={(hubItem) => {
                const curHw = String(form.getFieldValue('homework') || '');
                const line = `• 🚀 LAK Hub: ${hubItem.title}`;
                if (!curHw.includes(hubItem.title)) {
                  form.setFieldsValue({
                    homework: curHw.trim() ? `${curHw.replace(/\s+$/, '')}\n${line}` : line,
                  });
                }
              }}
            />
          </Form.Item>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(260px, 100%), 1fr))', gap: '0 16px' }}>
          <Form.Item
            name="slideLink"
            label={isEnglish ? 'Presentation Slides Link (Google Slides)' : 'Link Slide Trình Chiếu (Google Slides)'}
          >
            <Input placeholder="https://docs.google.com/presentation/d/..." style={{ height: 38, borderRadius: 8 }} />
          </Form.Item>

          <Form.Item
            name="status"
            label={isEnglish ? 'Lesson Plan Status' : 'Trạng Thái Soạn Giáo Án'}
          >
            <Radio.Group style={{ marginTop: 6 }}>
              <Radio value={LESSON_PLAN_STATUS.READY}>
                {isEnglish ? '🟢 Ready (Visible to students)' : '🟢 Sẵn Sàng (Học viên thấy)'}
              </Radio>
              <Radio value={LESSON_PLAN_STATUS.DRAFT}>
                {isEnglish ? '✏️ Draft (Teacher only)' : '✏️ Bản Nháp (Đang soạn dở)'}
              </Radio>
            </Radio.Group>
          </Form.Item>
        </div>

        <Form.Item
          name="teacherNotes"
          label={isEnglish ? 'Internal Teacher Notes (Hidden from students)' : 'Ghi Chú Sư Phạm Nội Bộ Cho Giáo Viên (Học viên KHÔNG THẤY)'}
        >
          <TextArea
            rows={2}
            placeholder={isEnglish ? 'Internal notes: remind student to speak clearly, pay attention to short /i/ sound...' : 'Lưu ý nội bộ: Gọi bé phát biểu, nhắc nhở âm /i/...'}
            style={{ borderRadius: 8 }}
          />
        </Form.Item>
      </Form>

      {canUseVault && (
        <>
          <LessonPlanVaultPickerModal
            open={vaultPickerOpen}
            mode="fill_editor"
            cls={cls}
            sessionIndex={selectedSessionVal}
            currentUser={currentUser}
            privateMaterials={privateMaterials}
            isEnglish={isEnglish}
            onCancel={() => setVaultPickerOpen(false)}
            onSelectForEditor={handleApplyVaultTemplate}
          />

          <SaveSessionToVaultModal
            open={Boolean(saveVaultDraft)}
            cls={cls}
            planData={saveVaultDraft}
            currentUser={currentUser}
            isEnglish={isEnglish}
            onCancel={() => setSaveVaultDraft(null)}
            onSaved={() => setSaveVaultDraft(null)}
          />
        </>
      )}
    </Modal>
  );
};
