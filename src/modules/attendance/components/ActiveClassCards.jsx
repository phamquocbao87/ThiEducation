import React from 'react';
import { Row, Col, Card, Tag, Button, Typography } from 'antd';
import {
  VideoCameraOutlined,
  LinkOutlined,
  StarOutlined,
  CheckCircleOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import { useLanguage } from '../../../core/context/LanguageContext';
import { detectMeetingPlatform } from '../../../shared/utils/meetingPlatformUtils';
import { formatScheduleForViewer } from '../../../shared/utils/scheduleUtils';
import { translateClassOperationStatus } from '../../courses/models/courses.model';

const { Text, Paragraph } = Typography;

/**
 * Keep trailing time + am/pm phrase (e.g. "7:00-9:10 pm") glued together with nowrap
 * so "pm" never wraps alone onto a new line on Attendance class cards (user-01.pdf Item 5).
 */
const renderClassTitleNoOrphanMeridiem = (rawName = '') => {
  const str = String(rawName || '');
  const match = str.match(/^(.*?\s)(\d{1,2}[:h]\d{2}\s*[-–~]\s*\d{1,2}[:h]\d{2}\s*(?:am|pm))$/i);
  if (!match) return str;
  return (
    <>
      <span>{match[1]}</span>
      <span style={{ whiteSpace: 'nowrap' }} data-testid="class-title-time-nowrap">
        {match[2]}
      </span>
    </>
  );
};

export const ActiveClassCards = ({
  classes,
  canCheckIn,
  canEvaluate,
  onCheckIn,
  onOpenEvaluate,
  onOpenStudentProfiles,
}) => {
  const { isEnglish } = useLanguage();

  return (
    <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
      {classes.map((cls) => {
        const platform = detectMeetingPlatform(cls.meetingLink || cls.zoomStudentLink);
        const isMeet = platform.type === 'google_meet';

        return (
          <Col xs={24} md={12} xl={8} key={cls.id}>
            <Card
              hoverable
              styles={{
                header: { padding: '12px 16px' },
              }}
              title={
                <Text
                  strong
                  style={{
                    color: '#1890ff',
                    whiteSpace: 'normal',
                    lineHeight: 1.35,
                    display: 'inline-block',
                  }}
                >
                  {renderClassTitleNoOrphanMeridiem(cls.name)}
                </Text>
              }
              extra={
                <Tag color={cls.checkInStatus === 'CHECKED_IN' ? 'green' : (isMeet ? 'green' : 'blue')}>
                  {platform.iconSmall || <VideoCameraOutlined />} {cls.checkInStatus === 'CHECKED_IN'
                    ? (isEnglish ? 'Teacher Checked-in' : 'GV Đã Check-in')
                    : platform.label}
                </Tag>
              }
            >
            <Paragraph style={{ margin: 0 }}>
              <Text strong>{isEnglish ? 'Teacher:' : 'Giáo viên:'}</Text> {cls.teacherName}
            </Paragraph>
            <Paragraph style={{ margin: 0 }}>
              <Text strong>{isEnglish ? 'Roster:' : 'Sĩ số:'}</Text> {cls.totalStudents}{' '}
              {isEnglish ? 'students' : 'học viên'}
            </Paragraph>
            <Paragraph style={{ margin: 0 }}>
              <Text strong>{isEnglish ? 'Schedule:' : 'Lịch học:'}</Text>{' '}
              {formatScheduleForViewer(cls.scheduleData || cls.schedule, isEnglish)}
            </Paragraph>
            <Paragraph style={{ margin: 0 }}>
              <Text strong>{isEnglish ? 'Operating Status:' : 'Tình trạng vận hành:'}</Text>{' '}
              <Tag color="cyan">{translateClassOperationStatus(cls.operationStatus, isEnglish)}</Tag>
            </Paragraph>
            {onOpenStudentProfiles && (
              <div style={{ marginTop: 8 }}>
                <Button
                  type="link"
                  size="small"
                  style={{ padding: 0, fontSize: 12 }}
                  onClick={() => onOpenStudentProfiles(cls)}
                >
                  {isEnglish ? 'View class roster & per-student feedback →' : 'Xem danh sách lớp & nhận xét từng học viên →'}
                </Button>
              </div>
            )}
            <div
              style={{
                marginTop: 14,
                paddingTop: 12,
                borderTop: '1px solid #f0f0f0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                flexWrap: 'wrap',
              }}
            >
              <Button
                key="join"
                type="primary"
                size="small"
                icon={platform.iconSmall || <LinkOutlined />}
                style={{
                  background: isMeet ? '#0f9d58' : '#1890ff',
                  borderColor: isMeet ? '#0f9d58' : '#1890ff',
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  whiteSpace: 'nowrap',
                }}
                onClick={() => window.open(cls.meetingLink || cls.zoomStudentLink, '_blank')}
              >
                {isEnglish ? (isMeet ? 'Meet' : 'Join') : (isMeet ? 'Meet' : 'Vào Lớp')}
              </Button>

              {canCheckIn && cls.checkInStatus !== 'CHECKED_IN' ? (
                <Button
                  key="checkin"
                  size="small"
                  type="dashed"
                  icon={<CheckCircleOutlined style={{ color: '#52c41a' }} />}
                  style={{ whiteSpace: 'nowrap' }}
                  onClick={() => onCheckIn(cls.id)}
                >
                  Check-in
                </Button>
              ) : (
                <Button
                  key="profiles"
                  size="small"
                  icon={<TeamOutlined />}
                  style={{ whiteSpace: 'nowrap' }}
                  onClick={() => onOpenStudentProfiles(cls)}
                >
                  {isEnglish ? 'Student Profiles' : 'Hồ Sơ HV'}
                </Button>
              )}

              {canEvaluate && (
                <Button
                  key="eval"
                  size="small"
                  icon={<StarOutlined style={{ color: '#faad14' }} />}
                  style={{ whiteSpace: 'nowrap' }}
                  onClick={() => onOpenEvaluate(cls)}
                >
                  {isEnglish ? 'Take Attendance' : 'Điểm Danh'}
                </Button>
              )}
            </div>
          </Card>
        </Col>
      );
    })}
  </Row>
  );
};
