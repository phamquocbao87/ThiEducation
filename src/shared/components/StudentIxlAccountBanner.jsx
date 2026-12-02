import React, { useState } from 'react';
import { Button, Space, Tag, Typography, message, Tooltip } from 'antd';
import {
  CopyOutlined,
  EyeInvisibleOutlined,
  EyeOutlined,
  ExportOutlined,
  KeyOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { useLanguage } from '../../core/context/LanguageContext';
import { useIsMobile } from '../hooks/useIsMobile';

const { Text } = Typography;

const DEFAULT_IXL_SIGNIN_URL = 'https://www.ixl.com/signin';

/**
 * StudentIxlAccountBanner — Hiển thị trực quan Thông tin tài khoản IXL của Học viên
 * - Hỗ trợ Copy 1 chạm cho Username & Password, Hiện/Ẩn mật khẩu, và nút Mở IXL làm bài ngay.
 * - Tương thích Desktop & Mobile (Zero Overflow-X, touch target >= 38px).
 */
export const StudentIxlAccountBanner = ({
  studentUser = null,
  compact = false,
  hideWhenEmpty = false,
  showOpenButton = true,
  style = {},
}) => {
  const { isEnglish } = useLanguage();
  const isMobile = useIsMobile();
  const [showPassword, setShowPassword] = useState(false);

  const ixlUsername = String(studentUser?.ixlUsername || '').trim();
  const ixlPassword = String(studentUser?.ixlPassword || '').trim();
  const ixlSigninUrl = String(studentUser?.ixlSigninUrl || '').trim() || DEFAULT_IXL_SIGNIN_URL;
  const hasCredentials = Boolean(ixlUsername || ixlPassword);

  if (!hasCredentials && hideWhenEmpty) {
    return null;
  }

  const handleCopy = async (val, labelEn, labelVi) => {
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      message.success(isEnglish ? `Copied ${labelEn}!` : `Đã sao chép ${labelVi}!`);
    } catch {
      message.info(val);
    }
  };

  if (!hasCredentials) {
    return (
      <div
        data-testid="student-ixl-account-empty"
        style={{
          padding: compact ? '8px 10px' : '10px 14px',
          borderRadius: 10,
          backgroundColor: '#f0fdf4',
          border: '1px dashed #86efac',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 8,
          ...style,
        }}
      >
        <Space size={6} wrap>
          <span style={{ fontSize: 15 }}>📘</span>
          <Text style={{ fontSize: 12, color: '#166534', fontWeight: 600 }}>
            {isEnglish ? 'IXL Account:' : 'Tài khoản IXL của con:'}
          </Text>
          <Text style={{ fontSize: 12, color: '#15803d' }}>
            {isEnglish
              ? 'Login details will appear here once assigned by Academic Affairs.'
              : 'Thông tin đăng nhập sẽ hiển thị tại đây khi Giáo vụ cấp tài khoản.'}
          </Text>
        </Space>
        {showOpenButton && (
          <Button
            size="small"
            icon={<ExportOutlined />}
            href={ixlSigninUrl}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              borderRadius: 6,
              borderColor: '#16a34a',
              color: '#16a34a',
              fontWeight: 600,
              whiteSpace: 'nowrap',
            }}
          >
            {isEnglish ? 'Open IXL' : 'Mở IXL'}
          </Button>
        )}
      </div>
    );
  }

  return (
    <div
      data-testid="student-ixl-account-banner"
      style={{
        padding: compact ? '10px 12px' : isMobile ? '12px' : '12px 16px',
        borderRadius: 12,
        background: 'linear-gradient(135deg, #f0fdf4 0%, #ecfdf5 100%)',
        border: '1.5px solid #86efac',
        boxShadow: '0 2px 8px rgba(22, 163, 74, 0.08)',
        display: 'flex',
        flexDirection: isMobile || compact ? 'column' : 'row',
        alignItems: isMobile || compact ? 'stretch' : 'center',
        justifyContent: 'space-between',
        gap: compact ? 8 : 12,
        ...style,
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0, flex: 1 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <Tag
            color="success"
            style={{
              margin: 0,
              borderRadius: 6,
              fontWeight: 700,
              fontSize: 11,
              backgroundColor: '#16a34a',
              color: '#ffffff',
              border: 'none',
              whiteSpace: 'nowrap',
            }}
          >
            📘 IXL LEARNING
          </Tag>
          <Text strong style={{ fontSize: compact ? 12 : 13, color: '#14532d' }}>
            {isEnglish ? 'My IXL Sign-In Credentials' : 'Thông Tin Tài Khoản IXL Của Con'}
          </Text>
        </div>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 8,
            alignItems: 'center',
          }}
        >
          {/* Username Box */}
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: compact ? '3px 8px' : '4px 10px',
              borderRadius: 8,
              backgroundColor: '#ffffff',
              border: '1px solid #bbf7d0',
              maxWidth: '100%',
              minWidth: 0,
            }}
          >
            <UserOutlined style={{ color: '#16a34a', fontSize: 12, flexShrink: 0 }} />
            {!compact && (
              <Text style={{ fontSize: 12, color: '#64748b', whiteSpace: 'nowrap' }}>
                {isEnglish ? 'User:' : 'Tài khoản:'}
              </Text>
            )}
            <Text
              strong
              data-testid="ixl-username-value"
              style={{
                fontSize: compact ? 12 : 13,
                color: '#0f172a',
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {ixlUsername || '—'}
            </Text>
            {ixlUsername && (
              <Tooltip title={isEnglish ? 'Copy IXL Username' : 'Sao chép tên đăng nhập IXL'}>
                <Button
                  type="text"
                  size="small"
                  icon={<CopyOutlined style={{ color: '#16a34a' }} />}
                  data-testid="btn-copy-ixl-username"
                  onClick={() => handleCopy(ixlUsername, 'IXL username', 'tài khoản IXL')}
                  style={{ padding: '0 4px', height: 24, minWidth: 24, flexShrink: 0 }}
                />
              </Tooltip>
            )}
          </div>

          {/* Password Box */}
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: compact ? '3px 8px' : '4px 10px',
              borderRadius: 8,
              backgroundColor: '#ffffff',
              border: '1px solid #bbf7d0',
              maxWidth: '100%',
              minWidth: 0,
            }}
          >
            <KeyOutlined style={{ color: '#0284c7', fontSize: 12, flexShrink: 0 }} />
            {!compact && (
              <Text style={{ fontSize: 12, color: '#64748b', whiteSpace: 'nowrap' }}>
                {isEnglish ? 'Pass:' : 'Mật khẩu:'}
              </Text>
            )}
            <Text
              strong
              data-testid="ixl-password-value"
              style={{
                fontSize: compact ? 12 : 13,
                color: '#0f172a',
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                whiteSpace: 'nowrap',
              }}
            >
              {ixlPassword ? (showPassword ? ixlPassword : '••••••••') : '—'}
            </Text>
            {ixlPassword && (
              <>
                <Tooltip title={showPassword ? (isEnglish ? 'Hide password' : 'Ẩn mật khẩu') : (isEnglish ? 'Show password' : 'Hiện mật khẩu')}>
                  <Button
                    type="text"
                    size="small"
                    icon={showPassword ? <EyeInvisibleOutlined style={{ color: '#64748b' }} /> : <EyeOutlined style={{ color: '#0284c7' }} />}
                    data-testid="btn-toggle-ixl-password"
                    onClick={() => setShowPassword((prev) => !prev)}
                    style={{ padding: '0 4px', height: 24, minWidth: 24 }}
                  />
                </Tooltip>
                <Tooltip title={isEnglish ? 'Copy IXL Password' : 'Sao chép mật khẩu IXL'}>
                  <Button
                    type="text"
                    size="small"
                    icon={<CopyOutlined style={{ color: '#16a34a' }} />}
                    data-testid="btn-copy-ixl-password"
                    onClick={() => handleCopy(ixlPassword, 'IXL password', 'mật khẩu IXL')}
                    style={{ padding: '0 4px', height: 24, minWidth: 24 }}
                  />
                </Tooltip>
              </>
            )}
          </div>
        </div>
      </div>

      {showOpenButton && (
        <Button
          type="primary"
          icon={<ExportOutlined />}
          href={ixlSigninUrl}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="btn-open-ixl-portal"
          style={{
            backgroundColor: '#16a34a',
            borderColor: '#16a34a',
            borderRadius: 8,
            fontWeight: 700,
            height: 38,
            width: isMobile ? '100%' : 'auto',
            whiteSpace: 'nowrap',
            flexShrink: 0,
          }}
        >
          {isEnglish ? 'Sign in to IXL' : 'Mở IXL Làm Bài'}
        </Button>
      )}
    </div>
  );
};

export default StudentIxlAccountBanner;
