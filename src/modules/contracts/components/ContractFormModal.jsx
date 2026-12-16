import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Button,
  Checkbox,
  Col,
  Divider,
  Form,
  Input,
  InputNumber,
  Modal,
  Radio,
  Row,
  Select,
  Space,
  Tabs,
  Tag,
  Typography,
  message,
} from 'antd';
import {
  DownloadOutlined,
  EyeOutlined,
  FormOutlined,
  SaveOutlined,
  SendOutlined,
} from '@ant-design/icons';
import { useLanguage } from '../../../core/context/LanguageContext';
import { useIsMobile } from '../../../shared/hooks/useIsMobile';
import {
  CONTRACT_LIFECYCLE_STATUS,
  CONTRACT_TYPES,
  isImmutableSignedContract,
  PHILIPPINE_COMMON_BANKS,
} from '../models/contracts.model';
import {
  computeContractEndDate,
  CONTRACT_FEE_BASIS,
  CONTRACT_TAX_OPTIONS,
  convertUsdToVnd,
  convertVndToUsd,
  DEFAULT_OFFICIAL_CONTRACT_TEMPLATE,
  DEFAULT_SESSION_HOURS,
  DEFAULT_USD_EXCHANGE_RATE,
  formatNumberWithCommas,
  generateNextOfficialContractNo,
  LEGACY_V1_CONTRACT_TEMPLATE,
  mapNationalityBilingual,
  prefillContractFormFromTeacher,
  resolveFeeBasisFromContract,
  resolveTaxOptionFromContract,
  toUpperAsciiName,
} from '../models/contractTemplate.model';
import { ContractBilingualPreviewPane } from './ContractBilingualPreviewPane';

const { Text } = Typography;

export const ContractFormModal = ({
  open,
  onCancel,
  onSaveDraft,
  onSubmitToDirector,
  onPreviewDownloadDocx,
  realTeachers = [],
  existingContracts = [],
  templates = [],
  initialTeacherId = null,
  editingContract = null,
  submitting = false,
}) => {
  const [form] = Form.useForm();
  const { isEnglish } = useLanguage();
  const isMobile = useIsMobile();
  const [activeTab, setActiveTab] = useState('form');

  const watchedValues = Form.useWatch([], form) || {};
  const isRealEdit = Boolean(
    editingContract && editingContract.source !== 'PROFILE_SYNCED'
  );

  const selectedTemplateObj = useMemo(() => {
    const tid = watchedValues.templateId || DEFAULT_OFFICIAL_CONTRACT_TEMPLATE.id;
    return (
      (templates || []).find((t) => t.id === tid) || DEFAULT_OFFICIAL_CONTRACT_TEMPLATE
    );
  }, [templates, watchedValues.templateId]);

  const applyTeacherPrefill = (teacherId) => {
    const matched = realTeachers.find((tch) => tch.id === teacherId || tch.code === teacherId);
    if (!matched) return;
    // Ưu tiên hợp đồng đã ký chính thức (`FULLY_SIGNED` / `Active`) thay vì bản nháp dở dang
    const teacherStored = (existingContracts || []).filter(
      (c) =>
        String(c.teacherId) === String(matched.id) &&
        c.source !== 'PROFILE_SYNCED' &&
        !c.isDeleted
    );
    const officialPrev =
      teacherStored.find((c) => c.status === CONTRACT_LIFECYCLE_STATUS.FULLY_SIGNED) ||
      teacherStored.find((c) => c.status === CONTRACT_LIFECYCLE_STATUS.LEGACY_ACTIVE) ||
      null;

    const curTplId = form.getFieldValue('templateId');
    const prefilled = prefillContractFormFromTeacher(
      matched,
      officialPrev,
      existingContracts
    );
    if (curTplId) {
      prefilled.templateId = curTplId;
    }
    form.setFieldsValue(prefilled);
  };

  useEffect(() => {
    if (!open) return;
    setActiveTab('form');
    form.resetFields();

    if (isRealEdit) {
      const hrs = Number(editingContract.sessionHours || DEFAULT_SESSION_HOURS);
      const hVnd = Number(
        editingContract.hourlyRateVnd ||
          Math.round(Number(editingContract.ratePerSession || 450000) / hrs)
      );
      const fx = Number(editingContract.usdExchangeRate || DEFAULT_USD_EXCHANGE_RATE);
      const hUsd = Number(editingContract.hourlyRateUsd || convertVndToUsd(hVnd, fx));
      const sDate =
        editingContract.signDate ||
        editingContract.startDate ||
        new Date().toISOString().slice(0, 10);
      const tMonths = Number(editingContract.termMonths || 12);

      const resolvedTaxOpt = resolveTaxOptionFromContract(editingContract);
      const resolvedFeeBasis = resolveFeeBasisFromContract(editingContract);

      form.setFieldsValue({
        templateId: editingContract.templateId || DEFAULT_OFFICIAL_CONTRACT_TEMPLATE.id,
        contractNo: editingContract.contractNo || editingContract.id,
        type: editingContract.type || 'Full-time Native',
        signDate: sDate,
        termMonths: tMonths,
        startDate: sDate,
        endDate: computeContractEndDate(sDate, tMonths),
        teacherId: editingContract.teacherId,
        teacherName: editingContract.teacherName,
        teacherEnglishName: editingContract.teacherEnglishName || editingContract.teacherName,
        teacherEmail: editingContract.teacherEmail || '',
        teacherPhone: editingContract.teacherPhone || '',
        teacherFullName: editingContract.teacherFullName || editingContract.teacherName,
        nationalityVi: editingContract.nationalityVi || 'Philippines',
        nationalityEn: editingContract.nationalityEn || 'Filipino',
        passportNo: editingContract.passportNo || '',
        passportIssueDate: editingContract.passportIssueDate || '',
        passportExpiryDate: editingContract.passportExpiryDate || '',
        feeBasis: resolvedFeeBasis,
        taxOption: resolvedTaxOpt,
        taxReviewConfirmed: Boolean(editingContract.taxReviewConfirmed),
        corReferenceNo: editingContract.corReferenceNo || '',
        hasBir2303:
          resolvedTaxOpt === CONTRACT_TAX_OPTIONS.OPTION_B_BIR_5 ||
          Boolean(editingContract.hasBir2303),
        withholdingTaxRate:
          editingContract.withholdingTaxRate !== undefined && editingContract.withholdingTaxRate !== null
            ? Number(editingContract.withholdingTaxRate)
            : resolvedTaxOpt === CONTRACT_TAX_OPTIONS.OPTION_A_DTA_0
              ? 0
              : resolvedTaxOpt === CONTRACT_TAX_OPTIONS.OPTION_B_BIR_5
                ? 5
                : 20,
        birForm2303No: editingContract.birForm2303No || '',
        residentialAddress: editingContract.residentialAddress || '',
        teachingCertificate: editingContract.teachingCertificate || 'TESOL 120h',
        bankAccountHolder: editingContract.bankAccountHolder || '',
        bankAccountNo: editingContract.bankAccountNo || '',
        bankName: editingContract.bankName || '',
        bankSwiftCode: editingContract.bankSwiftCode || '',
        hourlyRateVnd: hVnd,
        usdExchangeRate: fx,
        hourlyRateUsd: hUsd,
        sessionHours: hrs,
        ratePerSession: Math.round(hVnd * hrs),
        minSessionsPerMonth: Number(editingContract.minSessionsPerMonth || 24),
        customMergeValues: { ...(editingContract.customMergeValues || {}) },
        syncBackToTeacherProfile: editingContract.syncBackToTeacherProfile !== false,
      });
      return;
    }

    const targetTid = initialTeacherId || editingContract?.teacherId || realTeachers[0]?.id || '';
    if (targetTid) {
      applyTeacherPrefill(targetTid);
    }
  }, [open, initialTeacherId, editingContract, isRealEdit, realTeachers]);

  const handleVndChange = (val) => {
    const vnd = Number(val) || 0;
    const ex = Number(form.getFieldValue('usdExchangeRate') || DEFAULT_USD_EXCHANGE_RATE);
    const hrs = Number(form.getFieldValue('sessionHours') || DEFAULT_SESSION_HOURS);
    form.setFieldsValue({
      hourlyRateUsd: convertVndToUsd(vnd, ex),
      ratePerSession: Math.round(vnd * hrs),
    });
  };

  const handleExchangeRateChange = (val) => {
    const ex = Number(val) || DEFAULT_USD_EXCHANGE_RATE;
    const vnd = Number(form.getFieldValue('hourlyRateVnd') || 0);
    if (vnd > 0) {
      form.setFieldsValue({
        hourlyRateUsd: convertVndToUsd(vnd, ex),
      });
    }
  };

  // Quy đổi 2 chiều thực sự: chỉnh USD luôn tính ngược lại VNĐ & đơn giá buổi 2h
  const handleUsdChange = (val) => {
    const usd = Number(val) || 0;
    if (usd <= 0) return;
    const ex = Number(form.getFieldValue('usdExchangeRate') || DEFAULT_USD_EXCHANGE_RATE);
    const hrs = Number(form.getFieldValue('sessionHours') || DEFAULT_SESSION_HOURS);
    const computedVnd = convertUsdToVnd(usd, ex);
    form.setFieldsValue({
      hourlyRateVnd: computedVnd,
      ratePerSession: Math.round(computedVnd * hrs),
    });
  };

  const handleSessionHoursChange = (val) => {
    const hrs = Number(val) > 0 ? Number(val) : DEFAULT_SESSION_HOURS;
    const vnd = Number(form.getFieldValue('hourlyRateVnd') || 0);
    form.setFieldsValue({
      ratePerSession: Math.round(vnd * hrs),
    });
  };

  const handleSignDateOrTermChange = (nextSignDate, nextTermMonths) => {
    const sDate = nextSignDate || form.getFieldValue('signDate');
    const tMonths = Number(nextTermMonths ?? form.getFieldValue('termMonths') ?? 12);
    if (!sDate) return;
    const updates = {
      startDate: sDate,
      endDate: computeContractEndDate(sDate, tMonths),
    };
    // Nếu đang tạo mới và đổi sang năm ký khác (VD 2027), tự cập nhật năm trong Số HĐ
    if (!isRealEdit && /^\d{4}-/.test(sDate)) {
      const newYear = Number(sDate.slice(0, 4));
      const curNo = String(form.getFieldValue('contractNo') || '');
      const matchAuto = curNo.match(/^(\d{3})\/(\d{4})\/HĐDV-LAK$/i);
      if (matchAuto && Number(matchAuto[2]) !== newYear) {
        updates.contractNo = generateNextOfficialContractNo(existingContracts, newYear);
      }
    }
    form.setFieldsValue(updates);
  };

  const teacherOptions = useMemo(
    () =>
      realTeachers.map((tch) => ({
        value: tch.id,
        label: `${tch.name} (${tch.englishName || tch.id}) — ${tch.nationality}`,
      })),
    [realTeachers]
  );

  const templateOptions = useMemo(() => {
    const list = templates?.length ? templates : [DEFAULT_OFFICIAL_CONTRACT_TEMPLATE];
    return list.map((tpl) => ({
      value: tpl.id,
      label: isEnglish ? tpl.nameEn || tpl.name : tpl.name,
    }));
  }, [templates, isEnglish]);

  const isLocked = isImmutableSignedContract(editingContract);

  const livePreviewContract = useMemo(() => {
    const signDate = watchedValues.signDate || new Date().toISOString().slice(0, 10);
    const term = Number(watchedValues.termMonths || 12);
    return {
      ...(isRealEdit ? editingContract : {}),
      ...watchedValues,
      startDate: signDate,
      endDate: computeContractEndDate(signDate, term),
    };
  }, [watchedValues, editingContract, isRealEdit]);

  const handleClickSaveDraft = async () => {
    try {
      const vals = form.getFieldsValue(true);
      await onSaveDraft(vals, editingContract);
    } catch {
      // handled by controller
    }
  };

  const handleClickSubmitDirector = async () => {
    try {
      await form.validateFields();
      const vals = form.getFieldsValue(true);
      await onSubmitToDirector(vals, editingContract);
    } catch (errInfo) {
      setActiveTab('form');
      if (errInfo?.errorFields?.length > 0) {
        const firstField = errInfo.errorFields[0].name;
        setTimeout(() => {
          form.scrollToField(firstField, { behavior: 'smooth', block: 'center' });
        }, 80);
        const missingMsg = errInfo.errorFields
          .slice(0, 3)
          .map((ef) => ef.errors?.[0])
          .filter(Boolean)
          .join(' • ');
        message.warning(
          missingMsg ||
            (isEnglish
              ? 'Please complete all required contract fields highlighted in red.'
              : 'Vui lòng điền đầy đủ các trường bắt buộc đang báo đỏ trên Form.')
        );
      }
    }
  };

  return (
    <Modal
      open={open}
      onCancel={onCancel}
      destroyOnHidden
      width={isMobile ? 'calc(100vw - 16px)' : 'min(880px, calc(100vw - 32px))'}
      style={{ top: 36 }}
      styles={{
        body: {
          maxHeight: isMobile ? 'calc(100vh - 265px)' : 'calc(100vh - 220px)',
          overflowY: 'auto',
          paddingRight: 4,
        },
      }}
      title={
        <Space wrap>
          <FormOutlined style={{ color: '#1d4ed8' }} />
          <span>
            {isRealEdit
              ? isEnglish
                ? `Update Contract Draft (${editingContract.contractNo || editingContract.id})`
                : `Cập Nhật Hợp Đồng Giáo Viên (${editingContract.contractNo || editingContract.id})`
              : isEnglish
                ? 'Draft Bilingual Teacher Service Agreement'
                : 'Soạn Hợp Đồng Giảng Dạy Song Ngữ'}
          </span>
        </Space>
      }
      footer={
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <Button
            icon={<DownloadOutlined />}
            onClick={() => onPreviewDownloadDocx?.(livePreviewContract)}
            data-testid="btn-form-preview-docx"
            style={{ minHeight: 40, borderRadius: 8 }}
          >
            {isMobile
              ? '.docx'
              : isEnglish
                ? 'Test Export .docx'
                : 'Tải Bản Xem Thử (.docx)'}
          </Button>
          <Space wrap size={8}>
            <Button onClick={onCancel} style={{ minHeight: 40, borderRadius: 8 }}>
              {isEnglish ? 'Cancel' : 'Đóng'}
            </Button>
            {!isLocked && (
              <>
                <Button
                  icon={<SaveOutlined />}
                  loading={submitting}
                  onClick={handleClickSaveDraft}
                  data-testid="btn-save-contract-draft"
                  style={{ minHeight: 40, borderRadius: 8 }}
                >
                  {isEnglish ? 'Save Draft' : 'Lưu Nháp'}
                </Button>
                <Button
                  type="primary"
                  icon={<SendOutlined />}
                  loading={submitting}
                  onClick={handleClickSubmitDirector}
                  data-testid="btn-submit-contract-director"
                  style={{ minHeight: 40, borderRadius: 8 }}
                >
                  {isMobile
                    ? isEnglish
                      ? 'Submit'
                      : 'Gửi GĐ Duyệt'
                    : isEnglish
                      ? 'Submit to Director for Review'
                      : 'Gửi Giám Đốc Review & Duyệt'}
                </Button>
              </>
            )}
          </Space>
        </div>
      }
    >
      <div data-testid="contract-draft-form-modal">
        {editingContract?.status === CONTRACT_LIFECYCLE_STATUS.RETURNED &&
          editingContract?.directorReturnReason && (
            <Alert
              type="warning"
              showIcon
              data-testid="form-director-return-banner"
              style={{ marginBottom: 12, borderRadius: 8 }}
              message={
                isEnglish
                  ? 'Returned by Executive Director for Revision:'
                  : 'Giám đốc yêu cầu chỉnh sửa lại trước khi ký:'
              }
              description={editingContract.directorReturnReason}
            />
          )}

        <Tabs
          activeKey={activeTab}
          onChange={setActiveTab}
          size="small"
          items={[
            {
              key: 'form',
              label: (
                <Space size={4}>
                  <FormOutlined />
                  <span>
                    {isMobile
                      ? isEnglish
                        ? '1. Contract Form'
                        : '1. Nhập Thông Tin'
                      : isEnglish
                        ? '1. Contract Information Form'
                        : '1. Form Nhập Thông Tin Hợp Đồng'}
                  </span>
                </Space>
              ),
              children: (
                <Form form={form} layout="vertical" disabled={isLocked} scrollToFirstError>
                  {/* CỤM 1: MẪU WORD & THÔNG TIN CHUNG */}
                  <Row gutter={[12, 0]}>
                    <Col xs={24} md={12}>
                      <Form.Item
                        name="templateId"
                        label={isEnglish ? 'Word Template (.docx)' : 'Mẫu Hợp Đồng Word Áp Dụng'}
                        rules={[{ required: true }]}
                      >
                        <Select
                          options={templateOptions}
                          data-testid="select-contract-template"
                          style={{ height: 40 }}
                        />
                      </Form.Item>
                    </Col>
                    <Col xs={24} sm={12} md={6}>
                      <Form.Item
                        name="contractNo"
                        label={isEnglish ? 'Contract No.' : 'Số Hợp Đồng'}
                        rules={[{ required: true }]}
                      >
                        <Input
                          data-testid="input-contract-no"
                          placeholder="001/2026/HĐDV-LAK"
                          style={{ height: 40, borderRadius: 8 }}
                        />
                      </Form.Item>
                    </Col>
                    <Col xs={24} sm={12} md={6}>
                      <Form.Item
                        name="type"
                        label={isEnglish ? 'Contract Category' : 'Phân Loại'}
                        rules={[{ required: true }]}
                      >
                        <Select
                          options={CONTRACT_TYPES.map((ct) => ({
                            value: ct.value,
                            label: isEnglish ? ct.labelEn || ct.value : ct.label,
                          }))}
                          style={{ height: 40 }}
                        />
                      </Form.Item>
                    </Col>
                  </Row>

                  <Row gutter={[12, 0]}>
                    <Col xs={24} md={12}>
                      <Form.Item
                        name="teacherId"
                        label={
                          isEnglish
                            ? 'Select Teacher (Auto-fills Profile Below)'
                            : 'Chọn Giáo Viên (Tự động đổ dữ liệu từ Hồ sơ GV)'
                        }
                        rules={[{ required: true }]}
                      >
                        <Select
                          showSearch
                          disabled={isRealEdit}
                          optionFilterProp="label"
                          options={teacherOptions}
                          onChange={applyTeacherPrefill}
                          data-testid="select-contract-teacher"
                          style={{ height: 40 }}
                        />
                      </Form.Item>
                    </Col>
                    <Col xs={12} md={6}>
                      <Form.Item
                        name="signDate"
                        label={isEnglish ? 'Signing Date' : 'Ngày Ký'}
                        rules={[{ required: true }]}
                      >
                        <Input
                          type="date"
                          onChange={(e) => handleSignDateOrTermChange(e.target.value, undefined)}
                          data-testid="input-contract-signdate"
                          style={{ height: 40, borderRadius: 8 }}
                        />
                      </Form.Item>
                    </Col>
                    <Col xs={12} md={6}>
                      <Form.Item
                        name="termMonths"
                        label={isEnglish ? 'Term (Months)' : 'Hiệu Lực (Tháng)'}
                        initialValue={12}
                      >
                        <InputNumber
                          min={1}
                          max={60}
                          onChange={(val) => handleSignDateOrTermChange(undefined, val)}
                          data-testid="input-contract-term-months"
                          style={{ width: '100%', height: 40, borderRadius: 8 }}
                        />
                      </Form.Item>
                    </Col>
                  </Row>

                  <Divider style={{ margin: '4px 0 12px' }} />

                  {/* CỤM 2: HỒ SƠ PHÁP LÝ GIÁO VIÊN BÊN B */}
                  <Text strong style={{ display: 'block', marginBottom: 8, color: '#0958d9' }}>
                    {isEnglish
                      ? 'Party B — Teacher Legal & Pedagogical Information'
                      : 'Thông Tin Pháp Lý Bên B (Giáo Viên) — Tự Động Đổ & Cho Phép Cập Nhật'}
                  </Text>
                  <Row gutter={[12, 0]}>
                    <Col xs={24} sm={12} md={10}>
                      <Form.Item
                        name="teacherFullName"
                        label={isEnglish ? 'Legal Full Name (Passport)' : 'Họ Và Tên Trên Hộ Chiếu'}
                        rules={[{ required: true }]}
                      >
                        <Input
                          data-testid="input-teacher-legal-name"
                          onChange={(e) => {
                            const curHolder = form.getFieldValue('bankAccountHolder');
                            if (!curHolder) {
                              form.setFieldsValue({
                                bankAccountHolder: toUpperAsciiName(e.target.value),
                              });
                            }
                          }}
                          style={{ height: 40, borderRadius: 8 }}
                        />
                      </Form.Item>
                    </Col>
                    <Col xs={12} sm={6} md={7}>
                      <Form.Item
                        name="nationalityVi"
                        label={isEnglish ? 'Nationality (VI)' : 'Quốc Tịch (Cột VI)'}
                        rules={[{ required: true }]}
                      >
                        <Input
                          data-testid="input-nationality-vi"
                          onChange={(e) => {
                            const mapped = mapNationalityBilingual(e.target.value);
                            form.setFieldsValue({ nationalityEn: mapped.en });
                          }}
                          style={{ height: 40, borderRadius: 8 }}
                        />
                      </Form.Item>
                    </Col>
                    <Col xs={12} sm={6} md={7}>
                      <Form.Item
                        name="nationalityEn"
                        label={isEnglish ? 'Nationality (EN)' : 'Quốc Tịch (Cột EN)'}
                        rules={[{ required: true }]}
                      >
                        <Input
                          data-testid="input-nationality-en"
                          style={{ height: 40, borderRadius: 8 }}
                        />
                      </Form.Item>
                    </Col>
                  </Row>

                  <Row gutter={[12, 0]}>
                    <Col xs={24} sm={8}>
                      <Form.Item
                        name="passportNo"
                        label={isEnglish ? 'Passport No.' : 'Số Hộ Chiếu'}
                        rules={[{ required: true }]}
                      >
                        <Input
                          data-testid="input-passport-no"
                          placeholder="P9823412A"
                          style={{ height: 40, borderRadius: 8 }}
                        />
                      </Form.Item>
                    </Col>
                    <Col xs={12} sm={8}>
                      <Form.Item
                        name="passportIssueDate"
                        label={isEnglish ? 'Passport Issue Date' : 'Ngày Cấp Hộ Chiếu'}
                        rules={[{ required: true }]}
                      >
                        <Input
                          type="date"
                          data-testid="input-passport-issue-date"
                          style={{ height: 40, borderRadius: 8 }}
                        />
                      </Form.Item>
                    </Col>
                    <Col xs={12} sm={8}>
                      <Form.Item
                        name="passportExpiryDate"
                        label={isEnglish ? 'Passport Expiry Date' : 'Ngày Hết Hạn Hộ Chiếu'}
                        rules={[
                          {
                            required:
                              (watchedValues.templateId || DEFAULT_OFFICIAL_CONTRACT_TEMPLATE.id) !==
                              LEGACY_V1_CONTRACT_TEMPLATE.id,
                            message: isEnglish
                              ? 'Enter Passport Expiry Date'
                              : 'Nhập ngày hết hạn Hộ chiếu',
                          },
                        ]}
                      >
                        <Input
                          type="date"
                          data-testid="input-passport-expiry-date"
                          style={{ height: 40, borderRadius: 8 }}
                        />
                      </Form.Item>
                    </Col>
                  </Row>

                  <Row gutter={[12, 0]}>
                    <Col xs={24} sm={10}>
                      <Form.Item
                        name="teacherEmail"
                        label={
                          isEnglish
                            ? 'Official E-Sign Email (Article 6.1)'
                            : 'Email Chính Thức Giao Kết Điện Tử (Điều 6.1)'
                        }
                        rules={[
                          {
                            required: true,
                            type: 'email',
                            message: isEnglish
                              ? 'Enter valid official teacher email'
                              : 'Nhập email chính thức hợp lệ của giáo viên',
                          },
                        ]}
                      >
                        <Input
                          data-testid="input-teacher-email"
                          placeholder="teacher@gmail.com"
                          style={{ height: 40, borderRadius: 8 }}
                        />
                      </Form.Item>
                    </Col>
                    <Col xs={24} sm={6}>
                      <Form.Item
                        name="teacherPhone"
                        label={isEnglish ? 'International Phone' : 'Điện Thoại Quốc Tế'}
                        rules={[
                          {
                            required:
                              (watchedValues.templateId || DEFAULT_OFFICIAL_CONTRACT_TEMPLATE.id) !==
                              LEGACY_V1_CONTRACT_TEMPLATE.id,
                            message: isEnglish ? 'Enter phone number' : 'Nhập số điện thoại',
                          },
                        ]}
                      >
                        <Input
                          data-testid="input-teacher-phone"
                          placeholder="+63 949 494 4754"
                          style={{ height: 40, borderRadius: 8 }}
                        />
                      </Form.Item>
                    </Col>
                    <Col xs={24} sm={8}>
                      <Form.Item
                        name="teachingCertificate"
                        label={isEnglish ? 'Teaching Certificate' : 'Chứng Chỉ Giảng Dạy'}
                        rules={[{ required: true }]}
                      >
                        <Input
                          data-testid="input-teaching-certificate"
                          placeholder="TESOL 120h / TEFL / CELTA"
                          style={{ height: 40, borderRadius: 8 }}
                        />
                      </Form.Item>
                    </Col>
                  </Row>

                  <Form.Item
                    name="residentialAddress"
                    label={isEnglish ? 'Residential Address Abroad' : 'Địa Chỉ Cư Trú Tại Nước Sở Tại'}
                    rules={[{ required: true }]}
                  >
                    <Input
                      data-testid="input-residential-address"
                      placeholder="Street, Barangay/District, City, Country..."
                      style={{ height: 40, borderRadius: 8 }}
                    />
                  </Form.Item>

                  <Divider style={{ margin: '4px 0 12px' }} />

                  {/* CỤM 3: XÁC ĐỊNH NGHĨA VỤ THUẾ TNCN (DẤU TICK A/B/C) & NGÂN HÀNG QUỐC TẾ SWIFT */}
                  <Text strong style={{ display: 'block', marginBottom: 8, color: '#0958d9' }}>
                    {isEnglish
                      ? 'Article 3.1 — Legal PIT Determination (A: 0% Out-of-Scope/DTA • B: 5% Business Service • C: 20% Remuneration) & SWIFT'
                      : 'Điều 3.1 — Xác Định Nghĩa Vụ Thuế TNCN Đã Thẩm Định (A: 0% Ngoài Phạm Vi/DTA • B: 5% KD Dịch Vụ • C: 20% Tiền Công) & SWIFT'}
                  </Text>
                  <Form.Item name="hasBir2303" hidden>
                    <Input />
                  </Form.Item>
                  <Row gutter={[12, 0]} align="top">
                    <Col xs={24} md={14}>
                      <Form.Item
                        name="taxOption"
                        initialValue={CONTRACT_TAX_OPTIONS.OPTION_C_PIT_20}
                        label={
                          isEnglish
                            ? 'Determined PIT Classification at Signing (BIR/TIN is supporting evidence only — NOT an automatic switch)'
                            : 'Phương Án Nghĩa Vụ Thuế Đã Thẩm Định Theo Bản Chất & Nguồn Thu Nhập (BIR/TIN chỉ là chứng cứ hỗ trợ, không tự động áp thuế)'
                        }
                        rules={[{ required: true }]}
                      >
                        <Radio.Group
                          data-testid="radio-tax-option"
                          onChange={(e) => {
                            const nextOpt = e.target.value;
                            const nextRate =
                              nextOpt === CONTRACT_TAX_OPTIONS.OPTION_A_DTA_0
                                ? 0
                                : nextOpt === CONTRACT_TAX_OPTIONS.OPTION_B_BIR_5
                                  ? 5
                                  : 20;
                            form.setFieldsValue({
                              hasBir2303: nextOpt === CONTRACT_TAX_OPTIONS.OPTION_B_BIR_5,
                              withholdingTaxRate: nextRate,
                            });
                          }}
                        >
                          <Space direction="vertical" size={6} style={{ width: '100%' }}>
                            <Radio
                              value={CONTRACT_TAX_OPTIONS.OPTION_A_DTA_0}
                              data-testid="radio-tax-opt-a"
                            >
                              {isEnglish
                                ? 'Option A — 0% Withholding (Determined out of domestic PIT scope or exempt under Art. 14 DTA)'
                                : 'Phương án A — Không khấu trừ 0% (Ngoài phạm vi chịu thuế nội địa hoặc đủ điều kiện miễn theo Điều 14 DTA)'}
                            </Radio>
                            <Radio
                              value={CONTRACT_TAX_OPTIONS.OPTION_B_BIR_5}
                              data-testid="radio-tax-opt-b"
                            >
                              {isEnglish
                                ? 'Option B — 5% Business Service PIT (Determined non-resident business service income under Art. 20 Law 109/2025)'
                                : 'Phương án B — Thuế 5% KD Dịch Vụ (Đã xác định là thu nhập kinh doanh dịch vụ không cư trú — Đ.20 Luật 109/2025)'}
                            </Radio>
                            <Radio
                              value={CONTRACT_TAX_OPTIONS.OPTION_C_PIT_20}
                              data-testid="radio-tax-opt-c"
                            >
                              {isEnglish
                                ? 'Option C — 20% Remuneration PIT (Determined Vietnam-taxable remuneration under Art. 21 Law 109/2025)'
                                : 'Phương án C — Thuế 20% Tiền Công (Đã xác định thuộc diện tiền công/thù lao chịu thuế tại VN — Đ.21 Luật 109/2025)'}
                            </Radio>
                          </Space>
                        </Radio.Group>
                      </Form.Item>
                    </Col>
                    <Col xs={24} sm={8} md={4}>
                      <Form.Item
                        name="withholdingTaxRate"
                        label={isEnglish ? 'PIT at Signing (%)' : 'Thuế Ngày Ký (%)'}
                        rules={[
                          {
                            required: true,
                            message: isEnglish ? '0, 5, or 20%' : 'Nhập % thuế',
                          },
                        ]}
                      >
                        <InputNumber
                          min={0}
                          max={100}
                          precision={0}
                          disabled
                          suffix="%"
                          data-testid="input-withholding-tax-rate"
                          style={{ width: '100%', height: 40, borderRadius: 8 }}
                        />
                      </Form.Item>
                    </Col>
                    <Col xs={24} sm={16} md={6}>
                      {watchedValues.taxOption === CONTRACT_TAX_OPTIONS.OPTION_A_DTA_0 ? (
                        <Form.Item
                          name="corReferenceNo"
                          label={
                            isEnglish
                              ? 'Supporting COR / DTA Ref.'
                              : 'Chứng Cứ Hỗ Trợ COR / DTA'
                          }
                          rules={[
                            {
                              required: true,
                              message: isEnglish
                                ? 'Enter Certificate of Residency / DTA basis ref.'
                                : 'Nhập mã tham chiếu COR / căn cứ DTA',
                            },
                          ]}
                        >
                          <Input
                            data-testid="input-cor-reference-no"
                            placeholder={isEnglish ? 'e.g. BIR-COR-2026-0091' : 'VD: BIR-COR-2026-0091'}
                            style={{ height: 40, borderRadius: 8 }}
                          />
                        </Form.Item>
                      ) : (
                        <Form.Item
                          name="birForm2303No"
                          label={
                            isEnglish
                              ? 'Supporting BIR 2303 / TIN'
                              : 'Chứng Cứ Hỗ Trợ BIR 2303 / TIN'
                          }
                          rules={[
                            {
                              required:
                                watchedValues.taxOption === CONTRACT_TAX_OPTIONS.OPTION_B_BIR_5 ||
                                Boolean(watchedValues.hasBir2303),
                              message: isEnglish
                                ? 'Enter supporting BIR Form 2303 / TIN number'
                                : 'Nhập mã chứng cứ BIR Form 2303 / TIN',
                            },
                          ]}
                        >
                          <Input
                            data-testid="input-bir-2303-no"
                            placeholder={
                              isEnglish
                                ? 'Supporting TIN / BIR 2303 (if any)'
                                : 'Mã TIN / BIR 2303 đính kèm (nếu có)'
                            }
                            style={{ height: 40, borderRadius: 8 }}
                          />
                        </Form.Item>
                      )}
                    </Col>
                  </Row>
                  <Form.Item
                    name="taxReviewConfirmed"
                    valuePropName="checked"
                    initialValue={false}
                    style={{ marginTop: -4, marginBottom: 10 }}
                    rules={[
                      {
                        validator: (_, val) => {
                          const isV1 =
                            (watchedValues.templateId || DEFAULT_OFFICIAL_CONTRACT_TEMPLATE.id) ===
                            LEGACY_V1_CONTRACT_TEMPLATE.id;
                          if (isV1 || val === true) return Promise.resolve();
                          return Promise.reject(
                            new Error(
                              isEnglish
                                ? 'Accounting/Legal review confirmation is required before submitting to Director (Save Draft is allowed while pending review).'
                                : 'Bắt buộc tích xác nhận Kế toán/Pháp chế đã thẩm định phương án thuế trước khi gửi Giám đốc duyệt (có thể bấm Lưu Nháp nếu đang chờ thẩm định).'
                            )
                          );
                        },
                      },
                    ]}
                  >
                    <Checkbox data-testid="chk-tax-review-confirmed">
                      {isEnglish
                        ? 'Accounting / Legal Confirmed: Income nature, source & supporting tax records have been verified (BIR/TIN is supporting evidence, not an automatic switch).'
                        : 'Xác nhận thẩm định Thuế/Pháp chế: Đã đối chiếu bản chất công việc, nguồn thu nhập và hồ sơ chứng cứ (BIR/TIN chỉ là chứng cứ hỗ trợ, không tự động áp thuế).'}
                    </Checkbox>
                  </Form.Item>

                  <Row gutter={[12, 0]}>
                    <Col xs={24} sm={12} md={6}>
                      <Form.Item
                        label={isEnglish ? 'Quick Bank Preset' : 'Chọn Nhanh Ngân Hàng'}
                      >
                        <Select
                          allowClear
                          showSearch
                          optionFilterProp="label"
                          placeholder={isEnglish ? 'Select bank...' : 'Gợi ý NH Philippines...'}
                          data-testid="select-bank-preset"
                          style={{ height: 40 }}
                          options={PHILIPPINE_COMMON_BANKS.map((b) => ({
                            value: b.swiftCode,
                            label: `${b.bankName} (${b.swiftCode})`,
                          }))}
                          onChange={(swift) => {
                            const found = PHILIPPINE_COMMON_BANKS.find(
                              (b) => b.swiftCode === swift
                            );
                            if (found) {
                              form.setFieldsValue({
                                bankName: found.bankName,
                                bankSwiftCode: found.swiftCode,
                              });
                            }
                          }}
                        />
                      </Form.Item>
                    </Col>
                    <Col xs={24} sm={12} md={6}>
                      <Form.Item
                        name="bankAccountHolder"
                        label={isEnglish ? 'Account Holder' : 'Chủ Tài Khoản (IN HOA)'}
                        rules={[{ required: true }]}
                      >
                        <Input
                          data-testid="input-bank-holder"
                          style={{ height: 40, borderRadius: 8 }}
                        />
                      </Form.Item>
                    </Col>
                    <Col xs={12} md={6}>
                      <Form.Item
                        name="bankAccountNo"
                        label={isEnglish ? 'Account Number' : 'Số Tài Khoản'}
                        rules={[{ required: true }]}
                      >
                        <Input
                          data-testid="input-bank-account-no"
                          style={{ height: 40, borderRadius: 8 }}
                        />
                      </Form.Item>
                    </Col>
                    <Col xs={12} md={6}>
                      <Form.Item
                        name="bankSwiftCode"
                        label={isEnglish ? 'SWIFT/BIC Code' : 'Mã SWIFT/BIC'}
                        rules={[{ required: true }]}
                      >
                        <Input
                          data-testid="input-bank-swift"
                          placeholder="BNORPHMM"
                          style={{ height: 40, borderRadius: 8 }}
                        />
                      </Form.Item>
                    </Col>
                  </Row>

                  <Form.Item
                    name="bankName"
                    label={isEnglish ? 'Bank Full Name' : 'Tên Đầy Đủ Ngân Hàng Nhận Thù Lao'}
                    rules={[{ required: true }]}
                  >
                    <Input
                      data-testid="input-bank-name"
                      placeholder="BDO Unibank, Inc. / Bank of the Philippine Islands (BPI)..."
                      style={{ height: 40, borderRadius: 8 }}
                    />
                  </Form.Item>

                  <Divider style={{ margin: '4px 0 12px' }} />

                  {/* CỤM 4: ĐƠN GIÁ GIỜ DẠY, CHỌN DẤU TICK GROSS/NET & QUY ĐỔI BUỔI DẠY */}
                  <Text strong style={{ display: 'block', marginBottom: 8, color: '#0958d9' }}>
                    {isEnglish
                      ? 'Article 2.1 — Hourly Service Fee & Checkbox Basis (GROSS vs NET)'
                      : 'Điều 2.1 — Đơn Giá Thù Lao Giờ Dạy & Chọn Dấu Tick Cơ Chế (GROSS / NET)'}
                  </Text>
                  <Form.Item
                    name="feeBasis"
                    initialValue={CONTRACT_FEE_BASIS.GROSS}
                    label={
                      isEnglish
                        ? 'Fee Tax Basis Checkbox (Auto-checks ☑ in Word Article 2.1)'
                        : 'Chọn Dấu Tick Cơ Chế Đơn Giá Điều 2.1 (Tự động đánh dấu ☑ trong file Word)'
                    }
                    style={{ marginBottom: 10 }}
                  >
                    <Radio.Group data-testid="radio-fee-basis">
                      <Radio value={CONTRACT_FEE_BASIS.GROSS} data-testid="radio-fee-gross">
                        {isEnglish
                          ? 'GROSS (Inclusive of Vietnamese PIT — withheld from fee)'
                          : 'Đơn giá GROSS (Đã bao gồm thuế TNCN — khấu trừ từ thù lao GV)'}
                      </Radio>
                      <Radio value={CONTRACT_FEE_BASIS.NET} data-testid="radio-fee-net">
                        {isEnglish
                          ? 'NET (Exclusive of PIT — LAK grosses up & bears tax)'
                          : 'Đơn giá NET (GV nhận đủ 100% — LAK tự quy đổi Gross-up & nộp thay)'}
                      </Radio>
                    </Radio.Group>
                  </Form.Item>
                  <Row gutter={[12, 0]}>
                    <Col xs={12} sm={6}>
                      <Form.Item
                        name="hourlyRateVnd"
                        label={isEnglish ? 'Hourly Rate (VND)' : 'Đơn Giá Giờ (VNĐ)'}
                        rules={[{ required: true }]}
                      >
                        <InputNumber
                          min={10000}
                          step={5000}
                          onChange={handleVndChange}
                          data-testid="input-hourly-rate-vnd"
                          formatter={(v) => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
                          parser={(v) => v.replace(/\$\s?|(,*)/g, '')}
                          style={{ width: '100%', height: 40, borderRadius: 8 }}
                        />
                      </Form.Item>
                    </Col>
                    <Col xs={12} sm={6}>
                      <Form.Item
                        name="usdExchangeRate"
                        label={isEnglish ? 'Ref. FX (VND/USD)' : 'Tỷ Giá Quy Đổi'}
                        initialValue={DEFAULT_USD_EXCHANGE_RATE}
                      >
                        <InputNumber
                          min={1000}
                          step={100}
                          onChange={handleExchangeRateChange}
                          data-testid="input-usd-exchange-rate"
                          formatter={(v) => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
                          parser={(v) => v.replace(/\$\s?|(,*)/g, '')}
                          style={{ width: '100%', height: 40, borderRadius: 8 }}
                        />
                      </Form.Item>
                    </Col>
                    <Col xs={12} sm={6}>
                      <Form.Item
                        name="hourlyRateUsd"
                        label={isEnglish ? 'Equivalent (USD/hr)' : 'Tương Đương (USD/giờ)'}
                        rules={[{ required: true }]}
                      >
                        <InputNumber
                          min={0.5}
                          step={0.5}
                          onChange={handleUsdChange}
                          data-testid="input-hourly-rate-usd"
                          style={{ width: '100%', height: 40, borderRadius: 8 }}
                        />
                      </Form.Item>
                    </Col>
                    <Col xs={12} sm={6}>
                      <Form.Item
                        name="sessionHours"
                        label={isEnglish ? 'Hours / Session' : 'Giờ / Buổi Lớp'}
                        initialValue={DEFAULT_SESSION_HOURS}
                      >
                        <InputNumber
                          min={0.5}
                          max={6}
                          step={0.5}
                          onChange={handleSessionHoursChange}
                          data-testid="input-session-hours"
                          style={{ width: '100%', height: 40, borderRadius: 8 }}
                        />
                      </Form.Item>
                    </Col>
                  </Row>

                  <div
                    data-testid="clause-2-1-dual-currency-callout"
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                      marginBottom: 10,
                    }}
                  >
                    <div
                      style={{
                        padding: '8px 12px',
                        background: '#f0fdf4',
                        border: '1px solid #bbf7d0',
                        borderRadius: 8,
                        fontSize: 12,
                      }}
                    >
                      <div style={{ fontWeight: 700, color: '#166534', marginBottom: 2 }}>
                        {isEnglish
                          ? '1) EXACT CONTRACT CLAUSE 2.1 OUTPUT IN WORD (.docx) — VND ONLY:'
                          : '1) NỘI DUNG XUẤT VÀO ĐIỀU 2.1 FILE WORD (.docx) — CHỈ ĐỊNH GIÁ BẰNG VNĐ:'}
                      </div>
                      <div>
                        <Tag color="green">VI</Tag>
                        2.1. Đơn giá thù lao ({watchedValues.feeBasis === 'NET' ? 'NET' : 'GROSS'}):{' '}
                        <strong>
                          {formatNumberWithCommas(watchedValues.hourlyRateVnd || 0, 0)} VNĐ / giờ dạy
                          thực tế hoàn thành
                        </strong>{' '}
                        (tương đương{' '}
                        <strong>
                          {formatNumberWithCommas(
                            Math.round(
                              Number(watchedValues.hourlyRateVnd || 0) *
                                Number(watchedValues.sessionHours || DEFAULT_SESSION_HOURS)
                            ),
                            0
                          )}{' '}
                          VNĐ / buổi {watchedValues.sessionHours || DEFAULT_SESSION_HOURS} giờ
                        </strong>
                        ).
                      </div>
                      <div style={{ marginTop: 3 }}>
                        <Tag color="cyan">EN</Tag>
                        2.1. Service Fee Rate ({watchedValues.feeBasis === 'NET' ? 'NET' : 'GROSS'}):{' '}
                        <strong>
                          {formatNumberWithCommas(watchedValues.hourlyRateVnd || 0, 0)} VND per
                          completed teaching hour
                        </strong>{' '}
                        (equivalent to{' '}
                        <strong>
                          {formatNumberWithCommas(
                            Math.round(
                              Number(watchedValues.hourlyRateVnd || 0) *
                                Number(watchedValues.sessionHours || DEFAULT_SESSION_HOURS)
                            ),
                            0
                          )}{' '}
                          VND per {watchedValues.sessionHours || DEFAULT_SESSION_HOURS}-hour session
                        </strong>
                        ).
                      </div>
                    </div>

                    <div
                      style={{
                        padding: '8px 12px',
                        background: '#f8fafc',
                        border: '1px dashed #cbd5e1',
                        borderRadius: 8,
                        fontSize: 12,
                        color: '#475569',
                      }}
                    >
                      <strong>
                        {isEnglish
                          ? '2) INTERNAL ERP BUDGET ESTIMATE ONLY (Not printed in Word Art. 2.1 • Not used as SWIFT settlement FX):'
                          : '2) THAM CHIẾU DỰ TOÁN NGÂN SÁCH NỘI BỘ ERP (Không xuất vào Điều 2.1 file Word • Không dùng làm tỷ giá thanh toán SWIFT):'}
                      </strong>{' '}
                      {formatNumberWithCommas(watchedValues.hourlyRateVnd || 0, 0)} VNĐ (equivalent
                      to {formatNumberWithCommas(watchedValues.hourlyRateUsd || 0, 2)} USD @{' '}
                      {formatNumberWithCommas(
                        watchedValues.usdExchangeRate || DEFAULT_USD_EXCHANGE_RATE,
                        0
                      )}{' '}
                      VNĐ/USD).
                    </div>
                  </div>

                  {/* CỤM 5: CÁC BIẾN MỞ RỘNG NẾU CHỌN MẪU WORD TÙY CHỈNH CỦA ADMIN */}
                  {Array.isArray(selectedTemplateObj?.customTags) &&
                    selectedTemplateObj.customTags.length > 0 && (
                      <>
                        <Divider style={{ margin: '8px 0 12px' }} />
                        <Text
                          strong
                          style={{ display: 'block', marginBottom: 8, color: '#7c3aed' }}
                        >
                          {isEnglish
                            ? 'Custom Template Placeholders'
                            : 'Các Trường Mở Rộng Theo Mẫu Word Tùy Chỉnh'}
                        </Text>
                        <Row gutter={[12, 0]}>
                          {selectedTemplateObj.customTags.map((tag) => (
                            <Col xs={24} sm={12} key={tag}>
                              <Form.Item
                                name={['customMergeValues', tag]}
                                label={`{{${tag}}}`}
                              >
                                <Input
                                  data-testid={`input-custom-tag-${tag}`}
                                  style={{ height: 40, borderRadius: 8 }}
                                />
                              </Form.Item>
                            </Col>
                          ))}
                        </Row>
                      </>
                    )}

                  <Form.Item
                    name="syncBackToTeacherProfile"
                    valuePropName="checked"
                    initialValue={true}
                    style={{ marginBottom: 0 }}
                  >
                    <Checkbox data-testid="chk-sync-teacher-profile">
                      {isEnglish
                        ? 'Sync Passport, Certificate & SWIFT Bank details back to Teacher Profile upon Director approval'
                        : 'Tự động đồng bộ Hộ chiếu, Chứng chỉ & Ngân hàng SWIFT về Hồ sơ Giáo viên sau khi Giám đốc duyệt ký'}
                    </Checkbox>
                  </Form.Item>
                </Form>
              ),
            },
            {
              key: 'preview',
              label: (
                <Space size={4}>
                  <EyeOutlined />
                  <span>
                    {isMobile
                      ? isEnglish
                        ? '2. Preview'
                        : '2. Xem Trước'
                      : isEnglish
                        ? '2. Live Bilingual Agreement Preview'
                        : '2. Xem Trước Hợp Đồng Song Ngữ (2 Cột)'}
                  </span>
                </Space>
              ),
              children: (
                <ContractBilingualPreviewPane
                  contract={livePreviewContract}
                  selectedTemplate={selectedTemplateObj}
                />
              ),
            },
          ]}
        />
      </div>
    </Modal>
  );
};

export default ContractFormModal;
