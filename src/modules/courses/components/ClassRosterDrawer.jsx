import React, { useState, useEffect } from 'react';
import {
  Drawer,
  Typography,
  Descriptions,
  Table,
  Tag,
  Space,
  Avatar,
  Button,
  Row,
  Col,
  Card,
  Tooltip,
} from 'antd';
import {
  UserOutlined,
  TeamOutlined,
  PhoneOutlined,
  CalendarOutlined,
  VideoCameraOutlined,
  EditOutlined,
  LinkOutlined,
  CheckOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  CloseOutlined,
  WarningOutlined,
  MessageOutlined,
  UserAddOutlined,
  HistoryOutlined,
  ExclamationCircleOutlined,
} from '@ant-design/icons';
import { CLASS_STATUS_COLORS, translateClassOperationStatus } from '../models/courses.model';
import { useLanguage } from '../../../core/context/LanguageContext';
import { ClassService } from '../services/ClassService';
import {
  formatScheduleForViewer,
  translateHolidayLabel,
  translateScheduleHistoryNote,
} from '../../../shared/utils/scheduleUtils';
import { AdminAuditInfo } from '../../../shared/components/AdminAuditInfo';
import { detectMeetingPlatform, MeetingPlatformBadge } from '../../../shared/utils/meetingPlatformUtils';
import { findClassSession, getSessionTimer } from '../../../shared/utils/classSessionUtils';
import { ClassAbsenceReportModal } from '../../attendance/components/ClassAbsenceReportModal';
import { TeacherMeetingRoomModal } from './TeacherMeetingRoomModal';

const { Title, Text } = Typography;

export const ClassRosterDrawer = ({
  open,
  targetClass,
  allStudents = [],
  teachers = [],
  currentUser,
  canManage = false,
  onClose,
  onEdit,
  onRequestTeachClass,
  onApproveTeacherRequest,
  onRejectTeacherRequest,
  onRequestEnrollClass,
  onApproveStudentRequest,
  onRejectStudentRequest,
}) => {
  const { isEnglish } = useLanguage();
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < 768
  );
  const [absenceModalOpen, setAbsenceModalOpen] = useState(false);
  const [teacherMeetingModalOpen, setTeacherMeetingModalOpen] = useState(false);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  if (!targetClass) return null;

  const enrolledStudents = ClassService.getStudentsInClass(targetClass, allStudents);
  const studentTotal = Math.max(
    enrolledStudents.length,
    Number(targetClass.totalStudents) || 0
  );
  const statusColor = CLASS_STATUS_COLORS[targetClass.operationStatus] || 'green';
  const isUnassignedTeacher =
    !targetClass.teacherId || targetClass.teacherName === 'Chưa phân công';

  const pendingTeacherRequests = Array.isArray(targetClass.pendingTeacherRequests)
    ? targetClass.pendingTeacherRequests
    : [];
  const pendingStudentRequests = Array.isArray(targetClass.pendingStudentRequests)
    ? targetClass.pendingStudentRequests
    : [];

  const currentUid = currentUser?.id || currentUser?.code;
  const isTeacherRole = currentUser?.role === 'teacher';
  const isStudentRole = currentUser?.role === 'student';
  const myTeacherPending = pendingTeacherRequests.some((r) => r.teacherId === currentUid);
  const isAlreadyEnrolled = (targetClass.studentIds || []).includes(currentUid);
  const myStudentPending = pendingStudentRequests.some((r) => r.studentId === currentUid);

  // Quyền xem thông tin Phòng học Zoom & Nhóm Zalo trong Drawer:
  // Học viên chỉ được mở khóa khi đã được Giáo vụ duyệt vào lớp (isAlreadyEnrolled === true)
  const canViewClassRoomLinks = !isStudentRole || isAlreadyEnrolled;

  const holidays = Array.isArray(targetClass.holidays)
    ? targetClass.holidays
    : Array.isArray(targetClass.scheduleData?.holidays)
    ? targetClass.scheduleData.holidays
    : [];

  const viewerCurrentSchedule = formatScheduleForViewer(
    targetClass.scheduleData || targetClass.schedule,
    isEnglish,
    currentUser
  );

  const scheduleHistory =
    Array.isArray(targetClass.scheduleHistory) && targetClass.scheduleHistory.length > 0
      ? targetClass.scheduleHistory
      : [
          {
            version: 1,
            effectiveFrom: targetClass.startDate || '04/02/2026',
            effectiveTo: null,
            schedule: targetClass.schedule,
            status: 'ACTIVE',
            note: 'Lịch học khởi tạo từ ngày khai giảng lớp',
          },
        ];

  const rawStudentZoomUrl =
    targetClass.zoomStudentLink ||
    targetClass.meetingLink ||
    'https://zoom.us/j/888999101';
  const studentZoomUrl = (rawStudentZoomUrl || '').replace(/^:\s*/, '').trim();
  const rawHostZoomUrl =
    targetClass.zoomHostLink || studentZoomUrl;
  const hostZoomUrl = (rawHostZoomUrl || '').replace(/^:\s*/, '').trim();
  const isSingleMeetingLink =
    !targetClass.zoomHostLink ||
    targetClass.zoomHostLink === studentZoomUrl ||
    studentZoomUrl.includes('meet.google.com') ||
    !targetClass.zoomHostLink.trim();
  const zaloUrl =
    targetClass.zaloGroupLink || 'https://zalo.me/g/lakeducation_class';

  // Kiểm tra khung giờ buổi học (Schedule Lead Window Guard):
  // - Học viên: Chỉ mở trước giờ học 10 phút (leadSeconds = 600) hoặc khi đang học
  // - Cán bộ quản lý (canManage) / Giáo viên: Mở theo thẩm quyền
  const classSession = targetClass ? findClassSession(targetClass, Date.now()) : null;
  const classTimer = classSession ? getSessionTimer(classSession, Date.now()) : null;
  const leadSeconds = isStudentRole ? 600 : 900;
  const isRoomTimeOpen = Boolean(
    classTimer && (
      classTimer.state === 'live' ||
      (classTimer.state === 'upcoming' && classTimer.startsIn <= leadSeconds)
    )
  );
  const canJoinRoom = canManage || (isStudentRole ? (isAlreadyEnrolled && isRoomTimeOpen) : true);

  // Phân quyền bảo mật PII Phụ Huynh & Học Phí (Student & Teacher Privacy Protection):
  // - Học phí (Tuition Status): CHỈ hiển thị cho Cán bộ quản lý & Kế toán; ẨN 100% với Học viên & Giáo viên
  // - SĐT Phụ Huynh (Parent Contact): CHỈ hiển thị cho Cán bộ quản lý; ẨN 100% với Học viên & Giáo viên
  const userRole = (currentUser?.role || '').toLowerCase();
  const canViewFinancials = canManage || ['admin', 'director', 'academic', 'accountant'].includes(userRole);
  const canViewParentContacts = canManage || ['admin', 'director', 'academic', 'accountant'].includes(userRole);

  const columns = [
    {
      title: isEnglish ? 'Student Name' : 'Họ & Tên Học Viên',
      key: 'name',
      render: (_, record) => (
        <Space>
          <Avatar size="small" icon={<UserOutlined />} style={{ backgroundColor: '#52c41a' }} />
          <div>
            <Text strong>{record.name}</Text>
            {record.englishName && (
              <span style={{ color: '#1890ff', fontSize: 12, marginLeft: 6 }}>
                ({record.englishName})
              </span>
            )}
          </div>
        </Space>
      ),
    },
    {
      title: isEnglish ? 'Student ID' : 'Mã HV',
      dataIndex: 'id',
      key: 'id',
      render: (id) => <Tag color="geekblue">{id}</Tag>,
    },
    {
      title: isEnglish ? 'Attendance Rate' : 'Chuyên Cần',
      dataIndex: 'attendanceRate',
      key: 'attendanceRate',
      align: 'center',
      render: (rate) => (
        <Tag color={rate >= 90 ? 'green' : 'orange'}>{rate || 95}%</Tag>
      ),
    },
    ...(canViewFinancials
      ? [
          {
            title: isEnglish ? 'Tuition Status' : 'Tình Trạng Học Phí',
            dataIndex: 'tuitionStatus',
            key: 'tuitionStatus',
            render: (status) => {
              const color = status === 'PAID' ? 'green' : status === 'OVERDUE' ? 'red' : 'orange';
              const label =
                status === 'PAID'
                  ? isEnglish
                    ? 'Paid in Full'
                    : 'Đã đóng đủ'
                  : status === 'OVERDUE'
                  ? isEnglish
                    ? 'Overdue'
                    : 'Quá hạn'
                  : isEnglish
                  ? 'Pending'
                  : 'Chưa đóng';
              return <Tag color={color}>{label}</Tag>;
            },
          },
        ]
      : []),
    ...(canViewParentContacts
      ? [
          {
            title: isEnglish ? 'Parent Contact' : 'Phụ Huynh & SĐT',
            key: 'parent',
            render: (_, record) => (
              <div>
                <div>
                  <Text style={{ fontSize: 12 }}>{record.parentName || 'Chưa cập nhật'}</Text>
                </div>
                {record.phone && (
                  <div style={{ fontSize: 11, color: '#64748b' }}>
                    <PhoneOutlined style={{ marginRight: 4 }} />
                    {record.phone}
                  </div>
                )}
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <Drawer
      title={
        <Space>
          <TeamOutlined style={{ color: '#1890ff', fontSize: 18 }} />
          <span style={{ fontSize: isMobile ? 14 : 16, fontWeight: 600 }}>
            {isEnglish ? 'Class Details & Student Roster' : 'Chi Tiết Lớp Học & Danh Sách Học Viên'}
          </span>
        </Space>
      }
      open={open}
      width={isMobile ? '100%' : 760}
      onClose={onClose}
      destroyOnClose
      extra={
        canManage && onEdit ? (
          <Button
            type="primary"
            icon={<EditOutlined />}
            onClick={() => {
              onClose();
              onEdit(targetClass);
            }}
            style={{ borderRadius: 8, height: 36, fontWeight: 600 }}
          >
            {isEnglish ? 'Edit Class' : 'Chỉnh Sửa'}
          </Button>
        ) : null
      }
      footer={
        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            flexWrap: 'wrap',
            gap: 10,
            padding: '4px 0',
          }}
        >
          <Button onClick={onClose} style={{ height: 40, borderRadius: 8, minWidth: 90 }}>
            {isEnglish ? 'Close' : 'Đóng'}
          </Button>

          {/* Nút Báo Vắng Mặt / Xin Nghỉ Dành Cho Học Viên & Giáo Viên Thuộc Lớp */}
          {(isAlreadyEnrolled || (isTeacherRole && (targetClass.teacherId === currentUid || targetClass.teacherId === currentUser?.id)) || canManage) && (
            <Button
              icon={<ExclamationCircleOutlined style={{ color: '#fa8c16' }} />}
              onClick={() => setAbsenceModalOpen(true)}
              style={{
                height: 40,
                borderRadius: 8,
                borderColor: '#fa8c16',
                color: '#d46b08',
                fontWeight: 600,
              }}
            >
              {isEnglish ? 'Report Absence / Leave' : 'Báo Vắng Mặt / Xin Nghỉ'}
            </Button>
          )}

          {/* Nút Cập Nhật Link Phòng Dành Cho Giáo Viên Phụ Trách Lớp */}
          {isTeacherRole && (targetClass.teacherId === currentUid || targetClass.teacherId === currentUser?.id) && (
            <Button
              icon={<EditOutlined style={{ color: '#1890ff' }} />}
              onClick={() => setTeacherMeetingModalOpen(true)}
              style={{
                height: 40,
                borderRadius: 8,
                borderColor: '#1890ff',
                color: '#0958d9',
                fontWeight: 600,
              }}
            >
              {isEnglish ? 'Edit Meeting Links' : 'Sửa Link Phòng'}
            </Button>
          )}

          {!isTeacherRole && canViewClassRoomLinks && zaloUrl && (
            <Button
              icon={<MessageOutlined />}
              onClick={() => window.open(zaloUrl, '_blank')}
              style={{
                height: 40,
                borderRadius: 8,
                borderColor: '#0068ff',
                color: '#0068ff',
                fontWeight: 500,
              }}
            >
              {isEnglish ? 'Zalo Group' : 'Nhóm Zalo Lớp'}
            </Button>
          )}
          {canViewClassRoomLinks && (
            canJoinRoom ? (
              <Button
                icon={detectMeetingPlatform(canManage || isTeacherRole ? hostZoomUrl : studentZoomUrl).icon}
                onClick={() =>
                  window.open(canManage || isTeacherRole ? hostZoomUrl : studentZoomUrl, '_blank')
                }
                style={{
                  height: 40,
                  borderRadius: 8,
                  borderColor: '#722ed1',
                  color: '#722ed1',
                  fontWeight: 500,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                {isEnglish ? 'Join Meeting Room' : 'Vào Phòng Học'}
              </Button>
            ) : (
              <Tooltip
                title={
                  isEnglish
                    ? 'Online classroom will automatically open 10 minutes before class starts'
                    : 'Phòng học trực tuyến sẽ tự động mở trước giờ học 10 phút'
                }
              >
                <Button
                  disabled
                  icon={<ClockCircleOutlined />}
                  style={{
                    height: 40,
                    borderRadius: 8,
                    background: '#f8fafc',
                    borderColor: '#e2e8f0',
                    color: '#64748b',
                    fontWeight: 500,
                    cursor: 'not-allowed',
                  }}
                >
                  {isEnglish ? '⏰ Opens 10m Before' : '⏰ Phòng Mở Trước 10 Phút'}
                </Button>
              </Tooltip>
            )
          )}
          {canManage && onEdit && (
            <Button
              type="primary"
              icon={<EditOutlined />}
              onClick={() => {
                onClose();
                onEdit(targetClass);
              }}
              style={{ height: 40, borderRadius: 8, fontWeight: 600 }}
            >
              {isEnglish ? 'Edit Class & Roster' : 'Chỉnh Sửa Lớp Học'}
            </Button>
          )}
        </div>
      }
    >
      {/* 1. Header Lớp Học */}
      <div style={{ marginBottom: 16 }}>
        <Space wrap size={8}>
          <Tag color="geekblue" style={{ fontSize: 13, padding: '2px 8px', fontWeight: 700 }}>
            {targetClass.id}
          </Tag>
          <Tag color="purple" style={{ fontSize: 13, padding: '2px 8px' }}>
            {targetClass.courseName || targetClass.courseId}
          </Tag>
          {targetClass.startDate && (
            <Tag color="cyan" style={{ fontSize: 13, padding: '2px 8px' }}>
              {isEnglish ? `Start: ${targetClass.startDate}` : `Khai giảng: ${targetClass.startDate}`}
            </Tag>
          )}
          <Tag color={statusColor} style={{ fontSize: 13, padding: '2px 8px' }}>
            {translateClassOperationStatus(targetClass.operationStatus, isEnglish)}
          </Tag>
        </Space>
        <Title level={4} style={{ margin: '10px 0 4px', color: '#0f172a' }}>
          {targetClass.name}
        </Title>
      </div>

      {/* Nhật Ký Kiểm Toán IT (Chỉ hiển thị cho View Admin) */}
      <AdminAuditInfo record={targetClass} currentUser={currentUser} mode="detail" style={{ marginBottom: 16 }} />

      {/* 2. Thẻ Chỉ Số Tóm Tắt (Metric Highlight Cards) */}
      <Row gutter={[12, 12]} style={{ marginBottom: 20 }}>
        <Col xs={24} sm={8}>
          <Card size="small" style={{ borderRadius: 10, background: '#f0f7ff', borderColor: '#bae0ff' }}>
            <Space>
              <Avatar
                size={32}
                icon={<UserOutlined />}
                style={{ backgroundColor: isUnassignedTeacher ? '#fa8c16' : '#1890ff' }}
              />
              <div>
                <div style={{ fontSize: 12, color: '#64748b' }}>
                  {isEnglish ? 'Native Teacher' : 'Giáo viên bản xứ'}
                </div>
                <Text
                  strong
                  style={{
                    fontSize: 14,
                    color: isUnassignedTeacher ? '#d46b08' : '#0f172a',
                  }}
                >
                  {isUnassignedTeacher
                    ? isEnglish
                      ? 'Open for Registration'
                      : 'Chưa có GV (Mở ĐK)'
                    : targetClass.teacherName}
                </Text>
              </div>
            </Space>
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card size="small" style={{ borderRadius: 10, background: '#f6ffed', borderColor: '#b7eb8f' }}>
            <Space>
              <TeamOutlined style={{ fontSize: 22, color: '#52c41a' }} />
              <div>
                <div style={{ fontSize: 12, color: '#64748b' }}>
                  {isEnglish ? 'Class Size' : 'Sĩ số hiện tại'}
                </div>
                <Text strong style={{ fontSize: 15, color: '#16a34a' }}>
                  {studentTotal} {isEnglish ? 'students' : 'học viên'}
                </Text>
              </div>
            </Space>
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card size="small" style={{ borderRadius: 10, background: '#f9f0ff', borderColor: '#d3adf7' }}>
            <Space>
              <VideoCameraOutlined style={{ fontSize: 22, color: '#722ed1' }} />
              <div>
                <div style={{ fontSize: 12, color: '#64748b' }}>
                  {isEnglish ? 'Zoom Room ID' : 'Mã phòng Zoom'}
                </div>
                <Text strong style={{ fontSize: 15, color: '#722ed1' }}>
                  {canViewClassRoomLinks
                    ? targetClass.meetingId || '888 999 101'
                    : isEnglish
                    ? '🔒 Unlocked after approval'
                    : '🔒 Mở sau khi duyệt'}
                </Text>
              </div>
            </Space>
          </Card>
        </Col>
      </Row>

      {/* 3. KHỐI DUYỆT ĐĂNG KÝ DẠY (GIÁO VIÊN) & ĐĂNG KÝ HỌC (HỌC VIÊN) DÀNH CHO GIÁO VỤ */}
      <Card
        size="small"
        style={{
          marginBottom: 20,
          borderRadius: 10,
          border:
            pendingTeacherRequests.length + pendingStudentRequests.length > 0
              ? '1.5px solid #faad14'
              : '1px solid #e2e8f0',
          background:
            pendingTeacherRequests.length + pendingStudentRequests.length > 0
              ? '#fffbe6'
              : '#f8fafc',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 8,
            marginBottom: 10,
          }}
        >
          <Text strong style={{ fontSize: 14, color: '#0f172a' }}>
            {isEnglish
              ? 'Academic Registration & Approval Queue'
              : 'Trung Tâm Đăng Ký & Giáo Vụ Phê Duyệt (GV & Học Viên)'}
          </Text>

          <Space size={8} wrap>
            {isTeacherRole && isUnassignedTeacher && onRequestTeachClass && (
              myTeacherPending ? (
                <Tag icon={<ClockCircleOutlined />} color="processing" style={{ margin: 0, padding: '4px 10px', fontWeight: 600 }}>
                  {isEnglish ? 'Applied — Waiting for Approval' : 'Đã đăng ký dạy — Chờ phê duyệt'}
                </Tag>
              ) : (
                <Button
                  size="small"
                  icon={<UserAddOutlined />}
                  onClick={() => onRequestTeachClass(targetClass.id)}
                  style={{
                    borderRadius: 6,
                    borderColor: '#fa8c16',
                    color: '#d46b08',
                    fontWeight: 600,
                  }}
                >
                  {isEnglish ? 'Apply to Teach' : 'GV Đăng Ký Dạy Lớp Này'}
                </Button>
              )
            )}
            {isStudentRole && onRequestEnrollClass && (
              isAlreadyEnrolled ? (
                <Tag icon={<CheckCircleOutlined />} color="success" style={{ margin: 0, padding: '4px 10px', fontWeight: 600 }}>
                  {isEnglish ? 'Enrolled — Approved in Class' : 'Đã duyệt đăng ký — Đã tham gia lớp học'}
                </Tag>
              ) : myStudentPending ? (
                <Button
                  size="small"
                  disabled
                  icon={<ClockCircleOutlined />}
                  style={{
                    borderRadius: 6,
                    background: '#e6f4ff',
                    borderColor: '#91caff',
                    color: '#0958d9',
                    fontWeight: 600,
                    cursor: 'not-allowed',
                  }}
                >
                  {isEnglish ? 'Registered — Waiting for Approval' : 'Đã đăng ký — Chờ phê duyệt'}
                </Button>
              ) : (
                <Button
                  size="small"
                  icon={<UserAddOutlined />}
                  onClick={() => onRequestEnrollClass(targetClass.id)}
                  style={{
                    borderRadius: 6,
                    borderColor: '#16a34a',
                    color: '#16a34a',
                    fontWeight: 600,
                  }}
                >
                  {isEnglish ? 'Register for Class' : 'Đăng Ký Học Lớp Này'}
                </Button>
              )
            )}
          </Space>
        </div>

        {/* 3.1. Danh sách Giáo viên đăng ký dạy chờ Giáo vụ duyệt */}
        {pendingTeacherRequests.length > 0 && (
          <div style={{ marginBottom: 10 }}>
            <Text strong style={{ fontSize: 12, color: '#d46b08', display: 'block', marginBottom: 6 }}>
              {isEnglish
                ? `Pending Teacher Applications (${pendingTeacherRequests.length}):`
                : `Giáo viên đăng ký nhận dạy lớp chờ duyệt (${pendingTeacherRequests.length}):`}
            </Text>
            {pendingTeacherRequests.map((req) => (
              <div
                key={req.teacherId}
                style={{
                  background: '#ffffff',
                  border: '1px solid #ffe58f',
                  borderRadius: 8,
                  padding: '8px 12px',
                  marginBottom: 6,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 8,
                }}
              >
                <div>
                  <Space size={6}>
                    <Tag color="blue">{req.teacherId}</Tag>
                    <Text strong>{req.teacherName}</Text>
                    {req.hasConflict && (
                      <Tag color="error" icon={<WarningOutlined />}>
                        {isEnglish
                          ? `Schedule Conflict: ${req.conflictClasses?.join(', ')}`
                          : `Trùng lịch dạy: ${req.conflictClasses?.join(', ')}`}
                      </Tag>
                    )}
                  </Space>
                </div>

                {canManage && (
                  <Space size={6}>
                    <Button
                      type="primary"
                      size="small"
                      icon={<CheckOutlined />}
                      onClick={() =>
                        onApproveTeacherRequest?.(targetClass.id, req.teacherId)
                      }
                      style={{ borderRadius: 6, background: '#16a34a' }}
                    >
                      {isEnglish ? 'Approve GV' : 'Duyệt GV'}
                    </Button>
                    <Button
                      danger
                      size="small"
                      icon={<CloseOutlined />}
                      onClick={() =>
                        onRejectTeacherRequest?.(targetClass.id, req.teacherId)
                      }
                      style={{ borderRadius: 6 }}
                    >
                      {isEnglish ? 'Reject' : 'Từ Chối'}
                    </Button>
                  </Space>
                )}
              </div>
            ))}
          </div>
        )}

        {/* 3.2. Danh sách Học viên đăng ký vào lớp chờ Giáo vụ duyệt */}
        {pendingStudentRequests.length > 0 && (
          <div>
            <Text strong style={{ fontSize: 12, color: '#16a34a', display: 'block', marginBottom: 6 }}>
              {isEnglish
                ? `Pending Student Enrollment Requests (${pendingStudentRequests.length}):`
                : `Học viên đăng ký tham gia lớp chờ duyệt (${pendingStudentRequests.length}):`}
            </Text>
            {pendingStudentRequests.map((req) => (
              <div
                key={req.studentId}
                style={{
                  background: '#ffffff',
                  border: '1px solid #b7eb8f',
                  borderRadius: 8,
                  padding: '8px 12px',
                  marginBottom: 6,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 8,
                }}
              >
                <div>
                  <Space size={6}>
                    <Tag color="geekblue">{req.studentId}</Tag>
                    <Text strong>{req.studentName}</Text>
                    {req.englishName && (
                      <Text type="secondary" style={{ fontSize: 12 }}>
                        ({req.englishName})
                      </Text>
                    )}
                    {req.hasConflict && (
                      <Tag color="error" icon={<WarningOutlined />}>
                        {isEnglish
                          ? `Timetable Conflict: ${req.conflictClasses?.join(', ')}`
                          : `Trùng TKB: ${req.conflictClasses?.join(', ')}`}
                      </Tag>
                    )}
                  </Space>
                </div>

                {canManage && (
                  <Space size={6}>
                    <Button
                      type="primary"
                      size="small"
                      icon={<CheckOutlined />}
                      onClick={() =>
                        onApproveStudentRequest?.(targetClass.id, req.studentId)
                      }
                      style={{ borderRadius: 6, background: '#16a34a' }}
                    >
                      {isEnglish ? 'Approve Student' : 'Duyệt Vào Lớp'}
                    </Button>
                    <Button
                      danger
                      size="small"
                      icon={<CloseOutlined />}
                      onClick={() =>
                        onRejectStudentRequest?.(targetClass.id, req.studentId)
                      }
                      style={{ borderRadius: 6 }}
                    >
                      {isEnglish ? 'Reject' : 'Từ Chối'}
                    </Button>
                  </Space>
                )}
              </div>
            ))}
          </div>
        )}

        {pendingTeacherRequests.length === 0 && pendingStudentRequests.length === 0 && (
          <Text type="secondary" style={{ fontSize: 12 }}>
            {isEnglish
              ? 'No pending teacher or student registration requests at the moment.'
              : 'Hiện không có yêu cầu đăng ký dạy hoặc đăng ký học nào đang chờ duyệt.'}
          </Text>
        )}
      </Card>

      {/* 4. Bảng Thông Tin Chi Tiết Chuẩn Enterprise (Ngày bắt đầu, Lịch học tự động theo múi giờ, Ngày nghỉ Lễ/Tết, 2 Link Zoom & Zalo) */}
      <Descriptions bordered size="small" column={{ xs: 1, sm: 2 }} style={{ marginBottom: 20 }}>
        <Descriptions.Item label={isEnglish ? 'Class Start Date' : 'Ngày bắt đầu lớp học'}>
          <Text strong>{targetClass.startDate || '04/02/2026'}</Text>
        </Descriptions.Item>
        <Descriptions.Item label={isEnglish ? 'Current Schedule' : 'Lịch học hiện hành'}>
          <Space>
            <CalendarOutlined style={{ color: '#fa8c16' }} />
            <Text strong>{viewerCurrentSchedule}</Text>
          </Space>
        </Descriptions.Item>

        {holidays.length > 0 && (
          <Descriptions.Item
            label={isEnglish ? 'Configured Holidays / Off-Days' : 'Ngày nghỉ Lễ / Tết đã cấu hình'}
            span={2}
          >
            <Space size={[4, 4]} wrap>
              {holidays.map((h) => (
                <Tag key={h} color="orange" style={{ margin: 0 }}>
                  🎌 {translateHolidayLabel(h, isEnglish)}
                </Tag>
              ))}
            </Space>
          </Descriptions.Item>
        )}

        <Descriptions.Item label={isEnglish ? 'Zoom Meeting ID' : 'Zoom Meeting ID'}>
          {canViewClassRoomLinks ? (
            <Text strong>{targetClass.meetingId || '888 999 101'}</Text>
          ) : (
            <Tag color="default">
              {isEnglish ? '🔒 Visible after enrollment approval' : '🔒 Hiển thị sau khi được duyệt đăng ký'}
            </Tag>
          )}
        </Descriptions.Item>
        <Descriptions.Item label={isEnglish ? 'Zoom Passcode' : 'Mật khẩu Zoom'}>
          {canViewClassRoomLinks ? (
            <Tag color="default">{targetClass.passcode || '123456'}</Tag>
          ) : (
            <Tag color="default">🔒 ••••••</Tag>
          )}
        </Descriptions.Item>

        {isSingleMeetingLink ? (
          <Descriptions.Item
            label={isEnglish ? 'Online Classroom Link' : 'Link Phòng Học Trực Tuyến'}
            span={2}
          >
            {canViewClassRoomLinks ? (
              canJoinRoom ? (
                <Space size={8} style={{ flexWrap: 'wrap' }}>
                  <MeetingPlatformBadge url={studentZoomUrl} size="small" />
                  <a
                    href={studentZoomUrl}
                    target="_blank"
                    rel="noreferrer"
                    style={{ wordBreak: 'break-all', fontWeight: 600 }}
                  >
                    {studentZoomUrl}
                  </a>
                </Space>
              ) : (
                <Space size={8} style={{ flexWrap: 'wrap' }}>
                  <MeetingPlatformBadge url={studentZoomUrl} size="small" />
                  <Tag color="default" style={{ margin: 0 }}>
                    🔒 {isEnglish ? 'Link opens 10m before class' : 'Link mở trước giờ học 10 phút'}
                  </Tag>
                </Space>
              )
            ) : (
              <Text type="secondary">
                {isEnglish
                  ? '🔒 Classroom link will be unlocked once Academic approves your registration.'
                  : '🔒 Link vào phòng học sẽ được mở khóa ngay khi Giáo vụ phê duyệt đăng ký của bạn.'}
              </Text>
            )}
          </Descriptions.Item>
        ) : (
          <>
            {!isStudentRole && (
              <Descriptions.Item
                label={isEnglish ? 'Host Meeting Link (Teacher)' : 'Link Phòng Học (Host Giáo Viên)'}
                span={2}
              >
                <Space size={8} style={{ flexWrap: 'wrap' }}>
                  <MeetingPlatformBadge url={targetClass.zoomHostLink} size="small" />
                  <a href={targetClass.zoomHostLink} target="_blank" rel="noreferrer" style={{ wordBreak: 'break-all' }}>
                    {targetClass.zoomHostLink}
                  </a>
                </Space>
              </Descriptions.Item>
            )}

            <Descriptions.Item
              label={isEnglish ? 'Student Join Link' : 'Link Phòng Học (Học Viên)'}
              span={2}
            >
              {canViewClassRoomLinks ? (
                canJoinRoom ? (
                  <Space size={8} style={{ flexWrap: 'wrap' }}>
                    <MeetingPlatformBadge url={studentZoomUrl} size="small" />
                    <a
                      href={studentZoomUrl}
                      target="_blank"
                      rel="noreferrer"
                      style={{ wordBreak: 'break-all' }}
                    >
                      {studentZoomUrl}
                    </a>
                  </Space>
                ) : (
                  <Space size={8} style={{ flexWrap: 'wrap' }}>
                    <MeetingPlatformBadge url={studentZoomUrl} size="small" />
                    <Tag color="default" style={{ margin: 0 }}>
                      🔒 {isEnglish ? 'Link opens 10m before class' : 'Link mở trước giờ học 10 phút'}
                    </Tag>
                  </Space>
                )
              ) : (
                <Text type="secondary">
                  {isEnglish
                    ? '🔒 Classroom link will be unlocked once Academic approves your registration.'
                    : '🔒 Link vào phòng học sẽ được mở khóa ngay khi Giáo vụ phê duyệt đăng ký của bạn.'}
                </Text>
              )}
            </Descriptions.Item>
          </>
        )}

        {!isTeacherRole && (
          <Descriptions.Item
            label={isEnglish ? 'Class Zalo Group Chat' : 'Link Nhóm Chat Zalo Của Lớp'}
            span={2}
          >
            {canViewClassRoomLinks ? (
              <a href={zaloUrl} target="_blank" rel="noreferrer" style={{ wordBreak: 'break-all' }}>
                {zaloUrl}
              </a>
            ) : (
              <Text type="secondary">
                {isEnglish
                  ? '🔒 Class Zalo group link will be unlocked after enrollment approval.'
                  : '🔒 Link nhóm Zalo lớp sẽ hiển thị sau khi được duyệt tham gia lớp học.'}
              </Text>
            )}
          </Descriptions.Item>
        )}
      </Descriptions>

      {/* 5. BẢNG LỊCH SỬ THAY ĐỔI THỜI KHÓA BIỂU THEO GIAI ĐOẠN (SCHEDULE VERSION HISTORY) */}
      <Card
        size="small"
        className="lak-schedule-history-card"
        style={{
          marginBottom: 20,
          borderRadius: 10,
          border: '1px solid #cbd5e1',
          background: '#f8fafc',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 10,
          }}
        >
          <Space size={6}>
            <HistoryOutlined style={{ color: '#1890ff', fontSize: 16 }} />
            <Text strong style={{ fontSize: 14, color: '#0f172a' }}>
              {isEnglish
                ? `Class Timetable Version History (${scheduleHistory.length} period(s))`
                : `Lịch Sử Thay Đổi Thời Khóa Biểu Của Lớp (${scheduleHistory.length} giai đoạn)`}
            </Text>
          </Space>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {scheduleHistory.map((item) => {
            const viewerHistSchedule = formatScheduleForViewer(
              item.scheduleData || item.schedule,
              isEnglish,
              currentUser
            );
            const isActive = item.status === 'ACTIVE' || !item.effectiveTo;

            return (
              <div
                key={`${item.version}-${item.effectiveFrom}`}
                style={{
                  background: '#ffffff',
                  border: isActive ? '1.5px solid #1890ff' : '1px solid #e2e8f0',
                  borderRadius: 8,
                  padding: '10px 12px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 6,
                    marginBottom: 4,
                  }}
                >
                  <Space size={6} wrap>
                    <Tag color={isActive ? 'blue' : 'default'} style={{ margin: 0, fontWeight: 700 }}>
                      {isEnglish ? `Period #${item.version}` : `Giai đoạn #${item.version}`}
                    </Tag>
                    <Text strong style={{ color: '#0f172a', fontSize: 13 }}>
                      {item.effectiveFrom} →{' '}
                      {item.effectiveTo || (isEnglish ? 'Present' : 'Hiện tại')}
                    </Text>
                  </Space>

                  <Tag
                    color={isActive ? 'success' : 'default'}
                    style={{ margin: 0, fontWeight: 600 }}
                  >
                    {isActive
                      ? isEnglish
                        ? '🟢 Active Schedule'
                        : '🟢 Đang áp dụng'
                      : isEnglish
                      ? '📦 Archived History'
                      : '📦 Đã lưu lịch sử'}
                  </Tag>
                </div>

                <div style={{ fontSize: 13, color: '#1e293b', fontWeight: 600, marginBottom: 4 }}>
                  📅 {viewerHistSchedule}
                </div>

                {item.note && (
                  <div style={{ fontSize: 12, color: '#64748b' }}>
                    📝 {translateScheduleHistoryNote(item.note, isEnglish)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Card>

      {/* 6. Bảng Danh Sách Học Viên Chính Thức */}
      <div
        style={{
          marginBottom: 12,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <Title level={5} style={{ margin: 0 }}>
          {isEnglish ? 'Enrolled Students' : 'Danh Sách Học Viên Chính Thức'} (
          {enrolledStudents.length} {isEnglish ? 'records' : 'hồ sơ'})
        </Title>
      </div>

      <Table
        dataSource={enrolledStudents}
        columns={columns}
        rowKey="id"
        pagination={false}
        size="small"
        scroll={{ x: 600 }}
        style={{ borderRadius: 8, overflow: 'hidden', border: '1px solid #e2e8f0' }}
      />

      {/* 7. Danh Sách Học Viên Học Thử (Trial Students) */}
      {Array.isArray(targetClass.trialStudents) && targetClass.trialStudents.length > 0 && (
        <div style={{ marginTop: 24 }}>
          <div style={{ marginBottom: 12 }}>
            <Title level={5} style={{ margin: 0, color: '#d97706' }}>
              <UserAddOutlined style={{ marginRight: 6, color: '#fa8c16' }} />
              {isEnglish ? 'Trial Students' : 'Học Viên Học Thử'} (
              {targetClass.trialStudents.length} {isEnglish ? 'students' : 'học viên'})
            </Title>
          </div>
          <Table
            dataSource={targetClass.trialStudents}
            columns={[
              {
                title: isEnglish ? 'Student Name' : 'Họ & Tên',
                key: 'name',
                render: (_, r) => (
                  <Space>
                    <Avatar size="small" icon={<UserOutlined />} style={{ backgroundColor: '#fa8c16' }} />
                    <div>
                      <Text strong>{r.name}</Text>
                      {r.englishName && (
                        <Tag color="cyan" style={{ marginLeft: 6 }}>
                          {r.englishName}
                        </Tag>
                      )}
                    </div>
                  </Space>
                ),
              },
              {
                title: isEnglish ? 'Gender' : 'Giới Tính',
                dataIndex: 'gender',
                key: 'gender',
                render: (v) => (
                  <Tag color={v === 'Nữ' || v === 'Female' ? 'magenta' : 'blue'}>
                    {v || (isEnglish ? 'N/A' : 'Chưa rõ')}
                  </Tag>
                ),
              },
              ...(canViewParentContacts
                ? [
                    {
                      title: isEnglish ? 'Parent Phone' : 'SĐT Phụ Huynh',
                      key: 'phone',
                      render: (_, r) => {
                        const p = r.parentPhone || r.phone || '';
                        if (!p) return <Text type="secondary">—</Text>;
                        return p;
                      },
                    },
                  ]
                : []),
              {
                title: isEnglish ? 'Trial Date' : 'Ngày Học Thử',
                dataIndex: 'trialDate',
                key: 'trialDate',
                render: (v) => <Tag color="orange">{v || (isEnglish ? 'Scheduled' : 'Theo lịch')}</Tag>,
              },
            ]}
            rowKey={(r, idx) => r.id || `trial-${idx}`}
            pagination={false}
            size="small"
            scroll={{ x: 500 }}
            style={{ borderRadius: 8, overflow: 'hidden', border: '1px solid #fde68a' }}
          />
        </div>
      )}

      {/* Modal Báo Vắng Mặt */}
      <ClassAbsenceReportModal
        open={absenceModalOpen}
        classData={targetClass}
        onClose={() => setAbsenceModalOpen(false)}
        onSuccess={() => {
          setAbsenceModalOpen(false);
        }}
      />

      {/* Modal Cập Nhật Link Phòng Cho Giáo Viên */}
      <TeacherMeetingRoomModal
        open={teacherMeetingModalOpen}
        classData={targetClass}
        onClose={() => setTeacherMeetingModalOpen(false)}
        onSuccess={() => {
          setTeacherMeetingModalOpen(false);
        }}
      />
    </Drawer>
  );
};
