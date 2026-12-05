import React from 'react';
import { Card, Input, Select, Button } from 'antd';
import { SearchOutlined, QrcodeOutlined, ReloadOutlined } from '@ant-design/icons';
import {
  buildRecentMonthOptions,
  getTuitionStatusOptions,
} from '../models/tuition.model';
import { useLanguage } from '../../../core/context/LanguageContext';
import { useIsMobile } from '../../../shared/hooks/useIsMobile';

export const TuitionFilterBar = ({
  selectedMonth,
  onChangeMonth,
  classFilter = 'ALL',
  onChangeClass,
  classes = [],
  searchText = '',
  onChangeSearch,
  statusFilter = 'ALL',
  onChangeStatus,
  canManage = false,
  onOpenBankSettings = null,
  onRefresh = null,
  loading = false,
}) => {
  const { isEnglish } = useLanguage();
  const isMobile = useIsMobile();

  const monthOptions = buildRecentMonthOptions(selectedMonth, isEnglish);
  const classOptions = [
    {
      value: 'ALL',
      label: isEnglish ? `All Classes (${classes.length})` : `Tất cả lớp học (${classes.length})`,
    },
    ...(classes || []).map((c) => ({
      value: c.id,
      label: `${c.id} • ${c.name}`,
    })),
  ];

  return (
    <Card
      bordered={false}
      style={{ marginBottom: 16, borderRadius: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}
      styles={{ body: { padding: isMobile ? '12px' : '14px 18px' } }}
    >
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: isMobile
            ? '1fr'
            : 'minmax(190px, 1.3fr) minmax(150px, 1fr) minmax(155px, 1fr) minmax(145px, 0.95fr) auto',
          gap: 10,
          alignItems: 'center',
        }}
      >
        <Input
          allowClear
          placeholder={
            isEnglish
              ? 'Search student, code, class, phone...'
              : 'Tìm học viên, mã HV, lớp, SĐT phụ huynh...'
          }
          prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
          value={searchText}
          onChange={(e) => onChangeSearch(e.target.value)}
          data-testid="input-tuition-search"
          style={{ width: '100%', height: 40, borderRadius: 8 }}
        />

        <Select
          value={selectedMonth}
          onChange={onChangeMonth}
          options={monthOptions}
          data-testid="select-tuition-month"
          style={{ width: '100%', height: 40 }}
        />

        <Select
          value={classFilter}
          onChange={onChangeClass}
          options={classOptions}
          data-testid="select-tuition-class"
          style={{ width: '100%', height: 40 }}
        />

        <Select
          value={statusFilter}
          onChange={onChangeStatus}
          options={getTuitionStatusOptions(isEnglish)}
          data-testid="select-tuition-status"
          style={{ width: '100%', height: 40 }}
        />

        <div style={{ display: 'flex', gap: 8, width: isMobile ? '100%' : 'auto', flexShrink: 0 }}>
          {onRefresh && (
            <Button
              icon={<ReloadOutlined />}
              loading={loading}
              onClick={onRefresh}
              style={{ height: 40, borderRadius: 8, flex: isMobile ? 1 : '0 0 auto', whiteSpace: 'nowrap' }}
            >
              {isEnglish ? 'Refresh' : 'Làm mới'}
            </Button>
          )}
          {canManage && onOpenBankSettings && (
            <Button
              icon={<QrcodeOutlined />}
              onClick={onOpenBankSettings}
              data-testid="btn-open-bank-qr-settings"
              style={{
                height: 40,
                borderRadius: 8,
                borderColor: '#7e22ce',
                color: '#7e22ce',
                fontWeight: 600,
                flex: isMobile ? 1 : '0 0 auto',
                whiteSpace: 'nowrap',
              }}
            >
              {isEnglish ? 'VietQR Setup' : 'Cài Đặt VietQR'}
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
};
