import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Card, Row, Col, Tag, Progress, Space, Typography, Button, Tooltip } from 'antd';
import {
  SafetyCertificateOutlined,
  CheckCircleOutlined,
  ExclamationCircleOutlined,
  ReloadOutlined,
  KeyOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import { collection, getDocs } from 'firebase/firestore';
import { db, IS_FIREBASE_ENABLED } from '../../../core/services/firebase';
import { useAuth } from '../../../core/context/AuthContext';
import { useLanguage } from '../../../core/context/LanguageContext';
import { useIsMobile } from '../../../shared/hooks/useIsMobile';

const { Text } = Typography;

/**
 * Thẻ giám sát độ phủ Firebase Auth Token, security_profiles & staff_directory cho IT Admin.
 * Hiển thị mức độ sẵn sàng trước khi chuyển đổi firestore.rules chặt 7 Roles (Phase 2 Cutover).
 */
export const AdminAuthCoverageCard = () => {
  const { currentUser, allSystemUsers } = useAuth();
  const { language } = useLanguage();
  const isMobile = useIsMobile();
  const isEn = language === 'en';

  const isAdmin = currentUser?.role === 'admin' || currentUser?.id === 'ADM001';

  const [loading, setLoading] = useState(false);
  const [counts, setCounts] = useState({
    securityProfiles: null,
    staffDirectory: null,
    activeProfiles: null,
  });

  const userStats = useMemo(() => {
    const validUsers = (allSystemUsers || []).filter((u) => !u.isDeleted && !u.isMock);
    const activeUsers = validUsers.filter((u) => {
      const st = String(u.status || 'active').toLowerCase();
      return st !== 'deleted' && st !== 'disabled' && st !== 'locked';
    });
    const activeWithUid = activeUsers.filter((u) => Boolean(u.uid));
    const missingUidUsers = activeUsers.filter((u) => !u.uid);
    const pct = activeUsers.length > 0 ? Math.round((activeWithUid.length / activeUsers.length) * 100) : 0;

    return {
      totalUsers: validUsers.length,
      activeCount: activeUsers.length,
      activeWithUidCount: activeWithUid.length,
      missingCount: missingUidUsers.length,
      uidPct: pct,
    };
  }, [allSystemUsers]);

  const fetchSecurityCounts = useCallback(async () => {
    if (!IS_FIREBASE_ENABLED || !db || !isAdmin) return;
    setLoading(true);
    try {
      const [secSnap, dirSnap] = await Promise.all([
        getDocs(collection(db, 'security_profiles')).catch(() => null),
        getDocs(collection(db, 'staff_directory')).catch(() => null),
      ]);
      const secDocs = secSnap ? secSnap.docs.map((d) => d.data()) : [];
      const activeSecCount = secDocs.filter((p) => {
        const st = String(p?.status || 'active').toLowerCase();
        return st !== 'deleted' && st !== 'disabled' && st !== 'locked';
      }).length;

      setCounts({
        securityProfiles: secSnap ? secSnap.size : null,
        staffDirectory: dirSnap ? dirSnap.size : null,
        activeProfiles: secSnap ? activeSecCount : null,
      });
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    fetchSecurityCounts();
  }, [fetchSecurityCounts]);

  if (!isAdmin) return null;

  const isPhase2Ready =
    userStats.activeCount > 0 &&
    userStats.missingCount === 0 &&
    counts.activeProfiles !== null &&
    counts.activeProfiles >= userStats.activeWithUidCount &&
    counts.staffDirectory !== null &&
    counts.staffDirectory >= userStats.activeCount;

  const secDisplay = counts.securityProfiles === null ? '—' : counts.securityProfiles;
  const dirDisplay = counts.staffDirectory === null ? '—' : counts.staffDirectory;

  return (
    <Card
      bordered={false}
      data-testid="admin-auth-coverage-card"
      style={{
        marginBottom: 16,
        borderRadius: 12,
        boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
        borderTop: `3px solid ${isPhase2Ready ? '#16a34a' : '#fa8c16'}`,
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 12,
          flexWrap: 'wrap',
          gap: 8,
        }}
      >
        <Space size={8}>
          <SafetyCertificateOutlined style={{ color: isPhase2Ready ? '#16a34a' : '#fa8c16', fontSize: 18 }} />
          <Text strong style={{ fontSize: isMobile ? 13 : 15 }}>
            {isEn
              ? 'Zero-Downtime Auth & Firestore Rules Coverage'
              : 'Độ Phủ Auth & Hồ Sơ Bảo Mật (Sẵn Sàng Bật Firestore Rules)'}
          </Text>
        </Space>

        <Space size={6} wrap>
          {isPhase2Ready ? (
            <Tag
              color="success"
              icon={<CheckCircleOutlined />}
              data-testid="phase2-readiness-badge"
              style={{ margin: 0, fontWeight: 600, whiteSpace: 'nowrap' }}
            >
              {isEn ? 'Phase 2 Rules Ready' : 'Sẵn sàng Pha 2 Rules'}
            </Tag>
          ) : (
            <Tag
              color="warning"
              icon={<ExclamationCircleOutlined />}
              data-testid="phase2-readiness-badge"
              style={{ margin: 0, fontWeight: 600, whiteSpace: 'nowrap' }}
            >
              {isEn
                ? `Backfill Missing (${userStats.missingCount} active)`
                : `Chờ Backfill (${userStats.missingCount} active)`}
            </Tag>
          )}
          <Tooltip title={isEn ? 'Refresh live security coverage' : 'Làm mới số liệu bảo mật thực tế'}>
            <Button
              size="small"
              icon={<ReloadOutlined spin={loading} />}
              onClick={fetchSecurityCounts}
              loading={loading}
              style={{ minHeight: 28 }}
            >
              {isEn ? 'Refresh' : 'Làm mới'}
            </Button>
          </Tooltip>
        </Space>
      </div>

      <Row gutter={[isMobile ? 8 : 12, isMobile ? 8 : 12]}>
        <Col xs={24} sm={8}>
          <div style={{ padding: '10px 12px', background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <Text type="secondary" style={{ fontSize: 12 }}>
                <KeyOutlined style={{ marginRight: 4, color: '#0b57d0' }} />
                {isEn ? 'Active Users with Auth UID' : 'User Active có Auth UID'}
              </Text>
              <Text strong style={{ color: userStats.missingCount === 0 ? '#16a34a' : '#d97706' }}>
                {userStats.activeWithUidCount}/{userStats.activeCount}
              </Text>
            </div>
            <Progress
              percent={userStats.uidPct}
              size="small"
              status={userStats.uidPct === 100 ? 'success' : 'active'}
              style={{ marginBottom: 0 }}
            />
          </div>
        </Col>

        <Col xs={12} sm={8}>
          <div style={{ padding: '10px 12px', background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0', height: '100%' }}>
            <div style={{ fontSize: 12, color: '#64748b', marginBottom: 4 }}>
              <SafetyCertificateOutlined style={{ marginRight: 4, color: '#722ed1' }} />
              {isEn ? 'security_profiles Docs' : 'Hồ sơ security_profiles'}
            </div>
            <div style={{ fontSize: isMobile ? 16 : 18, fontWeight: 700, color: '#722ed1' }}>
              {secDisplay}
              {counts.activeProfiles !== null ? (
                <Text type="secondary" style={{ fontSize: 11, fontWeight: 400, marginLeft: 6 }}>
                  ({counts.activeProfiles} active)
                </Text>
              ) : null}
            </div>
          </div>
        </Col>

        <Col xs={12} sm={8}>
          <div style={{ padding: '10px 12px', background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0', height: '100%' }}>
            <div style={{ fontSize: 12, color: '#64748b', marginBottom: 4 }}>
              <TeamOutlined style={{ marginRight: 4, color: '#0891b2' }} />
              {isEn ? 'staff_directory Docs' : 'Danh bạ staff_directory'}
            </div>
            <div style={{ fontSize: isMobile ? 16 : 18, fontWeight: 700, color: '#0891b2' }}>
              {dirDisplay}
            </div>
          </div>
        </Col>
      </Row>
    </Card>
  );
};

export default AdminAuthCoverageCard;
