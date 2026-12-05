import React, { useState, useEffect, useMemo } from 'react';
import {
  Modal,
  Checkbox,
  InputNumber,
  Input,
  Button,
  Tag,
  Typography,
  Space,
  Divider,
  Select,
} from 'antd';
import { ShoppingCartOutlined, PlusOutlined } from '@ant-design/icons';
import {
  TOPUP_CATEGORIES,
  getTopUpCategoryMeta,
} from '../models/tuition.model';
import { formatCurrency } from '../../../shared/utils/formatter';
import { useLanguage } from '../../../core/context/LanguageContext';
import { useIsMobile } from '../../../shared/hooks/useIsMobile';

const { Text } = Typography;

export const AssignTopUpModal = ({
  open = false,
  billRecord = null,
  catalogItems = [],
  saving = false,
  onCancel,
  onAssign,
}) => {
  const { isEnglish } = useLanguage();
  const isMobile = useIsMobile();

  const [selectedIds, setSelectedIds] = useState([]);
  const [qtyMap, setQtyMap] = useState({});
  const [customTitle, setCustomTitle] = useState('');
  const [customPrice, setCustomPrice] = useState(0);
  const [customCategory, setCustomCategory] = useState(TOPUP_CATEGORIES.OTHER);
  const [customItems, setCustomItems] = useState([]);

  useEffect(() => {
    if (open) {
      setSelectedIds([]);
      setQtyMap({});
      setCustomTitle('');
      setCustomPrice(0);
      setCustomItems([]);
    }
  }, [open, billRecord?.id]);

  const toggleItem = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleAddCustom = () => {
    const clean = customTitle.trim();
    if (!clean || !(Number(customPrice) > 0)) return;
    setCustomItems((prev) => [
      ...prev,
      {
        id: `CUSTOM_${Date.now()}`,
        code: 'CUSTOM',
        titleVi: clean,
        titleEn: clean,
        category: customCategory,
        unitPrice: Number(customPrice),
        quantity: 1,
      },
    ]);
    setCustomTitle('');
    setCustomPrice(0);
  };

  const finalCart = useMemo(() => {
    const fromCatalog = (catalogItems || [])
      .filter((c) => selectedIds.includes(c.id))
      .map((c) => ({
        addonId: c.id,
        code: c.code,
        titleVi: c.titleVi,
        titleEn: c.titleEn,
        category: c.category,
        unitPrice: Number(c.unitPrice) || 0,
        quantity: Math.max(1, Number(qtyMap[c.id]) || 1),
      }));
    return [...fromCatalog, ...customItems];
  }, [catalogItems, selectedIds, qtyMap, customItems]);

  const cartTotal = useMemo(
    () => finalCart.reduce((sum, x) => sum + x.unitPrice * x.quantity, 0),
    [finalCart]
  );

  return (
    <Modal
      open={open}
      onCancel={onCancel}
      onOk={() => onAssign(billRecord, finalCart)}
      okButtonProps={{
        disabled: finalCart.length === 0,
        style: { backgroundColor: '#7e22ce', borderColor: '#7e22ce' },
      }}
      confirmLoading={saving}
      width={isMobile ? 'calc(100vw - 24px)' : 640}
      title={
        <Space>
          <ShoppingCartOutlined style={{ color: '#7e22ce' }} />
          <span>
            {isEnglish
              ? `Add Top-Up / Account Purchase — ${billRecord?.name || ''}`
              : `Gán Mua Gói Top-Up (IXL / Học Liệu) — ${billRecord?.name || ''}`}
          </span>
        </Space>
      }
      okText={
        isEnglish
          ? `Add to Bill (${finalCart.length})`
          : `Cộng Vào Học Phí (${finalCart.length})`
      }
      cancelText={isEnglish ? 'Cancel' : 'Hủy'}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10 }}>
        {(catalogItems || []).map((item) => {
          const checked = selectedIds.includes(item.id);
          const catMeta = getTopUpCategoryMeta(item.category, isEnglish);
          return (
            <div
              key={item.id}
              data-testid={`assign-topup-option-${item.id}`}
              onClick={() => toggleItem(item.id)}
              style={{
                cursor: 'pointer',
                padding: '10px 12px',
                borderRadius: 10,
                border: checked ? '1.5px solid #7e22ce' : '1px solid #e2e8f0',
                backgroundColor: checked ? '#faf5ff' : '#ffffff',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, flex: 1, minWidth: 200 }}>
                <Checkbox checked={checked} />
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <Text strong style={{ fontSize: 13 }}>
                      {isEnglish ? item.titleEn || item.titleVi : item.titleVi}
                    </Text>
                    <Tag color={catMeta.color} style={{ margin: 0, fontSize: 10 }}>
                      {catMeta.icon} {item.code}
                    </Tag>
                  </div>
                  {(item.descriptionVi || item.descriptionEn) && (
                    <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                      {isEnglish ? item.descriptionEn || item.descriptionVi : item.descriptionVi}
                    </div>
                  )}
                </div>
              </div>

              <Space size={8} onClick={(e) => e.stopPropagation()}>
                <Text strong style={{ color: '#7e22ce', whiteSpace: 'nowrap' }}>
                  {formatCurrency(item.unitPrice)}
                </Text>
                {checked && (
                  <InputNumber
                    min={1}
                    max={20}
                    size="small"
                    value={qtyMap[item.id] || 1}
                    onChange={(v) => setQtyMap((prev) => ({ ...prev, [item.id]: Number(v) || 1 }))}
                    style={{ width: 62 }}
                  />
                )}
              </Space>
            </div>
          );
        })}
      </div>

      <Divider style={{ margin: '14px 0 10px' }}>
        <span style={{ fontSize: 12, color: '#64748b' }}>
          {isEnglish ? 'Or Add Custom Charge' : 'Hoặc Nhập Khoản Mua Khác'}
        </span>
      </Divider>

      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '2fr 1fr 1fr auto', gap: 8 }}>
        <Input
          value={customTitle}
          onChange={(e) => setCustomTitle(e.target.value)}
          placeholder={isEnglish ? 'Custom item (e.g. Cambridge Fee)' : 'Tên khoản mua khác...'}
          data-testid="input-custom-topup-title"
          style={{ height: 38, borderRadius: 8 }}
        />
        <InputNumber
          min={0}
          step={50000}
          value={customPrice}
          onChange={(v) => setCustomPrice(Number(v) || 0)}
          formatter={(v) => `${v || ''}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
          parser={(v) => String(v || '').replace(/[^\d]/g, '')}
          placeholder="300,000"
          data-testid="input-custom-topup-price"
          style={{ width: '100%', height: 38, borderRadius: 8, display: 'flex', alignItems: 'center' }}
        />
        <Select
          value={customCategory}
          onChange={setCustomCategory}
          style={{ height: 38 }}
          options={[
            { value: TOPUP_CATEGORIES.DIGITAL_ACCOUNT, label: 'Account' },
            { value: TOPUP_CATEGORIES.TEXTBOOK, label: 'Book' },
            { value: TOPUP_CATEGORIES.EXAM_FEE, label: 'Exam' },
            { value: TOPUP_CATEGORIES.OTHER, label: 'Other' },
          ]}
        />
        <Button
          icon={<PlusOutlined />}
          onClick={handleAddCustom}
          data-testid="btn-append-custom-topup"
          style={{ height: 38, borderRadius: 8 }}
        >
          {isEnglish ? 'Add' : 'Thêm'}
        </Button>
      </div>

      {customItems.length > 0 && (
        <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {customItems.map((ci) => (
            <Tag
              key={ci.id}
              closable
              color="purple"
              onClose={() => setCustomItems((prev) => prev.filter((x) => x.id !== ci.id))}
            >
              {ci.titleVi}: {formatCurrency(ci.unitPrice)}
            </Tag>
          ))}
        </div>
      )}

      <div
        style={{
          marginTop: 14,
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
        <Text type="secondary" style={{ fontSize: 12 }}>
          {isEnglish ? 'Top-Up Subtotal Added:' : 'Tổng tiền Top-Up cộng thêm:'}{' '}
          <Text strong style={{ color: '#7e22ce', whiteSpace: 'nowrap' }}>
            +{formatCurrency(cartTotal)}
          </Text>
        </Text>
        <Text strong style={{ fontSize: 14, color: '#0f172a', whiteSpace: 'nowrap' }}>
          {isEnglish ? 'Updated Bill Due:' : 'Tổng phải đóng mới:'}{' '}
          <span style={{ color: '#7e22ce' }}>
            {formatCurrency((Number(billRecord?.amountDue) || 0) + cartTotal)}
          </span>
        </Text>
      </div>
    </Modal>
  );
};
