import React from 'react';
import { Button, Drawer, Space, Tag, Typography } from 'antd';
import { ExpandOutlined, RocketOutlined } from '@ant-design/icons';
import { useLanguage } from '../../core/context/LanguageContext';
import { useIsMobile } from '../hooks/useIsMobile';

const { Text } = Typography;

export const PracticeHubEmbedDrawer = ({
  url = '',
  title = '',
  modeBadge = '',
  onClose,
}) => {
  const { isEnglish } = useLanguage();
  const isMobile = useIsMobile();

  return (
    <Drawer
      open={Boolean(url)}
      onClose={onClose}
      width={isMobile ? '100%' : '92vw'}
      zIndex={1350}
      styles={{
        body: {
          padding: 0,
          overflow: 'hidden',
          backgroundColor: '#f8fafc',
          display: 'flex',
          flexDirection: 'column',
        },
      }}
      title={
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
            paddingRight: 16,
          }}
        >
          <Space size={8} wrap>
            <Tag color="blue" style={{ margin: 0, fontWeight: 700, borderRadius: 6 }}>
              <RocketOutlined /> LAK HUB
            </Tag>
            {modeBadge && (
              <Tag color="gold" style={{ margin: 0, fontWeight: 600, borderRadius: 6 }}>
                {modeBadge}
              </Tag>
            )}
            <Text strong style={{ fontSize: 14 }}>
              {title || (isEnglish ? 'Interactive Skill & Game Studio' : 'Trình Chiếu Bài Tập & Game Tương Tác')}
            </Text>
          </Space>

          {url && (
            <Button
              size="small"
              icon={<ExpandOutlined />}
              onClick={() => window.open(url.replace('&embed=1', ''), '_blank', 'noopener,noreferrer')}
            >
              {isEnglish ? 'Open Full Tab' : 'Mở Tab Rộng'}
            </Button>
          )}
        </div>
      }
      destroyOnClose
    >
      {url && (
        <iframe
          src={url}
          title="LAK Interactive Practice Hub"
          data-testid="lesson-hub-embed-iframe"
          style={{
            width: '100%',
            flex: 1,
            height: '100%',
            border: 'none',
            display: 'block',
          }}
          allow="autoplay; microphone"
        />
      )}
    </Drawer>
  );
};
