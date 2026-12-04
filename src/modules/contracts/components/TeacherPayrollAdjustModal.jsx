import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Form,
  AutoComplete,
  Input,
  Select,
  Typography,
  Space,
  Divider,
  Tag,
  Button,
  Radio,
  List,
  Popconfirm,
  Row,
  Col,
} from 'antd';
import {
  EditOutlined,
  DollarOutlined,
  PlusOutlined,
  DeleteOutlined,
  ArrowUpOutlined,
  ArrowDownOutlined,
  BookOutlined,
} from '@ant-design/icons';
import { formatCurrency } from '../../../shared/utils/formatter';
import { ADJUSTMENT_SLIP_TYPES } from '../models/contracts.model';
import { useLanguage } from '../../../core/context/LanguageContext';
import { useIsMobile } from '../../../shared/hooks/useIsMobile';

const { Text } = Typography;

const parseAmountDigits = (val) => {
  const digits = String(val ?? '').replace(/\D/g, '');
  return digits ? Number(digits) : 0;
};

const formatAmountDisplay = (val) => {
  const num = parseAmountDigits(val);
  return num > 0 ? num.toLocaleString('en-US') : '';
};

const QUICK_PRESET_AMOUNTS = [50000, 100000, 200000, 300000, 500000, 1000000];

const buildBankAmountSuggestions = (rawInput) => {
  const num = parseAmountDigits(rawInput);
  let candidates = [];

  if (!num) {
    candidates = QUICK_PRESET_AMOUNTS;
  } else {
    const base = Number(String(num).replace(/0+$/, '')) || num;
    const set = new Set();
    if (num >= 1000 && num <= 500000000) set.add(num);
    for (const mult of [10, 100, 1000, 10000, 100000, 1000000]) {
      const v = base * mult;
      if (v >= 1000 && v <= 500000000) set.add(v);
    }
    candidates = Array.from(set).sort((a, b) => a - b);
  }

  return candidates.map((v) => ({
    value: v.toLocaleString('en-US'),
    label: (
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text strong>{v.toLocaleString('en-US')} đ</Text>
        <Text type="secondary" style={{ fontSize: 11 }}>
          {v >= 1000000
            ? `${Number((v / 1000000).toFixed(2))} triệu`
            : v >= 1000
            ? `${Number((v / 1000).toFixed(2))}k`
            : `${v} đ`}
        </Text>
      </div>
    ),
  }));
};

export const TeacherPayrollAdjustModal = ({
  open,
  payroll,
  initialClassId = '',
  onAddSlip,
  onRemoveSlip,
  onCancel,
}) => {
  const [form] = Form.useForm();
  const { isEnglish } = useLanguage();
  const isMobile = useIsMobile();
  const [submitting, setSubmitting] = useState(false);

  const slips = Array.isArray(payroll?.adjustmentSlips) ? payroll.adjustmentSlips : [];
  const amountWatch = Form.useWatch('amount', form);
  const typeWatch = Form.useWatch('type', form);
  const classIdWatch = Form.useWatch('classId', form);
  const amountOptions = buildBankAmountSuggestions(amountWatch);

  // Danh sách các lớp của Giáo viên để gắn thưởng chuyên cần / khấu trừ đúng từng lớp
  const classOptions = useMemo(() => {
    const map = new Map();
    (payroll?.availableClasses || []).forEach((c) => {
      const cid = String(c?.classId || c?.id || '').trim();
      if (cid) {
        map.set(cid, c.className || cid);
      }
    });
    (payroll?.classBreakdown || []).forEach((cb) => {
      const cid = String(cb?.classId || '').trim();
      if (cid && cid !== 'UNKNOWN' && !map.has(cid)) {
        map.set(cid, cb.className || cid);
      }
    });
    const opts = Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([cid, cname]) => {
        const cleanName = String(cname || '')
          .replace(/\s*\((Zoom|Live Zoom)\)/gi, '')
          .trim();
        return {
          value: cid,
          className: cleanName,
          label:
            cleanName && cleanName !== cid
              ? `${cid} — ${cleanName}`
              : `${isEnglish ? 'Class' : 'Lớp'} ${cid}`,
        };
      });

    opts.push({
      value: '',
      className: '',
      label: isEnglish
        ? 'General Period (All Classes)'
        : 'Chung toàn kỳ (Không gắn riêng lớp)',
    });
    return opts;
  }, [payroll?.availableClasses, payroll?.classBreakdown, isEnglish]);

  useEffect(() => {
    if (open && payroll) {
      const defaultCls =
        initialClassId ||
        (classOptions.length > 1 ? classOptions[0].value : '');
      form.setFieldsValue({
        classId: defaultCls,
        type: ADJUSTMENT_SLIP_TYPES.INCREASE,
        amount: '200,000',
        reason: '',
      });
    }
  }, [open, payroll?.id, initialClassId, classOptions, form]);

  const quickReasonChips = useMemo(() => {
    const clsSuffix = classIdWatch
      ? isEnglish
        ? ` (${classIdWatch})`
        : ` lớp ${classIdWatch}`
      : '';
    if (typeWatch === ADJUSTMENT_SLIP_TYPES.DECREASE) {
      return isEnglish
        ? [
            `Unexcused absence${clsSuffix}`,
            `Late check-in / late evaluation${clsSuffix}`,
          ]
        : [
            `Trừ vắng / nghỉ đột xuất${clsSuffix}`,
            `Trừ vào trễ / nhận xét muộn${clsSuffix}`,
          ];
    }
    return isEnglish
      ? [
          `Full attendance bonus${clsSuffix}`,
          `Substitute / overtime session${clsSuffix}`,
        ]
      : [
          `Thưởng chuyên cần${clsSuffix}`,
          `Phụ cấp dạy thay / tăng ca${clsSuffix}`,
        ];
  }, [typeWatch, classIdWatch, isEnglish]);

  const handleAdd = async () => {
    try {
      const values = await form.validateFields();
      setSubmitting(true);
      const matchedOpt = classOptions.find((o) => o.value === values.classId);
      const saved = await onAddSlip?.({
        payrollRow: payroll,
        classId: values.classId || '',
        className: matchedOpt?.className || '',
        type: values.type,
        amount: parseAmountDigits(values.amount),
        reason: values.reason,
      });
      if (saved) {
        form.setFieldsValue({
          classId: values.classId,
          type: values.type,
          amount: '',
          reason: '',
        });
      }
    } catch {
      // Form validation failed
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      centered
      width={isMobile ? 'calc(100vw - 24px)' : 620}
      open={open}
      onCancel={onCancel}
      styles={{
        body: {
          paddingTop: 8,
          paddingBottom: 6,
          maxHeight: isMobile ? '72vh' : '78vh',
          overflowY: 'auto',
        },
      }}
      footer={
        payroll ? (
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 8,
            }}
          >
            <Space wrap size={10}>
              <Text type="success" strong style={{ fontSize: 13 }}>
                +{formatCurrency(payroll.bonus || 0)}
              </Text>
              <Text type="danger" strong style={{ fontSize: 13 }}>
                -{formatCurrency(payroll.deduction || 0)}
              </Text>
              <Space size={4}>
                <DollarOutlined style={{ color: '#722ed1' }} />
                <Text strong style={{ fontSize: 13 }}>
                  {isEnglish ? 'Net:' : 'Thực lĩnh:'}
                </Text>
                <Text strong style={{ fontSize: 15, color: '#722ed1' }}>
                  {formatCurrency(payroll.totalSalary)}
                </Text>
              </Space>
            </Space>
            <Button type="primary" onClick={onCancel}>
              {isEnglish ? 'Done / Close' : 'Xong / Đóng'}
            </Button>
          </div>
        ) : null
      }
      title={
        <Space size={6}>
          <EditOutlined style={{ color: '#722ed1' }} />
          <span>
            {isEnglish
              ? 'Class Attendance Bonus & Deduction Slips'
              : 'Thưởng Chuyên Cần & Khấu Trừ Theo Lớp'}
          </span>
        </Space>
      }
      destroyOnClose
    >
      {payroll && (
        <>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 6,
              background: '#f0f7ff',
              border: '1px solid #bae0ff',
              borderRadius: 8,
              padding: '6px 10px',
              marginBottom: 10,
            }}
          >
            <Space wrap size={6}>
              <Text strong style={{ fontSize: 13 }}>{payroll.teacherName}</Text>
              <Tag color="blue" style={{ margin: 0 }}>{payroll.month}</Tag>
              <Tag color="geekblue" style={{ margin: 0 }}>
                {payroll.totalSessions} {isEnglish ? 'sess.' : 'buổi'} ×{' '}
                {formatCurrency(payroll.ratePerSession)}
              </Tag>
            </Space>
            <Text type="secondary" style={{ fontSize: 11 }}>
              {isEnglish ? 'Auto-logged per class to Audit Trail' : 'Tự động ghi Audit Log theo lớp'}
            </Text>
          </div>

          <Form
            form={form}
            layout="vertical"
            size="small"
            initialValues={{
              classId: initialClassId || '',
              type: ADJUSTMENT_SLIP_TYPES.INCREASE,
              amount: '200,000',
              reason: '',
            }}
          >
            <Form.Item
              name="classId"
              label={
                <Space size={4}>
                  <BookOutlined style={{ color: '#08979c' }} />
                  <span>
                    {isEnglish
                      ? 'Target Class (Attendance Bonus / Deduction per Class)'
                      : 'Lớp áp dụng (Thưởng chuyên cần / Trừ theo lớp)'}
                  </span>
                </Space>
              }
              style={{ marginBottom: 8 }}
            >
              <Select
                options={classOptions}
                style={{ width: '100%' }}
                data-testid="select-adjust-class"
              />
            </Form.Item>

            <Row gutter={[10, 0]}>
              <Col xs={24} sm={13}>
                <Form.Item
                  name="type"
                  label={isEnglish ? 'Type' : 'Loại phiếu'}
                  rules={[{ required: true }]}
                  style={{ marginBottom: 8 }}
                >
                  <Radio.Group
                    optionType="button"
                    buttonStyle="solid"
                    style={{ width: '100%', display: 'flex' }}
                  >
                    <Radio.Button
                      value={ADJUSTMENT_SLIP_TYPES.INCREASE}
                      style={{
                        flex: 1,
                        textAlign: 'center',
                        whiteSpace: 'nowrap',
                        height: 32,
                        lineHeight: '30px',
                      }}
                      data-testid="radio-adjust-increase"
                    >
                      <ArrowUpOutlined style={{ color: '#52c41a', marginRight: 4 }} />
                      {isEnglish ? 'Increase (+)' : 'Tăng (+)'}
                    </Radio.Button>
                    <Radio.Button
                      value={ADJUSTMENT_SLIP_TYPES.DECREASE}
                      style={{
                        flex: 1,
                        textAlign: 'center',
                        whiteSpace: 'nowrap',
                        height: 32,
                        lineHeight: '30px',
                      }}
                      data-testid="radio-adjust-decrease"
                    >
                      <ArrowDownOutlined style={{ color: '#ff4d4f', marginRight: 4 }} />
                      {isEnglish ? 'Decrease (-)' : 'Giảm (-)'}
                    </Radio.Button>
                  </Radio.Group>
                </Form.Item>
              </Col>
              <Col xs={24} sm={11}>
                <Form.Item
                  name="amount"
                  label={isEnglish ? 'Amount (VND)' : 'Số tiền (VNĐ)'}
                  style={{ marginBottom: 8 }}
                  getValueFromEvent={(val) => formatAmountDisplay(val)}
                  rules={[
                    { required: true, message: isEnglish ? 'Required' : 'Bắt buộc' },
                    {
                      validator: (_, val) =>
                        parseAmountDigits(val) > 0
                          ? Promise.resolve()
                          : Promise.reject(
                              new Error(isEnglish ? 'Must be > 0' : 'Phải > 0')
                            ),
                    },
                  ]}
                >
                  <AutoComplete
                    options={amountOptions}
                    style={{ width: '100%' }}
                    placeholder={isEnglish ? 'Type e.g. 4 -> 400,000' : 'Gõ VD: 4 -> gợi ý 400,000'}
                    data-testid="input-adjust-amount"
                  />
                </Form.Item>
              </Col>
            </Row>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
              {quickReasonChips.map((preset) => (
                <Tag
                  key={preset}
                  color={typeWatch === ADJUSTMENT_SLIP_TYPES.DECREASE ? 'volcano' : 'green'}
                  style={{ margin: 0, cursor: 'pointer', fontSize: 11 }}
                  onClick={() => form.setFieldsValue({ reason: preset })}
                >
                  + {preset}
                </Tag>
              ))}
            </div>

            <Row gutter={[8, 8]} align="bottom">
              <Col xs={24} sm={17}>
                <Form.Item
                  name="reason"
                  label={isEnglish ? 'Reason (Required)' : 'Lý do điều chỉnh (Bắt buộc)'}
                  style={{ marginBottom: 0 }}
                  rules={[
                    {
                      required: true,
                      message: isEnglish ? 'Please enter a reason' : 'Bắt buộc nhập lý do',
                    },
                    {
                      min: 3,
                      message: isEnglish ? 'Min 3 chars' : 'Tối thiểu 3 ký tự',
                    },
                  ]}
                >
                  <Input
                    data-testid="input-adjust-reason"
                    style={{ height: 32 }}
                    placeholder={
                      isEnglish
                        ? 'e.g., Full attendance bonus LH002 or Late check-in...'
                        : 'VD: Thưởng chuyên cần lớp LH002 hoặc Vắng đột xuất...'
                    }
                    onPressEnter={handleAdd}
                  />
                </Form.Item>
              </Col>
              <Col xs={24} sm={7}>
                <Button
                  type="primary"
                  icon={<PlusOutlined />}
                  loading={submitting}
                  onClick={handleAdd}
                  block
                  style={{
                    background: '#722ed1',
                    borderColor: '#722ed1',
                    height: 32,
                    borderRadius: 6,
                  }}
                  data-testid="btn-add-adjust-slip"
                >
                  {isEnglish ? 'Add Slip' : 'Thêm phiếu'}
                </Button>
              </Col>
            </Row>
          </Form>

          <Divider style={{ margin: '10px 0 6px' }}>
            <Text strong style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
              {isEnglish ? `Created Slips (${slips.length})` : `Phiếu đã tạo (${slips.length})`}
            </Text>
          </Divider>

          {slips.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '8px 0', color: '#94a3b8', fontSize: 12 }}>
              {isEnglish ? 'No adjustment slips added yet.' : 'Chưa có phiếu tăng/giảm lương nào.'}
            </div>
          ) : (
            <List
              size="small"
              dataSource={slips}
              style={{ maxHeight: 190, overflowY: 'auto' }}
              renderItem={(slip) => {
                const isIncrease = slip.type === ADJUSTMENT_SLIP_TYPES.INCREASE;
                return (
                  <List.Item
                    key={slip.id}
                    style={{ padding: '6px 4px' }}
                    actions={[
                      <Popconfirm
                        key="del"
                        title={
                          isEnglish
                            ? 'Remove this adjustment slip?'
                            : 'Xóa phiếu điều chỉnh này?'
                        }
                        onConfirm={() =>
                          onRemoveSlip?.({ payrollRow: payroll, slipId: slip.id })
                        }
                        okText={isEnglish ? 'Remove' : 'Xóa'}
                        cancelText={isEnglish ? 'Cancel' : 'Hủy'}
                      >
                        <Button
                          size="small"
                          danger
                          type="text"
                          icon={<DeleteOutlined />}
                          data-testid={`btn-remove-slip-${slip.id}`}
                        />
                      </Popconfirm>,
                    ]}
                  >
                    <List.Item.Meta
                      title={
                        <Space wrap size={6}>
                          {slip.classId ? (
                            <Tag color="cyan" style={{ margin: 0, fontWeight: 700 }}>
                              {slip.classId}
                            </Tag>
                          ) : (
                            <Tag style={{ margin: 0, fontSize: 11 }}>
                              {isEnglish ? 'General' : 'Chung'}
                            </Tag>
                          )}
                          <Tag color={isIncrease ? 'green' : 'red'} style={{ margin: 0 }}>
                            {isIncrease ? '+' : '-'}
                            {formatCurrency(slip.amount)}
                          </Tag>
                          <Text style={{ fontSize: 12 }}>{slip.reason}</Text>
                        </Space>
                      }
                      description={
                        <Text type="secondary" style={{ fontSize: 11 }}>
                          {slip.createdByName} •{' '}
                          {slip.createdAt
                            ? new Date(slip.createdAt).toLocaleString('vi-VN')
                            : ''}
                        </Text>
                      }
                    />
                  </List.Item>
                );
              }}
            />
          )}
        </>
      )}
    </Modal>
  );
};

export default TeacherPayrollAdjustModal;
