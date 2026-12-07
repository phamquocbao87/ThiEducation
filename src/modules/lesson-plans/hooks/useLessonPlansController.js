import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { message } from 'antd';
import dayjs from 'dayjs';
import { LESSON_PLAN_STATUS } from '../../../shared/models/classroom.model';
import { findClassSession, generateClassSessionDates } from '../../../shared/utils/classSessionUtils';
import { LessonPlanManagementService } from '../services/LessonPlanManagementService';
import { LessonPlanMaterialService } from '../services/LessonPlanMaterialService';
import { useMaterialVaultController } from './useMaterialVaultController';
import { useLessonPlanVaultController } from './useLessonPlanVaultController';

const PLAN_AUTHOR_ROLES = new Set(['admin', 'director', 'academic', 'lesson_planner', 'teacher']);
const PRIVATE_UPLOAD_ROLES = new Set(['admin', 'director', 'academic', 'lesson_planner']);

export function useLessonPlansController({ currentUser, isEnglish }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [classes, setClasses] = useState([]);
  const [loadingClasses, setLoadingClasses] = useState(false);
  const [materials, setMaterials] = useState([]);
  const [loadingMaterials, setLoadingMaterials] = useState(false);

  const [queryText, setQueryText] = useState('');
  const [selectedClassFilter, setSelectedClassFilter] = useState(searchParams.get('classId') || 'ALL');
  const [sessionFilter, setSessionFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [dateFilter, setDateFilter] = useState(null);
  const [materialQuery, setMaterialQuery] = useState('');

  const [editingClass, setEditingClass] = useState(null);
  const [sessionIndex, setSessionIndex] = useState(1);
  const [savingPlan, setSavingPlan] = useState(false);
  const [conflictBanner, setConflictBanner] = useState('');

  const classesRef = useRef([]);
  useEffect(() => {
    classesRef.current = classes;
  }, [classes]);

  const userId = currentUser?.id;
  const userRole = String(currentUser?.role || '').toLowerCase();
  const canAuthorPlans = PLAN_AUTHOR_ROLES.has(userRole);
  const canUploadPrivate = PRIVATE_UPLOAD_ROLES.has(userRole);

  const rawTab = searchParams.get('tab');
  const activeTab = rawTab === 'materials' ? 'materials' : rawTab === 'vault' ? 'vault' : 'plans';
  const handleTabChange = useCallback(
    (nextKey) => {
      const next = new URLSearchParams(searchParams);
      if (nextKey === 'materials' || nextKey === 'vault') next.set('tab', nextKey);
      else next.delete('tab');
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  const loadClasses = useCallback(async () => {
    setLoadingClasses(true);
    try {
      const list = await LessonPlanManagementService.listClasses();
      const scoped = userRole === 'teacher'
        ? list.filter((c) => String(c.teacherId) === String(userId))
        : list;
      setClasses(scoped);
    } catch {
      setClasses([]);
    } finally {
      setLoadingClasses(false);
    }
  }, [userId, userRole]);

  const loadMaterials = useCallback(async (overrideQuery = null) => {
    setLoadingMaterials(true);
    try {
      const q = overrideQuery !== null ? overrideQuery : materialQuery;
      const list = await LessonPlanMaterialService.listMaterials({ q });
      setMaterials(list);
    } catch {
      setMaterials([]);
    } finally {
      setLoadingMaterials(false);
    }
  }, [materialQuery]);

  useEffect(() => {
    Promise.resolve().then(() => {
      loadClasses();
      loadMaterials('');
    });
  }, [loadClasses, loadMaterials]);

  const openEditor = useCallback(
    (cls, targetSession = null) => {
      let resolvedSession = targetSession !== null && targetSession !== undefined ? Number(targetSession) : null;
      if (!resolvedSession && sessionFilter !== 'ALL') {
        resolvedSession = Number(sessionFilter);
      }
      if (!resolvedSession && cls) {
        const currentSlot = findClassSession(cls);
        const total = Math.max(Number(cls.totalSessions) || 12, 30);
        const schedSessions = generateClassSessionDates(cls, total, isEnglish);
        const matchedSlot = currentSlot?.start
          ? schedSessions.find((s) => Math.abs(s.dateMs - currentSlot.start) < 60000)
          : null;
        resolvedSession = matchedSlot?.sessionIndex || currentSlot?.sessionIndex || 1;
      }
      setConflictBanner('');
      setSessionIndex(resolvedSession || 1);
      setEditingClass(cls);
    },
    [sessionFilter, isEnglish]
  );

  const clearEditorSearchParams = useCallback(() => {
    setSearchParams(
      (prev) => {
        if (!prev.has('classId') && !prev.has('session')) return prev;
        const next = new URLSearchParams(prev);
        next.delete('classId');
        next.delete('session');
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

  const closeEditor = useCallback(() => {
    setConflictBanner('');
    setEditingClass(null);
    clearEditorSearchParams();
  }, [clearEditorSearchParams]);

  useEffect(() => {
    const qClassId = searchParams.get('classId');
    if (!qClassId || loadingClasses || classes.length === 0) return;
    const rawSession = searchParams.get('session');
    const qSession = rawSession ? Number(rawSession) : null;
    const target = classes.find((c) => c.id === qClassId || c.code === qClassId);
    clearEditorSearchParams();
    if (target) {
      setSelectedClassFilter(target.id);
      queueMicrotask(() => openEditor(target, qSession));
    }
  }, [classes, loadingClasses, searchParams, openEditor, clearEditorSearchParams]);

  const handleReloadConflictSession = useCallback(
    async (overrideSessionIndex = null) => {
      if (!editingClass) return;
      await loadClasses();
      const fresh = classesRef.current.find((c) => c.id === editingClass.id);
      if (fresh) {
        setConflictBanner('');
        setEditingClass(fresh);
        if (overrideSessionIndex) setSessionIndex(Number(overrideSessionIndex));
      }
    },
    [editingClass, loadClasses]
  );

  const handleSavePlan = useCallback(
    async (actualSessionIndex, payloadFromModal = {}) => {
      if (!editingClass) return;
      const targetIdx = Number(actualSessionIndex) || Number(sessionIndex) || 1;
      setSavingPlan(true);
      setConflictBanner('');
      try {
        const prev = editingClass.lessonPlans?.[targetIdx] || editingClass.lessonPlans?.[String(targetIdx)] || {};
        const payload = {
          ...prev,
          ...payloadFromModal,
          sessionIndex: targetIdx,
        };
        const saved = await LessonPlanManagementService.save(editingClass.id, targetIdx, payload, currentUser);
        setClasses((list) =>
          list.map((c) =>
            c.id === editingClass.id
              ? { ...c, lessonPlans: { ...c.lessonPlans, [targetIdx]: saved } }
              : c
          )
        );
        message.success(isEnglish ? 'Lesson plan saved' : 'Đã lưu giáo án thành công');
        setEditingClass(null);
        clearEditorSearchParams();
      } catch (err) {
        const msg = err?.message || 'Không thể lưu giáo án';
        if (msg.includes('cập nhật')) setConflictBanner(msg);
        message.error(msg);
      } finally {
        setSavingPlan(false);
      }
    },
    [editingClass, sessionIndex, currentUser, isEnglish, clearEditorSearchParams]
  );

  const classSummaryItems = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    const targetDate = dateFilter ? dayjs(dateFilter).format('DD/MM/YYYY') : '';
    return classes
      .filter((cls) => {
        if (selectedClassFilter !== 'ALL' && cls.id !== selectedClassFilter && cls.code !== selectedClassFilter) return false;
        const total = Math.max(1, Number(cls.totalSessions) || 12);
        const sessions = generateClassSessionDates(cls, total, isEnglish);
        const plansMap = cls.lessonPlans || {};
        return sessions.some((s) => {
          if (sessionFilter !== 'ALL' && Number(sessionFilter) !== s.sessionIndex) return false;
          if (targetDate && s.date !== targetDate) return false;
          const p = plansMap[s.sessionIndex] || plansMap[String(s.sessionIndex)] || null;
          const isPlanned = Boolean(p && (p.lessonTitle || p.objectives || p.studentPrep || p.status === 'READY'));
          if (statusFilter === 'READY' && (!p || p.status !== LESSON_PLAN_STATUS.READY)) return false;
          if (statusFilter === 'DRAFT' && (!p || p.status !== LESSON_PLAN_STATUS.DRAFT)) return false;
          if (statusFilter === 'UNPLANNED' && isPlanned) return false;
          return !q || `${cls.name || ''} ${cls.code || ''} ${cls.id} ${cls.teacherName || ''} ${p?.lessonTitle || ''} ${p?.unitWeek || ''}`.toLowerCase().includes(q);
        });
      })
      .map((cls) => {
        const total = Math.max(1, Number(cls.totalSessions) || 12);
        const sessions = generateClassSessionDates(cls, total, isEnglish);
        const plansMap = cls.lessonPlans || {};
        const readyCount = sessions.filter((s) => plansMap[s.sessionIndex]?.status === LESSON_PLAN_STATUS.READY).length;
        const draftCount = sessions.filter((s) => plansMap[s.sessionIndex]?.status === LESSON_PLAN_STATUS.DRAFT).length;
        return { ...cls, totalSessionsCount: total, readyCount, draftCount, unplannedCount: Math.max(0, total - readyCount - draftCount) };
      });
  }, [classes, queryText, selectedClassFilter, sessionFilter, statusFilter, dateFilter, isEnglish]);

  const handleClassPlansMutated = useCallback((classId, plansPatch = {}) => {
    if (!classId || !plansPatch) return;
    setClasses((list) =>
      list.map((c) =>
        c.id === classId
          ? {
              ...c,
              lessonPlans: {
                ...(c.lessonPlans || {}),
                ...plansPatch,
              },
            }
          : c
      )
    );
  }, []);

  const vault = useMaterialVaultController({ isEnglish, classesRef, setMaterials });
  const planVault = useLessonPlanVaultController({
    currentUser,
    classes,
    isEnglish,
    onClassPlansMutated: handleClassPlansMutated,
  });

  return {
    activeTab, handleTabChange, classes, loadingClasses, loadClasses, classSummaryItems,
    materials, loadingMaterials, loadMaterials, materialQuery, setMaterialQuery,
    queryText, setQueryText, selectedClassFilter, setSelectedClassFilter,
    sessionFilter, setSessionFilter, statusFilter, setStatusFilter, dateFilter, setDateFilter,
    canAuthorPlans, canUploadPrivate, editingClass, openEditor, closeEditor,
    handleSavePlan, savingPlan, conflictBanner, handleReloadConflictSession,
    handleClassPlansMutated,
    sessionIndex, ...vault, ...planVault,
  };
}
