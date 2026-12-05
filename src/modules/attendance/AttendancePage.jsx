import React from 'react';
import { Tabs, Space, Typography, Spin, Grid } from 'antd';
import { StarOutlined, FormOutlined } from '@ant-design/icons';
import { useLanguage } from '../../core/context/LanguageContext';
import { useAttendanceController } from './hooks/useAttendanceController';
import { ActiveClassCards } from './components/ActiveClassCards';
import { SessionEvaluationTable } from './components/SessionEvaluationTable';
import { SessionEvaluationModal } from './components/SessionEvaluationModal';
import { StudentProfileDrawer } from './components/StudentProfileDrawer';
import { HomeworkAssignmentPanel } from './components/HomeworkAssignmentPanel';
import { StudentAttendancePersonalView } from './components/StudentAttendancePersonalView';

const { Title, Text } = Typography;
const { useBreakpoint } = Grid;

export const AttendancePage = () => {
  const { t, isEnglish, translateLabel } = useLanguage();
  const screens = useBreakpoint();
  const isMobile = !screens.md;
  const {
    currentUser,
    loading,
    scopedClasses,
    scopedAttendances,
    filteredAttendances,
    evaluationClassOptions,
    evaluationClassFilter,
    setEvaluationClassFilter,
    evaluationSortBy,
    setEvaluationSortBy,
    studentSortBy,
    setStudentSortBy,
    studentDisplayMap,
    scopedHomeworks,
    studentsInSelectedClass,
    selectedClass,
    studentRoster,
    permissions,
    isStudentRole,
    myClass,
    myPersonalAttendances,
    personalStats,
    isEvaluationModalOpen,
    setIsEvaluationModalOpen,
    isProfileDrawerOpen,
    setIsProfileDrawerOpen,
    handleCheckInClass,
    handleOpenEvaluateModal,
    handleOpenProfileDrawer,
    handleToggleStudentPresence,
    handleSubmitEvaluation,
    handleSaveStudentNote,
    handleSubmitHomework,
  } = useAttendanceController();

  // 1. VIEW HỌC VIÊN: CỔNG NHẬT KÝ RÈN LUYỆN & CHUYÊN CẦN CÁ NHÂN
  if (permissions.isStudent) {
    return (
      <div>
        <div style={{ marginBottom: 16 }}>
          <Title level={3} style={{ margin: 0 }}>
            {t('pages.studentAttendanceTitle')}
          </Title>
          <Text type="secondary">{t('pages.studentAttendanceSub')}</Text>
        </div>

        <Spin spinning={loading} tip={t('common.loading', { defaultValue: 'Đang tải dữ liệu từ Cloud Firestore...' })}>
          <StudentAttendancePersonalView
            currentUser={currentUser}
            myClass={myClass}
            myPersonalAttendances={myPersonalAttendances}
            scopedHomeworks={scopedHomeworks}
            personalStats={personalStats}
            sortBy={studentSortBy}
            onChangeSortBy={setStudentSortBy}
            onSubmitHomework={handleSubmitHomework}
          />
        </Spin>
      </div>
    );
  }

  // 2. VIEW GIÁO VIÊN / CÁN BỘ QUẢN LÝ: ĐIỀU HÀNH CA DẠY VÀ ĐÁNH GIÁ CHUNG
  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <Title level={3} style={{ margin: 0 }}>
          {t('pages.attendanceTitle')} ({translateLabel(currentUser.roleLabel)})
        </Title>
        <Text type="secondary">{t('pages.attendanceSub')}</Text>
      </div>

      <Spin spinning={loading} tip={t('common.loading', { defaultValue: 'Đang tải dữ liệu từ Cloud Firestore...' })}>
        <ActiveClassCards
          classes={scopedClasses}
          canCheckIn={permissions.canCheckIn}
          canEvaluate={permissions.canEvaluate}
          onCheckIn={handleCheckInClass}
          onOpenEvaluate={handleOpenEvaluateModal}
          onOpenStudentProfiles={handleOpenProfileDrawer}
        />

        <Tabs
          defaultActiveKey="evaluations"
          items={[
            {
              key: 'evaluations',
              label: (
                <Space size={6}>
                  <StarOutlined />
                  <span>
                    {isMobile
                      ? `${isEnglish ? 'Evaluations' : 'Nhận xét'} (${scopedAttendances.length})`
                      : `${t('pages.tabEvaluations')} (${scopedAttendances.length})`}
                  </span>
                </Space>
              ),
              children: (
                <SessionEvaluationTable
                  attendances={filteredAttendances}
                  totalCount={scopedAttendances.length}
                  classOptions={evaluationClassOptions}
                  classFilter={evaluationClassFilter}
                  onChangeClassFilter={setEvaluationClassFilter}
                  sortBy={evaluationSortBy}
                  onChangeSortBy={setEvaluationSortBy}
                  studentDisplayMap={studentDisplayMap}
                />
              ),
            },
            {
              key: 'homeworks',
              label: (
                <Space size={6}>
                  <FormOutlined />
                  <span>
                    {isMobile
                      ? `${isEnglish ? 'Homework' : 'Bài tập'} (${scopedHomeworks.length})`
                      : `${t('pages.tabHomeworks')} (${scopedHomeworks.length})`}
                  </span>
                </Space>
              ),
              children: (
                <HomeworkAssignmentPanel
                  homeworks={scopedHomeworks}
                  isStudent={permissions.isStudent}
                  onSubmitHomework={handleSubmitHomework}
                />
              ),
            },
          ]}
        />
      </Spin>

      <SessionEvaluationModal
        open={isEvaluationModalOpen}
        selectedClass={selectedClass}
        studentRoster={studentRoster}
        onToggleStudentPresence={handleToggleStudentPresence}
        onCancel={() => setIsEvaluationModalOpen(false)}
        onSubmit={handleSubmitEvaluation}
      />

      <StudentProfileDrawer
        open={isProfileDrawerOpen}
        selectedClass={selectedClass}
        students={studentsInSelectedClass}
        canEditNote={permissions.canEvaluate}
        onClose={() => setIsProfileDrawerOpen(false)}
        onSaveStudentNote={handleSaveStudentNote}
      />
    </div>
  );
};
