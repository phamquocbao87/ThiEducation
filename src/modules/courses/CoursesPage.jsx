import React from 'react';
import { useNavigate, useSearchParams, Navigate } from 'react-router-dom';
import { Tabs, Row, Col, Card, Statistic, Typography, message, Button } from 'antd';
import { BookOutlined, TeamOutlined, UserOutlined, CalendarOutlined, AppstoreOutlined, IdcardOutlined } from '@ant-design/icons';
import { useLanguage } from '../../core/context/LanguageContext';
import { useCoursesController } from './hooks/useCoursesController';
import { CourseCatalogTab } from './components/CourseCatalogTab';
import { CourseDetailDrawer, CourseFormModal } from './components/CourseFormModal';
import { ClassManagementTab } from './components/ClassManagementTab';
import { ClassFormDrawer } from './components/ClassFormDrawer';
import { ClassRosterDrawer } from './components/ClassRosterDrawer';
import { CurriculumLevelsPage } from '../curriculum/CurriculumLevelsPage';
import { CurriculumLevelService } from '../curriculum/services/CurriculumLevelService';
import { StudentCardGrid } from './components/StudentCardGrid';
import { UserService } from '../users/services/UserService';

const { Title, Text } = Typography;

export const CoursesPage = () => {
  const navigate = useNavigate();
  const { isEnglish, t } = useLanguage();
  const [isMobile, setIsMobile] = React.useState(
    () => typeof window !== 'undefined' && window.innerWidth < 768
  );

  React.useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const {
    currentUser,
    canManage,
    activeTab,
    setActiveTab,
    courses,
    allCourses,
    classes,
    allClasses,
    teachers,
    allStudents,
    courseSearch,
    setCourseSearch,
    classSearch,
    setClassSearch,
    selectedCourseFilter,
    setSelectedCourseFilter,
    selectedTeacherFilter,
    setSelectedTeacherFilter,
    viewingCourse,
    setViewingCourse,
    editingCourse,
    setEditingCourse,
    isClassModalOpen,
    setIsClassModalOpen,
    rosterClass,
    setRosterClass,
    editingClass,
    setEditingClass,
    handleUpdateCourse,
    handleCreateClass,
    handleUpdateClass,
    handleRequestTeachClass,
    handleApproveTeacherRequest,
    handleRejectTeacherRequest,
    handleRequestEnrollClass,
    handleApproveStudentRequest,
    handleRejectStudentRequest,
    handleRemoveStudentFromClass,
    handleDeleteCourse,
    handleDeleteClass,
    handleClearAllData,
  } = useCoursesController();

  const isStudentRole = currentUser?.role === 'student';
  const isTeacherRole = currentUser?.role === 'teacher';

  // Lọc cấp độ giáo trình: Giáo viên chỉ thấy đúng các cấp độ mình đang dạy (user-01.pdf Role GV Mục 3)
  const visibleCurriculumLevels = React.useMemo(
    () =>
      CurriculumLevelService.getLevelsForUser(currentUser, {
        classes: allClasses,
        courses: allCourses,
      }),
    [currentUser, allClasses, allCourses]
  );

  const [searchParams, setSearchParams] = useSearchParams();

  const clearClassDeepLinkParams = React.useCallback(() => {
    setSearchParams(
      (prev) => {
        if (!prev.has('classId') && !prev.has('action')) return prev;
        const next = new URLSearchParams(prev);
        next.delete('classId');
        next.delete('action');
        if (
          typeof window !== 'undefined' &&
          !new URLSearchParams(window.location.search).has('sso_uid')
        ) {
          next.delete('sso_uid');
        }
        return next;
      },
      { replace: true }
    );
  }, [setSearchParams]);

  // Xử lý Deep-Linking từ Notifications hoặc URL trực tiếp (tiêu thụ 1 lần, không tự bật lại khi lưu/đóng)
  React.useEffect(() => {
    const tabParam = searchParams.get('tab');
    const classIdParam = searchParams.get('classId');
    const actionParam = searchParams.get('action');

    if (tabParam === 'classes' || tabParam === 'courses' || (tabParam === 'curriculum' && !isStudentRole)) {
      setActiveTab(tabParam);
    } else if (tabParam === 'curriculum' && isStudentRole) {
      setActiveTab('classes');
    }

    if (classIdParam && allClasses.length > 0) {
      const target = allClasses.find((c) => c.id === classIdParam || c.code === classIdParam);
      clearClassDeepLinkParams();
      if (target) {
        if (actionParam === 'roster' || !actionParam) {
          setRosterClass(target);
        } else if (actionParam === 'edit' && canManage) {
          setEditingClass(target);
          setIsClassModalOpen(true);
        }
      }
    }
  }, [
    searchParams,
    allClasses,
    isStudentRole,
    canManage,
    setActiveTab,
    setRosterClass,
    setEditingClass,
    setIsClassModalOpen,
    clearClassDeepLinkParams,
  ]);

  const handleTabChange = (key) => {
    setActiveTab(key);
    navigate(`/courses-classes?tab=${key}`, { replace: true });
  };

  const handleToggleStudentStatus = async (student, checked) => {
    try {
      const newStatus = checked ? 'Active' : 'Disabled';
      await UserService.toggleUserStatus(currentUser, student, newStatus);
      message.success(
        isEnglish
          ? `Updated status for ${student.name} to ${checked ? 'Active' : 'Paused'}`
          : `Đã cập nhật trạng thái học viên ${student.name} thành ${checked ? 'Đang học' : 'Tạm dừng'}`
      );
    } catch (err) {
      message.error(err.message || 'Lỗi cập nhật trạng thái học viên');
      throw err;
    }
  };

  const tabParam = searchParams.get('tab');
  if (tabParam === 'students') {
    return <Navigate to="/students" replace />;
  }

  return (
    <div>
      {/* 1. Header Tiêu Đề */}
      <div
        style={{
          marginBottom: 20,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <Title level={3} style={{ margin: 0, color: '#0f172a' }}>
            {isStudentRole
              ? isEnglish
                ? 'My Classes & Courses'
                : 'Lớp Học & Khóa Học Của Con'
              : isTeacherRole
                ? isEnglish
                  ? 'Assigned Classes & Curriculum'
                  : 'Lớp Giảng Dạy & Giáo Trình'
                : t('courses.pageTitle')}
          </Title>
          <Text type="secondary">
            {isStudentRole
              ? isEnglish
                ? 'View your enrolled online classes, timetable, and McGraw-Hill Wonders curriculum.'
                : 'Theo dõi lớp học trực tuyến, thời khóa biểu và giáo trình McGraw-Hill Wonders của bạn.'
              : isTeacherRole
                ? isEnglish
                  ? 'View your assigned online classes, weekly schedule, and McGraw-Hill Wonders curriculum.'
                  : 'Theo dõi danh sách lớp được phân công giảng dạy, lịch học và giáo trình McGraw-Hill Wonders.'
                : isEnglish
                  ? 'Organize McGraw-Hill Wonders curriculum programs, set up online classes, and assign 1 Native Teacher per class.'
                  : 'Quản trị chương trình đào tạo McGraw-Hill Wonders ELA, khởi tạo lớp học và phân công 01 Giáo viên bản xứ phụ trách.'}
          </Text>
        </div>
        {!isStudentRole && canManage && (
          <Button
            icon={<IdcardOutlined />}
            onClick={() => navigate('/students')}
            style={{ borderRadius: 8 }}
          >
            {isEnglish ? 'Student Management' : 'Quản Lý Học Viên'}
          </Button>
        )}
      </div>

      {/* 2. Thẻ Thống Kê Tổng Quan (Chỉ hiển thị cho Cán bộ Quản trị & Giáo vụ, ẩn đối với Học viên) */}
      {!isStudentRole && (
        <Row gutter={[16, 16]} style={{ marginBottom: 20 }}>
          <Col xs={12} sm={6}>
            <Card bordered={false} style={{ borderRadius: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}>
              <Statistic
                title={t('courses.stats.programs')}
                value={allCourses.length}
                prefix={<BookOutlined style={{ color: '#1890ff' }} />}
              />
            </Card>
          </Col>
          <Col xs={12} sm={6}>
            <Card bordered={false} style={{ borderRadius: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}>
              <Statistic
                title={t('courses.stats.activeClasses')}
                value={allClasses.length}
                prefix={<CalendarOutlined style={{ color: '#722ed1' }} />}
              />
            </Card>
          </Col>
          <Col xs={12} sm={6}>
            <Card bordered={false} style={{ borderRadius: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}>
              <Statistic
                title={t('courses.stats.teachers')}
                value={teachers.length}
                prefix={<UserOutlined style={{ color: '#52c41a' }} />}
              />
            </Card>
          </Col>
          <Col xs={12} sm={6}>
            <Card bordered={false} style={{ borderRadius: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}>
              <Statistic
                title={t('courses.stats.students')}
                value={allStudents.length}
                prefix={<TeamOutlined style={{ color: '#fa8c16' }} />}
              />
            </Card>
          </Col>
        </Row>
      )}

      {/* 3. Khối Tabs Chuyên Môn: Khóa Học vs Lớp Học */}
      <Card
        bordered={false}
        style={{
          borderRadius: 14,
          boxShadow: '0 2px 10px rgba(0,0,0,0.04)',
          border: '1px solid #e2e8f0',
        }}
        styles={{ body: { padding: isMobile ? '12px 10px 20px' : '12px 20px 24px' } }}
      >
        <Tabs
          activeKey={isStudentRole && activeTab === 'curriculum' ? 'classes' : activeTab}
          onChange={handleTabChange}
          items={[
            {
              key: 'classes',
              label: (
                <span style={{ fontSize: isMobile ? 14 : 15, fontWeight: 600 }}>
                  <TeamOutlined style={{ marginRight: 6 }} />
                  {isMobile
                    ? t('courses.tabs.classesShort')
                    : t('courses.tabs.classes')}{' '}
                  ({allClasses.length})
                </span>
              ),
              children: (
                <div style={{ paddingTop: 12 }}>
                  <ClassManagementTab
                    classes={classes}
                    allClasses={allClasses}
                    courses={allCourses}
                    teachers={teachers}
                    currentUser={currentUser}
                    canManage={canManage}
                    search={classSearch}
                    onSearchChange={setClassSearch}
                    courseFilter={selectedCourseFilter}
                    onCourseFilterChange={setSelectedCourseFilter}
                    teacherFilter={selectedTeacherFilter}
                    onTeacherFilterChange={setSelectedTeacherFilter}
                    onOpenCreate={() => {
                      setEditingClass(null);
                      setIsClassModalOpen(true);
                    }}
                    onViewRoster={(cls) => setRosterClass(cls)}
                    onEditClass={(cls) => {
                      setEditingClass(cls);
                      setIsClassModalOpen(true);
                    }}
                    onDeleteClass={handleDeleteClass}
                    onRequestTeachClass={handleRequestTeachClass}
                    onApproveTeacherRequest={handleApproveTeacherRequest}
                    onRejectTeacherRequest={handleRejectTeacherRequest}
                    onRequestEnrollClass={handleRequestEnrollClass}
                    onApproveStudentRequest={handleApproveStudentRequest}
                    onRejectStudentRequest={handleRejectStudentRequest}
                    isMobile={isMobile}
                  />
                </div>
              ),
            },
            {
              key: 'courses',
              label: (
                <span style={{ fontSize: isMobile ? 14 : 15, fontWeight: 600 }}>
                  <BookOutlined style={{ marginRight: 6 }} />
                  {isMobile
                    ? t('courses.tabs.catalogShort')
                    : t('courses.tabs.catalog')}{' '}
                  ({allCourses.length})
                </span>
              ),
              children: (
                <div style={{ paddingTop: 12 }}>
                  <CourseCatalogTab
                    courses={courses}
                    classes={allClasses}
                    canManage={canManage}
                    onOpenCreate={() => navigate('/courses-classes/new')}
                    onViewCourse={(course) => setViewingCourse(course)}
                    onEditCourse={(course) => setEditingCourse(course)}
                    onSwitchToCourseClasses={(courseId) => {
                      setSelectedCourseFilter(courseId);
                      setActiveTab('classes');
                    }}
                    search={courseSearch}
                    onSearchChange={setCourseSearch}
                    onDeleteCourse={handleDeleteCourse}
                    onClearAll={handleClearAllData}
                    isMobile={isMobile}
                  />
                </div>
              ),
            },
            !isStudentRole && {
              key: 'curriculum',
              label: (
                <span style={{ fontSize: isMobile ? 14 : 15, fontWeight: 600 }}>
                  <AppstoreOutlined style={{ marginRight: 6 }} />
                  {isMobile
                    ? (isEnglish ? 'Curriculum' : 'Cấp Độ')
                    : t('menus.curriculum')}{' '}
                  ({visibleCurriculumLevels.length})
                </span>
              ),
              children: (
                <div style={{ paddingTop: 12 }}>
                  <CurriculumLevelsPage
                    embedded={true}
                    scopedLevelsOverride={isTeacherRole ? visibleCurriculumLevels : null}
                  />
                </div>
              ),
            },
          ].filter(Boolean)}
        />
      </Card>

      {/* 4. Drawers Chế Độ Xem Chi Tiết & Chỉnh Sửa Khóa Học */}
      <CourseDetailDrawer
        open={Boolean(viewingCourse)}
        course={viewingCourse}
        classes={allClasses}
        canManage={canManage}
        onClose={() => setViewingCourse(null)}
        onEdit={(course) => setEditingCourse(course)}
        onRequestEnrollClass={handleRequestEnrollClass}
        onViewRoster={(cls) => {
          setViewingCourse(null);
          setRosterClass(cls);
        }}
      />

      <CourseFormModal
        open={Boolean(editingCourse)}
        editingCourse={editingCourse}
        onCancel={() => setEditingCourse(null)}
        onSubmit={(values) => {
          if (editingCourse) {
            handleUpdateCourse(editingCourse.id, values);
          }
        }}
      />

      {/* 5. Drawers Chế Độ Xem Chi Tiết & Chỉnh Sửa Lớp Học */}
      <ClassRosterDrawer
        open={Boolean(rosterClass)}
        targetClass={rosterClass}
        allStudents={allStudents}
        teachers={teachers}
        currentUser={currentUser}
        canManage={canManage}
        onClose={() => {
          setRosterClass(null);
          clearClassDeepLinkParams();
        }}
        onEdit={(cls) => {
          setEditingClass(cls);
          setIsClassModalOpen(true);
        }}
        onRequestTeachClass={handleRequestTeachClass}
        onApproveTeacherRequest={handleApproveTeacherRequest}
        onRejectTeacherRequest={handleRejectTeacherRequest}
        onRequestEnrollClass={handleRequestEnrollClass}
        onApproveStudentRequest={handleApproveStudentRequest}
        onRejectStudentRequest={handleRejectStudentRequest}
        onRemoveStudent={handleRemoveStudentFromClass}
      />

      <ClassFormDrawer
        open={isClassModalOpen}
        editingClass={editingClass}
        defaultCourseId={selectedCourseFilter}
        courses={allCourses}
        teachers={teachers}
        students={allStudents}
        existingClasses={allClasses}
        onCancel={() => {
          setIsClassModalOpen(false);
          setEditingClass(null);
          clearClassDeepLinkParams();
        }}
        onSubmit={(values) => {
          if (editingClass) {
            handleUpdateClass(editingClass.id, values);
          } else {
            handleCreateClass(values);
          }
        }}
      />
    </div>
  );
};
