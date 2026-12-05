import React, { useState } from 'react';
import {
  Card,
  Row,
  Col,
  Button,
  Tag,
  Typography,
  Space,
  Modal,
  Form,
  Input,
  InputNumber,
  Select,
  Popconfirm,
  Empty,
} from 'antd';
import {
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  CheckOutlined,
  CloseOutlined,
  ShoppingOutlined,
} from '@ant-design/icons';
import {
  TOPUP_CATEGORIES,
  TOPUP_REQUEST_STATUS,
  getTopUpCategoryMeta,
} from '../models/tuition.model';
import { formatCurrency } from '../../../shared/utils/formatter';
import { useLanguage } from '../../../core/context/LanguageContext';
import { useIsMobile } from '../../../shared/hooks/useIsMobile';

const { Text, Title } = Typography;

export const TopUpCatalogTab = ({
  catalogItems = [],
  ledgerRows = [],
  canManage = false,
  saving = false,
  onSaveCatalogItem,
  onDeleteCatalogItem,
  onResolveStudentRequest,
}) => {
  const { isEnglish } = useLanguage();
  const isMobile = useIsMobile();
  const [form] = Form.useForm();
  const [editingAddon, setEditingAddon] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);

  const pendingRequests = [];
  (ledgerRows || []).forEach((bill) => {
    (bill.pendingTopupRequests || []).forEach((req) => {
      if (req.status === TOPUP_REQUEST_STATUS.PENDING) {
        pendingRequests.push({ bill, req });
      }
    });
  });

  const openCreate = () => {
    setEditingAddon(null);
    form.setFieldsValue({
      code: '',
      titleVi: '',
      titleEn: '',
      category: TOPUP_CATEGORIES.DIGITAL_ACCOUNT,
      unitPrice: 450000,
      unitLabelVi: '1 năm',
      unitLabelEn: '1 year',
      descriptionVi: '',
      descriptionEn: '',
    });
    setModalOpen(true);
  };

  const openEdit = (item) => {
    setEditingAddon(item);
    form.setFieldsValue({
      code: item.code,
      titleVi: item.titleVi,
      titleEn: item.titleEn || item.titleVi,
      category: item.category || TOPUP_CATEGORIES.DIGITAL_ACCOUNT,
      unitPrice: Number(item.unitPrice) || 0,
      unitLabelVi: item.unitLabelVi || '1 gói',
      unitLabelEn: item.unitLabelEn || '1 item',
      descriptionVi: item.descriptionVi || '',
      descriptionEn: item.descriptionEn || '',
    });
    setModalOpen(true);
  };

  const handleSubmitModal = async () => {
    const vals = await form.validateFields();
    await onSaveCatalogItem({
      ...(editingAddon || {}),
      ...vals,
    });
    setModalOpen(false);
  };

  return (
    <div data-testid="topup-catalog-tab">
      {/* 1. Danh sách Yêu cầu đăng ký mua Top-Up từ Học viên (Chờ duyệt) */}
      {pendingRequests.length > 0 && (
        <Card
          bordered={false}
          style={{
            marginBottom: 18,
            borderRadius: 12,
            borderLeft: '4px solid #0284c7',
            backgroundColor: '#f0f9ff',
          }}
          styles={{ body: { padding: isMobile ? '12px 14px' : '14px 18px' } }}
          data-testid="pending-topup-requests-panel"
        >
          <Text strong style={{ fontSize: 14, color: '#0369a1', display: 'block', marginBottom: 10 }}>
            🛒{' '}
            {isEnglish
              ? `Pending Student Top-Up Requests (${pendingRequests.length})`
              : `Yêu Cầu Học Viên Đăng Ký Mua Gói Top-Up (${pendingRequests.length})`}
          </Text>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {pendingRequests.map(({ bill, req }) => (
              <div
                key={req.id}
                data-testid={`pending-topup-req-${req.id}`}
                style={{
                  background: '#ffffff',
                  borderRadius: 10,
                  padding: '10px 12px',
                  border: '1px solid #bae6fd',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: isMobile ? 'stretch' : 'center',
                  flexDirection: isMobile ? 'column' : 'row',
                  gap: 10,
                }}
              >
                <div>
                  <Space size={6} wrap>
                    <Tag color="blue" style={{ margin: 0, fontWeight: 700 }}>
                      {bill.studentCode}
                    </Tag>
                    <Text strong>{bill.name}</Text>
                    <Tag color="purple" style={{ margin: 0, fontWeight: 700 }}>
                      {isEnglish ? req.titleEn || req.titleVi : req.titleVi} × {req.quantity || 1}
                    </Tag>
                    <Text strong style={{ color: '#7e22ce', whiteSpace: 'nowrap' }}>
                      {formatCurrency((Number(req.unitPrice) || 0) * (Number(req.quantity) || 1))}
                    </Text>
                  </Space>
                  {req.studentNote && (
                    <div style={{ fontSize: 12, color: '#475569', marginTop: 2 }}>
                      💬 {req.studentNote}
                    </div>
                  )}
                </div>

                {canManage && (
                  <Space size={8} style={{ width: isMobile ? '100%' : 'auto' }}>
                    <Button
                      type="primary"
                      icon={<CheckOutlined />}
                      onClick={() => onResolveStudentRequest(bill, req.id, true)}
                      data-testid={`btn-approve-topup-req-${req.id}`}
                      style={{
                        backgroundColor: '#16a34a',
                        borderColor: '#16a34a',
                        borderRadius: 8,
                        minHeight: isMobile ? 40 : 34,
                        fontWeight: 700,
                        flex: 1,
                      }}
                    >
                      {isEnglish ? 'Approve & Add to Bill' : 'Duyệt & Cộng Học Phí'}
                    </Button>
                    <Button
                      danger
                      icon={<CloseOutlined />}
                      onClick={() => onResolveStudentRequest(bill, req.id, false)}
                      style={{ borderRadius: 8, minHeight: isMobile ? 40 : 34 }}
                    >
                      {isEnglish ? 'Decline' : 'Từ chối'}
                    </Button>
                  </Space>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* 2. Header Kho Danh Mục Top-Up */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 10,
          marginBottom: 14,
        }}
      >
        <div>
          <Title level={5} style={{ margin: 0, color: '#3b0764' }}>
            <ShoppingOutlined style={{ color: '#7e22ce', marginRight: 8 }} />
            {isEnglish
              ? 'Add-on & Top-Up Packages Catalog (IXL, Raz-Kids, Textbooks...)'
              : 'Danh Mục Gói Top-Up Chuẩn (Tài Khoản IXL, Raz-Kids, Sách & Lệ Phí)'}
          </Title>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {isEnglish
              ? 'Manage learning accounts & materials that can be added directly into student tuition bills.'
              : 'Quản lý các gói tài khoản & học liệu để học viên đăng ký hoặc Giáo vụ/GĐ/Admin gán vào học phí.'}
          </Text>
        </div>

        {canManage && (
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={openCreate}
            data-testid="btn-create-topup-catalog"
            style={{
              backgroundColor: '#7e22ce',
              borderColor: '#7e22ce',
              borderRadius: 8,
              minHeight: 40,
              fontWeight: 700,
              width: isMobile ? '100%' : 'auto',
            }}
          >
            {isEnglish ? 'New Top-Up Package' : 'Thêm Gói Top-Up Mới'}
          </Button>
        )}
      </div>

      {catalogItems.length === 0 ? (
        <Empty description={isEnglish ? 'No packages yet' : 'Chưa có gói Top-Up nào'} />
      ) : (
        <Row gutter={[16, 16]}>
          {catalogItems.map((item) => {
            const meta = getTopUpCategoryMeta(item.category, isEnglish);
            return (
              <Col xs={24} sm={12} lg={8} key={item.id}>
                <Card
                  bordered={false}
                  data-testid={`topup-catalog-card-${item.id}`}
                  style={{
                    borderRadius: 12,
                    border: '1px solid #e9d5ff',
                    height: '100%',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.03)',
                  }}
                  styles={{
                    body: {
                      padding: 16,
                      display: 'flex',
                      flexDirection: 'column',
                      height: '100%',
                      gap: 8,
                    },
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <Tag color={meta.color} style={{ margin: 0, fontWeight: 700 }}>
                      {meta.icon} {meta.label}
                    </Tag>
                    <Tag style={{ margin: 0, fontWeight: 600 }}>{item.code}</Tag>
                  </div>

                  <Text strong style={{ fontSize: 15, color: '#0f172a' }}>
                    {isEnglish ? item.titleEn || item.titleVi : item.titleVi}
                  </Text>

                  <Text type="secondary" style={{ fontSize: 12, flex: 1 }}>
                    {isEnglish
                      ? item.descriptionEn || item.descriptionVi || '—'
                      : item.descriptionVi || '—'}
                  </Text>

                  <div
                    style={{
                      marginTop: 'auto',
                      paddingTop: 10,
                      borderTop: '1px dashed #e2e8f0',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <div style={{ whiteSpace: 'nowrap' }}>
                      <Text strong style={{ fontSize: 16, color: '#7e22ce', whiteSpace: 'nowrap' }}>
                        {formatCurrency(item.unitPrice)}
                      </Text>
                      <Text type="secondary" style={{ fontSize: 11, marginLeft: 4, whiteSpace: 'nowrap' }}>
                        / {isEnglish ? item.unitLabelEn || 'pkg' : item.unitLabelVi || 'gói'}
                      </Text>
                    </div>

                    {canManage && (
                      <Space size={4}>
                        <Button
                          size="small"
                          icon={<EditOutlined />}
                          onClick={() => openEdit(item)}
                          data-testid={`btn-edit-topup-${item.id}`}
                        />
                        <Popconfirm
                          title={isEnglish ? 'Delete this package?' : 'Xóa gói Top-Up này?'}
                          onConfirm={() => onDeleteCatalogItem(item.id)}
                        >
                          <Button
                            size="small"
                            danger
                            icon={<DeleteOutlined />}
                            data-testid={`btn-delete-topup-${item.id}`}
                          />
                        </Popconfirm>
                      </Space>
                    )}
                  </div>
                </Card>
              </Col>
            );
          })}
        </Row>
      )}

      <Modal
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={handleSubmitModal}
        confirmLoading={saving}
        width={isMobile ? 'calc(100vw - 24px)' : 540}
        title={
          editingAddon
            ? isEnglish
              ? 'Edit Top-Up Package'
              : 'Chỉnh Sửa Gói Top-Up'
            : isEnglish
            ? 'Create New Top-Up Package'
            : 'Tạo Mới Gói Top-Up (IXL / Học Liệu / Khác)'
        }
        okText={isEnglish ? 'Save Package' : 'Lưu Gói Top-Up'}
        cancelText={isEnglish ? 'Cancel' : 'Hủy'}
      >
        <Form form={form} layout="vertical" style={{ marginTop: 12 }}>
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 12 }}>
            <Form.Item
              name="code"
              label={<Text strong>{isEnglish ? 'Package Code' : 'Mã Gói'}</Text>}
              rules={[{ required: true }]}
            >
              <Input
                data-testid="input-catalog-code"
                placeholder="IXL-12M"
                style={{ height: 40, borderRadius: 8 }}
              />
            </Form.Item>

            <Form.Item
              name="category"
              label={<Text strong>{isEnglish ? 'Category' : 'Phân Loại'}</Text>}
              rules={[{ required: true }]}
            >
              <Select
                style={{ height: 40 }}
                options={[
                  {
                    value: TOPUP_CATEGORIES.DIGITAL_ACCOUNT,
                    label: isEnglish ? 'Digital Account (IXL / App)' : 'Tài khoản học tập (IXL / App)',
                  },
                  {
                    value: TOPUP_CATEGORIES.TEXTBOOK,
                    label: isEnglish ? 'Printed Books & Kits' : 'Sách & Học liệu',
                  },
                  {
                    value: TOPUP_CATEGORIES.EXAM_FEE,
                    label: isEnglish ? 'Exam & Certificate' : 'Thi thử & Chứng chỉ',
                  },
                  {
                    value: TOPUP_CATEGORIES.OTHER,
                    label: isEnglish ? 'Other Service' : 'Dịch vụ khác',
                  },
                ]}
              />
            </Form.Item>
          </div>

          <Form.Item
            name="titleVi"
            label={<Text strong>{isEnglish ? 'Package Name (Vietnamese)' : 'Tên Gói (Tiếng Việt)'}</Text>}
            rules={[{ required: true }]}
          >
            <Input
              data-testid="input-catalog-title-vi"
              placeholder="VD: Tài khoản IXL Learning (12 tháng)"
              style={{ height: 40, borderRadius: 8 }}
            />
          </Form.Item>

          <Form.Item
            name="titleEn"
            label={<Text strong>{isEnglish ? 'Package Name (English)' : 'Tên Gói (Tiếng Anh)'}</Text>}
          >
            <Input
              data-testid="input-catalog-title-en"
              placeholder="e.g. IXL Learning Account (12 Months)"
              style={{ height: 40, borderRadius: 8 }}
            />
          </Form.Item>

          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 12 }}>
            <Form.Item
              name="unitPrice"
              label={<Text strong>{isEnglish ? 'Unit Price (VND)' : 'Đơn Giá (VNĐ)'}</Text>}
              rules={[{ required: true }]}
            >
              <InputNumber
                min={0}
                step={50000}
                formatter={(v) => `${v || ''}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
                parser={(v) => String(v || '').replace(/[^\d]/g, '')}
                data-testid="input-catalog-price"
                style={{ width: '100%', height: 40, borderRadius: 8, display: 'flex', alignItems: 'center' }}
              />
            </Form.Item>

            <Form.Item
              name="unitLabelVi"
              label={<Text strong>{isEnglish ? 'Unit Label' : 'Đơn Vị / Thời Hạn'}</Text>}
            >
              <Input placeholder="1 năm / 1 bộ" style={{ height: 40, borderRadius: 8 }} />
            </Form.Item>
          </div>

          <Form.Item
            name="descriptionVi"
            label={<Text strong>{isEnglish ? 'Description' : 'Mô Tả Quyền Lợi'}</Text>}
          >
            <Input.TextArea rows={2} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};
