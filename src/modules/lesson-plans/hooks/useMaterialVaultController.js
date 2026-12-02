import { useCallback, useState } from 'react';
import { Modal, message } from 'antd';
import { LessonPlanMaterialService } from '../services/LessonPlanMaterialService';

export function useMaterialVaultController({ isEnglish, classesRef, setMaterials }) {
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadDesc, setUploadDesc] = useState('');
  const [uploadCategory, setUploadCategory] = useState('reference');
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [editingMaterial, setEditingMaterial] = useState(null);
  const [replaceFile, setReplaceFile] = useState(null);
  const [previewMaterial, setPreviewMaterial] = useState(null);

  const openCreateMaterialModal = useCallback(() => {
    setSelectedFile(null);
    setUploadTitle('');
    setUploadDesc('');
    setUploadCategory('reference');
    setUploadPercent(0);
    setUploadModalOpen(true);
  }, []);

  const openEditMaterialModal = useCallback((mat) => {
    setEditingMaterial(mat);
    setUploadTitle(mat.title || '');
    setUploadDesc(mat.description || '');
    setUploadCategory(mat.category || 'reference');
    setReplaceFile(null);
    setUploadPercent(0);
  }, []);

  const handleUploadNewMaterial = useCallback(async () => {
    if (!selectedFile) {
      message.warning(isEnglish ? 'Please choose a file to upload' : 'Vui lòng chọn tệp tài liệu');
      return;
    }
    setUploading(true);
    setUploadPercent(0);
    try {
      const uploaded = await LessonPlanMaterialService.uploadMaterial(
        selectedFile,
        {
          title: uploadTitle.trim() || selectedFile.name,
          description: uploadDesc.trim(),
          category: uploadCategory,
          folderPath: 'references',
        },
        (pct) => setUploadPercent(pct)
      );
      setMaterials((prev) => [uploaded, ...prev]);
      setUploadModalOpen(false);
      setSelectedFile(null);
      setUploadTitle('');
      setUploadDesc('');
      message.success(isEnglish ? 'Material uploaded securely' : 'Đã tải tài liệu tham khảo nội bộ thành công');
    } catch (err) {
      message.error(err?.message || 'Upload thất bại');
    } finally {
      setUploading(false);
    }
  }, [selectedFile, uploadTitle, uploadDesc, uploadCategory, setMaterials, isEnglish]);

  const handleSaveMaterialEdit = useCallback(async () => {
    if (!editingMaterial) return;
    setUploading(true);
    setUploadPercent(0);
    try {
      const updated = replaceFile
        ? await LessonPlanMaterialService.uploadMaterial(
            replaceFile,
            {
              replaceFileId: editingMaterial.id,
              replaceDriveFileId: editingMaterial.driveFileId,
              title: uploadTitle.trim() || replaceFile.name,
              description: uploadDesc.trim(),
              category: uploadCategory,
            },
            (pct) => setUploadPercent(pct)
          )
        : await LessonPlanMaterialService.updateMaterialMetadata(editingMaterial.id, {
            title: uploadTitle.trim() || editingMaterial.title,
            description: uploadDesc.trim(),
            category: uploadCategory,
          });
      setMaterials((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
      setEditingMaterial(null);
      setReplaceFile(null);
      message.success(isEnglish ? 'Material updated' : 'Đã cập nhật tài liệu nội bộ');
    } catch (err) {
      message.error(err?.message || 'Không thể cập nhật tài liệu');
    } finally {
      setUploading(false);
    }
  }, [editingMaterial, replaceFile, uploadTitle, uploadDesc, uploadCategory, setMaterials, isEnglish]);

  const handleDeletePrivateMaterial = useCallback(
    async (mat, renderReferenceWarning = null) => {
      const refs = LessonPlanMaterialService.findReferencingLessonPlans(mat.id, classesRef.current);
      const executeDelete = async (force = false) => {
        try {
          await LessonPlanMaterialService.deleteMaterial(mat.id, 'permanent', force);
          setMaterials((prev) => prev.filter((item) => item.id !== mat.id));
          message.success(isEnglish ? 'Material deleted' : 'Đã xóa tài liệu khỏi kho nội bộ');
        } catch (err) {
          message.error(err?.message || 'Không thể xóa tài liệu');
        }
      };
      if (refs.length === 0) return executeDelete(false);
      Modal.confirm({
        title: isEnglish ? 'Material Attached to Lesson Plans' : 'Tài liệu đang gắn vào giáo án',
        content: typeof renderReferenceWarning === 'function' ? renderReferenceWarning(refs) : null,
        okText: isEnglish ? 'Delete Anyway' : 'Vẫn xóa',
        okButtonProps: { danger: true },
        cancelText: isEnglish ? 'Cancel' : 'Hủy',
        onOk: () => executeDelete(true),
      });
    },
    [classesRef, setMaterials, isEnglish]
  );

  return {
    uploadModalOpen,
    setUploadModalOpen,
    uploadTitle,
    setUploadTitle,
    uploadCategory,
    setUploadCategory,
    uploadDesc,
    setUploadDesc,
    selectedFile,
    setSelectedFile,
    uploadPercent,
    uploading,
    editingMaterial,
    setEditingMaterial,
    replaceFile,
    setReplaceFile,
    previewMaterial,
    setPreviewMaterial,
    openCreateMaterialModal,
    openEditMaterialModal,
    handleUploadNewMaterial,
    handleSaveMaterialEdit,
    handleDeletePrivateMaterial,
  };
}
