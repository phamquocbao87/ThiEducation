import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Button,
  Col,
  Form,
  Input,
  InputNumber,
  Modal,
  Radio,
  Row,
  Select,
  Space,
  Tag,
  Typography,
} from 'antd';
import {
  DeleteOutlined,
  FolderOpenOutlined,
  PlusOutlined,
  SaveOutlined,
} from '@ant-design/icons';
import { MaterialService } from '../../modules/materials/services/MaterialService';
import { useIsMobile } from '../hooks/useIsMobile';
import {
  SimpleObjectivesEditor,
  parseObjectivesList,
} from '../components/SimpleObjectivesEditor';
import {
  buildShortTemplateCode,
  canManageOfficialTemplates,
  findDuplicateCodeTemplates,
  normalizeVaultLevelCode,
  TEMPLATE_SCOPES,
  VAULT_LEVEL_OPTIONS,
} from './lessonPlanVault.model';

const { TextArea } = Input;
const { Text } = Typography;
const EMPTY_MATERIALS = Object.freeze([]);
const EMPTY_TEMPLATES = Object.freeze([]);

/**
 * Form tạo mới / chỉnh sửa một Giáo Án Mẫu trong Kho (`Lesson Plan Vault`)
 * - Đặt tại `src/shared/lesson-vault/` để dùng chung an toàn giữa `lesson-plans` & `classroom` (`Rule 02`)
 * - Hỗ trợ `zIndex` tuỳ biến khi mở lồng trên `BulkApplyLessonVaultModal` / `LessonPlanVaultPickerModal` (`zIndex=1200`)
 * - Bảo toàn tên hiển thị của tài liệu `PRIVATE_VAULT` sẵn có khi chỉnh sửa từ màn hình chưa nạp kho riêng tư
 * - Cảnh báo trùng mã mềm (non-blocking) khi tạo mới hoặc đổi mã trùng với mẫu đã tồn tại trong Kho
 */
export function LessonPlanTemplateFormModal({
  open,
  initialTemplate = null,
  privateMaterials = EMPTY_MATERIALS,
  existingTemplates = EMPTY_TEMPLATES,
  currentUser = null,
  isEnglish = true,
  saving = false,
  zIndex = 1050,
  onTyping,
  onCancel,
  onSubmit,
}) {
  const isMobile = useIsMobile();
  const [form] = Form.useForm();
  const [publicMaterials, setPublicMaterials] = useState([]);
  const [materialRows, setMaterialRows] = useState([]);

  const canOfficial = canManageOfficialTemplates(currentUser?.role);
  const watchedLevel = Form.useWatch('curriculumLevel', form);
  const watchedCode = Form.useWatch('code', form);

  useEffect(() => {
    if (!open) return;
    let mounted = true;
    MaterialService.getAllMaterials()
      .then((list) => {
        if (!mounted) return;
        setPublicMaterials(
          (list || []).filter((m) => m && !m.isDeleted && !m.isSessionRecording)
        );
      })
      .catch(() => {
        if (mounted) setPublicMaterials([]);
      });
    return () => {
      mounted = false;
    };
  }, [open]);

  const combinedMaterialPool = useMemo(() => {
    const map = new Map();
    publicMaterials.forEach((m) => {
      if (m?.id) {
        map.set(String(m.id), {
          id: String(m.id),
          title: m.title || m.fileName || m.id,
          type: m.type || 'PDF',
          url: m.url || '',
          matchScope: m.courseId && m.courseId !== 'ALL' ? 'COURSE' : 'PUBLIC',
        });
      }
    });
    (privateMaterials || []).forEach((pm) => {
      if (pm?.id && !map.has(String(pm.id))) {
        map.set(String(pm.id), {
          id: String(pm.id),
          title: pm.title || pm.fileName || pm.id,
          type: pm.category || 'PRIVATE',
          url: '',
          matchScope: 'PRIVATE_VAULT',
        });
      }
    });
    // Fallback: giữ nguyên nhãn tài liệu đã đính kèm (VD: PRIVATE_VAULT) khi mở Edit từ Classroom
    (materialRows || []).forEach((row) => {
      if (row?.id && !map.has(String(row.id))) {
        map.set(String(row.id), {
          id: String(row.id),
          title: row.title || row.id,
          type: row.type || 'PDF',
          url: row.url || '',
          matchScope: row.matchScope || 'COURSE',
        });
      }
    });
    return Array.from(map.values());
  }, [publicMaterials, privateMaterials, materialRows]);

  const duplicateMatches = useMemo(() => {
    if (!open || !existingTemplates?.length) return [];
    return findDuplicateCodeTemplates(existingTemplates, {
      curriculumLevel: watchedLevel,
      code: watchedCode,
      excludeId: initialTemplate?.id || '',
    });
  }, [open, existingTemplates, watchedLevel, watchedCode, initialTemplate?.id]);

  const latestInitialTemplateRef = useRef(initialTemplate);
  latestInitialTemplateRef.current = initialTemplate;
  const initialTemplateKey = initialTemplate?.id ? `edit:${initialTemplate.id}` : 'create';

  useEffect(() => {
    if (!open) return;
    const tpl = latestInitialTemplateRef.current;
    if (tpl) {
      form.setFieldsValue({
        curriculumLevel: tpl.curriculumLevel || 'WONDERS-G5',
        code: tpl.code || '',
        unitNumber: tpl.unitNumber || 1,
        weekNumber: tpl.weekNumber || 1,
        lessonNumber: tpl.lessonNumber || 1,
        orderIndex: tpl.orderIndex || 1,
        unitWeek: tpl.unitWeek || '',
        lessonTitle: tpl.lessonTitle || '',
        objectives: Array.isArray(tpl.objectives)
          ? tpl.objectives.join('\n')
          : tpl.objectives || '',
        readingLessonGoals: tpl.readingLessonGoals || '',
        writingLessonGoals: tpl.writingLessonGoals || '',
        studentPrep: tpl.studentPrep || '',
        homework: tpl.homework || '',
        slideLink: tpl.slideLink || '',
        teacherNotes: tpl.teacherNotes || '',
        templateScope: canOfficial
          ? tpl.templateScope || TEMPLATE_SCOPES.OFFICIAL
          : tpl.templateScope === TEMPLATE_SCOPES.SHARED
          ? TEMPLATE_SCOPES.SHARED
          : TEMPLATE_SCOPES.PERSONAL,
      });
      setMaterialRows(
        Array.isArray(tpl.attachedMaterials) &&
          tpl.attachedMaterials.length > 0
          ? tpl.attachedMaterials.map((m) => ({ ...m }))
          : [{ id: '', title: '', type: 'PDF', url: '', matchScope: 'COURSE', pageLocation: '' }]
      );
    } else {
      form.resetFields();
      form.setFieldsValue({
        curriculumLevel: 'WONDERS-G5',
        code: 'G5-U1W1-L1',
        unitNumber: 1,
        weekNumber: 1,
        lessonNumber: 1,
        orderIndex: 1,
        unitWeek: 'Unit 1 Week 1 Lesson 1',
        lessonTitle: '',
        objectives: '',
        readingLessonGoals: '',
        writingLessonGoals: '',
        studentPrep: '',
        homework: '',
        slideLink: '',
        teacherNotes: '',
        templateScope: canOfficial ? TEMPLATE_SCOPES.OFFICIAL : TEMPLATE_SCOPES.SHARED,
      });
      setMaterialRows([
        { id: '', title: '', type: 'PDF', url: '', matchScope: 'COURSE', pageLocation: '' },
      ]);
    }
  }, [open, initialTemplateKey, canOfficial, form]);

  const handleMaterialSelect = (idx, matId) => {
    onTyping?.();
    setMaterialRows((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const found = combinedMaterialPool.find((m) => String(m.id) === String(matId));
        if (!found) {
          return { ...row, id: '', title: '', type: 'PDF', url: '', matchScope: 'COURSE' };
        }
        return {
          ...row,
          id: found.id,
          title: found.title,
          type: found.type,
          url: found.url,
          matchScope: found.matchScope,
        };
      })
    );
  };

  const handleMaterialPageChange = (idx, pageLocation) => {
    onTyping?.();
    setMaterialRows((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, pageLocation } : row))
    );
  };

  const handleFinish = (values) => {
    const cleanedMaterials = materialRows.filter((r) => r.id && r.title);
    onSubmit?.({
      ...values,
      objectives: parseObjectivesList(values.objectives),
      attachedMaterials: cleanedMaterials,
    });
  };

  return (
    <Modal
      open={open}
      onCancel={onCancel}
      zIndex={zIndex}
      width={isMobile ? 'calc(100vw - 16px)' : 'min(760px, calc(100vw - 32px))'}
      styles={{ body: { overflowX: 'hidden' } }}
      title={
        initialTemplate
          ? isEnglish
            ? `Edit Vault Template — ${initialTemplate.code}`
            : `Chỉnh Sửa Giáo Án Mẫu — ${initialTemplate.code}`
          : isEnglish
          ? 'Create Master Lesson Plan Template'
          : 'Tạo Mới Giáo Án Mẫu Trong Kho'
      }
      footer={[
        <Button key="cancel" onClick={onCancel} style={isMobile ? { minHeight: 40 } : undefined}>
          {isEnglish ? 'Cancel' : 'Hủy'}
        </Button>,
        <Button
          key="save"
          type="primary"
          icon={<SaveOutlined />}
          loading={saving}
          data-testid="btn-save-vault-template-form"
          onClick={() => form.submit()}
          style={isMobile ? { minHeight: 40, fontWeight: 700 } : { fontWeight: 700 }}
        >
          {isEnglish ? 'Save Template' : 'Lưu Giáo Án Mẫu'}
        </Button>,
      ]}
      destroyOnHidden
    >
      {duplicateMatches.length > 0 && (
        <Alert
          type="warning"
          showIcon
          data-testid="alert-duplicate-template-code"
          style={{ marginBottom: 12, borderRadius: 8 }}
          message={
            isEnglish
              ? `Code "${watchedCode}" already exists in this level (${duplicateMatches.length} template${duplicateMatches.length > 1 ? 's' : ''}). Please double-check to avoid duplicate entries.`
              : `Mã "${watchedCode}" đã tồn tại ở cấp độ này (${duplicateMatches.length} mẫu). Vui lòng kiểm tra lại để tránh tạo trùng lặp.`
          }
        />
      )}

      <Form
        form={form}
        layout="vertical"
        onFinish={handleFinish}
        onValuesChange={(changed, all) => {
          onTyping?.();
          if (
            !initialTemplate &&
            (changed.curriculumLevel !== undefined ||
              changed.unitNumber !== undefined ||
              changed.weekNumber !== undefined ||
              changed.lessonNumber !== undefined)
          ) {
            form.setFieldValue(
              'code',
              buildShortTemplateCode({
                curriculumLevel: normalizeVaultLevelCode(all.curriculumLevel),
                unitNumber: all.unitNumber,
                weekNumber: all.weekNumber,
                lessonNumber: all.lessonNumber,
              })
            );
          }
        }}
      >
        <Row gutter={12}>
          <Col xs={24} sm={14}>
            <Form.Item
              name="curriculumLevel"
              label={isEnglish ? 'Curriculum Level' : 'Cấp Độ Chương Trình'}
              rules={[{ required: true }]}
            >
              <Select
                style={{ width: '100%', height: 40 }}
                data-testid="select-vault-form-level"
                options={VAULT_LEVEL_OPTIONS.filter((o) => o.value !== 'ALL').map((o) => ({
                  value: o.value,
                  label: isEnglish ? o.labelEn : o.labelVi,
                }))}
              />
            </Form.Item>
          </Col>
          <Col xs={24} sm={10}>
            <Form.Item
              name="code"
              label={isEnglish ? 'Template Code' : 'Mã Giáo Án Mẫu'}
              rules={[{ required: true }]}
            >
              <Input
                placeholder="G5-U1W1-L5"
                style={{ height: 40, borderRadius: 8 }}
                data-testid="input-vault-form-code"
              />
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={[10, 0]}>
          <Col xs={12} sm={6}>
            <Form.Item name="unitNumber" label="Unit">
              <InputNumber min={1} max={30} style={{ width: '100%', height: 40 }} />
            </Form.Item>
          </Col>
          <Col xs={12} sm={6}>
            <Form.Item name="weekNumber" label="Week">
              <InputNumber min={1} max={20} style={{ width: '100%', height: 40 }} />
            </Form.Item>
          </Col>
          <Col xs={12} sm={6}>
            <Form.Item name="lessonNumber" label="Lesson">
              <InputNumber min={1} max={50} style={{ width: '100%', height: 40 }} />
            </Form.Item>
          </Col>
          <Col xs={12} sm={6}>
            <Form.Item name="orderIndex" label={isEnglish ? 'Order #' : 'Thứ tự #'}>
              <InputNumber min={1} max={200} style={{ width: '100%', height: 40 }} />
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={12}>
          <Col xs={24} sm={10}>
            <Form.Item
              name="unitWeek"
              label={isEnglish ? 'Unit & Week Progress' : 'Tiến Độ Unit & Week'}
            >
              <Input
                placeholder="Unit 1 Week 1 Lesson 5"
                style={{ height: 40, borderRadius: 8 }}
                data-testid="input-vault-form-unit-week"
              />
            </Form.Item>
          </Col>
          <Col xs={24} sm={14}>
            <Form.Item
              name="lessonTitle"
              label={
                isEnglish
                  ? 'Text Set & Essential Question'
                  : 'Chủ Đề Text Set & Câu Hỏi Trọng Tâm'
              }
              rules={[
                {
                  required: true,
                  message: isEnglish
                    ? 'Please enter lesson topic'
                    : 'Vui lòng nhập chủ đề bài học',
                },
              ]}
            >
              <TextArea
                autoSize={{ minRows: 2, maxRows: 4 }}
                placeholder="Essential Question: How can experiencing nature change the way you think about it?"
                style={{ borderRadius: 8 }}
                data-testid="input-vault-form-title"
              />
            </Form.Item>
          </Col>
        </Row>

        <Form.Item
          name="objectives"
          label={
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <span>
                {isEnglish
                  ? 'Lesson Objectives & Phonics (Rich Editor)'
                  : 'Mục Tiêu Bài Học & Ngữ Âm (Trình Soạn Thảo Trực Quan)'}
              </span>
              <Tag color="cyan" style={{ fontSize: 10, margin: 0, padding: '0 6px', borderRadius: 4, whiteSpace: 'nowrap' }}>
                {isEnglish ? '1-Touch Snippets' : 'Phím Tắt 1 Chạm'}
              </Tag>
            </span>
          }
        >
          <SimpleObjectivesEditor
            testId="vault-template-objectives-editor"
            placeholder={
              isEnglish
                ? 'READING\nAnchor Text, T28–T45\nWRITING\nExtended Writing 1, T234–T235'
                : 'READING\nAnchor Text, T28–T45\nWRITING\nExtended Writing 1, T234–T235'
            }
          />
        </Form.Item>

        <Row gutter={12}>
          <Col xs={24} sm={12}>
            <Form.Item
              name="studentPrep"
              label={isEnglish ? 'Student Pre-Class Reading' : 'Học Sinh Đọc Chuẩn Bị'}
            >
              <TextArea
                autoSize={{ minRows: 2, maxRows: 4 }}
                placeholder="Reading Writing Companion pp. 24 - 26, 86, 88 - 89"
                style={{ borderRadius: 8 }}
                data-testid="input-vault-form-student-prep"
              />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12}>
            <Form.Item
              name="homework"
              label={isEnglish ? 'Homework & Practice Tasks' : 'Bài Tập Về Nhà'}
            >
              <TextArea
                autoSize={{ minRows: 2, maxRows: 4 }}
                placeholder="Practice book pp. 5 - 6, 10"
                style={{ borderRadius: 8 }}
                data-testid="input-vault-form-homework"
              />
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={12}>
          <Col xs={24} sm={12}>
            <Form.Item
              name="readingLessonGoals"
              label={isEnglish ? '📖 Reading Lesson Goals' : '📖 Mục Tiêu Đọc Hiểu'}
            >
              <TextArea autoSize={{ minRows: 2, maxRows: 4 }} style={{ borderRadius: 8 }} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12}>
            <Form.Item
              name="writingLessonGoals"
              label={isEnglish ? '✍️ Writing Lesson Goals' : '✍️ Mục Tiêu Kỹ Năng Viết'}
            >
              <TextArea autoSize={{ minRows: 2, maxRows: 4 }} style={{ borderRadius: 8 }} />
            </Form.Item>
          </Col>
        </Row>

        {/* Đính kèm tài liệu PDF/Audio + Ghim số trang */}
        <div
          style={{
            padding: 12,
            borderRadius: 10,
            backgroundColor: '#faf5ff',
            border: '1px solid #e9d5ff',
            marginBottom: 16,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <Space size={6}>
              <FolderOpenOutlined style={{ color: '#7e22ce' }} />
              <Text strong>
                {isEnglish
                  ? 'Attached Session Materials & Page Pins'
                  : 'Tài Liệu Đính Kèm & Ghim Số Trang'}
              </Text>
              <Tag color="purple" style={{ margin: 0 }}>
                {combinedMaterialPool.length} {isEnglish ? 'available' : 'khả dụng'}
              </Tag>
            </Space>
            <Button
              size="small"
              icon={<PlusOutlined />}
              data-testid="btn-vault-form-add-material-row"
              onClick={() =>
                setMaterialRows((prev) => [
                  ...prev,
                  { id: '', title: '', type: 'PDF', url: '', matchScope: 'COURSE', pageLocation: '' },
                ])
              }
            >
              {isEnglish ? 'Add File' : 'Thêm tệp'}
            </Button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {materialRows.map((row, idx) => (
              <Row key={idx} gutter={[8, 8]} align="middle">
                <Col xs={24} sm={13}>
                  <Select
                    showSearch
                    allowClear
                    value={row.id || undefined}
                    onChange={(val) => handleMaterialSelect(idx, val)}
                    placeholder={isEnglish ? 'Choose PDF / Audio...' : 'Chọn sách PDF / Audio...'}
                    style={{ width: '100%' }}
                    optionFilterProp="label"
                    data-testid={`select-vault-form-material-${idx}`}
                    options={combinedMaterialPool.map((m) => ({
                      value: m.id,
                      label: `[${m.matchScope === 'PRIVATE_VAULT' ? 'INTERNAL' : m.type}] ${m.title}`,
                    }))}
                  />
                </Col>
                <Col xs={20} sm={9}>
                  <Input
                    value={row.pageLocation}
                    onChange={(e) => handleMaterialPageChange(idx, e.target.value)}
                    placeholder={isEnglish ? 'e.g. pp. 24 - 26, 86' : 'VD: pp. 24 - 26, 86'}
                    data-testid={`input-vault-form-material-page-${idx}`}
                  />
                </Col>
                <Col xs={4} sm={2} style={{ textAlign: 'right' }}>
                  <Button
                    type="text"
                    danger
                    icon={<DeleteOutlined />}
                    onClick={() =>
                      setMaterialRows((prev) =>
                        prev.length <= 1
                          ? [{ id: '', title: '', type: 'PDF', url: '', matchScope: 'COURSE', pageLocation: '' }]
                          : prev.filter((_, i) => i !== idx)
                      )
                    }
                  />
                </Col>
              </Row>
            ))}
          </div>
        </div>

        <Row gutter={12}>
          <Col xs={24} sm={12}>
            <Form.Item
              name="slideLink"
              label={isEnglish ? 'Presentation Slides Link' : 'Link Slide Trình Chiếu'}
            >
              <Input placeholder="https://docs.google.com/presentation/d/..." style={{ borderRadius: 8 }} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12}>
            <Form.Item
              name="templateScope"
              label={isEnglish ? 'Sharing Scope' : 'Phạm Vi Chia Sẻ Mẫu'}
            >
              <Radio.Group data-testid="radio-vault-form-scope">
                {canOfficial && (
                  <Radio value={TEMPLATE_SCOPES.OFFICIAL}>
                    {isEnglish ? '🏛️ Official' : '🏛️ Mẫu Chuẩn'}
                  </Radio>
                )}
                <Radio value={TEMPLATE_SCOPES.SHARED}>
                  {isEnglish ? '🌐 Shared (Same Level)' : '🌐 Dùng chung cấp độ'}
                </Radio>
                <Radio value={TEMPLATE_SCOPES.PERSONAL}>
                  {isEnglish ? '👤 Personal Only' : '👤 Cá nhân'}
                </Radio>
              </Radio.Group>
            </Form.Item>
          </Col>
        </Row>

        <Form.Item
          name="teacherNotes"
          label={
            isEnglish
              ? 'Internal Teacher Notes (Hidden from students)'
              : 'Ghi Chú Sư Phạm Nội Bộ GV (Học viên không thấy)'
          }
        >
          <TextArea rows={2} style={{ borderRadius: 8 }} />
        </Form.Item>
      </Form>
    </Modal>
  );
}
