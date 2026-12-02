import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { message } from 'antd';
import dayjs from 'dayjs';
import { LESSON_PLAN_STATUS } from '../../../shared/models/classroom.model';
import { generateClassSessionDates } from '../../../shared/utils/classSessionUtils';
import { LessonPlanManagementService } from '../services/LessonPlanManagementService';
import { LessonPlanMaterialService } from '../services/LessonPlanMaterialService';
import { buildPrivateAttachmentItem } from '../models/lessonPlans.model';
import { useMaterialVaultController } from './useMaterialVaultController';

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
  const [sessionFilter, setSessionFilter] = useState(
    searchParams.get('session') ? Number(searchParams.get('session')) : 'ALL'
  );
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [dateFilter, setDateFilter] = useState(null);
  const [materialQuery, setMaterialQuery] = useState('');

  const [editingClass, setEditingClass] = useState(null);
  const [sessionIndex, setSessionIndex] = useState(1);
  const [unitWeek, setUnitWeek] = useState('');
  const [lessonTitle, setLessonTitle] = useState('');
  const [objectives, setObjectives] = useState('');
  const [readingLessonGoals, setReadingLessonGoals] = useState('');
  const [writingLessonGoals, setWritingLessonGoals] = useState('');
  const [studentPrep, setStudentPrep] = useState('');
  const [homework, setHomework] = useState('');
  const [teacherNotes, setTeacherNotes] = useState('');
  const [slideLink, setSlideLink] = useState('');
  const [planStatus, setPlanStatus] = useState(LESSON_PLAN_STATUS.READY);
  const [attachedPrivateMaterials, setAttachedPrivateMaterials] = useState([]);
  const [expectedUpdatedAt, setExpectedUpdatedAt] = useState(null);
  const [savingPlan, setSavingPlan] = useState(false);
  const [conflictBanner, setConflictBanner] = useState('');

  const localEditsRef = useRef({ dirty: false, lastTypedAt: 0 });
  const classesRef = useRef([]);
  useEffect(() => {
    classesRef.current = classes;
  }, [classes]);

  const userId = currentUser?.id;
  const userRole = String(currentUser?.role || '').toLowerCase();
  const canAuthorPlans = PLAN_AUTHOR_ROLES.has(userRole);
  const canUploadPrivate = PRIVATE_UPLOAD_ROLES.has(userRole);

  const activeTab = searchParams.get('tab') === 'materials' ? 'materials' : 'plans';
  const handleTabChange = useCallback(
    (nextKey) => {
      const next = new URLSearchParams(searchParams);
      if (nextKey === 'materials') next.set('tab', 'materials');
      else next.delete('tab');
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  const touchTypingStamp = useCallback(() => {
    localEditsRef.current = { dirty: true, lastTypedAt: Date.now() };
  }, []);

  const markTyped = useCallback((setter) => (eOrVal) => {
    localEditsRef.current = { dirty: true, lastTypedAt: Date.now() };
    if (typeof setter === 'function') {
      const nextVal =
        eOrVal && typeof eOrVal === 'object' && 'target' in eOrVal
          ? eOrVal.target.value
          : eOrVal;
      setter(nextVal);
    }
  }, []);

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

  const populateEditorForSession = useCallback((cls, nextSessionIndex) => {
    const plan = cls?.lessonPlans?.[nextSessionIndex] || cls?.lessonPlans?.[String(nextSessionIndex)] || {};
    setConflictBanner('');
    localEditsRef.current = { dirty: false, lastTypedAt: 0 };
    setSessionIndex(nextSessionIndex);
    setUnitWeek(plan.unitWeek || '');
    setLessonTitle(plan.lessonTitle || '');
    setObjectives(Array.isArray(plan.objectives) ? plan.objectives.join('\n') : (plan.objectives || ''));
    setReadingLessonGoals(plan.readingLessonGoals || '');
    setWritingLessonGoals(plan.writingLessonGoals || '');
    setStudentPrep(plan.studentPrep || '');
    setHomework(plan.homework || '');
    setTeacherNotes(plan.teacherNotes || '');
    setSlideLink(plan.slideLink || '');
    setPlanStatus(plan.status || LESSON_PLAN_STATUS.READY);
    setAttachedPrivateMaterials(Array.isArray(plan.attachedMaterials) ? plan.attachedMaterials : []);
    setExpectedUpdatedAt(plan.updatedAt || null);
  }, []);

  const openEditor = useCallback(
    (cls, targetSession = 1) => {
      setEditingClass(cls);
      populateEditorForSession(cls, targetSession);
    },
    [populateEditorForSession]
  );

  const closeEditor = useCallback(() => {
    localEditsRef.current = { dirty: false, lastTypedAt: 0 };
    setEditingClass(null);
  }, []);

  useEffect(() => {
    const qClassId = searchParams.get('classId');
    const qSession = Number(searchParams.get('session')) || 1;
    if (qClassId && classes.length > 0 && !editingClass) {
      const target = classes.find((c) => c.id === qClassId || c.code === qClassId);
      if (target) queueMicrotask(() => openEditor(target, qSession));
    }
  }, [classes, searchParams, editingClass, openEditor]);

  const handlePlanStatusChange = useCallback((nextStatus) => {
    touchTypingStamp();
    setPlanStatus(nextStatus);
  }, [touchTypingStamp]);

  const handleAttachedMaterialChange = useCallback(
    (selectedIds) => {
      touchTypingStamp();
      const next = (selectedIds || []).map((id) => {
        const found = materials.find((m) => m.id === id);
        return found ? buildPrivateAttachmentItem(found) : { id, materialId: id, title: id, url: '', matchScope: 'PRIVATE_VAULT' };
      });
      setAttachedPrivateMaterials(next.filter(Boolean));
    },
    [materials, touchTypingStamp]
  );

  const handleReloadConflictSession = useCallback(async () => {
    if (!editingClass) return;
    await loadClasses();
    const fresh = classesRef.current.find((c) => c.id === editingClass.id);
    if (fresh) {
      setEditingClass(fresh);
      populateEditorForSession(fresh, sessionIndex);
    }
  }, [editingClass, sessionIndex, loadClasses, populateEditorForSession]);

  const handleSavePlan = useCallback(async () => {
    if (!editingClass) return;
    if (!String(lessonTitle || '').trim()) {
      message.warning(isEnglish ? 'Please enter Lesson Title' : 'Vui lòng nhập Tên bài học');
      return;
    }
    setSavingPlan(true);
    setConflictBanner('');
    try {
      const prev = editingClass.lessonPlans?.[sessionIndex] || {};
      const payload = {
        ...prev,
        unitWeek, lessonTitle, objectives, readingLessonGoals, writingLessonGoals,
        studentPrep, homework, teacherNotes, slideLink, status: planStatus,
        attachedMaterials: attachedPrivateMaterials, expectedUpdatedAt,
      };
      const saved = await LessonPlanManagementService.save(editingClass.id, sessionIndex, payload, currentUser);
      setClasses((list) =>
        list.map((c) => (c.id === editingClass.id ? { ...c, lessonPlans: { ...c.lessonPlans, [sessionIndex]: saved } } : c))
      );
      localEditsRef.current = { dirty: false, lastTypedAt: 0 };
      message.success(isEnglish ? 'Lesson plan saved' : 'Đã lưu giáo án thành công');
      setEditingClass(null);
    } catch (err) {
      const msg = err?.message || 'Không thể lưu giáo án';
      if (msg.includes('cập nhật')) setConflictBanner(msg);
      message.error(msg);
    } finally {
      setSavingPlan(false);
    }
  }, [
    editingClass, sessionIndex, unitWeek, lessonTitle, objectives, readingLessonGoals,
    writingLessonGoals, studentPrep, homework, teacherNotes, slideLink, planStatus,
    attachedPrivateMaterials, expectedUpdatedAt, currentUser, isEnglish,
  ]);

  const sessionOptions = useMemo(() => {
    if (!editingClass) return [];
    const total = Math.max(1, Number(editingClass.totalSessions) || 12);
    return generateClassSessionDates(editingClass, total, isEnglish).map((s) => ({
      value: s.sessionIndex,
      label: `${isEnglish ? 'Session' : 'Buổi'} ${s.sessionIndex} • ${s.date}`,
    }));
  }, [editingClass, isEnglish]);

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

  const vault = useMaterialVaultController({ isEnglish, classesRef, setMaterials });

  return {
    activeTab, handleTabChange, classes, loadingClasses, loadClasses, classSummaryItems,
    materials, loadingMaterials, loadMaterials, materialQuery, setMaterialQuery,
    queryText, setQueryText, selectedClassFilter, setSelectedClassFilter,
    sessionFilter, setSessionFilter, statusFilter, setStatusFilter, dateFilter, setDateFilter,
    canAuthorPlans, canUploadPrivate, editingClass, openEditor, closeEditor,
    populateEditorForSession, handleSavePlan, savingPlan, conflictBanner, handleReloadConflictSession,
    sessionIndex, sessionOptions, unitWeek, setUnitWeek, lessonTitle, setLessonTitle,
    objectives, setObjectives, readingLessonGoals, setReadingLessonGoals,
    writingLessonGoals, setWritingLessonGoals, studentPrep, setStudentPrep,
    homework, setHomework, teacherNotes, setTeacherNotes, slideLink, setSlideLink,
    planStatus, handlePlanStatusChange, attachedPrivateMaterials, handleAttachedMaterialChange,
    markTyped, ...vault,
  };
}
