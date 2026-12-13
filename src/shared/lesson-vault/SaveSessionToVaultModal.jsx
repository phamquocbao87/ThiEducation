import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Button, Col, Form, Input, InputNumber, Modal, Radio, Row, Select, Typography, message } from 'antd';
import { SaveOutlined } from '@ant-design/icons';
import { useIsMobile } from '../hooks/useIsMobile';
import { LessonPlanVaultService } from './LessonPlanVaultService';
import {
  buildShortTemplateCode,
  canManageOfficialTemplates,
  findDuplicateCodeTemplates,
  normalizeVaultLevelCode,
  parseUnitWeekLessonNumbers,
  TEMPLATE_SCOPES,
  VAULT_LEVEL_OPTIONS,
} from './lessonPlanVault.model';

const { Text } = Typography;

/**
 * Hộp thoại lưu nhanh 1 buổi học đã soạn (từ ClassroomCurriculumPanel hoặc LessonPlanEditorModal)
 * vào Kho Giáo Án Mẫu (`OFFICIAL` cho Quản lý/Giáo vụ/Lesson Planner, `PERSONAL` cho Giáo viên)
 */
export function SaveSessionToVaultModal({
  open,
  cls = null,
  planData = null,
  currentUser = null,
  isEnglish = true,
  onCancel,
  onSaved,
}) {
  const isMobile = useIsMobile();
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);
  const [existingTemplates, setExistingTemplates] = useState([]);
  const userEditedRef = React.useRef(false);
  const latestContextRef = React.useRef({ cls, planData, currentUser });
  latestContextRef.current = { cls, planData, currentUser };

  const watchedLevel = Form.useWatch('curriculumLevel', form);
  const watchedCode = Form.useWatch('code', form);
  const duplicateMatches = useMemo(
    () =>
      open
        ? findDuplicateCodeTemplates(existingTemplates, {
            curriculumLevel: watchedLevel,
            code: watchedCode,
          })
        : [],
    [open, existingTemplates, watchedLevel, watchedCode]
  );

  useEffect(() => {
    if (!open) return undefined;
    let mounted = true;
    const { cls: curCls, currentUser: curUser } = latestContextRef.current;
    LessonPlanVaultService.listTemplates(curUser, { classes: curCls ? [curCls] : null })
      .then((list) => {
        if (mounted) setExistingTemplates(list || []);
      })
      .catch(() => {
        if (mounted) setExistingTemplates([]);
      });
    return () => {
      mounted = false;
    };
  }, [open]);

  const userRole = String(currentUser?.role || '').trim().toLowerCase();
  const canCreateOfficial = canManageOfficialTemplates(userRole);
  const clsId = cls?.id || '';
  const planSessionKey = planData ? `${planData.sessionIndex || 1}:${planData.lessonTitle || ''}` : '';

  useEffect(() => {
    if (!open || !planSessionKey) {
      userEditedRef.current = false;
      return undefined;
    }
    userEditedRef.current = false;
    const { cls: curCls, planData: curPlan } = latestContextRef.current;
    if (!curPlan) return undefined;

    const syncLvlRaw = normalizeVaultLevelCode(
      curCls?.courseLevel || curCls?.level || curCls?.curriculumLevelCode || '',
      `${curCls?.courseName || ''} ${curCls?.name || ''}`
    );
    const initialLvl = syncLvlRaw && syncLvlRaw !== 'GENERAL' ? syncLvlRaw : 'WONDERS-G5';
    const nums = parseUnitWeekLessonNumbers(
      curPlan.unitWeek || '',
      curPlan.sessionIndex || 1
    );
    form.setFieldsValue({
      curriculumLevel: initialLvl,
      templateScope: canCreateOfficial ? TEMPLATE_SCOPES.OFFICIAL : TEMPLATE_SCOPES.PERSONAL,
      unitNumber: nums.unitNumber,
      weekNumber: nums.weekNumber,
      lessonNumber: nums.lessonNumber,
      orderIndex: Number(curPlan.sessionIndex) || nums.lessonNumber || 1,
      code: buildShortTemplateCode({
        curriculumLevel: initialLvl,
        unitNumber: nums.unitNumber,
        weekNumber: nums.weekNumber,
        lessonNumber: nums.lessonNumber,
      }),
      unitWeek:
        curPlan.unitWeek ||
        `Unit ${nums.unitNumber} Week ${nums.weekNumber} Lesson ${nums.lessonNumber}`,
      lessonTitle: curPlan.lessonTitle || '',
    });

    if (syncLvlRaw && syncLvlRaw !== 'GENERAL') return undefined;

    let mounted = true;
    LessonPlanVaultService.resolveClassVaultLevel(curCls)
      .then((lvl) => {
        if (!mounted || userEditedRef.current) return;
        const resolvedLvl = lvl && lvl !== 'ALL' && lvl !== 'GENERAL' ? lvl : initialLvl;
        if (resolvedLvl !== initialLvl) {
          form.setFieldsValue({
            curriculumLevel: resolvedLvl,
            code: buildShortTemplateCode({
              curriculumLevel: resolvedLvl,
              unitNumber: nums.unitNumber,
              weekNumber: nums.weekNumber,
              lessonNumber: nums.lessonNumber,
            }),
          });
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [open, clsId, planSessionKey, canCreateOfficial, form]);

  const handleFinish = async (values) => {
    if (!planData) return;
    setSaving(true);
    try {
      const saved = await LessonPlanVaultService.saveTemplate(
        {
          ...planData,
          id: undefined, // Tạo mới bản ghi mẫu độc lập
          curriculumLevel: values.curriculumLevel,
          templateScope: canCreateOfficial
            ? values.templateScope || TEMPLATE_SCOPES.OFFICIAL
            : values.templateScope === TEMPLATE_SCOPES.SHARED
            ? TEMPLATE_SCOPES.SHARED
            : TEMPLATE_SCOPES.PERSONAL,
          unitNumber: values.unitNumber,
          weekNumber: values.weekNumber,
          lessonNumber: values.lessonNumber,
          orderIndex: values.orderIndex,
          code: values.code,
          unitWeek: values.unitWeek,
          lessonTitle: values.lessonTitle,
          courseId: cls?.courseId || 'ALL',
          sourceClassId: cls?.id || '',
        },
        currentUser
      );
      message.success(
        isEnglish
          ? `Saved "${saved.code}" to Lesson Plan Vault!`
          : `Đã lưu giáo án "${saved.code}" vào Kho Mẫu thành công!`
      );
      onSaved?.(saved);
    } catch (err) {
      message.error(
        err?.message || (isEnglish ? 'Failed to save template' : 'Không thể lưu vào Kho Mẫu')
      );
    } finally {
      setSaving(false);
    }
  };

  const levelSelectOptions = VAULT_LEVEL_OPTIONS.filter((o) => o.value !== 'ALL').map((o) => ({
    value: o.value,
    label: isEnglish ? o.labelEn : o.labelVi,
  }));

  return (
    <Modal
      open={open}
      onCancel={onCancel}
      zIndex={1100}
      width={isMobile ? 'calc(100vw - 16px)' : 'min(580px, calc(100vw - 32px))'}
      title={
        isEnglish
          ? '📥 Save Session Plan to Master Vault'
          : '📥 Lưu Giáo Án Buổi Học Vào Kho Mẫu'
      }
      footer={[
        <Button key="cancel" onClick={onCancel} style={isMobile ? { minHeight: 40 } : undefined}>
          {isEnglish ? 'Cancel' : 'Hủy'}
        </Button>,
        <Button
          key="submit"
          type="primary"
          icon={<SaveOutlined />}
          loading={saving}
          data-testid="btn-confirm-save-to-vault"
          onClick={() => form.submit()}
          style={isMobile ? { minHeight: 40 } : undefined}
        >
          {isEnglish ? 'Save to Vault' : 'Lưu Vào Kho Mẫu'}
        </Button>,
      ]}
      destroyOnHidden
    >
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: duplicateMatches.length > 0 ? 8 : 14, borderRadius: 8 }}
        message={
          canCreateOfficial
            ? isEnglish
              ? 'All objectives, student prep, homework, and attached PDFs (+ page pins) will be stored for 1-click reuse across classes.'
              : 'Toàn bộ mục tiêu, bài đọc chuẩn bị, bài về nhà và các file PDF đính kèm (+ ghim số trang) sẽ được lưu chuẩn để gán 1 chạm cho mọi lớp.'
            : isEnglish
            ? 'This session will be saved to "My Templates" for instant reuse in your classes.'
            : 'Giáo án này sẽ được lưu vào mục "Mẫu Cá Nhân Của Tôi" để Thầy/Cô tái sử dụng nhanh cho các lớp mình dạy.'
        }
      />

      {duplicateMatches.length > 0 && (
        <Alert
          type="warning"
          showIcon
          data-testid="alert-save-vault-duplicate-code"
          style={{ marginBottom: 14, borderRadius: 8 }}
          message={
            isEnglish
              ? `Code "${watchedCode}" already exists in Vault (${duplicateMatches.length} template${duplicateMatches.length > 1 ? 's' : ''}). Saving will create another entry unless you edit the existing one.`
              : `Mã "${watchedCode}" đã tồn tại trong Kho (${duplicateMatches.length} mẫu). Lưu mới sẽ tạo thêm bản ghi — bạn có thể đổi mã hoặc sửa trực tiếp mẫu cũ trong Bulk Apply Pack / Kho Mẫu.`
          }
        />
      )}

      <Form
        form={form}
        layout="vertical"
        onFinish={handleFinish}
        onValuesChange={(changed, all) => {
          userEditedRef.current = true;
          if (
            changed.curriculumLevel !== undefined ||
            changed.unitNumber !== undefined ||
            changed.weekNumber !== undefined ||
            changed.lessonNumber !== undefined
          ) {
            const autoCode = buildShortTemplateCode({
              curriculumLevel: normalizeVaultLevelCode(all.curriculumLevel),
              unitNumber: all.unitNumber,
              weekNumber: all.weekNumber,
              lessonNumber: all.lessonNumber,
            });
            form.setFieldValue('code', autoCode);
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
                options={levelSelectOptions}
                style={{ width: '100%', height: 40 }}
                data-testid="select-save-vault-level"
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
                data-testid="input-save-vault-code"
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

        <Form.Item
          name="unitWeek"
          label={isEnglish ? 'Unit & Week Label' : 'Nhãn Tiến Độ (Unit & Week)'}
        >
          <Input style={{ height: 38, borderRadius: 8 }} />
        </Form.Item>

        <Form.Item
          name="lessonTitle"
          label={isEnglish ? 'Lesson Topic / Essential Question' : 'Chủ Đề & Câu Hỏi Trọng Tâm'}
          rules={[{ required: true }]}
        >
          <Input.TextArea autoSize={{ minRows: 2, maxRows: 3 }} style={{ borderRadius: 8 }} />
        </Form.Item>

        <Form.Item
          name="templateScope"
          label={isEnglish ? 'Sharing Scope' : 'Phạm Vi Chia Sẻ Trong Kho'}
        >
          <Radio.Group data-testid="radio-save-vault-scope">
            {canCreateOfficial && (
              <Radio value={TEMPLATE_SCOPES.OFFICIAL}>
                <Text strong>
                  {isEnglish ? '🏛️ Official School-Wide' : '🏛️ Mẫu Chuẩn Toàn Trung Tâm'}
                </Text>
              </Radio>
            )}
            <Radio value={TEMPLATE_SCOPES.SHARED}>
              <Text strong={!canCreateOfficial}>
                {isEnglish ? '🌐 Shared (Same Level — All teachers)' : '🌐 Dùng chung cấp độ (Mọi GV cùng cấp)'}
              </Text>
            </Radio>
            <Radio value={TEMPLATE_SCOPES.PERSONAL}>
              {isEnglish ? '👤 Personal Only' : '👤 Mẫu Cá Nhân Riêng'}
            </Radio>
          </Radio.Group>
        </Form.Item>
      </Form>
    </Modal>
  );
}
