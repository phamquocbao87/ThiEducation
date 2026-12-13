import React from 'react';
import { Badge, Card, Grid, Space, Tabs, Typography } from 'antd';
import { BookOutlined, DatabaseOutlined, LockOutlined } from '@ant-design/icons';
import { useAuth } from '../../core/context/AuthContext';
import { useLanguage } from '../../core/context/LanguageContext';
import {
  BulkApplyLessonVaultModal,
  LessonPlanVaultPickerModal,
} from '../../shared/lesson-vault';
import { useLessonPlansController } from './hooks/useLessonPlansController';
import { LessonPlanClassListTab } from './components/LessonPlanClassListTab';
import { LessonPlanVaultTab } from './components/LessonPlanVaultTab';
import { LessonPlanTemplateFormModal } from './components/LessonPlanTemplateFormModal';
import { ImportClassPlansToVaultModal } from './components/ImportClassPlansToVaultModal';
import { LessonPlanEditorModal } from '../classroom/components/LessonPlanEditorModal';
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
        <Space size={5}>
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
          {!isMobile && <Badge count={ctrl.classes.length} style={{ backgroundColor: '#1677ff' }} />}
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
          onOpenBulkApply={(cls) => ctrl.setBulkApplyTargetClass(cls)}
          onClassPlansMutated={ctrl.handleClassPlansMutated}
        />
      ),
    },
    {
      key: 'vault',
      label: (
        <Space size={5}>
          <DatabaseOutlined />
          <span>
            {isMobile
              ? isEnglish
                ? 'Vault'
                : 'Kho Mẫu'
              : isEnglish
              ? 'Lesson Plan Vault'
              : 'Kho Giáo Án Mẫu'}
          </span>
          {!isMobile && (
            <Badge count={ctrl.templates.length} style={{ backgroundColor: '#16a34a' }} />
          )}
        </Space>
      ),
      children: (
        <LessonPlanVaultTab
          isEnglish={isEnglish}
          isMobile={isMobile}
          currentUser={currentUser}
          templates={ctrl.filteredVaultTemplates}
          allTemplatesCount={ctrl.templates.length}
          loading={ctrl.loadingVault}
          canManageOfficial={ctrl.canManageOfficial}
          queryText={ctrl.vaultQueryText}
          setQueryText={ctrl.setVaultQueryText}
          levelFilter={ctrl.vaultLevelFilter}
          setLevelFilter={ctrl.setVaultLevelFilter}
          scopeFilter={ctrl.vaultScopeFilter}
          setScopeFilter={ctrl.setVaultScopeFilter}
          onOpenCreate={ctrl.openCreateTemplateModal}
          onOpenImportFromClass={() => ctrl.setImportFromClassOpen(true)}
          onOpenEdit={ctrl.openEditTemplateModal}
          onClone={ctrl.handleCloneVaultTemplate}
          onPromoteOfficial={ctrl.handlePromoteVaultTemplate}
          onDelete={ctrl.handleDeleteVaultTemplate}
          onAssignToClass={(tpl) => ctrl.setAssigningTemplate(tpl)}
        />
      ),
    },
    {
      key: 'materials',
      label: (
        <Space size={5}>
          <LockOutlined />
          <span>
            {isMobile
              ? isEnglish
                ? 'Files'
                : 'Tài Liệu'
              : isEnglish
              ? 'Private Reference Materials'
              : 'Kho Tài Liệu Riêng Tư'}
          </span>
          {!isMobile && (
            <Badge count={ctrl.materials.length} style={{ backgroundColor: '#7c3aed' }} />
          )}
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
                ? 'Lesson Plans, Master Vault & Private Reference'
                : 'Quản Lý Giáo Án, Kho Mẫu Chuẩn & Tài Liệu Riêng Tư'}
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

      <LessonPlanEditorModal
        open={Boolean(ctrl.editingClass)}
        cls={ctrl.editingClass}
        sessionIndex={ctrl.sessionIndex}
        initialPlan={
          ctrl.editingClass?.lessonPlans?.[ctrl.sessionIndex] ||
          ctrl.editingClass?.lessonPlans?.[String(ctrl.sessionIndex)] ||
          null
        }
        previousPlan={
          ctrl.sessionIndex > 1
            ? ctrl.editingClass?.lessonPlans?.[ctrl.sessionIndex - 1] ||
              ctrl.editingClass?.lessonPlans?.[String(ctrl.sessionIndex - 1)] ||
              null
            : null
        }
        loading={ctrl.savingPlan}
        onSave={async (idx, payload) => {
          await ctrl.handleSavePlan(idx, payload);
          ctrl.loadVaultTemplates();
        }}
        onCancel={ctrl.closeEditor}
        privateMaterials={ctrl.materials}
        conflictBanner={ctrl.conflictBanner}
        onReloadConflict={ctrl.handleReloadConflictSession}
      />

      <LessonPlanTemplateFormModal
        open={ctrl.templateModalOpen}
        initialTemplate={ctrl.editingTemplate}
        privateMaterials={ctrl.materials}
        existingTemplates={ctrl.templates}
        currentUser={currentUser}
        isEnglish={isEnglish}
        saving={ctrl.savingVault}
        onTyping={ctrl.markVaultTyping}
        onCancel={() => ctrl.setTemplateModalOpen(false)}
        onSubmit={ctrl.handleSaveVaultTemplate}
      />

      <ImportClassPlansToVaultModal
        open={ctrl.importFromClassOpen}
        classes={ctrl.classes}
        currentUser={currentUser}
        isEnglish={isEnglish}
        onCancel={() => ctrl.setImportFromClassOpen(false)}
        onImported={ctrl.handleImportedFromClass}
      />

      <LessonPlanVaultPickerModal
        open={Boolean(ctrl.assigningTemplate)}
        mode="assign_class"
        availableClasses={ctrl.classes}
        preselectedTemplate={ctrl.assigningTemplate}
        currentUser={currentUser}
        privateMaterials={ctrl.materials}
        isEnglish={isEnglish}
        onCancel={() => ctrl.setAssigningTemplate(null)}
        onAppliedToSession={ctrl.handleAssignedToClassSession}
        onTemplatesChanged={ctrl.loadVaultTemplates}
      />

      <BulkApplyLessonVaultModal
        open={Boolean(ctrl.bulkApplyTargetClass)}
        cls={ctrl.bulkApplyTargetClass}
        currentUser={currentUser}
        privateMaterials={ctrl.materials}
        isEnglish={isEnglish}
        onCancel={() => ctrl.setBulkApplyTargetClass(null)}
        onBulkApplied={ctrl.handleBulkAppliedToClass}
        onTemplatesChanged={ctrl.loadVaultTemplates}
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
