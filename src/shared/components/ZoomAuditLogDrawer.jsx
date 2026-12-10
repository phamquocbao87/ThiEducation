import React from 'react';
import { Drawer, Space, Tag, Typography } from 'antd';
import { FileSearchOutlined } from '@ant-design/icons';
import { IS_DEVELOPMENT_FIREBASE } from '../../core/services/firebase';
import { useAuth } from '../../core/context/AuthContext';
import { useLanguage } from '../../core/context/LanguageContext';
import { useIsMobile } from '../hooks/useIsMobile';
import { canViewZoomAuditLogs } from '../models/zoomAuditLog.model';
import { ZoomAuditLogPanel } from './ZoomAuditLogPanel';

const { Text } = Typography;

export const ZoomAuditLogDrawer = ({
  open = false,
  onClose,
  fixedClassId = '',
  fixedClassName = '',
  testIdPrefix = 'zoom-audit-drawer',
}) => {
  const { currentUser } = useAuth();
  const { t } = useLanguage();
  const isMobile = useIsMobile();

  if (!canViewZoomAuditLogs(currentUser?.role)) {
    return null;
  }

  return (
    <Drawer
      open={open}
      onClose={onClose}
      destroyOnClose={false}
      width={isMobile ? '100vw' : 1020}
      styles={{
        wrapper: IS_DEVELOPMENT_FIREBASE
          ? { top: 26, height: 'calc(100% - 26px)' }
          : undefined,
        body: { padding: isMobile ? 12 : '16px 20px' },
      }}
      title={
        <Space size={8} wrap data-testid={`${testIdPrefix}-title`}>
          <FileSearchOutlined style={{ color: '#2563eb' }} />
          <Text strong style={{ fontSize: isMobile ? 14 : 16 }}>
            {t('zoomAuditLogs.drawerTitle')}
          </Text>
          {fixedClassId && (
            <Tag color="blue" style={{ margin: 0, borderRadius: 6 }}>
              {fixedClassName || fixedClassId}
            </Tag>
          )}
        </Space>
      }
    >
      <Text type="secondary" style={{ display: 'block', marginBottom: 12, fontSize: 12.5 }}>
        {t('zoomAuditLogs.subtitle')}
      </Text>
      <ZoomAuditLogPanel
        fixedClassId={fixedClassId}
        fixedClassName={fixedClassName}
        insideDrawer
        testIdPrefix={testIdPrefix}
      />
    </Drawer>
  );
};

export default ZoomAuditLogDrawer;

