import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { AuthProvider } from './core/context/AuthContext';
import { LanguageProvider } from './core/context/LanguageContext';
import { AppLayout } from './core/layout/AppLayout';
import { MODULE_SLUGS, getModuleFromSlug, getSlugFromModule } from './shared/utils/slug';
import { ProtectedRoute } from './core/router/ProtectedRoute';
import { LocalDevelopmentBanner } from './core/layout/LocalDevelopmentBanner';

// Independent Domain Modules
import LandingModule from './modules/landing';
import DashboardModule from './modules/dashboard';
import ClassroomModule from './modules/classroom';
import CoursesModule from './modules/courses';
import StudentsModule from './modules/students';
import MaterialsModule from './modules/materials';
import ExercisesModule from './modules/exercises';
import LessonQaModule from './modules/lesson-qa';
import LessonPlansModule from './modules/lesson-plans';
import PreClassPrepModule from './modules/pre-class-prep';
import CurriculumModule from './modules/curriculum';
import ContractsModule from './modules/contracts';
import SchedulesModule from './modules/schedules';
import ZoomSyncModule from './modules/zoom-sync';
import AttendanceModule from './modules/attendance';
import TuitionModule from './modules/tuition';
import UsersModule from './modules/users';

function AppRoutes() {
  const navigate = useNavigate();
  const location = useLocation();

  const pathname = location.pathname;
  const isLandingRoute = pathname === '/' || pathname === '/landing' || pathname === '/home';

  // Extract current ERP module key from URL pathname slug
  const currentPath = pathname.substring(1) || MODULE_SLUGS.dashboard;
  const activeTab = getModuleFromSlug(currentPath);

  const handleTabChange = (key) => {
    const slug = getSlugFromModule(key);
    navigate(`/${slug}`);
  };

  if (isLandingRoute) {
    return (
      <Routes>
        <Route path="/" element={<LandingModule />} />
        <Route path="/landing" element={<LandingModule />} />
        <Route path="/home" element={<LandingModule />} />
      </Routes>
    );
  }

  return (
    <ProtectedRoute>
      <AppLayout activeTab={activeTab} setActiveTab={handleTabChange}>
        <Routes>
          <Route path="/classroom/:classId" element={<ProtectedRoute moduleKey="classroom"><ClassroomModule /></ProtectedRoute>} />
          <Route
            path={`/${MODULE_SLUGS.dashboard}`}
            element={
              <ProtectedRoute moduleKey="dashboard">
                <DashboardModule setActiveTab={handleTabChange} />
              </ProtectedRoute>
            }
          />
          <Route
            path={`/${MODULE_SLUGS.courses}`}
            element={
              <ProtectedRoute moduleKey="courses">
                <CoursesModule />
              </ProtectedRoute>
            }
          />
          <Route
            path={`/${MODULE_SLUGS.courses}/:action`}
            element={
              <ProtectedRoute moduleKey="coursesManage">
                <CoursesModule />
              </ProtectedRoute>
            }
          />
          <Route
            path={`/${MODULE_SLUGS.students}`}
            element={
              <ProtectedRoute moduleKey="students">
                <StudentsModule />
              </ProtectedRoute>
            }
          />
          <Route
            path={`/${MODULE_SLUGS.materials}`}
            element={
              <ProtectedRoute moduleKey="materials">
                <MaterialsModule />
              </ProtectedRoute>
            }
          />
          <Route
            path={`/${MODULE_SLUGS.exercises}`}
            element={<ProtectedRoute moduleKey="exercises"><ExercisesModule /></ProtectedRoute>}
          />
          <Route
            path={`/${MODULE_SLUGS.lessonQa}`}
            element={<ProtectedRoute moduleKey="lessonQa"><LessonQaModule /></ProtectedRoute>}
          />
          <Route path={`/${MODULE_SLUGS.lessonPlans}`} element={<ProtectedRoute moduleKey="lessonPlans"><LessonPlansModule /></ProtectedRoute>} />
          <Route
            path={`/${MODULE_SLUGS.preClassPrep}`}
            element={<ProtectedRoute moduleKey="preClassPrep"><PreClassPrepModule /></ProtectedRoute>}
          />
          <Route
            path={`/${MODULE_SLUGS.curriculum}`}
            element={<Navigate to={`/${MODULE_SLUGS.courses}?tab=curriculum`} replace />}
          />
          <Route
            path={`/${MODULE_SLUGS.curriculum}/new`}
            element={
              <ProtectedRoute moduleKey="curriculumManage">
                <CurriculumModule />
              </ProtectedRoute>
            }
          />
          <Route
            path={`/${MODULE_SLUGS.curriculum}/:levelId`}
            element={
              <ProtectedRoute moduleKey="curriculum">
                <CurriculumModule />
              </ProtectedRoute>
            }
          />
          <Route
            path={`/${MODULE_SLUGS.curriculum}/:levelId/:action`}
            element={
              <ProtectedRoute moduleKey="curriculumManage">
                <CurriculumModule />
              </ProtectedRoute>
            }
          />
          <Route
            path={`/${MODULE_SLUGS.schedules}`}
            element={
              <ProtectedRoute moduleKey="schedules">
                <SchedulesModule />
              </ProtectedRoute>
            }
          />
          <Route
            path={`/${MODULE_SLUGS.zoomSync}`}
            element={<Navigate to={`/${MODULE_SLUGS.dashboard}`} replace />}
          />
          <Route
            path={`/${MODULE_SLUGS.contracts}`}
            element={
              <ProtectedRoute moduleKey="contracts">
                <ContractsModule />
              </ProtectedRoute>
            }
          />
          <Route
            path={`/${MODULE_SLUGS.attendance}`}
            element={
              <ProtectedRoute moduleKey="attendance">
                <AttendanceModule />
              </ProtectedRoute>
            }
          />
          <Route
            path={`/${MODULE_SLUGS.tuition}`}
            element={
              <ProtectedRoute moduleKey="tuition">
                <TuitionModule />
              </ProtectedRoute>
            }
          />
          <Route
            path={`/${MODULE_SLUGS.users}`}
            element={
              <ProtectedRoute moduleKey="users">
                <UsersModule />
              </ProtectedRoute>
            }
          />
          <Route
            path={`/${MODULE_SLUGS.users}/:userId`}
            element={
              <ProtectedRoute moduleKey="users">
                <UsersModule />
              </ProtectedRoute>
            }
          />
          <Route
            path={`/${MODULE_SLUGS.users}/:userId/:action`}
            element={
              <ProtectedRoute moduleKey="users">
                <UsersModule />
              </ProtectedRoute>
            }
          />
          <Route
            path={`/${MODULE_SLUGS.profile}`}
            element={
              <ProtectedRoute moduleKey="profile">
                <UsersModule isSelfProfile={true} />
              </ProtectedRoute>
            }
          />
          <Route
            path={`/${MODULE_SLUGS.profile}/:action`}
            element={
              <ProtectedRoute moduleKey="profile">
                <UsersModule isSelfProfile={true} />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to={`/${MODULE_SLUGS.dashboard}`} replace />} />
        </Routes>
      </AppLayout>
    </ProtectedRoute>
  );
}

export default function App() {
  return (
    <>
      <LocalDevelopmentBanner />
      <LanguageProvider>
        <AuthProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </AuthProvider>
      </LanguageProvider>
    </>
  );
}
