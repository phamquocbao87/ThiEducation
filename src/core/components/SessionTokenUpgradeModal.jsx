import React, { useState } from 'react';
import { Modal, Alert, Form, Input, Button, Typography, Space, Tag } from 'antd';
import { LockOutlined, SafetyCertificateOutlined, LogoutOutlined } from '@ant-design/icons';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useIsMobile } from '../../shared/hooks/useIsMobile';

const { Text, Paragraph } = Typography;

/**
 * Modal xác thực mật khẩu tại chỗ (In-place Session Token Upgrade Modal - Phương án A).
 * Hiển thị đè lên màn hình hiện tại khi người dùng giữ phiên localStorage cũ nhưng chưa có Firebase Auth Token thực.
 * Bảo toàn 100% route đang mở và dữ liệu/bản nháp đang nhập trên giao diện, không đổi mật khẩu người dùng.
 */
export const SessionTokenUpgradeModal = () => {
  const { authenticatedUser, needsTokenUpgrade, upgradeSessionWithPassword, deferTokenUpgrade, logoutAccount } = useAuth();
  const { language } = useLanguage();
  const isMobile = useIsMobile();
  const isEn = language === 'en';

  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!needsTokenUpgrade || !authenticatedUser) {
    return null;
  }

  const userCode = authenticatedUser.code || authenticatedUser.id || '';
  const userName = isEn
    ? authenticatedUser.englishName || authenticatedUser.name || userCode
    : authenticatedUser.name || authenticatedUser.englishName || userCode;

  const handleSubmit = async () => {
    if (!String(password || '').trim()) {
      setErrorMsg(isEn ? 'Please enter your current password.' : 'Vui lòng nhập mật khẩu hiện tại của bạn.');
      return;
    }
    setSubmitting(true);
    setErrorMsg('');
    try {
      await upgradeSessionWithPassword(password);
      setPassword('');
    } catch (err) {
      setErrorMsg(
        err?.message ||
          (isEn
            ? 'Password verification failed. Please check your password and try again.'
            : 'Xác nhận mật khẩu không thành công. Vui lòng kiểm tra lại mật khẩu.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSwitchAccount = async () => {
    setSigningOut(true);
    try {
      await logoutAccount();
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <Modal
      open={needsTokenUpgrade}
      closable={false}
      maskClosable={false}
      keyboard={false}
      destroyOnHidden={false}
      footer={null}
      width={isMobile ? 'calc(100vw - 24px)' : 460}
      centered
      zIndex={1200}
      data-testid="session-token-upgrade-modal"
      title={
        <Space size={8}>
          <SafetyCertificateOutlined style={{ color: '#0b57d0', fontSize: 18 }} />
          <span>{isEn ? 'Verify Your Security Session' : 'Xác Nhận Phiên Bảo Mật'}</span>
        </Space>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <Alert
          type="info"
          showIcon
          message={
            isEn
              ? 'Security upgrade: confirm your current password once'
              : 'Nâng cấp bảo mật: xác nhận lại mật khẩu hiện tại 1 lần'
          }
          description={
            <Paragraph style={{ margin: 0, fontSize: 13 }}>
              {isEn
                ? 'Your current page and any unsaved text remain intact. Your password is not changed.'
                : 'Màn hình hiện tại và toàn bộ nội dung bạn đang nhập được giữ nguyên 100%. Mật khẩu của bạn không thay đổi.'}
            </Paragraph>
          }
        />

        <div
          style={{
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: 8,
            padding: '10px 12px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Text strong>{userName}</Text>
            <Space size={4}>
              {userCode ? <Tag color="blue">{userCode}</Tag> : null}
              {authenticatedUser.role ? <Tag color="geekblue">{String(authenticatedUser.role).toUpperCase()}</Tag> : null}
            </Space>
          </div>
          {authenticatedUser.email ? (
            <Text type="secondary" style={{ fontSize: 12 }}>
              {authenticatedUser.email}
            </Text>
          ) : null}
        </div>

        {errorMsg ? <Alert type="error" showIcon message={errorMsg} /> : null}

        <Form layout="vertical" onFinish={handleSubmit} style={{ marginTop: 4 }}>
          <Form.Item
            label={isEn ? 'Current Password' : 'Mật khẩu hiện tại'}
            style={{ marginBottom: 14 }}
          >
            <Input.Password
              prefix={<LockOutlined style={{ color: '#94a3b8' }} />}
              size="large"
              autoFocus
              value={password}
              data-testid="session-upgrade-password-input"
              placeholder={isEn ? 'Enter your current password' : 'Nhập mật khẩu đang sử dụng'}
              onChange={(e) => {
                setPassword(e.target.value);
                if (errorMsg) setErrorMsg('');
              }}
              style={{ minHeight: 42 }}
            />
          </Form.Item>

          <div
            style={{
              display: 'flex',
              flexDirection: isMobile ? 'column' : 'row',
              justifyContent: 'space-between',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <Button
              type="default"
              icon={<LogoutOutlined />}
              loading={signingOut}
              disabled={submitting}
              onClick={handleSwitchAccount}
              data-testid="session-upgrade-signout-btn"
              style={{ minHeight: 40, order: isMobile ? 3 : 1 }}
            >
              {isEn ? 'Sign Out' : 'Đăng xuất'}
            </Button>

            <Space direction={isMobile ? 'vertical' : 'horizontal'} size={8} style={{ width: isMobile ? '100%' : 'auto', order: isMobile ? 1 : 2 }}>
              <Button
                type="default"
                disabled={submitting || signingOut}
                onClick={deferTokenUpgrade}
                data-testid="session-upgrade-defer-btn"
                style={{ minHeight: 40, width: isMobile ? '100%' : 'auto' }}
              >
                {isEn ? 'Remind Me Later' : 'Nhắc lại sau (ân hạn)'}
              </Button>
              <Button
                type="primary"
                htmlType="submit"
                loading={submitting}
                disabled={signingOut}
                data-testid="session-upgrade-submit-btn"
                style={{ minHeight: 40, fontWeight: 600, width: isMobile ? '100%' : 'auto' }}
              >
                {isEn ? 'Verify & Continue' : 'Xác nhận & Tiếp tục'}
              </Button>
            </Space>
          </div>
        </Form>
      </div>
    </Modal>
  );
};

export default SessionTokenUpgradeModal;
