import React, { useEffect, useState } from 'react';
import { Button, Card, Col, Drawer, Empty, Row, Space, Tag, Typography, message } from 'antd';
import {
  AppstoreAddOutlined,
  ExpandOutlined,
  RocketOutlined,
  StarFilled,
  ThunderboltFilled,
  TrophyFilled,
} from '@ant-design/icons';
import { useAuth } from '../../../core/context/AuthContext';
import { useLanguage } from '../../../core/context/LanguageContext';
import { PracticeHubBridgeService } from '../services/PracticeHubBridgeService';

const { Title, Text } = Typography;

export const PracticeHubBannerCard = ({ assignableClasses = [] }) => {
  const { currentUser } = useAuth();
  const { isEnglish } = useLanguage();

  const [isMobile, setIsMobile] = useState(
    typeof window !== 'undefined' ? window.innerWidth < 992 : false
  );
  const [launchingMode, setLaunchingMode] = useState('');
  const [embedUrl, setEmbedUrl] = useState('');
  const [summaries, setSummaries] = useState([]);
  const [catalogTotalCount, setCatalogTotalCount] = useState(3057);

  useEffect(() => {
    let active = true;
    PracticeHubBridgeService.fetchVerifiedCatalog()
      .then((rows) => {
        if (active && Array.isArray(rows) && rows.length > 0) {
          setCatalogTotalCount(rows.length);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 992);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const role = currentUser?.role;
  const teacherClassIds = assignableClasses.map((c) => c.id).filter(Boolean);

  useEffect(() => {
    if (!currentUser || role === 'accountant') return undefined;
    return PracticeHubBridgeService.subscribeRecentSummaries({
      currentUser,
      teacherClassIds,
      onData: (rows) => setSummaries(rows),
    });
  }, [currentUser?.id, role, teacherClassIds.join(',')]);

  // 0ms Optimistic State Update via postMessage when student finishes inside Embedded Drawer
  useEffect(() => {
    const handleMessage = (event) => {
      const payload = event?.data;
      if (payload?.type === 'LAK_PRACTICE_COMPLETED' && payload?.data && !payload.data.isPreview) {
        const d = payload.data;
        setSummaries((prev) => {
          const filtered = prev.filter((x) => x.id !== d.attemptId);
          return [
            {
              id: d.attemptId,
              studentId: d.studentId,
              studentName: d.studentName,
              classId: d.classId,
              curriculumLevel: d.curriculumLevel,
              lakSkillId: d.lakSkillId,
              skillTitle: d.skillTitle,
              accuracyPct: d.accuracyPct,
              masteryScore: d.masteryScore,
              starsEarned: d.starsEarned,
              completedAt: d.completedAt,
            },
            ...filtered,
          ];
        });
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  if (!currentUser || role === 'accountant') return null;

  const defaultClassId =
    role === 'student'
      ? currentUser?.enrolledClassIds?.[0] || ''
      : teacherClassIds[0] || '';

  const handleLaunch = async ({ embed = false, skillId = '' } = {}) => {
    setLaunchingMode(embed ? 'embed' : 'fullscreen');
    try {
      const isQc = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('qcTest') === '1';
      const url = await PracticeHubBridgeService.createSignedLaunchUrl({
        classId: defaultClassId,
        skillId,
        embed,
        qcTest: isQc,
      });
      if (embed && !isMobile) {
        setEmbedUrl(url);
      } else {
        window.location.assign(url);
      }
    } catch (err) {
      message.error(
        err?.message ||
          (isEnglish
            ? 'Unable to connect SSO with LAK Exercise Hub'
            : 'Không thể khởi tạo phiên SSO sang Thư viện Bài tập LAK')
      );
    } finally {
      setLaunchingMode('');
    }
  };

  return (
    <>
      <Card
        data-testid="practice-hub-banner-card"
        style={{
          borderRadius: 14,
          marginBottom: 16,
          border: '1px solid #bae0ff',
          background: 'linear-gradient(135deg, #f0f9ff 0%, #e0f2fe 100%)',
        }}
        styles={{ body: { padding: isMobile ? 14 : '18px 22px' } }}
      >
        <Row gutter={[16, 14]} align="middle">
          <Col xs={24} lg={14}>
            <Space wrap size={[6, 6]} style={{ marginBottom: 6 }}>
              <Tag color="blue" style={{ margin: 0, fontWeight: 700 }}>
                <ThunderboltFilled /> WONDERS ELA HUB
              </Tag>
              <Tag color="cyan" data-testid="practice-hub-banner-count-tag" style={{ margin: 0 }}>
                {catalogTotalCount.toLocaleString()} {isEnglish ? 'Skills & Games' : 'Kỹ năng & Trò chơi'}
              </Tag>
              <Tag color="green" style={{ margin: 0 }}>
                {isEnglish ? '1-Tap SSO • Realtime Score Sync' : 'SSO 1 Chạm • Đồng Bộ Điểm Tức Thì'}
              </Tag>
            </Space>
            <Title level={4} style={{ margin: '2px 0 4px', color: '#0f172a', fontSize: isMobile ? 16 : 18 }}>
              {isEnglish
                ? 'LAK Interactive Exercise & Game Library (Wonders & IXL Pre-K – Grade 12)'
                : 'Thư Viện Bài Tập & Game Tương Tác LAK (Chuẩn Wonders & IXL Pre-K – Lớp 12)'}
            </Title>
            <Text style={{ color: '#334155', fontSize: 13 }}>
              {isEnglish
                ? 'Practice phonics, grammar, reading comprehension & interactive games on our dedicated high-speed Practice Hub.'
                : 'Luyện tập ngữ âm, ngữ pháp, đọc hiểu & chơi game học thuật trên nền tảng Thư viện độc lập tốc độ cao, điểm tự động lưu về lớp học.'}
            </Text>
          </Col>

          <Col xs={24} lg={10}>
            <div
              style={{
                display: 'flex',
                flexDirection: isMobile ? 'column' : 'row',
                justifyContent: isMobile ? 'stretch' : 'flex-end',
                gap: 10,
              }}
            >
              <Button
                type="primary"
                icon={<ExpandOutlined />}
                loading={launchingMode === 'fullscreen'}
                data-testid="btn-launch-practice-hub-fullscreen"
                onClick={() => handleLaunch({ embed: false })}
                style={{
                  minHeight: 42,
                  borderRadius: 10,
                  fontWeight: 700,
                  width: isMobile ? '100%' : 'auto',
                }}
              >
                {isEnglish ? 'Open Fullscreen Hub' : 'Mở Toàn Màn Hình'}
              </Button>

              {!isMobile && (
                <Button
                  icon={<AppstoreAddOutlined />}
                  loading={launchingMode === 'embed'}
                  data-testid="btn-launch-practice-hub-embed"
                  onClick={() => handleLaunch({ embed: true })}
                  style={{
                    minHeight: 42,
                    borderRadius: 10,
                    fontWeight: 600,
                    borderColor: '#0284c7',
                    color: '#0284c7',
                  }}
                >
                  {isEnglish ? 'Quick Practice Here' : 'Mở Nhúng Tại Chỗ'}
                </Button>
              )}
            </div>
          </Col>
        </Row>

        {summaries.length > 0 && (
          <div
            data-testid="practice-hub-synced-summaries"
            style={{
              marginTop: 14,
              paddingTop: 12,
              borderTop: '1px dashed #93c5fd',
            }}
          >
            <Text strong style={{ fontSize: 12, color: '#0369a1', display: 'block', marginBottom: 8 }}>
              <TrophyFilled style={{ color: '#f59e0b', marginRight: 6 }} />
              {role === 'student'
                ? isEnglish
                  ? 'Your Recent Synced Practice & Game Scores:'
                  : 'Điểm Luyện Tập & Game Đồng Bộ Gần Đây Của Con:'
                : isEnglish
                  ? 'Recent Student Practice Hub Scores (Realtime Sync):'
                  : 'Kết Quả Học Viên Trên Thư Viện Bài Tập (Đồng Bộ Realtime):'}
            </Text>
            <Row gutter={[10, 10]}>
              {summaries.slice(0, 3).map((s) => (
                <Col key={s.id} xs={24} md={8}>
                  <div
                    data-testid={`synced-summary-item-${s.lakSkillId}`}
                    style={{
                      background: '#ffffff',
                      borderRadius: 10,
                      padding: '8px 12px',
                      border: '1px solid #e0f2fe',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <Text strong ellipsis style={{ display: 'block', fontSize: 13 }}>
                        {role !== 'student' ? `${s.studentName || s.studentId}: ` : ''}
                        {s.skillTitle || s.lakSkillId}
                      </Text>
                      <Text type="secondary" style={{ fontSize: 11 }}>
                        {s.curriculumLevel} • {isEnglish ? 'Mastery' : 'Thành thạo'}: <strong>{s.masteryScore}/100</strong>
                      </Text>
                    </div>
                    <Space size={2} style={{ flexShrink: 0 }}>
                      <Tag color={s.accuracyPct >= 80 ? 'green' : 'gold'} style={{ margin: 0, fontWeight: 700 }}>
                        {s.accuracyPct}%
                      </Tag>
                      {s.starsEarned > 0 && (
                        <span style={{ color: '#fadb14', fontSize: 13, whiteSpace: 'nowrap' }}>
                          <StarFilled /> {s.starsEarned}
                        </span>
                      )}
                    </Space>
                  </div>
                </Col>
              ))}
            </Row>
          </div>
        )}
      </Card>

      <Drawer
        open={Boolean(embedUrl)}
        onClose={() => setEmbedUrl('')}
        destroyOnHidden
        title={
          <Space>
            <RocketOutlined style={{ color: '#1677ff' }} />
            <span>
              {isEnglish
                ? 'LAK Wonders Exercise & Game Hub (Embedded SSO)'
                : 'Thư Viện Bài Tập & Game LAK Wonders (Nhúng Trực Tiếp)'}
            </span>
          </Space>
        }
        styles={{
          wrapper: { width: isMobile ? '100%' : '88vw' },
          body: { padding: 0, overflow: 'hidden' },
        }}
      >
        {embedUrl ? (
          <iframe
            title="LAK Exercise & Game Hub"
            data-testid="iframe-practice-hub"
            src={embedUrl}
            style={{ width: '100%', height: 'calc(100vh - 60px)', border: 'none' }}
          />
        ) : (
          <Empty />
        )}
      </Drawer>
    </>
  );
};
