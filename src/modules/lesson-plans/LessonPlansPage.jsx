import React from 'react';
import { Badge, Card, Grid, Space, Tabs, Typography } from 'antd';
import { BookOutlined, LockOutlined } from '@ant-design/icons';
import { useAuth } from '../../core/context/AuthContext';
import { useLanguage } from '../../core/context/LanguageContext';
import { useLessonPlansController } from './hooks/useLessonPlansController';
import { LessonPlanClassListTab } from './components/LessonPlanClassListTab';
import { LessonPlanSessionEditorModal } from './components/LessonPlanSessionEditorModal';
import { PrivateMaterialVaultTab } from './components/PrivateMaterialVaultTab';
import { PrivateMaterialFormModal } from './components/PrivateMaterialFormModal';
import { PrivateMaterialPreviewModal } from './components/PrivateMaterialPreviewModal';

const { Title } = Typography;
const { useBreakpoint } = Grid;

export default function LessonPlansPage() {
  const { currentUser } = useAuth();
  const { isEnglish } = useLanguage();
  const screens = useBreakpoint();
  const isMobile = !screens.md;

  const ctrl = useLessonPlansController({ currentUser, isEnglish });

  const tabItems = [
    {
      key: 'plans',
      label: (
        <Space size={6}>
          <BookOutlined />
          <span>
            {isMobile
              ? isEnglish
                ? 'Plans'
                : 'Giáo Án'
              : isEnglish
              ? 'Class Lesson Plans'
              : 'Giáo Án Các Lớp'}
          </span>
          <Badge count={ctrl.classes.length} style={{ backgroundColor: '#1677ff' }} />
        </Space>
      ),
      children: (
        <LessonPlanClassListTab
          isEnglish={isEnglish}
          isMobile={isMobile}
          currentUser={currentUser}
          classes={ctrl.classes}
          loadingClasses={ctrl.loadingClasses}
          classSummaryItems={ctrl.classSummaryItems}
          queryText={ctrl.queryText}
          setQueryText={ctrl.setQueryText}
          selectedClassFilter={ctrl.selectedClassFilter}
          setSelectedClassFilter={ctrl.setSelectedClassFilter}
          statusFilter={ctrl.statusFilter}
          setStatusFilter={ctrl.setStatusFilter}
          sessionFilter={ctrl.sessionFilter}
          setSessionFilter={ctrl.setSessionFilter}
          dateFilter={ctrl.dateFilter}
          setDateFilter={ctrl.setDateFilter}
          canAuthorPlans={ctrl.canAuthorPlans}
          onOpenEditor={ctrl.openEditor}
        />
      ),
    },
    {
      key: 'materials',
      label: (
        <Space size={6}>
          <LockOutlined />
          <span>
            {isMobile
              ? isEnglish
                ? 'Vault'
                : 'Tài Liệu'
              : isEnglish
              ? 'Private Reference Materials'
              : 'Kho Tài Liệu Riêng Tư'}
          </span>
          <Badge count={ctrl.materials.length} style={{ backgroundColor: '#7c3aed' }} />
        </Space>
      ),
      children: (
        <PrivateMaterialVaultTab
          isEnglish={isEnglish}
          isMobile={isMobile}
          currentUser={currentUser}
          canUploadPrivate={ctrl.canUploadPrivate}
          materials={ctrl.materials}
          loadingMaterials={ctrl.loadingMaterials}
          materialQuery={ctrl.materialQuery}
          setMaterialQuery={ctrl.setMaterialQuery}
          onReload={ctrl.loadMaterials}
          onOpenCreate={ctrl.openCreateMaterialModal}
          onOpenEdit={ctrl.openEditMaterialModal}
          onPreview={ctrl.setPreviewMaterial}
          onDelete={ctrl.handleDeletePrivateMaterial}
        />
      ),
    },
  ];

  return (
    <div style={{ padding: '4px 0', overflowX: 'hidden' }}>
      <Card
        style={{ borderRadius: 14, borderColor: '#e2e8f0' }}
        styles={{ body: { padding: isMobile ? 12 : 20 } }}
        title={
          <Space wrap>
            <BookOutlined style={{ color: '#2563eb' }} />
            <Title
              level={isMobile ? 5 : 4}
              style={{ margin: 0, whiteSpace: 'normal', lineHeight: 1.35 }}
            >
              {isEnglish
                ? 'Lesson Plans & Private Reference Vault'
                : 'Quản Lý Giáo Án & Tài Liệu Tham Khảo Riêng Tư'}
            </Title>
          </Space>
        }
      >
        <Tabs
          activeKey={ctrl.activeTab}
          onChange={ctrl.handleTabChange}
          items={tabItems}
        />
      </Card>

      <LessonPlanSessionEditorModal
        isEnglish={isEnglish}
        isMobile={isMobile}
        editingClass={ctrl.editingClass}
        onClose={ctrl.closeEditor}
        onSave={ctrl.handleSavePlan}
        savingPlan={ctrl.savingPlan}
        conflictBanner={ctrl.conflictBanner}
        onReloadConflict={ctrl.handleReloadConflictSession}
        sessionIndex={ctrl.sessionIndex}
        sessionOptions={ctrl.sessionOptions}
        onSessionChange={ctrl.populateEditorForSession}
        unitWeek={ctrl.unitWeek}
        setUnitWeek={ctrl.setUnitWeek}
        lessonTitle={ctrl.lessonTitle}
        setLessonTitle={ctrl.setLessonTitle}
        objectives={ctrl.objectives}
        setObjectives={ctrl.setObjectives}
        readingLessonGoals={ctrl.readingLessonGoals}
        setReadingLessonGoals={ctrl.setReadingLessonGoals}
        writingLessonGoals={ctrl.writingLessonGoals}
        setWritingLessonGoals={ctrl.setWritingLessonGoals}
        studentPrep={ctrl.studentPrep}
        setStudentPrep={ctrl.setStudentPrep}
        homework={ctrl.homework}
        setHomework={ctrl.setHomework}
        teacherNotes={ctrl.teacherNotes}
        setTeacherNotes={ctrl.setTeacherNotes}
        slideLink={ctrl.slideLink}
        setSlideLink={ctrl.setSlideLink}
        planStatus={ctrl.planStatus}
        onPlanStatusChange={ctrl.handlePlanStatusChange}
        attachedPrivateMaterials={ctrl.attachedPrivateMaterials}
        onAttachedMaterialChange={ctrl.handleAttachedMaterialChange}
        materials={ctrl.materials}
        markTyped={ctrl.markTyped}
      />

      <PrivateMaterialFormModal
        mode="create"
        open={ctrl.uploadModalOpen}
        isEnglish={isEnglish}
        isMobile={isMobile}
        uploading={ctrl.uploading}
        uploadPercent={ctrl.uploadPercent}
        titleValue={ctrl.uploadTitle}
        onTitleChange={ctrl.setUploadTitle}
        categoryValue={ctrl.uploadCategory}
        onCategoryChange={ctrl.setUploadCategory}
        descValue={ctrl.uploadDesc}
        onDescChange={ctrl.setUploadDesc}
        onFileSelect={(f) => {
          ctrl.setSelectedFile(f);
          if (f && !ctrl.uploadTitle) ctrl.setUploadTitle(f.name);
        }}
        showProgress={Boolean(ctrl.selectedFile)}
        onCancel={() => ctrl.setUploadModalOpen(false)}
        onSubmit={ctrl.handleUploadNewMaterial}
      />

      <PrivateMaterialFormModal
        mode="edit"
        open={Boolean(ctrl.editingMaterial)}
        isEnglish={isEnglish}
        isMobile={isMobile}
        uploading={ctrl.uploading}
        uploadPercent={ctrl.uploadPercent}
        titleValue={ctrl.uploadTitle}
        onTitleChange={ctrl.setUploadTitle}
        categoryValue={ctrl.uploadCategory}
        onCategoryChange={ctrl.setUploadCategory}
        descValue={ctrl.uploadDesc}
        onDescChange={ctrl.setUploadDesc}
        onFileSelect={(f) => ctrl.setReplaceFile(f)}
        showProgress={Boolean(ctrl.replaceFile)}
        onCancel={() => ctrl.setEditingMaterial(null)}
        onSubmit={ctrl.handleSaveMaterialEdit}
      />

      <PrivateMaterialPreviewModal
        open={Boolean(ctrl.previewMaterial)}
        material={ctrl.previewMaterial}
        onClose={() => ctrl.setPreviewMaterial(null)}
      />
    </div>
  );
}
