import React, { useEffect } from 'react';
import { Modal, Form, Radio, InputNumber, Select, Input, Typography, Tag } from 'antd';
import {
  ADJUSTMENT_MODES,
  ADJUSTMENT_TYPES,
  computeAdjustmentSlipAmount,
} from '../models/tuition.model';
import { formatCurrency } from '../../../shared/utils/formatter';
import { useLanguage } from '../../../core/context/LanguageContext';
import { useIsMobile } from '../../../shared/hooks/useIsMobile';

const { Text } = Typography;

export const TuitionAdjustmentModal = ({
  open = false,
  billRecord = null,
  saving = false,
  onCancel,
  onSubmit,
}) => {
  const [form] = Form.useForm();
  const { isEnglish } = useLanguage();
  const isMobile = useIsMobile();

  const watchedType = Form.useWatch('type', form) || ADJUSTMENT_TYPES.DISCOUNT;
  const watchedMode = Form.useWatch('mode', form) || ADJUSTMENT_MODES.AMOUNT;
  const watchedRaw = Form.useWatch('rawValue', form) || 0;
  const watchedClassId = Form.useWatch('classId', form) || null;

  useEffect(() => {
    if (open && billRecord) {
      const firstClassId = billRecord.classFeeItems?.[0]?.classId || null;
      form.setFieldsValue({
        type: ADJUSTMENT_TYPES.DISCOUNT,
        mode: ADJUSTMENT_MODES.AMOUNT,
        classId: firstClassId,
        rawValue: 200000,
        reason: '',
      });
    }
  }, [open, billRecord, form]);

  const classItems = billRecord?.classFeeItems || [];
  const targetCls = classItems.find((c) => String(c.classId) === String(watchedClassId));
  const baseFeeRef = targetCls
    ? Number(targetCls.feePerMonth) || 0
    : Number(billRecord?.classFeeTotal) || 0;
  const previewAmount = computeAdjustmentSlipAmount(
    { mode: watchedMode, rawValue: watchedRaw },
    baseFeeRef
  );
  const currentDue = Number(billRecord?.amountDue) || 0;
  const nextDue = Math.max(
    0,
    currentDue + (watchedType === ADJUSTMENT_TYPES.SURCHARGE ? previewAmount : -previewAmount)
  );

  const handleOk = async () => {
    const vals = await form.validateFields();
    onSubmit(billRecord, vals);
  };

  return (
    <Modal
      open={open}
      onCancel={onCancel}
      onOk={handleOk}
      confirmLoading={saving}
      width={isMobile ? 'calc(100vw - 24px)' : 540}
      title={
        isEnglish
          ? `Adjust Tuition (+/-) — ${billRecord?.name || ''} (${billRecord?.studentCode || ''})`
          : `Điều Chỉnh Học Phí (+/-) — ${billRecord?.name || ''} (${billRecord?.studentCode || ''})`
      }
      okText={isEnglish ? 'Apply Adjustment' : 'Áp Dụng Điều Chỉnh'}
      cancelText={isEnglish ? 'Cancel' : 'Hủy'}
      okButtonProps={{ style: { backgroundColor: '#7e22ce', borderColor: '#7e22ce' } }}
    >
      <Form form={form} layout="vertical" style={{ marginTop: 12 }}>
        <Form.Item
          name="type"
          label={<Text strong>{isEnglish ? 'Adjustment Type' : 'Loại Điều Chỉnh'}</Text>}
        >
          <Radio.Group buttonStyle="solid" style={{ width: '100%', display: 'flex' }}>
            <Radio.Button
              value={ADJUSTMENT_TYPES.DISCOUNT}
              data-testid="radio-adjust-discount"
              style={{ flex: 1, textAlign: 'center', fontWeight: 700 }}
            >
              {isEnglish ? '− Discount / Scholarship' : '− Giảm Học Phí / Ưu Đãi'}
            </Radio.Button>
            <Radio.Button
              value={ADJUSTMENT_TYPES.SURCHARGE}
              data-testid="radio-adjust-surcharge"
              style={{ flex: 1, textAlign: 'center', fontWeight: 700 }}
            >
              {isEnglish ? '+ Surcharge / Extra' : '+ Tăng / Phụ Thu'}
            </Radio.Button>
          </Radio.Group>
        </Form.Item>

        {classItems.length > 0 && (
          <Form.Item
            name="classId"
            label={<Text strong>{isEnglish ? 'Target Class' : 'Áp Dụng Cho Lớp Học'}</Text>}
          >
            <Select
              style={{ height: 40 }}
              options={[
                ...classItems.map((c) => ({
                  value: c.classId,
                  label: `${c.classId} • ${c.className} (${formatCurrency(c.feePerMonth)})`,
                })),
              ]}
            />
          </Form.Item>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 12 }}>
          <Form.Item
            name="mode"
            label={<Text strong>{isEnglish ? 'Calculation Mode' : 'Cách Tính'}</Text>}
          >
            <Select
              style={{ height: 40 }}
              options={[
                {
                  value: ADJUSTMENT_MODES.AMOUNT,
                  label: isEnglish ? 'Fixed Amount (VND)' : 'Số tiền cố định (VNĐ)',
                },
                {
                  value: ADJUSTMENT_MODES.PERCENT,
                  label: isEnglish ? 'Percentage (%) of Class Fee' : 'Theo tỷ lệ % học phí lớp',
                },
              ]}
            />
          </Form.Item>

          <Form.Item
            name="rawValue"
            label={
              <Text strong>
                {watchedMode === ADJUSTMENT_MODES.PERCENT
                  ? isEnglish
                    ? 'Percentage (%)'
                    : 'Mức Phần Trăm (%)'
                  : isEnglish
                  ? 'Amount (VND)'
                  : 'Số Tiền Điều Chỉnh (VNĐ)'}
              </Text>
            }
            rules={[{ required: true, message: isEnglish ? 'Required' : 'Nhập giá trị' }]}
          >
            <InputNumber
              min={1}
              max={watchedMode === ADJUSTMENT_MODES.PERCENT ? 100 : 100000000}
              step={watchedMode === ADJUSTMENT_MODES.PERCENT ? 5 : 50000}
              formatter={(v) =>
                watchedMode === ADJUSTMENT_MODES.PERCENT
                  ? `${v || ''}%`
                  : `${v || ''}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
              }
              parser={(v) => String(v || '').replace(/[^\d]/g, '')}
              data-testid="input-tuition-adjust-value"
              style={{
                width: '100%',
                height: 40,
                borderRadius: 8,
                display: 'flex',
                alignItems: 'center',
              }}
            />
          </Form.Item>
        </div>

        <Form.Item
          name="reason"
          label={
            <Text strong>
              {isEnglish ? 'Reason (Logged in Audit Trail)' : 'Lý Do Điều Chỉnh (Lưu Lịch Sử Kiểm Toán)'}
            </Text>
          }
          rules={[
            {
              required: true,
              message: isEnglish
                ? 'Please enter the adjustment reason'
                : 'Vui lòng nhập rõ lý do điều chỉnh học phí',
            },
          ]}
        >
          <Input.TextArea
            rows={2}
            data-testid="input-tuition-adjust-reason"
            placeholder={
              isEnglish
                ? 'e.g. 10% sibling discount, mid-month pro-rata enrollment...'
                : 'VD: Ưu đãi 10% anh chị em ruột, vào học giữa tháng...'
            }
          />
        </Form.Item>

        <div
          style={{
            padding: '10px 14px',
            borderRadius: 10,
            backgroundColor: '#f8fafc',
            border: '1px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <div>
            <Text type="secondary" style={{ fontSize: 12, display: 'block' }}>
              {isEnglish ? 'Adjustment Impact:' : 'Mức thay đổi:'}
            </Text>
            <Tag
              color={watchedType === ADJUSTMENT_TYPES.SURCHARGE ? 'volcano' : 'green'}
              style={{ fontWeight: 700, fontSize: 13, margin: '2px 0 0' }}
            >
              {watchedType === ADJUSTMENT_TYPES.SURCHARGE ? '+' : '−'}
              {formatCurrency(previewAmount)}
            </Tag>
          </div>
          <div style={{ textAlign: 'right' }}>
            <Text type="secondary" style={{ fontSize: 12, display: 'block' }}>
              {isEnglish ? 'New Tuition Due:' : 'Tổng phải đóng sau điều chỉnh:'}
            </Text>
            <Text strong style={{ fontSize: 16, color: '#7e22ce', whiteSpace: 'nowrap' }}>
              {formatCurrency(nextDue)}
            </Text>
          </div>
        </div>
      </Form>
    </Modal>
  );
};
