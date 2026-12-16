import React, { useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Collapse,
  Drawer,
  Form,
  Input,
  Popconfirm,
  Select,
  Space,
  Tag,
  Typography,
  Upload,
  message,
} from 'antd';
import {
  CheckCircleOutlined,
  CopyOutlined,
  DeleteOutlined,
  DownloadOutlined,
  FileWordOutlined,
  UploadOutlined,
} from '@ant-design/icons';
import { useLanguage } from '../../../core/context/LanguageContext';
import { useIsMobile } from '../../../shared/hooks/useIsMobile';
import { CONTRACT_TYPES } from '../models/contracts.model';
import {
  DEFAULT_OFFICIAL_CONTRACT_TEMPLATE,
  LAK_CONTRACT_MERGE_TAGS,
} from '../models/contractTemplate.model';
import { ContractDocxEngineService } from '../services/ContractDocxEngineService';
import { triggerBrowserBlobDownload } from '../../../shared/utils/privateBinaryTransfer';

const { Text } = Typography;

export const ContractTemplateManagerDrawer = ({
  open,
  onClose,
  templates = [],
  canManageTemplates = false,
  onUploadTemplate,
  onDeleteTemplate,
  onDownloadTemplateBuffer,
}) => {
  const { isEnglish } = useLanguage();
  const isMobile = useIsMobile();
  const [form] = Form.useForm();

  const [selectedFile, setSelectedFile] = useState(null);
  const [inspectionResult, setInspectionResult] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Synchronous return `false` avoids Ant Design async Promise<false> auto-POST behavior
  const handleSelectDocx = (file) => {
    setSelectedFile(file);
    file
      .arrayBuffer()
      .then((buf) => ContractDocxEngineService.inspectTemplateBuffer(buf, isEnglish))
      .then((res) => {
        setInspectionResult(res);
        if (!form.getFieldValue('name')) {
          form.setFieldsValue({ name: file.name.replace(/\.docx$/i, '') });
        }
      })
      .catch((err) => {
        setInspectionResult({
          valid: false,
          placeholders: [],
          knownTags: [],
          customTags: [],
          syntaxErrors: [err?.message || 'Invalid .docx file'],
        });
      });
    return false;
  };

  const handleUploadSubmit = async (values) => {
    if (!selectedFile) {
      message.warning(
        isEnglish ? 'Please select a .docx template file first.' : 'Vui lòng chọn tệp mẫu .docx trước.'
      );
      return;
    }
    if (inspectionResult && !inspectionResult.valid) {
      message.error(
        isEnglish
          ? 'Please fix broken {{tag}} syntax in the Word file before uploading.'
          : 'Tệp Word có lỗi đóng/mở ngoặc {{biến}}, vui lòng sửa trước khi tải lên.'
      );
      return;
    }

    setSubmitting(true);
    try {
      await onUploadTemplate({
        file: selectedFile,
        name: values.name,
        nameEn: values.nameEn || values.name,
        contractType: values.contractType || 'ALL',
        version: values.version || '1.0',
      });
      form.resetFields();
      setSelectedFile(null);
      setInspectionResult(null);
    } catch (err) {
      message.error(
        err?.message ||
          (isEnglish ? 'Failed to upload Word template' : 'Tải lên mẫu hợp đồng thất bại')
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadSample = async (tpl) => {
    try {
      const buf = await onDownloadTemplateBuffer(tpl);
      const blob = new Blob([buf], {
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      });
      triggerBrowserBlobDownload(
        blob,
        tpl.fileName || DEFAULT_OFFICIAL_CONTRACT_TEMPLATE.fileName
      );
    } catch (err) {
      message.error(err?.message || 'Error downloading template');
    }
  };

  return (
    <Drawer
      open={open}
      onClose={submitting ? undefined : onClose}
      width={isMobile ? '100%' : 'min(680px, 100vw)'}
      title={
        <Space>
          <FileWordOutlined style={{ color: '#1d4ed8' }} />
          <span>
            {isEnglish
              ? 'Master Word Contract Templates Vault (IT Admin)'
              : 'Kho Mẫu Hợp Đồng Word Gốc (Độc Quyền IT Admin)'}
          </span>
        </Space>
      }
    >
      <div data-testid="contract-template-manager-drawer">
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16, borderRadius: 8 }}
          message={
            isEnglish
              ? 'Only System Administrators (IT Admin) can upload or modify master legal Word (.docx) templates. Academic & Executive Director select approved templates to draft & sign teacher contracts.'
              : 'Chỉ Quản trị Hệ thống (IT Admin) được phép tải lên hoặc cập nhật Mẫu Hợp đồng Word (.docx) gốc. Giáo vụ và Giám đốc sử dụng các mẫu chuẩn đã phát hành để soạn & duyệt ký hợp đồng.'
          }
        />

        {canManageTemplates && (
          <Card
            size="small"
            title={
              isEnglish
                ? 'Upload New Bilingual Word Template (.docx)'
                : 'Tải Lên Mẫu Hợp Đồng Word Mới (.docx)'
            }
            style={{ marginBottom: 16, borderRadius: 10, borderColor: '#bfdbfe' }}
          >
            <Form form={form} layout="vertical" onFinish={handleUploadSubmit}>
              <Form.Item
                name="name"
                label={isEnglish ? 'Template Display Name' : 'Tên Mẫu Hợp Đồng'}
                rules={[{ required: true }]}
              >
                <Input
                  data-testid="input-template-name"
                  placeholder={
                    isEnglish
                      ? 'e.g. Bilingual Native Teaching Service Agreement 2026'
                      : 'VD: Hợp đồng Dịch vụ Giảng dạy Song ngữ 2026 (v2)'
                  }
                  style={{ height: 40, borderRadius: 8 }}
                />
              </Form.Item>

              <Space style={{ width: '100%', display: 'flex' }} wrap>
                <Form.Item
                  name="contractType"
                  label={isEnglish ? 'Applicable Scope' : 'Áp Dụng Cho Loại HĐ'}
                  initialValue="ALL"
                  style={{ minWidth: 220, flex: 1 }}
                >
                  <Select
                    style={{ height: 40 }}
                    options={[
                      {
                        value: 'ALL',
                        label: isEnglish ? 'All Contract Types' : 'Tất cả loại hợp đồng',
                      },
                      ...CONTRACT_TYPES.map((ct) => ({
                        value: ct.value,
                        label: isEnglish ? ct.labelEn || ct.value : ct.label,
                      })),
                    ]}
                  />
                </Form.Item>
                <Form.Item
                  name="version"
                  label={isEnglish ? 'Version' : 'Phiên Bản'}
                  initialValue="1.1"
                  style={{ width: 110 }}
                >
                  <Input style={{ height: 40, borderRadius: 8 }} />
                </Form.Item>
              </Space>

              <div style={{ marginBottom: 16 }}>
                <Upload.Dragger
                  accept=".docx"
                  multiple={false}
                  maxCount={1}
                  beforeUpload={handleSelectDocx}
                  onRemove={() => {
                    setSelectedFile(null);
                    setInspectionResult(null);
                  }}
                  fileList={selectedFile ? [selectedFile] : []}
                  data-testid="dragger-upload-docx-template"
                  style={{ borderRadius: 8 }}
                >
                  <p className="ant-upload-drag-icon" style={{ marginBottom: 6 }}>
                    <UploadOutlined style={{ fontSize: 24, color: '#1d4ed8' }} />
                  </p>
                  <p style={{ margin: 0, fontWeight: 600 }}>
                    {selectedFile
                      ? selectedFile.name
                      : isEnglish
                        ? 'Click or drag .docx Word template file here'
                        : 'Nhấp hoặc kéo thả file mẫu Word (.docx) có gắn thẻ {{biến}} vào đây'}
                  </p>
                </Upload.Dragger>
              </div>

              {inspectionResult && (
                <Alert
                  type={inspectionResult.valid ? 'success' : 'error'}
                  showIcon
                  style={{ marginBottom: 12, borderRadius: 8 }}
                  data-testid="template-inspection-alert"
                  message={
                    inspectionResult.valid
                      ? isEnglish
                        ? `Detected ${inspectionResult.knownTags.length} standard merge tags (${inspectionResult.customTags.length} custom tags)`
                        : `Quét hợp lệ: Khớp ${inspectionResult.knownTags.length} biến chuẩn hệ thống (${inspectionResult.customTags.length} biến mở rộng)`
                      : isEnglish
                        ? `Template syntax error: ${inspectionResult.syntaxErrors.join('; ')}`
                        : `Lỗi cú pháp thẻ biến: ${inspectionResult.syntaxErrors.join('; ')}`
                  }
                  description={
                    inspectionResult.placeholders.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 6 }}>
                        {inspectionResult.knownTags.map((tg) => (
                          <Tag key={tg} color="green" style={{ margin: 0 }}>
                            {`{{${tg}}}`}
                          </Tag>
                        ))}
                        {inspectionResult.customTags.map((tg) => (
                          <Tag key={tg} color="gold" style={{ margin: 0 }}>
                            {`{{${tg}}}`}
                          </Tag>
                        ))}
                      </div>
                    )
                  }
                />
              )}

              <Button
                type="primary"
                htmlType="submit"
                loading={submitting}
                block
                icon={<CheckCircleOutlined />}
                data-testid="btn-confirm-upload-template"
                style={{ minHeight: 40, borderRadius: 8 }}
              >
                {isEnglish ? 'Publish Word Template to Vault' : 'Lưu & Phát Hành Mẫu Vào Kho'}
              </Button>
            </Form>
          </Card>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16 }}>
          {templates.map((tpl) => (
            <Card
              key={tpl.id}
              size="small"
              data-testid={`template-card-${tpl.id}`}
              style={{ borderRadius: 10, border: '1px solid #e2e8f0' }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ flex: 1, minWidth: 200 }}>
                  <Space wrap size={6}>
                    <Text strong>{isEnglish ? tpl.nameEn || tpl.name : tpl.name}</Text>
                    {tpl.isBuiltInDefault && (
                      <Tag color="blue">{isEnglish ? 'Official Default' : 'Mẫu Chuẩn Mặc Định'}</Tag>
                    )}
                    {!tpl.isBuiltInDefault && tpl.isBuiltInSystem && (
                      <Tag color="default">{isEnglish ? 'System Archive' : 'Mẫu Lịch Sử Hệ Thống'}</Tag>
                    )}
                    <Tag color="cyan">v{tpl.version || '1.0'}</Tag>
                  </Space>
                  <div style={{ fontSize: 12, color: '#64748b', marginTop: 4, wordBreak: 'break-all' }}>
                    {tpl.fileName}
                  </div>
                </div>

                <Space size={6}>
                  <Button
                    icon={<DownloadOutlined />}
                    onClick={() => handleDownloadSample(tpl)}
                    data-testid={`btn-download-template-${tpl.id}`}
                    style={{ minHeight: 40, borderRadius: 8 }}
                  >
                    {isEnglish ? 'Download .docx' : 'Tải mẫu .docx'}
                  </Button>
                  {canManageTemplates && !tpl.isBuiltInDefault && !tpl.isBuiltInSystem && (
                    <Popconfirm
                      title={
                        isEnglish ? 'Delete this custom template?' : 'Xóa mẫu hợp đồng tùy chỉnh này?'
                      }
                      onConfirm={() => onDeleteTemplate(tpl.id)}
                    >
                      <Button
                        danger
                        icon={<DeleteOutlined />}
                        data-testid={`btn-delete-template-${tpl.id}`}
                        style={{ minHeight: 40, minWidth: 40, borderRadius: 8 }}
                      />
                    </Popconfirm>
                  )}
                </Space>
              </div>
            </Card>
          ))}
        </div>

        <Collapse
          items={[
            {
              key: 'dict',
              label: isEnglish
                ? `Standard Merge Tags Dictionary (${LAK_CONTRACT_MERGE_TAGS.length} tags)`
                : `Từ Điển Biến Trộn Tự Động Chuẩn (${LAK_CONTRACT_MERGE_TAGS.length} biến)`,
              children: (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {LAK_CONTRACT_MERGE_TAGS.map((item) => (
                    <div
                      key={item.tag}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '4px 8px',
                        background: '#f8fafc',
                        borderRadius: 6,
                        gap: 8,
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <Tag color="geekblue" style={{ fontFamily: 'monospace' }}>
                          {`{{${item.tag}}}`}
                        </Tag>
                        <Text style={{ fontSize: 12 }}>
                          {isEnglish ? item.labelEn : item.labelVi}
                        </Text>
                      </div>
                      <Button
                        type="text"
                        icon={<CopyOutlined />}
                        style={{ minHeight: 40, minWidth: 40 }}
                        onClick={() => {
                          navigator.clipboard?.writeText(`{{${item.tag}}}`);
                          message.success(`Copied {{${item.tag}}}`);
                        }}
                      />
                    </div>
                  ))}
                </div>
              ),
            },
          ]}
        />
      </div>
    </Drawer>
  );
};

export default ContractTemplateManagerDrawer;
