import { useState, useCallback, useEffect } from 'react';
import { message } from 'antd';
import { ContractTemplateService } from '../services/ContractTemplateService';
import { ContractDocxEngineService } from '../services/ContractDocxEngineService';
import { TeacherContractService } from '../services/TeacherContractService';
import { triggerBrowserBlobDownload } from '../../../shared/utils/privateBinaryTransfer';
import { DEFAULT_OFFICIAL_CONTRACT_TEMPLATE } from '../models/contractTemplate.model';

/**
 * useContractDocumentWorkflow — Dedicated Sub-Hook (`Rule 01`)
 * Manages Word Template Vault, Draft/Submit/Delete lifecycle, Director Return/Sign,
 * Teacher Counter-Sign, and `.docx` binary generation/download.
 */
export const useContractDocumentWorkflow = ({
  currentUser,
  isEnglish,
  realTeachers,
  contracts,
  setContracts,
  firebaseAuthReady,
  firebaseAuthUser,
}) => {
  const [templates, setTemplates] = useState([DEFAULT_OFFICIAL_CONTRACT_TEMPLATE]);
  const [isTemplateDrawerOpen, setIsTemplateDrawerOpen] = useState(false);
  const [isContractModalOpen, setIsContractModalOpen] = useState(false);
  const [prefillTeacherId, setPrefillTeacherId] = useState(null);
  const [editingContract, setEditingContract] = useState(null);
  const [reviewingContract, setReviewingContract] = useState(null);
  const [contractActionLoading, setContractActionLoading] = useState(false);

  const canLoadTemplates = [
    'admin',
    'director',
    'academic',
    'teacher',
    'accountant',
  ].includes(String(currentUser?.role || '').toLowerCase());

  useEffect(() => {
    if (!firebaseAuthReady || !canLoadTemplates) return undefined;
    let mounted = true;
    ContractTemplateService.listTemplates()
      .then((list) => {
        if (mounted && Array.isArray(list) && list.length > 0) {
          setTemplates(list);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [firebaseAuthReady, firebaseAuthUser?.uid, canLoadTemplates]);

  const upsertContractInState = useCallback(
    (savedRecord) => {
      if (!savedRecord?.id) return;
      setContracts((prev) => [
        savedRecord,
        ...(prev || []).filter((c) => c.id !== savedRecord.id),
      ]);
      setReviewingContract((prev) =>
        prev && prev.id === savedRecord.id ? savedRecord : prev
      );
    },
    [setContracts]
  );

  const handleOpenCreateContract = useCallback((teacherId = null, existingRecord = null) => {
    setPrefillTeacherId(teacherId);
    setEditingContract(
      existingRecord && existingRecord.source !== 'PROFILE_SYNCED' ? existingRecord : null
    );
    setIsContractModalOpen(true);
  }, []);

  const handleCloseContractModal = useCallback(() => {
    setIsContractModalOpen(false);
    setPrefillTeacherId(null);
    setEditingContract(null);
  }, []);

  const resolveSelectedTeacher = useCallback(
    (teacherId) =>
      (realTeachers || []).find(
        (t) => t.id === teacherId || t.code === teacherId || t.name === teacherId
      ) || null,
    [realTeachers]
  );

  const resolveTemplateMeta = useCallback(
    (templateId) =>
      templates.find((t) => t.id === templateId) ||
      templateId ||
      DEFAULT_OFFICIAL_CONTRACT_TEMPLATE,
    [templates]
  );

  const handleSaveContractDraft = useCallback(
    async (formValues, currentEditing = null) => {
      setContractActionLoading(true);
      try {
        const selectedTeacher = resolveSelectedTeacher(formValues.teacherId);
        const saved = await TeacherContractService.saveDraftContract({
          existingContract: currentEditing || editingContract,
          existingContracts: contracts,
          formValues,
          selectedTeacher,
          actor: currentUser,
          isEnglish,
        });
        upsertContractInState(saved);
        handleCloseContractModal();
        message.success(
          isEnglish
            ? `Saved contract draft (${saved.contractNo})!`
            : `Đã lưu bản nháp hợp đồng (${saved.contractNo})!`
        );
        return saved;
      } catch (err) {
        message.error(err?.message || (isEnglish ? 'Error saving draft' : 'Lỗi lưu bản nháp'));
        throw err;
      } finally {
        setContractActionLoading(false);
      }
    },
    [
      contracts,
      currentUser,
      editingContract,
      handleCloseContractModal,
      isEnglish,
      resolveSelectedTeacher,
      upsertContractInState,
    ]
  );

  const handleDeleteContractDraft = useCallback(
    async (contractRecord) => {
      if (!contractRecord?.id) return;
      setContractActionLoading(true);
      try {
        await TeacherContractService.deleteContract(contractRecord.id, isEnglish);
        setContracts((prev) => (prev || []).filter((c) => c.id !== contractRecord.id));
        setReviewingContract((prev) =>
          prev && prev.id === contractRecord.id ? null : prev
        );
        message.success(
          isEnglish
            ? `Deleted draft (${contractRecord.contractNo || contractRecord.id}).`
            : `Đã xóa bản nháp hợp đồng (${contractRecord.contractNo || contractRecord.id}).`
        );
      } catch (err) {
        message.error(err?.message || (isEnglish ? 'Failed to delete draft' : 'Không thể xóa bản nháp'));
      } finally {
        setContractActionLoading(false);
      }
    },
    [isEnglish, setContracts]
  );

  const handleSubmitContractToDirector = useCallback(
    async (formValues, currentEditing = null) => {
      setContractActionLoading(true);
      try {
        const selectedTeacher = resolveSelectedTeacher(formValues.teacherId);
        const saved = await TeacherContractService.submitForDirectorReview({
          existingContract: currentEditing || editingContract,
          existingContracts: contracts,
          formValues,
          selectedTeacher,
          actor: currentUser,
          isEnglish,
        });
        upsertContractInState(saved);
        handleCloseContractModal();
        message.success(
          isEnglish
            ? `Submitted ${saved.contractNo} to Executive Director for review & signing!`
            : `Đã gửi hợp đồng ${saved.contractNo} tới Giám đốc để review và duyệt ký!`
        );
        return saved;
      } catch (err) {
        message.error(err?.message || (isEnglish ? 'Error submitting contract' : 'Lỗi gửi duyệt hợp đồng'));
        throw err;
      } finally {
        setContractActionLoading(false);
      }
    },
    [
      contracts,
      currentUser,
      editingContract,
      handleCloseContractModal,
      isEnglish,
      resolveSelectedTeacher,
      upsertContractInState,
    ]
  );

  const handleDirectorReturnContract = useCallback(
    async ({ contract, reason }) => {
      setContractActionLoading(true);
      try {
        const saved = await TeacherContractService.directorReturnContract({
          contract,
          reason,
          actor: currentUser,
          isEnglish,
        });
        upsertContractInState(saved);
        message.info(
          isEnglish
            ? `Returned ${saved.contractNo} to Academic Affairs for revision.`
            : `Đã trả hợp đồng ${saved.contractNo} về Giáo vụ để chỉnh sửa.`
        );
        return saved;
      } catch (err) {
        message.error(err?.message || (isEnglish ? 'Error returning contract' : 'Lỗi trả về hợp đồng'));
        return null;
      } finally {
        setContractActionLoading(false);
      }
    },
    [currentUser, isEnglish, upsertContractInState]
  );

  const handleDirectorApproveAndSign = useCallback(
    async ({ contract, signatureDataUrl, signerName }) => {
      setContractActionLoading(true);
      try {
        const tplBuf = await ContractTemplateService.loadTemplateArrayBuffer(
          resolveTemplateMeta(contract.templateId),
          isEnglish
        );
        const saved = await TeacherContractService.directorApproveAndSign({
          contract,
          signatureDataUrl,
          signerName,
          templateArrayBuffer: tplBuf,
          actor: currentUser,
          isEnglish,
        });
        upsertContractInState(saved);
        message.success(
          isEnglish
            ? `Approved & signed Party A (${saved.contractNo})! Now visible to Teacher for signing.`
            : `Giám đốc đã duyệt & ký Bên A (${saved.contractNo})! Hợp đồng đã mở cho Giáo viên vào ký.`
        );
        return saved;
      } catch (err) {
        message.error(err?.message || (isEnglish ? 'Error signing contract' : 'Lỗi duyệt ký hợp đồng'));
        return null;
      } finally {
        setContractActionLoading(false);
      }
    },
    [currentUser, isEnglish, resolveTemplateMeta, upsertContractInState]
  );

  const handleTeacherCounterSign = useCallback(
    async ({ contract, signatureDataUrl, signerFullName }) => {
      setContractActionLoading(true);
      try {
        const tplBuf = await ContractTemplateService.loadTemplateArrayBuffer(
          resolveTemplateMeta(contract.templateId),
          isEnglish
        );
        const saved = await TeacherContractService.teacherCounterSign({
          contract,
          signatureDataUrl,
          signerFullName,
          templateArrayBuffer: tplBuf,
          actor: currentUser,
          isEnglish,
        });
        upsertContractInState(saved);
        message.success(
          isEnglish
            ? `Agreement ${saved.contractNo} signed & permanently locked!`
            : `Đã ký hoàn tất Hợp đồng ${saved.contractNo}! Hồ sơ đã khóa cứng hiệu lực.`
        );
        return saved;
      } catch (err) {
        message.error(err?.message || (isEnglish ? 'Error signing agreement' : 'Lỗi ký hợp đồng'));
        return null;
      } finally {
        setContractActionLoading(false);
      }
    },
    [currentUser, isEnglish, resolveTemplateMeta, upsertContractInState]
  );

  const handleDownloadContractDocx = useCallback(
    async (contractRecord) => {
      if (!contractRecord) return null;
      setContractActionLoading(true);
      try {
        const tplMeta = resolveTemplateMeta(contractRecord.templateId);
        const tplBuf = await ContractTemplateService.loadTemplateArrayBuffer(tplMeta, isEnglish);
        const rendered = await ContractDocxEngineService.generateContractDocx({
          templateArrayBuffer: tplBuf,
          contractRecord,
          isEnglish,
        });
        triggerBrowserBlobDownload(rendered.blob, rendered.fileName);
        message.success(
          isEnglish
            ? `Exported Word file: ${rendered.fileName}`
            : `Đã kết xuất file Word: ${rendered.fileName}`
        );
        return rendered;
      } catch (err) {
        message.error(
          err?.message ||
            (isEnglish ? 'Failed to generate Word (.docx) file' : 'Không thể xuất file Word (.docx)')
        );
        return null;
      } finally {
        setContractActionLoading(false);
      }
    },
    [isEnglish, resolveTemplateMeta]
  );

  const handleUploadTemplate = useCallback(
    async ({ file, name, nameEn, contractType, version }) => {
      const savedTpl = await ContractTemplateService.uploadTemplate({
        file,
        name,
        nameEn,
        contractType,
        version,
        actor: currentUser,
        isEnglish,
      });
      setTemplates((prev) => [savedTpl, ...prev.filter((t) => t.id !== savedTpl.id)]);
      message.success(
        isEnglish
          ? `Uploaded master template: ${savedTpl.name}`
          : `Đã tải lên mẫu hợp đồng gốc: ${savedTpl.name}`
      );
      return savedTpl;
    },
    [currentUser, isEnglish]
  );

  const handleDeleteTemplate = useCallback(
    async (templateId) => {
      await ContractTemplateService.deleteTemplate(templateId, currentUser, isEnglish);
      setTemplates((prev) => prev.filter((t) => t.id !== templateId));
      message.success(
        isEnglish ? 'Deleted custom template.' : 'Đã xóa mẫu hợp đồng tùy chỉnh.'
      );
    },
    [currentUser, isEnglish]
  );

  const handleDownloadTemplateBuffer = useCallback(
    (tpl) => ContractTemplateService.loadTemplateArrayBuffer(tpl, isEnglish),
    [isEnglish]
  );

  return {
    templates,
    isTemplateDrawerOpen,
    setIsTemplateDrawerOpen,
    isContractModalOpen,
    setIsContractModalOpen,
    prefillTeacherId,
    setPrefillTeacherId,
    editingContract,
    setEditingContract,
    reviewingContract,
    setReviewingContract,
    contractActionLoading,
    handleOpenCreateContract,
    handleCloseContractModal,
    handleSaveContractDraft,
    handleDeleteContractDraft,
    handleSubmitContractToDirector,
    handleDirectorReturnContract,
    handleDirectorApproveAndSign,
    handleTeacherCounterSign,
    handleDownloadContractDocx,
    handleUploadTemplate,
    handleDeleteTemplate,
    handleDownloadTemplateBuffer,
  };
};

export default useContractDocumentWorkflow;
