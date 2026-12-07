import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { message } from 'antd';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, IS_FIREBASE_ENABLED } from '../../../core/services/firebase';
import {
  canAccessLessonVault,
  canManageOfficialTemplates,
  filterTemplatesByCriteria,
  LessonPlanVaultService,
} from '../../../shared/lesson-vault';

export function useLessonPlanVaultController({ currentUser, classes = [], isEnglish = true, onClassPlansMutated }) {
  const [templates, setTemplates] = useState([]);
  const [loadingVault, setLoadingVault] = useState(false);
  const [savingVault, setSavingVault] = useState(false);

  const [vaultQueryText, setVaultQueryText] = useState('');
  const [vaultLevelFilter, setVaultLevelFilter] = useState('ALL');
  const [vaultScopeFilter, setVaultScopeFilter] = useState('ALL');
  const [vaultUnitFilter, setVaultUnitFilter] = useState('ALL');

  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState(null);
  const [importFromClassOpen, setImportFromClassOpen] = useState(false);
  const [assigningTemplate, setAssigningTemplate] = useState(null);
  const [bulkApplyTargetClass, setBulkApplyTargetClass] = useState(null);

  // Dirty input guard >= 3.5s
  const localEditsRef = useRef(0);
  const markVaultTyping = useCallback(() => {
    localEditsRef.current = Date.now();
  }, []);

  const userRole = String(currentUser?.role || '').trim().toLowerCase();
  const canUseVault = canAccessLessonVault(userRole);
  const canManageOfficial = canManageOfficialTemplates(userRole);

  const loadVaultTemplates = useCallback(async () => {
    if (!canUseVault) {
      setTemplates([]);
      return;
    }
    if (Date.now() - localEditsRef.current < 3500 && templateModalOpen) {
      return;
    }
    setLoadingVault(true);
    try {
      const list = await LessonPlanVaultService.listTemplates(currentUser, {
        classes: classes?.length > 0 ? classes : null,
      });
      setTemplates(list);
    } catch {
      setTemplates([]);
    } finally {
      setLoadingVault(false);
    }
  }, [canUseVault, currentUser, classes, templateModalOpen]);

  useEffect(() => {
    loadVaultTemplates();
  }, [loadVaultTemplates]);

  useEffect(() => {
    if (!IS_FIREBASE_ENABLED || !auth) return undefined;
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      if (fbUser && canUseVault) {
        loadVaultTemplates();
      }
    });
    return () => unsub();
  }, [canUseVault, loadVaultTemplates]);

  const filteredVaultTemplates = useMemo(() => {
    return filterTemplatesByCriteria(templates, {
      levelFilter: vaultLevelFilter,
      scopeFilter: vaultScopeFilter,
      unitFilter: vaultUnitFilter,
      queryText: vaultQueryText,
      actorId: currentUser?.id || '',
    });
  }, [templates, vaultLevelFilter, vaultScopeFilter, vaultUnitFilter, vaultQueryText, currentUser?.id]);

  const openCreateTemplateModal = useCallback(() => {
    setEditingTemplate(null);
    setTemplateModalOpen(true);
  }, []);

  const openEditTemplateModal = useCallback((tpl) => {
    setEditingTemplate(tpl);
    setTemplateModalOpen(true);
  }, []);

  const handleSaveVaultTemplate = useCallback(
    async (formValues) => {
      setSavingVault(true);
      try {
        const saved = await LessonPlanVaultService.saveTemplate(
          {
            ...(editingTemplate || {}),
            ...formValues,
            id: editingTemplate?.id || undefined,
          },
          currentUser
        );
        // 0ms Optimistic State Update
        setTemplates((prev) => {
          const exists = prev.some((x) => x.id === saved.id);
          const next = exists ? prev.map((x) => (x.id === saved.id ? saved : x)) : [saved, ...prev];
          return next;
        });
        setTemplateModalOpen(false);
        setEditingTemplate(null);
        message.success(
          isEnglish
            ? `Saved template "${saved.code}"`
            : `Đã lưu giáo án mẫu "${saved.code}"`
        );
        return saved;
      } catch (err) {
        message.error(
          err?.message || (isEnglish ? 'Unable to save template' : 'Không thể lưu giáo án mẫu')
        );
        throw err;
      } finally {
        setSavingVault(false);
      }
    },
    [editingTemplate, currentUser, isEnglish]
  );

  const handleCloneVaultTemplate = useCallback(
    async (tpl) => {
      if (!tpl) return;
      try {
        const cloned = await LessonPlanVaultService.saveTemplate(
          {
            ...tpl,
            id: undefined,
            code: `${tpl.code}-COPY`,
            lessonTitle: `${tpl.lessonTitle} (Copy)`,
          },
          currentUser
        );
        setTemplates((prev) => [cloned, ...prev]);
        message.success(
          isEnglish ? `Duplicated as "${cloned.code}"` : `Đã nhân bản thành "${cloned.code}"`
        );
      } catch (err) {
        message.error(err?.message || 'Clone error');
      }
    },
    [currentUser, isEnglish]
  );

  const handlePromoteVaultTemplate = useCallback(
    async (tpl) => {
      if (!tpl?.id) return;
      try {
        const promoted = await LessonPlanVaultService.promoteTemplateToOfficial(tpl.id, currentUser);
        setTemplates((prev) => prev.map((x) => (x.id === promoted.id ? promoted : x)));
        message.success(
          isEnglish
            ? `Promoted "${promoted.code}" to Official Template!`
            : `Đã duyệt "${promoted.code}" thành Mẫu Chuẩn Trung Tâm!`
        );
      } catch (err) {
        message.error(err?.message || 'Promote error');
      }
    },
    [currentUser, isEnglish]
  );

  const handleDeleteVaultTemplate = useCallback(
    async (tpl) => {
      if (!tpl?.id) return;
      // 0ms Optimistic Removal
      const snapshot = templates;
      setTemplates((prev) => prev.filter((x) => x.id !== tpl.id));
      try {
        await LessonPlanVaultService.softDeleteTemplate(tpl.id, currentUser);
        message.success(
          isEnglish ? `Removed template "${tpl.code}"` : `Đã xóa giáo án mẫu "${tpl.code}"`
        );
      } catch (err) {
        setTemplates(snapshot);
        message.error(err?.message || 'Delete error');
      }
    },
    [templates, currentUser, isEnglish]
  );

  const handleImportedFromClass = useCallback(
    (createdList = []) => {
      if (Array.isArray(createdList) && createdList.length > 0) {
        setTemplates((prev) => {
          const map = new Map(prev.map((x) => [x.id, x]));
          createdList.forEach((c) => map.set(c.id, c));
          return Array.from(map.values());
        });
      }
      setImportFromClassOpen(false);
    },
    []
  );

  const handleAssignedToClassSession = useCallback(
    (savedPlan, classId, targetSessionIdx) => {
      setAssigningTemplate(null);
      onClassPlansMutated?.(classId, { [targetSessionIdx]: savedPlan });
    },
    [onClassPlansMutated]
  );

  const handleBulkAppliedToClass = useCallback(
    (result) => {
      if (bulkApplyTargetClass?.id && result?.appliedPlansMap) {
        onClassPlansMutated?.(bulkApplyTargetClass.id, result.appliedPlansMap);
      }
      setBulkApplyTargetClass(null);
    },
    [bulkApplyTargetClass, onClassPlansMutated]
  );

  return {
    templates,
    filteredVaultTemplates,
    loadingVault,
    savingVault,
    canUseVault,
    canManageOfficial,
    vaultQueryText,
    setVaultQueryText,
    vaultLevelFilter,
    setVaultLevelFilter,
    vaultScopeFilter,
    setVaultScopeFilter,
    vaultUnitFilter,
    setVaultUnitFilter,
    loadVaultTemplates,
    markVaultTyping,
    templateModalOpen,
    setTemplateModalOpen,
    editingTemplate,
    openCreateTemplateModal,
    openEditTemplateModal,
    handleSaveVaultTemplate,
    handleCloneVaultTemplate,
    handlePromoteVaultTemplate,
    handleDeleteVaultTemplate,
    importFromClassOpen,
    setImportFromClassOpen,
    handleImportedFromClass,
    assigningTemplate,
    setAssigningTemplate,
    handleAssignedToClassSession,
    bulkApplyTargetClass,
    setBulkApplyTargetClass,
    handleBulkAppliedToClass,
  };
}
