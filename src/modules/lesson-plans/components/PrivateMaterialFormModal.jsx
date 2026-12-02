import React from 'react';
import { Input, Modal, Progress, Select, Space, Typography } from 'antd';
import {
  PRIVATE_ACCEPT_ATTR,
  PRIVATE_MATERIAL_CATEGORIES,
} from '../models/lessonPlans.model';

const { Text } = Typography;
const { TextArea } = Input;

export function PrivateMaterialFormModal({
  mode = 'create', // 'create' | 'edit'
  open,
  isEnglish,
  isMobile,
  uploading,
  uploadPercent,
  titleValue,
  onTitleChange,
  categoryValue,
  onCategoryChange,
  descValue,
  onDescChange,
  onFileSelect,
  showProgress,
  onCancel,
  onSubmit,
}) {
  const isCreate = mode === 'create';
  const categoryOptions = PRIVATE_MATERIAL_CATEGORIES.map((c) => ({
    value: c.value,
    label: isEnglish ? c.labelEn : c.labelVi,
  }));

  return (
    <Modal
      open={open}
      onCancel={() => !uploading && onCancel()}
      onOk={onSubmit}
      confirmLoading={uploading}
      width={isMobile ? 'calc(100vw - 24px)' : 520}
      okText={
        isCreate
          ? isEnglish
            ? 'Upload Securely'
            : 'Tải Lên Riêng Tư'
          : isEnglish
          ? 'Save Changes'
          : 'Lưu Thay Đổi'
      }
      cancelText={isEnglish ? 'Cancel' : 'Hủy'}
      title={
        isCreate
          ? isEnglish
            ? 'Upload Private Reference Material'
            : 'Tải Lên Tài Liệu Tham Khảo Riêng Tư'
          : isEnglish
          ? 'Update Private Material'
          : 'Cập Nhật / Thay Thế Tài Liệu Riêng Tư'
      }
      destroyOnHidden
    >
      <Space direction="vertical" size="middle" style={{ width: '100%' }}>
        <div>
          <Text strong style={{ display: 'block', marginBottom: 4 }}>
            {isEnglish ? 'Title' : 'Tiêu đề tài liệu'}
          </Text>
          <Input
            value={titleValue}
            onChange={(e) => onTitleChange(e.target.value)}
            placeholder={
              isEnglish
                ? 'e.g. Wonders G5 Unit 1 Teacher Script'
                : 'VD: Giáo án tham khảo Wonders G5 Unit 1'
            }
          />
        </div>
        <div>
          <Text strong style={{ display: 'block', marginBottom: 4 }}>
            {isEnglish ? 'Category' : 'Nhóm tài liệu'}
          </Text>
          <Select
            style={{ width: '100%' }}
            value={categoryValue}
            onChange={onCategoryChange}
            options={categoryOptions}
          />
        </div>
        <div>
          <Text strong style={{ display: 'block', marginBottom: 4 }}>
            {isEnglish ? 'Description' : 'Mô tả ngắn'}
          </Text>
          <TextArea rows={2} value={descValue} onChange={(e) => onDescChange(e.target.value)} />
        </div>
        <div>
          <Text strong style={{ display: 'block', marginBottom: 4 }}>
            {isCreate
              ? isEnglish
                ? 'Select File (PDF, Office, Image, Audio <= 100MB; MP4 <= 500MB)'
                : 'Chọn tệp (PDF, Office, Ảnh, Audio <= 100MB; MP4 <= 500MB)'
              : isEnglish
              ? 'Replace File Binary (Optional)'
              : 'Thay thế tệp mới (Tùy chọn)'}
          </Text>
          <input
            type="file"
            data-testid={isCreate ? 'input-private-material-file' : 'input-replace-private-file'}
            accept={PRIVATE_ACCEPT_ATTR}
            style={{ maxWidth: '100%' }}
            onChange={(e) => onFileSelect(e.target.files?.[0] || null)}
          />
        </div>
        {uploading && showProgress && <Progress percent={uploadPercent} status="active" />}
      </Space>
    </Modal>
  );
}
