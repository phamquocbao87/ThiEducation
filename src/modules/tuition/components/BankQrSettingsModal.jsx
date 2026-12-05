import React, { useEffect } from 'react';
import { Modal, Form, Input, Select, Typography, Space } from 'antd';
import { QrcodeOutlined } from '@ant-design/icons';
import {
  DEFAULT_BANK_CONFIG,
  VIETQR_BANKS,
  buildVietQrImageUrl,
} from '../models/tuition.model';
import { useLanguage } from '../../../core/context/LanguageContext';
import { useIsMobile } from '../../../shared/hooks/useIsMobile';

const { Text } = Typography;

export const BankQrSettingsModal = ({
  open = false,
  bankConfig = DEFAULT_BANK_CONFIG,
  saving = false,
  onCancel,
  onSave,
}) => {
  const [form] = Form.useForm();
  const { isEnglish } = useLanguage();
  const isMobile = useIsMobile();

  const watchedValues = Form.useWatch([], form);

  useEffect(() => {
    if (open) {
      form.setFieldsValue({
        bankId: bankConfig?.bankId || 'VCB',
        accountNo: bankConfig?.accountNo || '',
        accountName: bankConfig?.accountName || 'LAK EDUCATION',
        transferPrefix: bankConfig?.transferPrefix || 'LAK',
        paymentGuideVi: bankConfig?.paymentGuideVi || DEFAULT_BANK_CONFIG.paymentGuideVi,
        paymentGuideEn: bankConfig?.paymentGuideEn || DEFAULT_BANK_CONFIG.paymentGuideEn,
      });
    }
  }, [open, bankConfig, form]);

  const previewUrl = buildVietQrImageUrl(watchedValues || bankConfig, {
    amount: 2500000,
    studentId: 'HV801',
    month: '2026-12',
  });

  const handleOk = async () => {
    const vals = await form.validateFields();
    const matchedBank = VIETQR_BANKS.find((b) => b.bankId === vals.bankId);
    onSave({
      ...vals,
      bankShortName: matchedBank?.shortName || vals.bankId,
    });
  };

  return (
    <Modal
      open={open}
      onCancel={onCancel}
      onOk={handleOk}
      confirmLoading={saving}
      width={isMobile ? 'calc(100vw - 24px)' : 580}
      title={
        <Space>
          <QrcodeOutlined style={{ color: '#7e22ce' }} />
          <span>
            {isEnglish
              ? 'Tuition Bank Account & VietQR Settings'
              : 'Cài Đặt Tài Khoản Nhận Học Phí & Mã VietQR'}
          </span>
        </Space>
      }
      okText={isEnglish ? 'Save Settings' : 'Lưu Cấu Hình'}
      cancelText={isEnglish ? 'Cancel' : 'Hủy'}
    >
      <Form form={form} layout="vertical" style={{ marginTop: 12 }}>
        <Form.Item
          name="bankId"
          label={<Text strong>{isEnglish ? 'Receiving Bank (Napas)' : 'Ngân Hàng Nhận Học Phí'}</Text>}
          rules={[{ required: true }]}
        >
          <Select
            style={{ height: 40 }}
            options={VIETQR_BANKS.map((b) => ({
              value: b.bankId,
              label: `${b.shortName} (${b.bankId}) — ${b.fullName}`,
            }))}
          />
        </Form.Item>

        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 12 }}>
          <Form.Item
            name="accountNo"
            label={<Text strong>{isEnglish ? 'Account Number' : 'Số Tài Khoản'}</Text>}
            rules={[{ required: true, message: isEnglish ? 'Required' : 'Nhập số tài khoản' }]}
          >
            <Input
              data-testid="input-bank-account-no"
              placeholder="1029384756"
              style={{ height: 40, borderRadius: 8 }}
            />
          </Form.Item>

          <Form.Item
            name="accountName"
            label={<Text strong>{isEnglish ? 'Account Holder Name' : 'Tên Chủ Tài Khoản'}</Text>}
            rules={[{ required: true }]}
          >
            <Input
              data-testid="input-bank-account-name"
              placeholder="LAK EDUCATION"
              style={{ height: 40, borderRadius: 8 }}
            />
          </Form.Item>
        </div>

        <Form.Item
          name="transferPrefix"
          label={<Text strong>{isEnglish ? 'Transfer Memo Prefix' : 'Tiền Tố Nội Dung Chuyển Khoản'}</Text>}
        >
          <Input placeholder="LAK" style={{ height: 40, borderRadius: 8 }} />
        </Form.Item>

        {previewUrl && (
          <div
            style={{
              background: '#faf5ff',
              border: '1px solid #e9d5ff',
              borderRadius: 10,
              padding: 12,
              textAlign: 'center',
            }}
          >
            <Text strong style={{ display: 'block', marginBottom: 6, color: '#6b21a8', fontSize: 12 }}>
              {isEnglish
                ? 'Live VietQR Preview (Sample: 2,500,000 VND • LAK HV801 202612)'
                : 'Xem Trước Mã VietQR Tự Động (Mẫu: 2.500.000 đ • LAK HV801 202612)'}
            </Text>
            <img
              src={previewUrl}
              alt="VietQR Preview"
              style={{ maxWidth: 180, borderRadius: 8, border: '1px solid #e2e8f0' }}
            />
          </div>
        )}
      </Form>
    </Modal>
  );
};
